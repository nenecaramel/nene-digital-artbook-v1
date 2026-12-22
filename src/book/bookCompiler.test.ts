import test from "node:test";
import assert from "node:assert/strict";
import { compileCanonicalBook } from "./bookCompiler";
import type { Artwork, BookLayoutEntry, YearSection } from "./bookModel";

function artwork(id: string, year: number): Artwork {
  return {
    id,
    pageSrc: `/art/${id}-page.webp`,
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

test("Task 2 compiler produces the hand-calculated canonical book with a dedicated final soft leaf", () => {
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
      "year-divider",
      "layout",
      "final-soft-recto",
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
      { number: 11, side: "right", kind: "year-divider" },
      { number: 12, side: "left", kind: "layout" },
      { number: 13, side: "right", kind: "final-soft-recto" },
      { number: 14, side: "left", kind: "final-soft-blank" },
    ],
  );

  const compilerBlanks = canonical.filter((page) => page.kind === "compiler-blank");
  assert.deepEqual(
    compilerBlanks.map((page) => page.ref),
    [{ type: "compiler-blank", reason: "spread-align" }],
  );

  assert.deepEqual(book.indexEntries, [
    { year: 2020, canonicalPageNumber: 5, anchorId: book.yearToAnchorId["2020"] },
    { year: 2021, canonicalPageNumber: 11, anchorId: book.yearToAnchorId["2021"] },
  ]);
  assert.deepEqual(book.yearRange, { start: 2020, end: 2021 });

  assert.equal(book.pageIndexById["front-cover-outer"], 0);
  assert.equal(book.pageIndexById["front-cover-inner"], 1);
  assert.equal(book.pageIndexById["title-recto"], 2);
  assert.equal(book.pageIndexById["back-cover-inner"], 16);
  assert.equal(book.pageIndexById["back-cover-outer"], 17);

  assert.deepEqual(
    book.anchors.map((anchor) => ({
      kind: anchor.kind,
      enginePageIndex: anchor.enginePageIndex,
      year: anchor.year,
      artworkIds: anchor.artworkIds,
      bookProgress: anchor.bookProgress,
    })),
    [
      { kind: "title", enginePageIndex: 1, year: null, artworkIds: [], bookProgress: 0 / 7 },
      { kind: "index", enginePageIndex: 3, year: null, artworkIds: [], bookProgress: 1 / 7 },
      { kind: "year-divider", enginePageIndex: 5, year: 2020, artworkIds: [], bookProgress: 2 / 7 },
      { kind: "content", enginePageIndex: 7, year: 2020, artworkIds: ["a"], bookProgress: 3 / 7 },
      { kind: "content", enginePageIndex: 9, year: 2020, artworkIds: ["b"], bookProgress: 4 / 7 },
      { kind: "year-divider", enginePageIndex: 11, year: 2021, artworkIds: ["c"], bookProgress: 5 / 7 },
      { kind: "content", enginePageIndex: 13, year: 2021, artworkIds: ["d", "e"], bookProgress: 6 / 7 },
      { kind: "tail", enginePageIndex: 15, year: null, artworkIds: [], bookProgress: 7 / 7 },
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

test("a year faces the last artwork when it ends on the left, and brings its own blank otherwise", () => {
  const bookWith = (count: number) => {
    const ids = Array.from({ length: count }, (_, index) => `p${index}`);
    return compileCanonicalBook({
      artworks: [...ids.map((id) => artwork(id, 2020)), artwork("next", 2021)],
      years: [
        { year: 2020, layouts: ids.map((id) => ({ id: `${id}-layout`, layout: "full", items: [{ artworkId: id }] })) },
        { year: 2021, layouts: [{ id: "next-layout", layout: "full", items: [{ artworkId: "next" }] }] },
      ],
    });
  };
  for (const [count, facing] of [[3, "layout"], [4, "year-divider-blank"]] as const) {
    const book = bookWith(count);
    const spread = book.anchorById[book.yearToAnchorId["2021"]];
    const left = book.pages[book.pageIndexById[spread.leftPageId!]];
    assert.equal(left.kind, facing);
    assert.equal(book.artworkToAnchorId[`p${count - 1}`] === spread.id, count === 3);
  }
});

test("tail alignment reserves an odd/right END recto when content ends on an odd/right face", () => {
  const localArtworks = [artwork("x", 2020), artwork("y", 2020)];
  const localYears: YearSection[] = [
    {
      year: 2020,
      layouts: [
        { id: "x", layout: "single", items: [{ artworkId: "x" }] },
        { id: "y", layout: "full", items: [{ artworkId: "y" }] },
      ],
    },
  ];

  const book = compileCanonicalBook({ artworks: localArtworks, years: localYears });
  const compilerBlanks = book.pages.filter((page) => page.kind === "compiler-blank");
  assert.deepEqual(
    compilerBlanks.map((page) => page.ref),
    [{ type: "compiler-blank", reason: "tail-align" }],
  );

  const finalRecto = book.pages.find((page) => page.kind === "final-soft-recto");
  assert.equal(finalRecto?.canonicalPageNumber, 9);
  assert.equal(finalRecto?.side, "right");

  const finalBlank = book.pages.find((page) => page.kind === "final-soft-blank");
  assert.equal(finalBlank?.canonicalPageNumber, 10);
  assert.equal(finalBlank?.side, "left");

  const endAnchor = book.anchors.find((anchor) => anchor.kind === "end");
  assert.equal(endAnchor?.rightPageId, "final-soft-recto");

  const contentAnchor = book.anchors.find(
    (anchor) => anchor.kind === "content" && anchor.artworkIds.includes("x"),
  );
  assert.deepEqual(contentAnchor?.layoutIds, ["x", "y"]);
  assert.deepEqual(contentAnchor?.artworkIds, ["x", "y"]);
  assert.equal(book.artworkToAnchorId.x, book.artworkToAnchorId.y);
});

test("year sections must be unique and strictly increasing", () => {
  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("a", 2021), artwork("b", 2020)],
        years: [
          { year: 2021, layouts: [{ id: "a", layout: "single", items: [{ artworkId: "a" }] }] },
          { year: 2020, layouts: [{ id: "b", layout: "single", items: [{ artworkId: "b" }] }] },
        ],
      }),
    /strictly increasing/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("a", 2020), artwork("b", 2020)],
        years: [
          { year: 2020, layouts: [{ id: "a", layout: "single", items: [{ artworkId: "a" }] }] },
          { year: 2020, layouts: [{ id: "b", layout: "single", items: [{ artworkId: "b" }] }] },
        ],
      }),
    /strictly increasing/i,
  );
});

