import type {
  Artwork,
  BookLayoutEntry,
  BookPage,
  CompileCanonicalBookInput,
  CompiledBook,
} from "./bookModel";
import { resolveLayoutArtworkRects, sliceSpreadRectForPage } from "./layoutRenderer";
import { tabSlotCenterY } from "./bookTabs";
import type { EnginePageDescriptor } from "./types";
import {
  ARTWORK_DETAIL_REQUEST_EVENT,
  createDetailTapState,
  registerDetailTap,
} from "../ui/artworkDetailModel";

type BookLookup = {
  artworkById: Map<string, Artwork>;
  layoutByKey: Map<string, BookLayoutEntry>;
};

type PointerStart = {
  pointerId: number;
  x: number;
  y: number;
};

function buildLookup(input: CompileCanonicalBookInput): BookLookup {
  const artworkById = new Map(input.artworks.map((artwork) => [artwork.id, artwork]));
  const layoutByKey = new Map<string, BookLayoutEntry>();
  for (const section of input.years) {
    for (const layout of section.layouts) {
      layoutByKey.set(`${section.year}:${layout.id}`, layout);
    }
  }
  return { artworkById, layoutByKey };
}

function appendSpan(surface: HTMLElement, className: string, text: string): HTMLElement {
  const node = surface.ownerDocument.createElement("span");
  node.className = className;
  node.textContent = text;
  surface.append(node);
  return node;
}

function formatIndexPageNumber(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function renderIndex(surface: HTMLElement, book: CompiledBook): void {
  const title = surface.ownerDocument.createElement("div");
  title.className = "page-index-title";
  title.textContent = "Index";
  surface.append(title);

  const rows = surface.ownerDocument.createElement("div");
  rows.className = "page-index-rows";
  for (const entry of book.indexEntries) {
    const row = surface.ownerDocument.createElement("div");
    row.className = "page-index-row";

    const year = surface.ownerDocument.createElement("span");
    year.className = "page-index-year";
    year.textContent = String(entry.year);

    const leader = surface.ownerDocument.createElement("span");
    leader.className = "page-index-leader";
    leader.setAttribute("aria-hidden", "true");

    const page = surface.ownerDocument.createElement("span");
    page.className = "page-index-number";
    page.textContent = formatIndexPageNumber(entry.canonicalPageNumber);

    row.append(year, leader, page);
    rows.append(row);
  }
  surface.append(rows);
}

function cropObjectPosition(artwork: Artwork): string {
  if (!artwork.crop) return "50% 50%";
  const centerX = artwork.crop.x + artwork.crop.width / 2;
  const centerY = artwork.crop.y + artwork.crop.height / 2;
  return `${centerX * 100}% ${centerY * 100}%`;
}

function requestArtworkDetail(surface: HTMLElement, artworkId: string): void {
  const view = surface.ownerDocument.defaultView;
  if (!view) return;
  view.dispatchEvent(new view.CustomEvent(ARTWORK_DETAIL_REQUEST_EVENT, {
    detail: { artworkId },
  }));
}

function makeArtworkInteractive(
  surface: HTMLElement,
  placement: HTMLElement,
  artwork: Artwork,
): void {
  placement.tabIndex = 0;
  placement.setAttribute("role", "button");
  placement.setAttribute("aria-label", "Open artwork detail");
  placement.dataset.detailGesture = "double";

  let pointerStart: PointerStart | null = null;
  let tapState = createDetailTapState();

  placement.addEventListener("dblclick", (event) => {
    event.preventDefault();
    event.stopPropagation();
    tapState = createDetailTapState();
    requestArtworkDetail(surface, artwork.id);
  });

  placement.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    pointerStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
  });

  placement.addEventListener("pointerup", (event) => {
    if (event.pointerType === "mouse" || !pointerStart || pointerStart.pointerId !== event.pointerId) return;

    const distance = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
    pointerStart = null;
    if (distance > 8) {
      tapState = createDetailTapState();
      return;
    }

    const result = registerDetailTap(tapState, artwork.id, event.timeStamp);
    tapState = result.state;
    if (result.openArtworkId) {
      event.preventDefault();
      event.stopPropagation();
      requestArtworkDetail(surface, result.openArtworkId);
    }
  });

  placement.addEventListener("pointercancel", () => {
    pointerStart = null;
    tapState = createDetailTapState();
  });

  placement.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    requestArtworkDetail(surface, artwork.id);
  });
}

