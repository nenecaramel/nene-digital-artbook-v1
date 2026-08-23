import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COVER_SLOT_CENTER_OFFSET,
  DESIGN_SPREAD_WIDTH,
  HARD_COVER_HEIGHT,
  HARD_COVER_WIDTH,
  SHADOW_SAFE_ZONE,
  TASK1_BOOK_BOUNDS,
} from "../book/bookGeometry";
import { compileCanonicalBook } from "../book/bookCompiler";
import type { Artwork, YearSection } from "../book/bookModel";

const css = readFileSync(new URL("../uiCompletion.css", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../book/bookPageRenderer.ts", import.meta.url), "utf8");

function artwork(id: string, year: number): Artwork {
  return {
    id,
    pageSrc: `/art/${id}-page.webp`,
    detailSrc: `/art/${id}-detail.webp`,
    width: 1200,
    height: 1600,
    date: { year },
    hidden: false,
  };
}

test("fix 2: kraft hard covers gain 20px only at the outer fore-edge", () => {
  assert.equal(HARD_COVER_WIDTH, 748);
  assert.equal(HARD_COVER_HEIGHT, 976);
  assert.equal(COVER_SLOT_CENTER_OFFSET, 364, "existing book motion geometry must not move");
  assert.equal(TASK1_BOOK_BOUNDS.width, DESIGN_SPREAD_WIDTH + 56 + SHADOW_SAFE_ZONE * 2);

  assert.match(css, /\.book-page--front-cover-outer \.page-surface[\s\S]*?right:\s*-28px/);
  assert.match(css, /\.book-page--front-cover-inner \.page-surface[\s\S]*?left:\s*-28px/);
  assert.match(css, /\.book-page--back-cover-inner \.page-surface[\s\S]*?right:\s*-28px/);
  assert.match(css, /\.book-page--back-cover-outer \.page-surface[\s\S]*?left:\s*-28px/);
});

test("fix 4: every year number is fixed at the exact center of the right page", () => {
  assert.doesNotMatch(renderer, /tabSlotCenterY/);
  assert.doesNotMatch(renderer, /page-year-number[\s\S]*?\.style\.top/);
  assert.match(
    css,
    /\.page-year-number\s*\{[^}]*top:\s*50%[^}]*left:\s*50%[^}]*right:\s*auto[^}]*transform:\s*translate\(-50%,\s*-50%\)/s,
  );
});

test("fix 8: the open spread owns a barely visible one-pixel center gutter seam", () => {
  assert.match(
    css,
    /\.book-frame--open-spread \.book-live::after\s*\{[^}]*left:\s*720px[^}]*width:\s*1px[^}]*background:\s*rgba\(40,\s*36,\s*31,\s*\.0[3-8]\)/s,
  );
});

test("fix 9: END is a dedicated final soft leaf with both canonical faces blank", () => {
  const years: YearSection[] = [
    {
      year: 2020,
      layouts: [
        { id: "a", layout: "single", items: [{ artworkId: "a" }] },
        { id: "b", layout: "full", items: [{ artworkId: "b" }] },
      ],
    },
  ];
  const book = compileCanonicalBook({
    artworks: [artwork("a", 2020), artwork("b", 2020)],
    years,
  });
  const canonical = book.pages.filter((page) => page.canonicalPageNumber !== null);
  const endFaces = canonical.slice(-2);

  assert.deepEqual(
    endFaces.map((page) => ({
      kind: page.kind,
      density: page.density,
      surface: page.surface,
      side: page.side,
      refType: page.ref.type,
    })),
    [
      { kind: "final-soft-recto", density: "soft", surface: "paper", side: "right", refType: "structural" },
      { kind: "final-soft-blank", density: "soft", surface: "paper", side: "left", refType: "structural" },
    ],
  );
  assert.equal(endFaces[1].canonicalPageNumber, endFaces[0].canonicalPageNumber! + 1);
});

test("fix 10: exposing the inside back cover cannot leave the right white paper stack visible", () => {
  assert.match(
    css,
    /\.book-frame--open-spread:has\(\.book-page--back-cover-inner\[style\*="display: block"\]\) \.paper-stack--right\s*\{[^}]*opacity:\s*0/s,
  );
});