test("layouts reject missing, hidden, cross-year, and repeated artwork references", () => {
  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [],
        years: [{ year: 2020, layouts: [{ id: "missing", layout: "single", items: [{ artworkId: "missing" }] }] }],
      }),
    /missing artwork/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [{ ...artwork("hidden", 2020), hidden: true }],
        years: [{ year: 2020, layouts: [{ id: "hidden", layout: "single", items: [{ artworkId: "hidden" }] }] }],
      }),
    /hidden artwork/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("wrong-year", 2019)],
        years: [{ year: 2020, layouts: [{ id: "wrong-year", layout: "single", items: [{ artworkId: "wrong-year" }] }] }],
      }),
    /cross-year/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("repeat", 2020)],
        years: [
          {
            year: 2020,
            layouts: [
              { id: "one", layout: "single", items: [{ artworkId: "repeat" }] },
              { id: "two", layout: "full", items: [{ artworkId: "repeat" }] },
            ],
          },
        ],
      }),
    /repeated artwork/i,
  );
});

test("layout artwork counts follow the seven frozen layout contracts", () => {
  const cases: Array<{ layout: BookLayoutEntry["layout"]; count: number }> = [
    { layout: "single", count: 0 },
    { layout: "full", count: 2 },
    { layout: "spread-full", count: 0 },
    { layout: "spread-margin", count: 2 },
    { layout: "feature-pair", count: 1 },
    { layout: "collage", count: 1 },
    { layout: "collage", count: 6 },
    { layout: "blank", count: 2 },
  ];

  for (const { layout, count } of cases) {
    const localArtworks = Array.from({ length: count }, (_, index) => artwork(`a${index}`, 2020));
    const items = localArtworks.map((item) => ({ artworkId: item.id }));
    assert.throws(
      () =>
        compileCanonicalBook({
          artworks: localArtworks,
          years: [{ year: 2020, layouts: [{ id: `bad-${layout}`, layout, items }] }],
        }),
      /artwork count/i,
      `${layout} with ${count} artwork(s) should be rejected`,
    );
  }
});

