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

function pageNodeById(host: HTMLElement, pageId: string): HTMLElement | null {
  for (const node of host.querySelectorAll<HTMLElement>("[data-page-id]")) {
    if (node.dataset.pageId === pageId) return node;
  }
  return null;
}

function pageSurfaceById(host: HTMLElement, pageId: string): HTMLElement | null {
  return pageNodeById(host, pageId)?.querySelector<HTMLElement>(".page-surface") ?? null;
}

export function createPhysicalTabsView(
  pageHost: HTMLElement,
  book: CompiledBook,
  tabs: readonly PhysicalTab[],
  onActivate: (tab: PhysicalTab) => void,
  portalHost: HTMLElement = pageHost,
): PhysicalTabsView {
  const portal = pageHost.ownerDocument.createElement("div");
  portal.className = "physical-tabs-portal";
  portal.setAttribute("aria-label", "Book index tabs");
  portalHost.append(portal);

  const buttonById = new Map<string, HTMLButtonElement>();
  for (const tab of tabs) {
    const button = pageHost.ownerDocument.createElement("button");
    button.type = "button";
    button.className = "physical-tab";
    button.dataset.tabId = tab.id;
    button.dataset.tabKind = tab.kind;
    if (tab.year !== null) button.dataset.year = String(tab.year);
    button.setAttribute("aria-label", tab.kind === "year" ? `Jump to ${tab.label}` : tab.label);

    const visual = pageHost.ownerDocument.createElement("span");
    visual.className = "physical-tab__visual";
    visual.textContent = tab.label;
    button.append(visual);

    button.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onActivate(tab);
    });

    portal.append(button);
    buttonById.set(tab.id, button);
  }

  const moveToPortal = (button: HTMLButtonElement, side: "left" | "right") => {
    if (button.parentElement !== portal) portal.append(button);
    button.dataset.side = side;
    button.dataset.portal = "true";
  };

  const moveToPage = (
    button: HTMLButtonElement,
    pageId: string,
    side: "left" | "right",
  ): boolean => {
    const surface = pageSurfaceById(pageHost, pageId);
    if (!surface) return false;
    if (button.parentElement !== surface) surface.append(button);
    button.dataset.side = side;
    delete button.dataset.portal;
    return true;
  };

  return {
    sync(input) {
      portal.dataset.bookState = input.state;
      portal.style.setProperty("--book-scale", String(input.bookScale));

      for (const tab of tabs) {
        const button = buttonById.get(tab.id)!;
        const active = tab.kind === "year" && tab.year === input.activeYear;
        button.dataset.active = active ? "true" : "false";
        button.style.setProperty("--book-scale", String(input.bookScale));
        button.style.setProperty("--tab-center-y", `${tabSlotCenterY(tab.slotIndex)}px`);
        button.style.setProperty("--tab-protrusion", `${active ? 32 : 22}px`);

        if (input.state === "closed-front-centered" || input.state === "moving-to-right-slot") {
          moveToPortal(button, "right");
          continue;
        }
        if (
          input.state === "closed-back-left" ||
          input.state === "rotating-to-right" ||
          input.state === "recentering"
        ) {
          moveToPortal(button, "left");
          continue;
        }

        const rectoIndex = book.pageIndexById[tab.rectoPageId];
        const versoIndex = book.pageIndexById[tab.versoPageId];
        const turned = input.currentPageIndex >= versoIndex;
        const side: "left" | "right" = turned ? "left" : "right";

        const visibleOwnerId =
          input.currentPageIndex === versoIndex
            ? tab.versoPageId
            : input.currentPageIndex + 1 === rectoIndex
              ? tab.rectoPageId
              : null;

        if (visibleOwnerId && moveToPage(button, visibleOwnerId, side)) continue;
        moveToPortal(button, side);
      }
    },
    destroy() {
      for (const button of buttonById.values()) button.remove();
      portal.remove();
      buttonById.clear();
    },
  };
}
