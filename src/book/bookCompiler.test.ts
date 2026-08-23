import test from "node:test";
import assert from "node:assert/strict";
import { compileCanonicalBook } from "./bookCompiler";
import type { Artwork, YearSection } from "./bookModel";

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

const artworks: readonly Artwork[] = [
  artwork("a", 2020),
  artwork("b", 2020),
  artwork("c", 2020),
  artwork("d", 2021),
  artwork("e", 2021),
];

const years: readonly YearSection[] = [
  {
    year: 2020,
    layouts: [
      {
        id: "single-a",
        layout: "single",
        items: [{ artworkId: "a" }],
      },
      {
        id: "spread-b",
        layout: "spread-full",
        items: [{ artworkId: "b" }],
      },
      {
        id: "single-c",
        layout: "single",
        items: [{ artworkId: "c" }],
      },
    ],
  },
  {
    year: 2021,
    layouts: [
      {
        id: "feature-de",
        layout: "feature-pair",
        items: [
          {
            artworkId: "d",
            placement: {
              x: 0.08,
              y: 0.1,
              width: 0.58,
              height: 0.72,
              fit: "contain",
            },
          },
          {
            artworkId: "e",
            placement: {
              x: 0.7,
              y: 0.54,
              width: 0.22,
              height: 0.24,
              fit: "contain",
            },
          },
        ],
      },
    ],
  },
];

test("Task 2 compiler produces the hand-calculated canonical book and all three alignment blanks", () => {
  const book = compileCanonicalBook({ artworks, years });

  assert.deepEqual(
    book.pages.map((page) => page.kind),
    [
      "front-cover-outer",
      "front-cover-inner",
      "title-recto",
      "title-verso-blank",
      "index",
      "year-divider-blank",
      "year-divider",
      "layout",
      "compiler-blank",
      "layout",
      "layout",
      "layout",
      "compiler-blank",
      "year-divider-blank",
      "year-divider",
      "layout",
      "compiler-blank",
      "final-soft-blank",
      "back-cover-inner",
      "back-cover-outer",
    ],
  );

  const canonical = book.pages
    .filter((page) => page.canonicalPageNumber !== null)
    .map((page) => ({
      number: page.canonicalPageNumber,
      side: page.side,
      kind: page.kind,
      ref: page.ref,
    }));

  assert.deepEqual(
    canonical.map(({ number, side, kind }) => ({ number, side, kind })),
    [
      { number: 1, side: "right", kind: "title-recto" },
      { number: 2, side: "left", kind: "title-verso-blank" },
      { number: 3, side: "right", kind: "index" },
      { number: 4, side: "left", kind: "year-divider-blank" },
      { number: 5, side: "right", kind: "year-divider" },
      { number: 6, side: "left", kind: "layout" },
      { number: 7, side: "right", kind: "compiler-blank" },
      { number: 8, side: "left", kind: "layout" },
      { number: 9, side: "right", kind: "layout" },
      { number: 10, side: "left", kind: "layout" },
      { number: 11, side: "right", kind: "compiler-blank" },
      { number: 12, side: "left", kind: "year-divider-blank" },
      { number: 13, side: "right", kind: "year-divider" },
      { number: 14, side: "left", kind: "layout" },
      { number: 15, side: "right", kind: "compiler-blank" },
      { number: 16, side: "left", kind: "final-soft-blank" },
    ],
  );

  const compilerBlanks = canonical.filter((page) => page.kind === "compiler-blank");
  assert.deepEqual(
    compilerBlanks.map((page) => page.ref),
    [
      { type: "compiler-blank", reason: "spread-align" },
      { type: "compiler-blank", reason: "year-align" },
      { type: "compiler-blank", reason: "tail-align" },
    ],
  );

  assert.deepEqual(book.indexEntries, [
    { year: 2020, canonicalPageNumber: 5, anchorId: book.yearToAnchorId["2020"] },
    { year: 2021, canonicalPageNumber: 13, anchorId: book.yearToAnchorId["2021"] },
  ]);
  assert.deepEqual(book.yearRange, { start: 2020, end: 2021 });

  assert.equal(book.pageIndexById["front-cover-outer"], 0);
  assert.equal(book.pageIndexById["front-cover-inner"], 1);
  assert.equal(book.pageIndexById["title-recto"], 2);
  assert.equal(book.pageIndexById["back-cover-inner"], 18);
  assert.equal(book.pageIndexById["back-cover-outer"], 19);

  assert.deepEqual(
    book.anchors.map((anchor) => ({
      kind: anchor.kind,
      enginePageIndex: anchor.enginePageIndex,
      year: anchor.year,
      artworkIds: anchor.artworkIds,
      bookProgress: anchor.bookProgress,
    })),
    [
      { kind: "title", enginePageIndex: 1, year: null, artworkIds: [], bookProgress: 0 },
      { kind: "index", enginePageIndex: 3, year: null, artworkIds: [], bookProgress: 0.125 },
      { kind: "year-divider", enginePageIndex: 5, year: 2020, artworkIds: [], bookProgress: 0.25 },
      { kind: "content", enginePageIndex: 7, year: 2020, artworkIds: ["a"], bookProgress: 0.375 },
      { kind: "content", enginePageIndex: 9, year: 2020, artworkIds: ["b"], bookProgress: 0.5 },
      { kind: "content", enginePageIndex: 11, year: 2020, artworkIds: ["c"], bookProgress: 0.625 },
      { kind: "year-divider", enginePageIndex: 13, year: 2021, artworkIds: [], bookProgress: 0.75 },
      { kind: "content", enginePageIndex: 15, year: 2021, artworkIds: ["d", "e"], bookProgress: 0.875 },
      { kind: "tail", enginePageIndex: 17, year: null, artworkIds: [], bookProgress: 1 },
    ],
  );

  for (const id of ["a", "b", "c", "d", "e"] as const) {
    const anchorId = book.artworkToAnchorId[id];
    assert.ok(anchorId);
    assert.ok(book.anchorById[anchorId].artworkIds.includes(id));
  }

  for (const year of [2020, 2021] as const) {
    const anchorId = book.yearToAnchorId[String(year)];
    assert.ok(anchorId);
    assert.equal(book.anchorById[anchorId].kind, "year-divider");
    assert.equal(book.anchorById[anchorId].year, year);
  }
});
