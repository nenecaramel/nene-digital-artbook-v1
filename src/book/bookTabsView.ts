import type { CompiledBook } from "./bookModel";
import { tabSlotCenterY, type PhysicalTab } from "./bookTabs";
import type { BookState } from "./types";

export type PhysicalTabsViewSync = {
  state: BookState;
  currentPageIndex: number;
  activeYear: number | null;
  bookScale: number;
};

export type PhysicalTabsView = {
  sync(input: PhysicalTabsViewSync): void;
  destroy(): void;
};

type TabFace = "recto" | "verso";
type TabSide = "left" | "right";
type TabFacePair = {
  recto: HTMLElement;
  verso: HTMLElement;
  rectoOwner: HTMLElement;
  versoOwner: HTMLElement;
};

function pageNodeById(host: HTMLElement, pageId: string): HTMLElement | null {
  for (const node of host.querySelectorAll<HTMLElement>("[data-page-id]")) {
    if (node.dataset.pageId === pageId) return node;
  }
  return null;
}

function createTabFaceNode(
  documentHost: HTMLElement,
  tab: PhysicalTab,
  face: TabFace,
  side: TabSide,
  onActivate: (tab: PhysicalTab) => void,
): HTMLElement {
  const node = tab.kind === "year"
    ? documentHost.ownerDocument.createElement("button")
    : documentHost.ownerDocument.createElement("span");

  if (node instanceof documentHost.ownerDocument.defaultView!.HTMLButtonElement) {
    node.type = "button";
    node.setAttribute("aria-label", `Jump to ${tab.label}`);
    node.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    node.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onActivate(tab);
    });
  } else {
    node.setAttribute("aria-hidden", "true");
  }

  node.className = "physical-tab";
  node.dataset.tabId = tab.id;
  node.dataset.tabKind = tab.kind;
  node.dataset.tabFace = face;
  node.dataset.side = side;
  node.dataset.owner = "leaf-page";
  if (tab.year !== null) node.dataset.year = String(tab.year);

  const visual = documentHost.ownerDocument.createElement("span");
  visual.className = "physical-tab__visual";
  visual.textContent = tab.label;
  node.append(visual);
  return node;
}

function requirePageOwner(
  pageHost: HTMLElement,
  book: CompiledBook,
  tab: PhysicalTab,
  pageId: string,
  face: TabFace,
): HTMLElement {
  if (book.pageIndexById[pageId] === undefined) {
    throw new Error(`Tab ${tab.id} ${face} owner ${pageId} is not in the compiled book`);
  }
  const page = pageNodeById(pageHost, pageId);
  if (!page) {
    throw new Error(`Tab ${tab.id} ${face} owner ${pageId} is not mounted`);
  }
  return page;
}

export function createPhysicalTabsView(
  pageHost: HTMLElement,
  book: CompiledBook,
  tabs: readonly PhysicalTab[],
  onActivate: (tab: PhysicalTab) => void,
  bookFrameHost: HTMLElement = pageHost,
): PhysicalTabsView {
  const facesById = new Map<string, TabFacePair>();

  for (const tab of tabs) {
    const rectoOwner = requirePageOwner(pageHost, book, tab, tab.rectoPageId, "recto");
    const versoOwner = requirePageOwner(pageHost, book, tab, tab.versoPageId, "verso");
    const recto = createTabFaceNode(bookFrameHost, tab, "recto", "right", onActivate);
    const verso = createTabFaceNode(bookFrameHost, tab, "verso", "left", onActivate);

    rectoOwner.append(recto);
    versoOwner.append(verso);
    facesById.set(tab.id, { recto, verso, rectoOwner, versoOwner });
  }

  return {
    sync(input) {
      for (const tab of tabs) {
        const pair = facesById.get(tab.id)!;
        const active = tab.kind === "year" && tab.year === input.activeYear;

        for (const node of [pair.recto, pair.verso]) {
          node.dataset.active = active ? "true" : "false";
          node.dataset.bookState = input.state;
          node.dataset.currentPageIndex = String(input.currentPageIndex);
          node.style.setProperty("--book-scale", String(input.bookScale));
          node.style.setProperty("--tab-center-y", `${tabSlotCenterY(tab.slotIndex)}px`);
          node.style.setProperty("--tab-protrusion", `${active ? 32 : 22}px`);
        }

        delete pair.rectoOwner.dataset.tabParkedSide;
        delete pair.versoOwner.dataset.tabParkedSide;

        const versoIndex = book.pageIndexById[tab.versoPageId];
        if (input.currentPageIndex >= versoIndex) {
          pair.versoOwner.dataset.tabParkedSide = "left";
        } else {
          pair.rectoOwner.dataset.tabParkedSide = "right";
        }
      }
    },
    destroy() {
      for (const pair of facesById.values()) {
        delete pair.rectoOwner.dataset.tabParkedSide;
        delete pair.versoOwner.dataset.tabParkedSide;
        pair.recto.remove();
        pair.verso.remove();
      }
      facesById.clear();
    },
  };
}
