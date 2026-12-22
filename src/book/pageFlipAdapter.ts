import * as pageFlipModule from "page-flip";
import { buildPhysicalLeafFrameClip, type LeafClipRole } from "./physicalLeafClip";
import {
  syncPhysicalTabFacesForFrame,
  terminalParkedFinalTabBand,
  type PhysicalTabFramePoint,
} from "./physicalTabFrameSync";
import { isAppleWebKit } from "./appleWebKit";
import { createSteadyClock } from "./steadyClock";
import {
  buildTerminalBackCoverBottomClip,
  type TerminalTabBand,
} from "./terminalBackCoverClip";
import type {
  AdapterFlipEvent,
  AdapterStateEvent,
  EnginePageDescriptor,
} from "./types";

const PageFlip = pageFlipModule.PageFlip ?? pageFlipModule.default.PageFlip;
type PageFlipInstance = InstanceType<typeof pageFlipModule.PageFlip>;

type PageFlipEventName = "flip" | "changeState";
type PageFlipHandler = ((event: AdapterFlipEvent) => void) | ((event: AdapterStateEvent) => void);
export type BookPoint = { x: number; y: number };
export type FlipCorner = "top" | "bottom";

export type PageFlipAdapter = {
  mount(pages: readonly EnginePageDescriptor[]): void;
  next(corner?: FlipCorner): void;
  previous(corner?: FlipCorner): void;
  startPointer(point: BookPoint): void;
  movePointer(point: BookPoint, isTouch: boolean): void;
  endPointer(point: BookPoint): void;
  cancelPointer(): void;
  turnToPage(pageIndex: number): void;
  setFlippingTime(ms: number): void;
  getFlippingTime(): number;
  getCurrentPageIndex(): number;
  /** The leaf in motion, or null while the book rests. */
  getTurningLeaf(): { isCover: boolean; direction: "next" | "previous" } | null;
  on(event: PageFlipEventName, handler: PageFlipHandler): void;
  destroy(): void;
};

const PAGE_FLIP_OPTIONS = {
  width: 720,
  height: 960,
  size: "fixed",
  autoSize: false,
  startZIndex: 0,
  maxShadowOpacity: 0.2,
  showCover: true,
  usePortrait: false,
  useMouseEvents: false,
  mobileScrollSupport: false,
  flippingTime: 800,
  drawShadow: true,
  showPageCorners: false,
  disableFlipByClick: true,
};

const TAB_VISUAL_HEIGHT = 30;

type PhysicalLeafPage = {
  getElement: () => HTMLElement;
};

type PhysicalLeafCalculation = {
  getBottomClipArea: () => Array<PhysicalTabFramePoint | null>;
  getDirection: () => number;
};

type PhysicalLeafFlipController = {
  flippingPage: PhysicalLeafPage | null;
  getCalculation: () => PhysicalLeafCalculation | null;
};

type PhysicalLeafRender = {
  render: (timer: number) => void;
  safari: boolean;
  drawFrame: () => void;
  flippingPage: PhysicalLeafPage | null;
  bottomPage: PhysicalLeafPage | null;
  getRect: () => { pageWidth: number };
};

type PageFlipInternals = PageFlipInstance & {
  getRender: () => PhysicalLeafRender;
  getFlipController: () => PhysicalLeafFlipController;
};

function cssNumber(node: HTMLElement, property: string): number | null {
  const value = Number.parseFloat(node.style.getPropertyValue(property));
  return Number.isFinite(value) ? value : null;
}

function applyPhysicalLeafFrameClip(
  page: PhysicalLeafPage | null,
  role: LeafClipRole,
  pageWidth: number,
): void {
  if (!page) return;
  const element = page.getElement();
  const tab = element.querySelector<HTMLElement>(".physical-tab[data-tab-id]");
  if (!tab) return;

  const centerY = cssNumber(tab, "--tab-center-y");
  const protrusion = cssNumber(tab, "--tab-protrusion");
  const visualWidth = cssNumber(tab, "--tab-visual-width");
  if (centerY === null || protrusion === null || visualWidth === null) return;

  const clip = buildPhysicalLeafFrameClip(
    element.style.clipPath,
    role,
    {
      side: tab.dataset.side === "left" ? "left" : "right",
      centerY,
      protrusion,
      visualWidth,
      visualHeight: TAB_VISUAL_HEIGHT,
    },
    tab.style.visibility !== "hidden",
    pageWidth,
  );

  element.style.clipPath = clip;
  element.style.setProperty("-webkit-clip-path", clip);
}

function applyTerminalBackCoverBottomClip(
  page: PhysicalLeafPage | null,
  pageWidth: number,
  visibleTabBand: TerminalTabBand | null,
): void {
  if (!page) return;
  const element = page.getElement();
  if (element.dataset.role !== "back-cover-inner") return;

  const originalClip = element.style.clipPath;
  const clip = buildTerminalBackCoverBottomClip(
    originalClip,
    pageWidth,
    undefined,
    undefined,
    visibleTabBand,
  );
  if (clip === originalClip) return;

  element.style.clipPath = clip;
  element.style.setProperty("-webkit-clip-path", clip);
}

