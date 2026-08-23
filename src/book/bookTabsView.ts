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

type TabSide = "left" | "right";

function pageNodeById(host: HTMLElement, pageId: string): HTMLElement | null {
  for (const node of host.querySelectorAll<HTMLElement>("[data-page-id]")) {
    if (node.dataset.pageId === pageId) return node;
  }
  return null;
}

function createStackHost(frame: HTMLElement, side: TabSide): HTMLDivElement {
  const stack = frame.ownerDocument.createElement("div");
  stack.className = `physical-tab-stack physical-tab-stack--${side}`;
  stack.dataset.side = side;
  frame.append(stack);
  return stack;
}

function createTabNode(
  frame: HTMLElement,
  tab: PhysicalTab,
  onActivate: (tab: PhysicalTab) => void,
): HTMLElement {
  const node = tab.kind === "year"
    ? frame.ownerDocument.createElement("button")
    : frame.ownerDocument.createElement("span");

  if (node instanceof frame.ownerDocument.defaultView!.HTMLButtonElement) {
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
  if (tab.year !== null) node.dataset.year = String(tab.year);

  const visual = frame.ownerDocument.createElement("span");
  visual.className = "physical-tab__visual";
  visual.textContent = tab.label;
  node.append(visual);
  return node;
}

export function createPhysicalTabsView(
  pageHost: HTMLElement,
  book: CompiledBook,
  tabs: readonly PhysicalTab[],
  onActivate: (tab: PhysicalTab) => void,
  bookFrameHost: HTMLElement = pageHost,
): PhysicalTabsView {
  const leftStack = createStackHost(bookFrameHost, "left");
  const rightStack = createStackHost(bookFrameHost, "right");

  const nodeById = new Map<string, HTMLElement>();
  for (const tab of tabs) {
    const node = createTabNode(bookFrameHost, tab, onActivate);
    rightStack.append(node);
    nodeById.set(tab.id, node);
  }

  const moveToStack = (node: HTMLElement, tab: PhysicalTab, side: TabSide) => {
    const stack = side === "left" ? leftStack : rightStack;
    if (node.parentElement !== stack) stack.append(node);
    node.dataset.side = side;
    node.dataset.owner = "stack";

    const physicalIndex = side === "right"
      ? book.pages.length - book.pageIndexById[tab.rectoPageId]
      : book.pageIndexById[tab.versoPageId];
    node.style.setProperty("--tab-stack-layer", String(physicalIndex));
  };

  const moveToPage = (
    node: HTMLElement,
    pageId: string,
    side: TabSide,
  ): boolean => {
    const page = pageNodeById(pageHost, pageId);
    if (!page) return false;
    if (node.parentElement !== page) page.append(node);
    node.dataset.side = side;
    node.dataset.owner = "page";
    node.style.removeProperty("--tab-stack-layer");
    return true;
  };

  return {
    sync(input) {
      leftStack.dataset.bookState = input.state;
      rightStack.dataset.bookState = input.state;
      leftStack.style.setProperty("--book-scale", String(input.bookScale));
      rightStack.style.setProperty("--book-scale", String(input.bookScale));

      for (const tab of tabs) {
        const node = nodeById.get(tab.id)!;
        const active = tab.kind === "year" && tab.year === input.activeYear;
        node.dataset.active = active ? "true" : "false";
        node.style.setProperty("--book-scale", String(input.bookScale));
        node.style.setProperty("--tab-center-y", `${tabSlotCenterY(tab.slotIndex)}px`);
        node.style.setProperty("--tab-protrusion", `${active ? 32 : 22}px`);

        if (input.state === "closed-front-centered" || input.state === "moving-to-right-slot") {
          moveToStack(node, tab, "right");
          continue;
        }
        if (
          input.state === "closed-back-left" ||
          input.state === "rotating-to-right" ||
          input.state === "recentering"
        ) {
          moveToStack(node, tab, "left");
          continue;
        }

        const rectoIndex = book.pageIndexById[tab.rectoPageId];
        const versoIndex = book.pageIndexById[tab.versoPageId];
        const turned = input.currentPageIndex >= versoIndex;
        const side: TabSide = turned ? "left" : "right";

        const visibleOwnerId =
          input.currentPageIndex === versoIndex
            ? tab.versoPageId
            : input.currentPageIndex + 1 === rectoIndex
              ? tab.rectoPageId
              : null;

        if (visibleOwnerId && moveToPage(node, visibleOwnerId, side)) continue;
        moveToStack(node, tab, side);
      }
    },
    destroy() {
      for (const node of nodeById.values()) node.remove();
      leftStack.remove();
      rightStack.remove();
      nodeById.clear();
    },
  };
}
