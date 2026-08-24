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
      { id: "layout:2020:single", kind: "layout", side: "left" },
      { id: "compiler-blank:spread-align:7", kind: "compiler-blank", side: "right" },
      { id: "layout:2020:spread-full:left", kind: "layout", side: "left" },
      { id: "layout:2020:spread-full:right", kind: "layout", side: "right" },
      { id: "layout:2020:full", kind: "layout", side: "left" },
      { id: "layout:2020:feature-pair", kind: "layout", side: "right" },
      { id: "layout:2020:collage", kind: "layout", side: "left" },
      { id: "compiler-blank:year-align:13", kind: "compiler-blank", side: "right" },
      { id: "year:2021:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2021", kind: "year-divider", side: "right" },
      { id: "layout:2021:blank", kind: "layout", side: "left" },
      { id: "compiler-blank:year-align:17", kind: "compiler-blank", side: "right" },
      { id: "year:2022:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2022", kind: "year-divider", side: "right" },
      { id: "layout:2022:spread-margin:left", kind: "layout", side: "left" },
      { id: "layout:2022:spread-margin:right", kind: "layout", side: "right" },
      { id: "layout:2022:end-leaf-guard", kind: "layout", side: "left" },
      { id: "compiler-blank:year-align:23", kind: "compiler-blank", side: "right" },
      { id: "year:2023:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2023", kind: "year-divider", side: "right" },
      { id: "layout:2023:2023-08-13-i-am-me-spread:left", kind: "layout", side: "left" },
      { id: "layout:2023:2023-08-13-i-am-me-spread:right", kind: "layout", side: "right" },
      { id: "layout:2023:2024-05-21-me-full", kind: "layout", side: "left" },
      { id: "layout:2023:2023-08-12-new-tomie-full", kind: "layout", side: "right" },
      { id: "layout:2023:2023-06-24-daughter-spread:left", kind: "layout", side: "left" },
      { id: "layout:2023:2023-06-24-daughter-spread:right", kind: "layout", side: "right" },
      { id: "compiler-blank:tail-align:32", kind: "compiler-blank", side: "left" },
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
        id: "anchor:content:7",
        kind: "content",
        leftPageId: "layout:2020:single",
        rightPageId: "compiler-blank:spread-align:7",
        enginePageIndex: 7,
        year: 2020,
        layoutIds: ["single"],
        artworkIds: ["2020-single"],
      },
      {
        id: "anchor:content:9",
        kind: "content",
        leftPageId: "layout:2020:spread-full:left",
        rightPageId: "layout:2020:spread-full:right",
        enginePageIndex: 9,
        year: 2020,
        layoutIds: ["spread-full"],
        artworkIds: ["2020-spread-full"],
      },
      {
        id: "anchor:content:11",
        kind: "content",
        leftPageId: "layout:2020:full",
        rightPageId: "layout:2020:feature-pair",
        enginePageIndex: 11,
        year: 2020,
        layoutIds: ["full", "feature-pair"],
        artworkIds: ["2020-full", "2020-feature-main", "2020-feature-small"],
      },
      {
        id: "anchor:content:13",
        kind: "content",
        leftPageId: "layout:2020:collage",
        rightPageId: "compiler-blank:year-align:13",
        enginePageIndex: 13,
        year: 2020,
        layoutIds: ["collage"],
        artworkIds: ["2020-collage-a", "2020-collage-b", "2020-collage-c"],
      },
      {
        id: "anchor:year:2021",
        kind: "year-divider",
        leftPageId: "year:2021:blank",
        rightPageId: "year:2021",
        enginePageIndex: 15,
        year: 2021,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:17",
        kind: "content",
        leftPageId: "layout:2021:blank",
        rightPageId: "compiler-blank:year-align:17",
        enginePageIndex: 17,
        year: 2021,
        layoutIds: ["blank"],
        artworkIds: [],
      },
      {
        id: "anchor:year:2022",
        kind: "year-divider",
        leftPageId: "year:2022:blank",
        rightPageId: "year:2022",
        enginePageIndex: 19,
        year: 2022,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:21",
        kind: "content",
        leftPageId: "layout:2022:spread-margin:left",
        rightPageId: "layout:2022:spread-margin:right",
        enginePageIndex: 21,
        year: 2022,
        layoutIds: ["spread-margin"],
        artworkIds: ["2022-spread-margin"],
      },
      {
        id: "anchor:content:23",
        kind: "content",
        leftPageId: "layout:2022:end-leaf-guard",
        rightPageId: "compiler-blank:year-align:23",
        enginePageIndex: 23,
        year: 2022,
        layoutIds: ["end-leaf-guard"],
        artworkIds: [],
      },
      {
        id: "anchor:year:2023",
        kind: "year-divider",
        leftPageId: "year:2023:blank",
        rightPageId: "year:2023",
        enginePageIndex: 25,
        year: 2023,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:27",
        kind: "content",
        leftPageId: "layout:2023:2023-08-13-i-am-me-spread:left",
        rightPageId: "layout:2023:2023-08-13-i-am-me-spread:right",
        enginePageIndex: 27,
        year: 2023,
        layoutIds: ["2023-08-13-i-am-me-spread"],
        artworkIds: ["2023-08-13-i-am-me"],
      },
      {
        id: "anchor:content:29",
        kind: "content",
        leftPageId: "layout:2023:2024-05-21-me-full",
        rightPageId: "layout:2023:2023-08-12-new-tomie-full",
        enginePageIndex: 29,
        year: 2023,
        layoutIds: ["2024-05-21-me-full", "2023-08-12-new-tomie-full"],
        artworkIds: ["2024-05-21-me", "2023-08-12-new-tomie"],
      },
      {
        id: "anchor:content:31",
        kind: "content",
        leftPageId: "layout:2023:2023-06-24-daughter-spread:left",
        rightPageId: "layout:2023:2023-06-24-daughter-spread:right",
        enginePageIndex: 31,
        year: 2023,
        layoutIds: ["2023-06-24-daughter-spread"],
        artworkIds: ["2023-06-24-daughter"],
      },
      {
        id: "anchor:end",
        kind: "end",
        leftPageId: "compiler-blank:tail-align:32",
        rightPageId: "final-soft-recto",
        enginePageIndex: 33,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:tail",
        kind: "tail",
        leftPageId: "final-soft-blank",
        rightPageId: "back-cover-inner",
        enginePageIndex: 35,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
    ],
    indexEntries: [
      { year: 2020, canonicalPageNumber: 5, anchorId: "anchor:year:2020" },
      { year: 2021, canonicalPageNumber: 15, anchorId: "anchor:year:2021" },
      { year: 2022, canonicalPageNumber: 19, anchorId: "anchor:year:2022" },
      { year: 2023, canonicalPageNumber: 25, anchorId: "anchor:year:2023" },
    ],
    yearRange: { start: 2020, end: 2023 },
    yearToAnchorId: {
      "2020": "anchor:year:2020",
      "2021": "anchor:year:2021",
      "2022": "anchor:year:2022",
      "2023": "anchor:year:2023",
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
    ],
  };

  assert.deepEqual(canonicalSnapshot(materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST)), expected);
  assert.deepEqual(canonicalSnapshot(BOOK_ASSEMBLY_FIXTURE), expected);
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
  const single = ARTBOOK_CONTENT_MANIFEST.artworks.find((artwork) => artwork.id === "2020-single");
  assert.ok(single);
  assert.equal(single.date.year, 2020);
  assert.equal(single.sectionYear, undefined);

  const materialized = materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST);
  const materializedSingle = materialized.artworks.find((artwork) => artwork.id === "2020-single");
  assert.ok(materializedSingle);
  assert.equal(materializedSingle.sectionYear, undefined);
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