function validRevealArea(
  calculation: PhysicalLeafCalculation | null,
): PhysicalTabFramePoint[] | null {
  if (!calculation) return null;
  return calculation
    .getBottomClipArea()
    .filter((point): point is PhysicalTabFramePoint => point !== null);
}

function installPhysicalTabFrameSync(instance: PageFlipInstance, host: HTMLElement): void {
  const internals = instance as PageFlipInternals;
  const render = internals.getRender();
  const flipController = internals.getFlipController();
  const originalDrawFrame = render.drawFrame.bind(render);

  render.drawFrame = () => {
    originalDrawFrame();
    const calculation = flipController.getCalculation();
    const pageWidth = render.getRect().pageWidth;
    const flippingElement = render.flippingPage?.getElement() ?? null;

    syncPhysicalTabFacesForFrame(host, {
      flipping: flippingElement,
      bottom: render.bottomPage?.getElement() ?? null,
      flippingRevealArea: validRevealArea(calculation),
      pageWidth,
    });

    // PageFlip has already restored each active soft page's original polygon
    // for this frame. Only now, after the visible tab face is known, enlarge
    // the matching physical leaf. A hidden moving face must not reserve a
    // white tab-shaped paper region before the fold reaches its anchor.
    applyPhysicalLeafFrameClip(render.flippingPage, "flipping", pageWidth);
    applyPhysicalLeafFrameClip(render.bottomPage, "bottom", pageWidth);

    // Preserve PageFlip's exact END moving-leaf polygon. The only terminal
    // exception is before fold handoff, when the visible END winner is still
    // the parked right recto underneath the bottom hard-cover fore-edge. Clear
    // that 30px band only for that static winner; once the moving face wins,
    // restore the complete 28px fore-edge immediately.
    applyTerminalBackCoverBottomClip(
      render.bottomPage,
      pageWidth,
      terminalParkedFinalTabBand(host, flippingElement, TAB_VISUAL_HEIGHT),
    );
  };
}

/** PageFlip derives a turn's progress from raw frame timestamps. Feeding it steady
    time keeps a phone that is still loading artwork from jumping mid-turn. */
function installSteadyClock(instance: PageFlipInstance): void {
  const render = (instance as PageFlipInternals).getRender();
  const originalRender = render.render.bind(render);
  const clock = createSteadyClock();
  render.render = (timer) => originalRender(clock(timer));
}

/** PageFlip draws clipped pages without a 3D layer in Safari, because WebKit
    misplaces clip-path on one. It only looks for Safari's name, so in-app
    browsers such as WeChat missed that path. */
function installWebKitDrawing(instance: PageFlipInstance): void {
  if (!isAppleWebKit(globalThis.navigator?.userAgent ?? "")) return;
  (instance as PageFlipInternals).getRender().safari = true;
}

function legacyPageMarkup(page: EnginePageDescriptor): string {
  if (page.role === "front-cover-outer") {
    return '<span class="page-cover-title">NENE</span>';
  }
  if (page.role === "back-cover-outer") {
    return '<span class="page-cover-mark">NENE</span>';
  }
  if (page.role === "title-recto") {
    return '<span class="page-title-mark">NENE</span><span class="page-title-year">Task 1</span>';
  }
  return "";
}

