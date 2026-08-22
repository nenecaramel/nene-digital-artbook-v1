import * as pageFlipModule from "page-flip";
import type { AdapterFlipEvent, AdapterStateEvent, SpikePage } from "./types";

const PageFlip = pageFlipModule.PageFlip ?? pageFlipModule.default.PageFlip;
type PageFlipInstance = InstanceType<typeof pageFlipModule.PageFlip>;

type PageFlipEventName = "flip" | "changeState";
type PageFlipHandler = ((event: AdapterFlipEvent) => void) | ((event: AdapterStateEvent) => void);
export type BookPoint = { x: number; y: number };
export type FlipCorner = "top" | "bottom";

export type PageFlipAdapter = {
  mount(pages: readonly SpikePage[]): void;
  next(corner?: FlipCorner): void;
  previous(corner?: FlipCorner): void;
  startPointer(point: BookPoint): void;
  movePointer(point: BookPoint, isTouch: boolean): void;
  endPointer(point: BookPoint): void;
  cancelPointer(): void;
  turnToPage(pageIndex: number): void;
  getCurrentPageIndex(): number;
  on(event: PageFlipEventName, handler: PageFlipHandler): void;
  destroy(): void;
};

const PAGE_FLIP_OPTIONS = {
  width: 720,
  height: 960,
  size: "fixed",
  autoSize: false,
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

function pageMarkup(page: SpikePage): string {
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
  let hardShadowObserver: MutationObserver | null = null;
  let hardCastShadow: HTMLElement | null = null;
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

  const stopHardCastShadow = () => {
    hardShadowObserver?.disconnect();
    hardShadowObserver = null;
    hardCastShadow?.remove();
    hardCastShadow = null;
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

  const attachHardCastShadow = () => {
    if (!engineRoot) return;

    stopHardCastShadow();
    const source = engineRoot.querySelector<HTMLElement>(".stf__hardShadow");
    if (!source) return;

    hardCastShadow = document.createElement("div");
    hardCastShadow.className = "nene-hard-cast-shadow";
    hardCastShadow.setAttribute("aria-hidden", "true");
    engineRoot.append(hardCastShadow);

    const sync = () => {
      if (!hardCastShadow) return;
      if (source.style.display === "none") {
        hardCastShadow.style.display = "none";
        return;
      }

      const width = Number.parseFloat(source.style.width);
      const hingeX = Number.parseFloat(source.style.left);
      const height = Number.parseFloat(source.style.height);
      if (!Number.isFinite(width) || !Number.isFinite(hingeX) || width <= 0) {
        hardCastShadow.style.display = "none";
        return;
      }

      const pointsLeft = source.style.transform.includes("rotateY(180deg)");
      const projectedLeft = pointsLeft ? hingeX - width : hingeX;

      hardCastShadow.style.display = "block";
      hardCastShadow.style.left = `${projectedLeft}px`;
      hardCastShadow.style.top = "0px";
      hardCastShadow.style.width = `${Math.max(1, width)}px`;
      hardCastShadow.style.height = `${Number.isFinite(height) && height > 0 ? height : 960}px`;
      hardCastShadow.style.zIndex = source.style.zIndex || "4";
    };

    const MutationObserverCtor = engineRoot.ownerDocument.defaultView?.MutationObserver;
    if (MutationObserverCtor) {
      hardShadowObserver = new MutationObserverCtor(sync);
      hardShadowObserver.observe(source, { attributes: true, attributeFilter: ["style"] });
    }
    sync();
  };

  const destroy = () => {
    if (!instance && host.childElementCount === 0) {
      destroyed = true;
      return;
    }

    stopHardCastShadow();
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
        node.setAttribute("aria-label", page.label);

        const surface = document.createElement("div");
        surface.className = "page-surface";
        surface.innerHTML = pageMarkup(page);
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
      attachHardCastShadow();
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
        // A centered point is outside PageFlip's corner-only click region. With
        // disableFlipByClick=true this clears the internal touch latch without
        // creating a second click path.
        instance?.userStop({ x: 720, y: 480 }, false);
      }
    },
    turnToPage(pageIndex) {
      if (!destroyed && instance) {
        const last = Math.max(0, instance.getPageCount() - 1);
        instance.turnToPage(Math.min(last, Math.max(0, pageIndex)));
      }
    },
    getCurrentPageIndex() {
      return instance?.getCurrentPageIndex() ?? 0;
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