test("legacy feature-pair and collage placements remain fully preserved", () => {
  const section = ARTBOOK_CONTENT_MANIFEST.years.find((year) => year.year === 2020);
  assert.ok(section);

  const featurePair = section.layouts.find((layout) => layout.id === "feature-pair");
  assert.ok(featurePair);
  assert.deepEqual(featurePair.items, [
    {
      artworkId: "2020-feature-main",
      placement: { x: 0.08, y: 0.1, width: 0.58, height: 0.72, fit: "contain" },
    },
    {
      artworkId: "2020-feature-small",
      placement: { x: 0.7, y: 0.54, width: 0.22, height: 0.24, fit: "contain" },
    },
  ]);

  const collage = section.layouts.find((layout) => layout.id === "collage");
  assert.ok(collage);
  assert.deepEqual(collage.items, [
    {
      artworkId: "2020-collage-a",
      placement: {
        x: 0.08,
        y: 0.1,
        width: 0.42,
        height: 0.48,
        rotationDeg: -1.2,
        fit: "contain",
      },
    },
    {
      artworkId: "2020-collage-b",
      placement: {
        x: 0.5,
        y: 0.2,
        width: 0.38,
        height: 0.34,
        rotationDeg: 1.1,
        fit: "contain",
      },
    },
    {
      artworkId: "2020-collage-c",
      placement: {
        x: 0.3,
        y: 0.58,
        width: 0.34,
        height: 0.3,
        rotationDeg: -0.6,
        fit: "contain",
      },
    },
  ]);
});