test("feature-pair, collage, and non-empty blank require explicit normalized placements", () => {
  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("a", 2020), artwork("b", 2020)],
        years: [
          {
            year: 2020,
            layouts: [
              {
                id: "feature",
                layout: "feature-pair",
                items: [{ artworkId: "a" }, { artworkId: "b" }],
              },
            ],
          },
        ],
      }),
    /placement/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("a", 2020), artwork("b", 2020)],
        years: [
          {
            year: 2020,
            layouts: [
              {
                id: "collage",
                layout: "collage",
                items: [
                  { artworkId: "a", placement: { x: 0, y: 0, width: 0.5, height: 0.5, fit: "contain" } },
                  { artworkId: "b" },
                ],
              },
            ],
          },
        ],
      }),
    /placement/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("tiny", 2020)],
        years: [{ year: 2020, layouts: [{ id: "blank", layout: "blank", items: [{ artworkId: "tiny" }] }] }],
      }),
    /placement/i,
  );
});

test("placements reject out-of-bounds geometry, oversized blank art, and rotations beyond the frozen range", () => {
  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("a", 2020), artwork("b", 2020)],
        years: [
          {
            year: 2020,
            layouts: [
              {
                id: "feature",
                layout: "feature-pair",
                items: [
                  { artworkId: "a", placement: { x: 0.8, y: 0, width: 0.4, height: 0.5, fit: "contain" } },
                  { artworkId: "b", placement: { x: 0, y: 0.5, width: 0.3, height: 0.3, fit: "contain" } },
                ],
              },
            ],
          },
        ],
      }),
    /placement bounds/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("tiny", 2020)],
        years: [
          {
            year: 2020,
            layouts: [
              {
                id: "blank",
                layout: "blank",
                items: [
                  { artworkId: "tiny", placement: { x: 0.1, y: 0.1, width: 0.29, height: 0.2, fit: "contain" } },
                ],
              },
            ],
          },
        ],
      }),
    /blank placement/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [artwork("a", 2020), artwork("b", 2020)],
        years: [
          {
            year: 2020,
            layouts: [
              {
                id: "collage",
                layout: "collage",
                items: [
                  { artworkId: "a", placement: { x: 0, y: 0, width: 0.5, height: 0.5, rotationDeg: 2.1, fit: "contain" } },
                  { artworkId: "b", placement: { x: 0.5, y: 0.5, width: 0.5, height: 0.5, fit: "contain" } },
                ],
              },
            ],
          },
        ],
      }),
    /rotation/i,
  );
});

test("artwork crop and date precision reject invalid normalized or calendar values", () => {
  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [
          {
            ...artwork("bad-crop", 2020),
            crop: { x: 0.8, y: 0, width: 0.3, height: 1 },
          },
        ],
        years: [{ year: 2020, layouts: [{ id: "bad-crop", layout: "single", items: [{ artworkId: "bad-crop" }] }] }],
      }),
    /crop/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [{ ...artwork("bad-month", 2020), date: { year: 2020, month: 13 } }],
        years: [{ year: 2020, layouts: [{ id: "bad-month", layout: "single", items: [{ artworkId: "bad-month" }] }] }],
      }),
    /date/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [{ ...artwork("day-without-month", 2020), date: { year: 2020, day: 3 } }],
        years: [
          { year: 2020, layouts: [{ id: "day-without-month", layout: "single", items: [{ artworkId: "day-without-month" }] }] },
        ],
      }),
    /date/i,
  );

  assert.throws(
    () =>
      compileCanonicalBook({
        artworks: [{ ...artwork("bad-day", 2021), date: { year: 2021, month: 2, day: 29 } }],
        years: [{ year: 2021, layouts: [{ id: "bad-day", layout: "single", items: [{ artworkId: "bad-day" }] }] }],
      }),
    /date/i,
  );
});
