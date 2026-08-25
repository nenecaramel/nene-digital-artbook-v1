import test from "node:test";
import assert from "node:assert/strict";
import { BOOK_ASSEMBLY_FIXTURE } from "../book/bookAssemblyFixture";
import { compileCanonicalBook } from "../book/bookCompiler";
import {
  ARTBOOK_CONTENT_MANIFEST,
  materializeArtbookContent,
} from "./artbookContent";

function canonicalSnapshot(input: typeof BOOK_ASSEMBLY_FIXTURE) {
  const book = compileCanonicalBook(input);
  return {
    pages: book.pages.map(({ id, kind, side }) => ({ id, kind, side })),
    anchors: book.anchors.map(
      ({ id, kind, leftPageId, rightPageId, enginePageIndex, year, layoutIds, artworkIds }) => ({
        id,
        kind,
        leftPageId,
        rightPageId,
        enginePageIndex,
        year,
        layoutIds,
        artworkIds,
      }),
    ),
    indexEntries: book.indexEntries,
    yearRange: book.yearRange,
    yearToAnchorId: book.yearToAnchorId,
    realArtworkPlacements: input.years
      .flatMap((section) =>
        section.layouts
          .filter((layout) =>
            layout.items.some((item) =>
              [
                "2023-08-13-i-am-me",
                "2024-05-21-me",
                "2023-08-12-new-tomie",
                "2023-06-24-daughter",
                "2025-07-09-giselle",
              ].includes(item.artworkId),
            ),
          )
          .map((layout) => ({
            year: section.year,
            id: layout.id,
            layout: layout.layout,
            items: layout.items,
          })),
      ),
  };
}

