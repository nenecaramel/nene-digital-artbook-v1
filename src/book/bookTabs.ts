import type { BookPage, CompiledBook } from "./bookModel";

export const TAB_SLOT_FIRST_CENTER_Y = 150;
export const TAB_SLOT_STEP = 38;
export const YEAR_TAB_FIRST_SLOT_INDEX = 0;
export const INDEX_TAB_SLOT_INDEX = -1;
export const TAB_FIXED_PROTRUSION = 33;
export const TAB_VISUAL_WIDTH_BASE = 81;

const TAB_VISUAL_WIDTH_OFFSETS = [0, 1, -1, 2, -2] as const;

export type PhysicalTab = {
  id: string;
  kind: "index" | "year" | "final";
  label: string;
  year: number | null;
  rectoPageId: string;
  versoPageId: string;
  rectoCanonicalPageNumber: number;
  versoCanonicalPageNumber: number;
  slotIndex: number;
};

export function tabSlotCenterY(slotIndex: number): number {
  return TAB_SLOT_FIRST_CENTER_Y + slotIndex * TAB_SLOT_STEP;
}

export function tabVisualWidth(slotIndex: number): number {
  const variantIndex =
    ((slotIndex % TAB_VISUAL_WIDTH_OFFSETS.length) + TAB_VISUAL_WIDTH_OFFSETS.length) %
    TAB_VISUAL_WIDTH_OFFSETS.length;
  return TAB_VISUAL_WIDTH_BASE + TAB_VISUAL_WIDTH_OFFSETS[variantIndex];
}

function canonicalPageMap(book: CompiledBook): Map<number, BookPage> {
  const pages = new Map<number, BookPage>();
  for (const page of book.pages) {
    if (page.canonicalPageNumber !== null) {
      pages.set(page.canonicalPageNumber, page);
    }
  }
  return pages;
}

function leafTab(
  pages: Map<number, BookPage>,
  input: Pick<PhysicalTab, "id" | "kind" | "label" | "year" | "slotIndex"> & {
    rectoCanonicalPageNumber: number;
  },
): PhysicalTab {
  const recto = pages.get(input.rectoCanonicalPageNumber);
  const verso = pages.get(input.rectoCanonicalPageNumber + 1);

  if (!recto || !verso) {
    throw new Error(`Tab ${input.id} cannot resolve its physical leaf`);
  }
  if (recto.side !== "right" || recto.canonicalPageNumber! % 2 !== 1) {
    throw new Error(`Tab ${input.id} recto must be an odd/right canonical page`);
  }
  if (verso.side !== "left" || verso.canonicalPageNumber! % 2 !== 0) {
    throw new Error(`Tab ${input.id} verso must be the following even/left canonical page`);
  }

  return {
    ...input,
    rectoPageId: recto.id,
    versoPageId: verso.id,
    versoCanonicalPageNumber: verso.canonicalPageNumber!,
  };
}

export function derivePhysicalTabs(book: CompiledBook): readonly PhysicalTab[] {
  const pages = canonicalPageMap(book);
  const tabs: PhysicalTab[] = [
    leafTab(pages, {
      id: "tab:index",
      kind: "index",
      label: "INDEX",
      year: null,
      rectoCanonicalPageNumber: 3,
      slotIndex: INDEX_TAB_SLOT_INDEX,
    }),
  ];

  book.indexEntries.forEach((entry, index) => {
    tabs.push(
      leafTab(pages, {
        id: `tab:year:${entry.year}`,
        kind: "year",
        label: String(entry.year),
        year: entry.year,
        rectoCanonicalPageNumber: entry.canonicalPageNumber,
        slotIndex: YEAR_TAB_FIRST_SLOT_INDEX + index,
      }),
    );
  });

  const finalVerso = book.pages.find((page) => page.id === "final-soft-blank");
  if (!finalVerso?.canonicalPageNumber) {
    throw new Error("Final leaf tab requires final-soft-blank canonical page");
  }

  tabs.push(
    leafTab(pages, {
      id: "tab:final",
      kind: "final",
      label: "END",
      year: null,
      rectoCanonicalPageNumber: finalVerso.canonicalPageNumber - 1,
      slotIndex: YEAR_TAB_FIRST_SLOT_INDEX + book.indexEntries.length,
    }),
  );

  return tabs;
}
