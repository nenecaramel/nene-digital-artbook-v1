import type { BookPage, CompiledBook } from "./bookModel";

export const TAB_SLOT_FIRST_CENTER_Y = 150;
export const TAB_SLOT_STEP = 38;
export const YEAR_TAB_FIRST_SLOT_INDEX = 0;
export const INDEX_TAB_SLOT_INDEX = -1;
export const TAB_FIXED_PROTRUSION = 61;
export const TAB_VISUAL_WIDTH_BASE = 81;

const TAB_VISUAL_WIDTH_OFFSETS = [0, 1, -1, 2, -2] as const;

export type TabTone = "purple" | "white" | "blue" | "green";

const INDEX_TAB_TONE: TabTone = "purple";
const FINAL_TAB_TONE: TabTone = "blue";
/** Tones chosen by hand. Any other year picks one that differs from its neighbors. */
const CHOSEN_YEAR_TONES: Readonly<Record<number, TabTone>> = {
  2020: "white",
  2021: "green",
  2023: "blue",
  2024: "green",
  2025: "white",
  2026: "purple",
};
const TONE_PREFERENCE: readonly TabTone[] = ["green", "purple", "blue", "white"];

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
  tone: TabTone;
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

export function yearTabTones(years: readonly number[]): readonly TabTone[] {
  const tones: TabTone[] = [];
  years.forEach((year, index) => {
    const previous = tones[index - 1] ?? INDEX_TAB_TONE;
    const next = index + 1 < years.length ? CHOSEN_YEAR_TONES[years[index + 1]] : FINAL_TAB_TONE;
    tones.push(
      CHOSEN_YEAR_TONES[year] ??
        TONE_PREFERENCE.find((tone) => tone !== previous && tone !== next)!,
    );
  });
  return tones;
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
  input: Pick<PhysicalTab, "id" | "kind" | "label" | "year" | "slotIndex" | "tone"> & {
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
      tone: INDEX_TAB_TONE,
    }),
  ];

  const yearTones = yearTabTones(book.indexEntries.map((entry) => entry.year));
  book.indexEntries.forEach((entry, index) => {
    tabs.push(
      leafTab(pages, {
        id: `tab:year:${entry.year}`,
        kind: "year",
        label: String(entry.year),
        year: entry.year,
        rectoCanonicalPageNumber: entry.canonicalPageNumber,
        slotIndex: YEAR_TAB_FIRST_SLOT_INDEX + index,
        tone: yearTones[index],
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
      tone: FINAL_TAB_TONE,
    }),
  );

  return tabs;
}