test("manifest migration preserves the current canonical book semantics", () => {
  const expected = {
    pages: [
      { id: "front-cover-outer", kind: "front-cover-outer", side: null },
      { id: "front-cover-inner", kind: "front-cover-inner", side: null },
      { id: "title-recto", kind: "title-recto", side: "right" },
      { id: "title-verso-blank", kind: "title-verso-blank", side: "left" },
      { id: "index", kind: "index", side: "right" },
      { id: "year:2020:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2020", kind: "year-divider", side: "right" },
      { id: "year:2023:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2023", kind: "year-divider", side: "right" },
      { id: "layout:2023:2023-08-13-i-am-me-spread:left", kind: "layout", side: "left" },
      { id: "layout:2023:2023-08-13-i-am-me-spread:right", kind: "layout", side: "right" },
      { id: "layout:2023:2024-05-21-me-full", kind: "layout", side: "left" },
      { id: "layout:2023:2023-08-12-new-tomie-full", kind: "layout", side: "right" },
      { id: "layout:2023:2023-06-24-daughter-spread:left", kind: "layout", side: "left" },
      { id: "layout:2023:2023-06-24-daughter-spread:right", kind: "layout", side: "right" },
      { id: "year:2024:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2024", kind: "year-divider", side: "right" },
      { id: "year:2025:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2025", kind: "year-divider", side: "right" },
      { id: "layout:2025:2025-07-09-giselle-layout", kind: "layout", side: "left" },
      { id: "compiler-blank:year-align:19", kind: "compiler-blank", side: "right" },
      { id: "year:2026:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2026", kind: "year-divider", side: "right" },
      { id: "compiler-blank:tail-align:22", kind: "compiler-blank", side: "left" },
      { id: "final-soft-recto", kind: "final-soft-recto", side: "right" },
      { id: "final-soft-blank", kind: "final-soft-blank", side: "left" },
      { id: "back-cover-inner", kind: "back-cover-inner", side: null },
      { id: "back-cover-outer", kind: "back-cover-outer", side: null },
    ],
    anchors: [
      {
        id: "anchor:title",
        kind: "title",
        leftPageId: "front-cover-inner",
        rightPageId: "title-recto",
        enginePageIndex: 1,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:index",
        kind: "index",
        leftPageId: "title-verso-blank",
        rightPageId: "index",
        enginePageIndex: 3,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:year:2020",
        kind: "year-divider",
        leftPageId: "year:2020:blank",
        rightPageId: "year:2020",
        enginePageIndex: 5,
        year: 2020,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:year:2023",
        kind: "year-divider",
        leftPageId: "year:2023:blank",
        rightPageId: "year:2023",
        enginePageIndex: 7,
        year: 2023,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:9",
        kind: "content",
        leftPageId: "layout:2023:2023-08-13-i-am-me-spread:left",
        rightPageId: "layout:2023:2023-08-13-i-am-me-spread:right",
        enginePageIndex: 9,
        year: 2023,
        layoutIds: ["2023-08-13-i-am-me-spread"],
        artworkIds: ["2023-08-13-i-am-me"],
      },
      {
        id: "anchor:content:11",
        kind: "content",
        leftPageId: "layout:2023:2024-05-21-me-full",
        rightPageId: "layout:2023:2023-08-12-new-tomie-full",
        enginePageIndex: 11,
        year: 2023,
        layoutIds: ["2024-05-21-me-full", "2023-08-12-new-tomie-full"],
        artworkIds: ["2024-05-21-me", "2023-08-12-new-tomie"],
      },
      {
        id: "anchor:content:13",
        kind: "content",
        leftPageId: "layout:2023:2023-06-24-daughter-spread:left",
        rightPageId: "layout:2023:2023-06-24-daughter-spread:right",
        enginePageIndex: 13,
        year: 2023,
        layoutIds: ["2023-06-24-daughter-spread"],
        artworkIds: ["2023-06-24-daughter"],
      },
      {
        id: "anchor:year:2024",
        kind: "year-divider",
        leftPageId: "year:2024:blank",
        rightPageId: "year:2024",
        enginePageIndex: 15,
        year: 2024,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:year:2025",
        kind: "year-divider",
        leftPageId: "year:2025:blank",
        rightPageId: "year:2025",
        enginePageIndex: 17,
        year: 2025,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:19",
        kind: "content",
        leftPageId: "layout:2025:2025-07-09-giselle-layout",
        rightPageId: "compiler-blank:year-align:19",
        enginePageIndex: 19,
        year: 2025,
        layoutIds: ["2025-07-09-giselle-layout"],
        artworkIds: ["2025-07-09-giselle"],
      },
      {
        id: "anchor:year:2026",
        kind: "year-divider",
        leftPageId: "year:2026:blank",
        rightPageId: "year:2026",
        enginePageIndex: 21,
        year: 2026,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:end",
        kind: "end",
        leftPageId: "compiler-blank:tail-align:22",
        rightPageId: "final-soft-recto",
        enginePageIndex: 23,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:tail",
        kind: "tail",
        leftPageId: "final-soft-blank",
        rightPageId: "back-cover-inner",
        enginePageIndex: 25,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
    ],
    indexEntries: [
      { year: 2020, canonicalPageNumber: 5, anchorId: "anchor:year:2020" },
      { year: 2023, canonicalPageNumber: 7, anchorId: "anchor:year:2023" },
      { year: 2024, canonicalPageNumber: 15, anchorId: "anchor:year:2024" },
      { year: 2025, canonicalPageNumber: 17, anchorId: "anchor:year:2025" },
      { year: 2026, canonicalPageNumber: 21, anchorId: "anchor:year:2026" },
    ],
    yearRange: { start: 2020, end: 2026 },
    yearToAnchorId: {
      "2020": "anchor:year:2020",
      "2023": "anchor:year:2023",
      "2024": "anchor:year:2024",
      "2025": "anchor:year:2025",
      "2026": "anchor:year:2026",
    },
    realArtworkPlacements: [
      {
        year: 2023,
        id: "2023-08-13-i-am-me-spread",
        layout: "spread-full",
        items: [{ artworkId: "2023-08-13-i-am-me" }],
      },
      {
        year: 2023,
        id: "2024-05-21-me-full",
        layout: "full",
        items: [{ artworkId: "2024-05-21-me" }],
      },
      {
        year: 2023,
        id: "2023-08-12-new-tomie-full",
        layout: "full",
        items: [{ artworkId: "2023-08-12-new-tomie" }],
      },
      {
        year: 2023,
        id: "2023-06-24-daughter-spread",
        layout: "spread-full",
        items: [{ artworkId: "2023-06-24-daughter" }],
      },
      {
        year: 2025,
        id: "2025-07-09-giselle-layout",
        layout: "full",
        items: [{ artworkId: "2025-07-09-giselle" }],
      },
    ],
  };

  assert.deepEqual(canonicalSnapshot(materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST)), expected);
  assert.deepEqual(canonicalSnapshot(BOOK_ASSEMBLY_FIXTURE), expected);
});