function renderLayout(
  surface: HTMLElement,
  page: BookPage,
  lookup: BookLookup,
): void {
  if (page.ref.type !== "layout") return;
  const layout = lookup.layoutByKey.get(`${page.ref.year}:${page.ref.layoutId}`);
  if (!layout) throw new Error(`Missing layout ${page.ref.year}:${page.ref.layoutId}`);

  for (const rect of resolveLayoutArtworkRects(layout)) {
    const artwork = lookup.artworkById.get(rect.artworkId);
    if (!artwork) throw new Error(`Missing artwork ${rect.artworkId}`);

    const localRect = rect.coordinateSpace === "spread"
      ? sliceSpreadRectForPage(
          rect,
          page.ref.segment === "spread-right" ? "right" : "left",
        )
      : rect;

    const placement = surface.ownerDocument.createElement("div");
    placement.className = "artwork-placement";
    placement.dataset.artworkId = artwork.id;
    placement.dataset.coordinateSpace = rect.coordinateSpace;
    placement.style.position = "absolute";
    placement.style.left = `${localRect.x * 100}%`;
    placement.style.top = `${localRect.y * 100}%`;
    placement.style.width = `${localRect.width * 100}%`;
    placement.style.height = `${localRect.height * 100}%`;
    placement.style.transform = rect.rotationDeg === 0 ? "" : `rotate(${rect.rotationDeg}deg)`;
    placement.style.transformOrigin = "50% 50%";
    makeArtworkInteractive(surface, placement, artwork);

    const image = surface.ownerDocument.createElement("img");
    image.className = "artwork-image";
    image.src = artwork.pageSrc;
    image.alt = "";
    image.draggable = false;
    image.style.display = "block";
    image.style.width = "100%";
    image.style.height = "100%";
    image.style.objectFit = rect.fit;
    image.style.objectPosition = cropObjectPosition(artwork);

    placement.append(image);
    surface.append(placement);
  }
}

function pageLabel(page: BookPage): string {
  switch (page.kind) {
    case "front-cover-outer": return "NENE front cover";
    case "front-cover-inner": return "inside front cover";
    case "title-recto": return "NENE title";
    case "title-verso-blank": return "title verso blank";
    case "index": return "Index";
    case "year-divider-blank": return "year divider blank";
    case "year-divider": return page.ref.type === "year-divider" ? `${page.ref.year} divider` : "year divider";
    case "layout": return page.ref.type === "layout" ? `${page.ref.year} ${page.ref.layoutId}` : "artwork layout";
    case "compiler-blank": return "compiler alignment blank";
    case "final-soft-blank": return "final soft blank";
    case "back-cover-inner": return "inside back cover";
    case "back-cover-outer": return "NENE back cover";
  }
}

function renderStructuralSurface(
  surface: HTMLElement,
  page: BookPage,
  book: CompiledBook,
  lookup: BookLookup,
): void {
  surface.replaceChildren();

  switch (page.kind) {
    case "front-cover-outer": {
      appendSpan(surface, "page-cover-title", "NENE");
      appendSpan(surface, "page-cover-years", `${book.yearRange.start}—${book.yearRange.end}`);
      // Explicitly non-final fixture sticker. Task 10 replaces this one asset.
      const sticker = appendSpan(surface, "page-cover-sticker-placeholder", "N");
      sticker.dataset.placeholder = "sticker";
      sticker.setAttribute("aria-hidden", "true");
      break;
    }
    case "title-recto":
      appendSpan(surface, "page-title-mark", "NENE");
      appendSpan(surface, "page-title-year", String(book.yearRange.start));
      break;
    case "index":
      renderIndex(surface, book);
      break;
    case "year-divider":
      if (page.ref.type === "year-divider") {
        const dividerYear = page.ref.year;
        const node = appendSpan(surface, "page-year-number", String(dividerYear));
        const slotIndex = book.indexEntries.findIndex((entry) => entry.year === dividerYear);
        node.style.top = `${tabSlotCenterY(Math.max(0, slotIndex))}px`;
      }
      break;
    case "layout":
      renderLayout(surface, page, lookup);
      break;
    case "back-cover-outer":
      appendSpan(surface, "page-cover-mark", "NENE");
      break;
    default:
      break;
  }
}

export function buildCanonicalPageDescriptors(
  book: CompiledBook,
  input: CompileCanonicalBookInput,
): readonly EnginePageDescriptor[] {
  const lookup = buildLookup(input);

  return book.pages.map((page) => ({
    id: page.id,
    label: pageLabel(page),
    density: page.density,
    surface: page.surface,
    role: page.kind,
    canonicalKind: page.kind,
    canonicalPageNumber: page.canonicalPageNumber,
    layoutSegment: page.ref.type === "layout" ? page.ref.segment : undefined,
    renderSurface: (surface: HTMLElement) => renderStructuralSurface(surface, page, book, lookup),
  }));
}