export function createPageFlipAdapter(host: HTMLElement): PageFlipAdapter {
  const rafHost = globalThis as typeof globalThis & {
    requestAnimationFrame: (callback: FrameRequestCallback) => number;
    cancelAnimationFrame: (id: number) => void;
  };
  let instance: PageFlipInstance | null = null;
  let destroyed = true;
  let engineRoot: HTMLElement | null = null;
  let rafAlive = false;
  const rafIds = new Set<number>();
  const listeners = new Map<PageFlipEventName, Set<PageFlipHandler>>();

  const detachInstanceListeners = () => {
    if (!instance) return;
    for (const event of listeners.keys()) instance.off(event);
  };

  const stopEngineRaf = () => {
    rafAlive = false;
    for (const id of rafIds) rafHost.cancelAnimationFrame(id);
    rafIds.clear();
  };

  const withScopedRaf = (callback: () => void) => {
    const originalRequestAnimationFrame = rafHost.requestAnimationFrame.bind(rafHost);
    const scopedRequestAnimationFrame = (frame: FrameRequestCallback): number => {
      if (!rafAlive) return 0;
      let rafId = 0;
      rafId = originalRequestAnimationFrame((time) => {
        rafIds.delete(rafId);
        if (!rafAlive) return;
        const previousRequestAnimationFrame = rafHost.requestAnimationFrame;
        rafHost.requestAnimationFrame = scopedRequestAnimationFrame;
        try {
          frame(time);
        } finally {
          rafHost.requestAnimationFrame = previousRequestAnimationFrame;
        }
      });
      rafIds.add(rafId);
      return rafId;
    };

    const previousRequestAnimationFrame = rafHost.requestAnimationFrame;
    rafHost.requestAnimationFrame = scopedRequestAnimationFrame;
    try {
      callback();
    } finally {
      rafHost.requestAnimationFrame = previousRequestAnimationFrame;
    }
  };

  const destroy = () => {
    if (!instance && host.childElementCount === 0) {
      destroyed = true;
      return;
    }

    stopEngineRaf();
    detachInstanceListeners();
    instance?.destroy();
    instance = null;
    engineRoot = null;
    destroyed = true;

    host.replaceChildren();
    listeners.clear();
  };

  return {
    mount(pages) {
      destroy();
      const pageNodes = pages.map((page) => {
        const node = document.createElement("article");
        node.className = [
          "book-page",
          `book-page--${page.density}`,
          `book-page--surface-${page.surface}`,
          `book-page--${page.role}`,
        ].join(" ");
        node.dataset.density = page.density;
        node.dataset.pageId = page.id;
        node.dataset.role = page.role;
        node.dataset.surface = page.surface;
        if (page.canonicalKind) node.dataset.canonicalKind = page.canonicalKind;
        if (page.canonicalPageNumber !== undefined && page.canonicalPageNumber !== null) {
          node.dataset.canonicalPageNumber = String(page.canonicalPageNumber);
        }
        if (page.layoutSegment) node.dataset.layoutSegment = page.layoutSegment;
        node.setAttribute("aria-label", page.label);

        const surface = document.createElement("div");
        surface.className = "page-surface";
        if (page.renderSurface) page.renderSurface(surface);
        else surface.innerHTML = legacyPageMarkup(page);
        node.append(surface);
        return node;
      });

      engineRoot = document.createElement("div");
      engineRoot.className = "page-flip-engine-root";
      host.append(engineRoot);
      engineRoot.append(...pageNodes);
      instance = new PageFlip(engineRoot, PAGE_FLIP_OPTIONS);
      rafAlive = true;
      withScopedRaf(() => {
        instance?.loadFromHTML(engineRoot!.querySelectorAll<HTMLElement>(".book-page"));
      });
      if (instance) {
        installWebKitDrawing(instance);
        installSteadyClock(instance);
        installPhysicalTabFrameSync(instance, engineRoot);
      }
      destroyed = false;
    },
    next(corner = "top") {
      if (
        !destroyed &&
        instance &&
        instance.getCurrentPageIndex() < instance.getPageCount() - 1
      ) {
        instance.flipNext(corner);
      }
    },
    previous(corner = "top") {
      if (!destroyed && instance && instance.getCurrentPageIndex() >= 1) {
        instance.flipPrev(corner);
      }
    },
    startPointer(point) {
      if (!destroyed) instance?.startUserTouch(point);
    },
    movePointer(point, isTouch) {
      if (!destroyed) instance?.userMove(point, isTouch);
    },
    endPointer(point) {
      if (!destroyed) instance?.userStop(point, false);
    },
    cancelPointer() {
      if (!destroyed) {
        instance?.userStop({ x: 720, y: 480 }, false);
      }
    },
    turnToPage(pageIndex) {
      if (!destroyed && instance) {
        const last = Math.max(0, instance.getPageCount() - 1);
        instance.turnToPage(Math.min(last, Math.max(0, pageIndex)));
      }
    },
    setFlippingTime(ms) {
      if (!Number.isFinite(ms) || ms <= 0) {
        throw new Error("PageFlip flipping time must be a positive finite number");
      }
      if (!destroyed && instance) {
        instance.getSettings().flippingTime = ms;
      }
    },
    getFlippingTime() {
      return !destroyed && instance
        ? instance.getSettings().flippingTime
        : PAGE_FLIP_OPTIONS.flippingTime;
    },
    getCurrentPageIndex() {
      return instance?.getCurrentPageIndex() ?? 0;
    },
    getTurningLeaf() {
      if (destroyed || !instance) return null;
      const controller = (instance as PageFlipInternals).getFlipController();
      const calculation = controller.getCalculation();
      if (!calculation || !controller.flippingPage) return null;
      return {
        isCover: controller.flippingPage.getElement().dataset.surface === "kraft",
        // PageFlip: FlipDirection.FORWARD is 0, BACK is 1.
        direction: calculation.getDirection() === 0 ? "next" : "previous",
      };
    },
    on(event, handler) {
      const handlers = listeners.get(event) ?? new Set<PageFlipHandler>();
      handlers.add(handler);
      listeners.set(event, handlers);
      if (instance && !destroyed) attachListener(event, handler);
    },
    destroy,
  };

  function attachListener(event: PageFlipEventName, handler: PageFlipHandler) {
    if (!instance) return;
    instance.on(event, (eventData: { data: number | string | boolean | object | null }) => {
      if (event === "flip") {
        (handler as (event: AdapterFlipEvent) => void)({
          pageIndex: typeof eventData.data === "number" ? eventData.data : instance?.getCurrentPageIndex() ?? 0,
        });
      } else {
        (handler as (event: AdapterStateEvent) => void)({
          state: typeof eventData.data === "string" ? eventData.data : String(eventData.data),
        });
      }
    });
  }
}