test("year baseline and ME/Tomie canonical sides stay explicit", () => {
  const book = compileCanonicalBook(materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST));
  const years = book.indexEntries.map((entry) => entry.year);
  assert.deepEqual(years, [2020, 2023, 2024, 2025, 2026]);
  assert.equal(book.yearRange.start, 2020);
  assert.equal(book.yearRange.end, 2026);
  assert.equal(book.yearToAnchorId["2021"], undefined);
  assert.equal(book.yearToAnchorId["2022"], undefined);
  for (const year of [2024, 2025, 2026]) {
    const anchorId = book.yearToAnchorId[String(year)];
    assert.ok(anchorId);
    assert.equal(book.anchorById[anchorId].kind, "year-divider");
    assert.equal(book.anchorById[anchorId].year, year);
  }

  const mePage = book.pages.find((page) => page.id === "layout:2023:2024-05-21-me-full");
  const tomiePage = book.pages.find((page) => page.id === "layout:2023:2023-08-12-new-tomie-full");
  assert.ok(mePage);
  assert.ok(tomiePage);
  assert.equal(mePage.side, "left");
  assert.equal(tomiePage.side, "right");
  assert.equal(book.artworkToAnchorId["2024-05-21-me"], book.artworkToAnchorId["2023-08-12-new-tomie"]);
  assert.equal(book.artworkToAnchorId["2024-05-21-me"], "anchor:content:11");
});

test("2020 keeps its YearSection but removes all fixture artwork content", () => {
  const fixtureArtworkIds = [
    "2020-single",
    "2020-spread-full",
    "2020-full",
    "2020-feature-main",
    "2020-feature-small",
    "2020-collage-a",
    "2020-collage-b",
    "2020-collage-c",
  ];
  const section2020 = ARTBOOK_CONTENT_MANIFEST.years.find((section) => section.year === 2020);

  assert.ok(section2020);
  assert.deepEqual(section2020.layouts, []);
  assert.deepEqual(
    ARTBOOK_CONTENT_MANIFEST.artworks
      .filter((artwork) => fixtureArtworkIds.includes(artwork.id))
      .map((artwork) => artwork.id),
    [],
  );
});

test("manifest keeps truthful dates while preserving the 2023 visual section", () => {
  const me = ARTBOOK_CONTENT_MANIFEST.artworks.find((artwork) => artwork.id === "2024-05-21-me");
  assert.ok(me);
  assert.deepEqual(me.date, { year: 2024, month: 5, day: 21 });
  assert.equal(me.sectionYear, 2023);
  assert.equal(me.pageSrc, "/artworks/2023/2024-05-21-me.png");

  const materializedMe = materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST).artworks.find(
    (artwork) => artwork.id === "2024-05-21-me",
  );
  assert.ok(materializedMe);
  assert.deepEqual(materializedMe.date, { year: 2024, month: 5, day: 21 });
  assert.equal(materializedMe.sectionYear, 2023);
});

test("artwork sectionYear defaults to the artwork date year", () => {
  const artwork = ARTBOOK_CONTENT_MANIFEST.artworks.find(
    (candidate) => candidate.id === "2023-08-13-i-am-me",
  );
  assert.ok(artwork);
  assert.equal(artwork.date.year, 2023);
  assert.equal(artwork.sectionYear, undefined);

  const materialized = materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST);
  const materializedArtwork = materialized.artworks.find(
    (candidate) => candidate.id === "2023-08-13-i-am-me",
  );
  assert.ok(materializedArtwork);
  assert.equal(materializedArtwork.sectionYear, undefined);
  assert.doesNotThrow(() => compileCanonicalBook(materialized));
});

test("wrong sectionYear is rejected without mutating the source manifest", () => {
  const originalManifest = structuredClone(ARTBOOK_CONTENT_MANIFEST);
  const mutatedManifest = structuredClone(ARTBOOK_CONTENT_MANIFEST);
  const me = mutatedManifest.artworks.find((artwork) => artwork.id === "2024-05-21-me");
  assert.ok(me);
  me.sectionYear = 2022;

  assert.throws(
    () => compileCanonicalBook(materializeArtbookContent(mutatedManifest)),
    /cross-year.*2022 != 2023/i,
  );
  assert.deepEqual(ARTBOOK_CONTENT_MANIFEST, originalManifest);
});
