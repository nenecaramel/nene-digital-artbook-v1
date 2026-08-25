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
      { id: "layout:2020:2020-12-19-img-0230-layout", kind: "layout", side: "left" },
      { id: "layout:2020:2020-12-19-img-0224-layout", kind: "layout", side: "right" },
      { id: "layout:2020:2020-12-17-img-0228-layout:left", kind: "layout", side: "left" },
      { id: "layout:2020:2020-12-17-img-0228-layout:right", kind: "layout", side: "right" },
      { id: "layout:2020:2023-08-15-img-0232-layout", kind: "layout", side: "left" },
      { id: "compiler-blank:year-align:11", kind: "compiler-blank", side: "right" },
      { id: "year:2023:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2023", kind: "year-divider", side: "right" },
      { id: "layout:2023:2023-08-13-i-am-me-spread:left", kind: "layout", side: "left" },
      { id: "layout:2023:2023-08-13-i-am-me-spread:right", kind: "layout", side: "right" },
      { id: "layout:2023:2024-05-21-me-full", kind: "layout", side: "left" },
      { id: "layout:2023:2023-08-12-new-tomie-full", kind: "layout", side: "right" },
      { id: "layout:2023:2023-06-24-daughter-spread:left", kind: "layout", side: "left" },
      { id: "layout:2023:2023-06-24-daughter-spread:right", kind: "layout", side: "right" },
      { id: "layout:2023:2023-08015-0220-layout", kind: "layout", side: "left" },
      { id: "layout:2023:2023-06-24-img-0232-layout", kind: "layout", side: "right" },
      { id: "layout:2023:2023-08-30-img-0236-layout", kind: "layout", side: "left" },
      { id: "layout:2023:2023-09-27-img-0239-layout", kind: "layout", side: "right" },
      { id: "year:2024:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2024", kind: "year-divider", side: "right" },
      { id: "layout:2024:2024-01-01-img-0240-layout", kind: "layout", side: "left" },
      { id: "layout:2024:2024-06-24-img-0244-layout", kind: "layout", side: "right" },
      { id: "layout:2024:2024-06-21-img-0243-layout:left", kind: "layout", side: "left" },
      { id: "layout:2024:2024-06-21-img-0243-layout:right", kind: "layout", side: "right" },
      { id: "layout:2024:2024-09-11-img-0247-layout", kind: "layout", side: "left" },
      { id: "layout:2024:2024-07-20-img-0248-layout", kind: "layout", side: "right" },
      { id: "layout:2024:2024-11-10-img-0250-layout:left", kind: "layout", side: "left" },
      { id: "layout:2024:2024-11-10-img-0250-layout:right", kind: "layout", side: "right" },
      { id: "year:2025:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2025", kind: "year-divider", side: "right" },
      { id: "layout:2025:2025-02-11-img-0241-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-02-14-img-0251-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-02-10-img-0253-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-02-11-img-0252-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-02-18-img-0256-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-01-29-img-0255-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-02-09-img-0270-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-02-12-img-0269-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-06-06-img-0257-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-01-12-img-0258-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-02-20-img-0260-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-01-20-img-0259-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-03-03-img-0262-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-05-13-img-0263-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-05-12-img-0261-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-08-29-img-0272-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-07-09-img-0273-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-07-09-giselle-layout", kind: "layout", side: "right" },
      { id: "layout:2025:2025-10-10-img-0266-layout", kind: "layout", side: "left" },
      { id: "layout:2025:2025-08-28-img-0265-layout", kind: "layout", side: "right" },
      { id: "year:2026:blank", kind: "year-divider-blank", side: "left" },
      { id: "year:2026", kind: "year-divider", side: "right" },
      { id: "layout:2026:2026-01-05-img-0268-layout", kind: "layout", side: "left" },
      { id: "layout:2026:2026-05-25-img-0267-layout", kind: "layout", side: "right" },
      { id: "compiler-blank:tail-align:60", kind: "compiler-blank", side: "left" },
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
        leftPageId: "layout:2020:2020-12-19-img-0230-layout",
        rightPageId: "layout:2020:2020-12-19-img-0224-layout",
        enginePageIndex: 7,
        year: 2020,
        layoutIds: ["2020-12-19-img-0230-layout", "2020-12-19-img-0224-layout"],
        artworkIds: ["2020-12-19-img-0230", "2020-12-19-img-0224"],
      },
      {
        id: "anchor:content:9",
        kind: "content",
        leftPageId: "layout:2020:2020-12-17-img-0228-layout:left",
        rightPageId: "layout:2020:2020-12-17-img-0228-layout:right",
        enginePageIndex: 9,
        year: 2020,
        layoutIds: ["2020-12-17-img-0228-layout"],
        artworkIds: ["2020-12-17-img-0228"],
      },
      {
        id: "anchor:content:11",
        kind: "content",
        leftPageId: "layout:2020:2023-08-15-img-0232-layout",
        rightPageId: "compiler-blank:year-align:11",
        enginePageIndex: 11,
        year: 2020,
        layoutIds: ["2023-08-15-img-0232-layout"],
        artworkIds: ["2023-08-15-img-0232"],
      },
      {
        id: "anchor:year:2023",
        kind: "year-divider",
        leftPageId: "year:2023:blank",
        rightPageId: "year:2023",
        enginePageIndex: 13,
        year: 2023,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:15",
        kind: "content",
        leftPageId: "layout:2023:2023-08-13-i-am-me-spread:left",
        rightPageId: "layout:2023:2023-08-13-i-am-me-spread:right",
        enginePageIndex: 15,
        year: 2023,
        layoutIds: ["2023-08-13-i-am-me-spread"],
        artworkIds: ["2023-08-13-i-am-me"],
      },
      {
        id: "anchor:content:17",
        kind: "content",
        leftPageId: "layout:2023:2024-05-21-me-full",
        rightPageId: "layout:2023:2023-08-12-new-tomie-full",
        enginePageIndex: 17,
        year: 2023,
        layoutIds: ["2024-05-21-me-full", "2023-08-12-new-tomie-full"],
        artworkIds: ["2024-05-21-me", "2023-08-12-new-tomie"],
      },
      {
        id: "anchor:content:19",
        kind: "content",
        leftPageId: "layout:2023:2023-06-24-daughter-spread:left",
        rightPageId: "layout:2023:2023-06-24-daughter-spread:right",
        enginePageIndex: 19,
        year: 2023,
        layoutIds: ["2023-06-24-daughter-spread"],
        artworkIds: ["2023-06-24-daughter"],
      },
      {
        id: "anchor:content:21",
        kind: "content",
        leftPageId: "layout:2023:2023-08015-0220-layout",
        rightPageId: "layout:2023:2023-06-24-img-0232-layout",
        enginePageIndex: 21,
        year: 2023,
        layoutIds: ["2023-08015-0220-layout", "2023-06-24-img-0232-layout"],
        artworkIds: ["2023-08015-0220", "2023-06-24-img-0232"],
      },
      {
        id: "anchor:content:23",
        kind: "content",
        leftPageId: "layout:2023:2023-08-30-img-0236-layout",
        rightPageId: "layout:2023:2023-09-27-img-0239-layout",
        enginePageIndex: 23,
        year: 2023,
        layoutIds: ["2023-08-30-img-0236-layout", "2023-09-27-img-0239-layout"],
        artworkIds: ["2023-08-30-img-0236", "2023-09-27-img-0239"],
      },
      {
        id: "anchor:year:2024",
        kind: "year-divider",
        leftPageId: "year:2024:blank",
        rightPageId: "year:2024",
        enginePageIndex: 25,
        year: 2024,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:27",
        kind: "content",
        leftPageId: "layout:2024:2024-01-01-img-0240-layout",
        rightPageId: "layout:2024:2024-06-24-img-0244-layout",
        enginePageIndex: 27,
        year: 2024,
        layoutIds: ["2024-01-01-img-0240-layout", "2024-06-24-img-0244-layout"],
        artworkIds: ["2024-01-01-img-0240", "2024-06-24-img-0244"],
      },
      {
        id: "anchor:content:29",
        kind: "content",
        leftPageId: "layout:2024:2024-06-21-img-0243-layout:left",
        rightPageId: "layout:2024:2024-06-21-img-0243-layout:right",
        enginePageIndex: 29,
        year: 2024,
        layoutIds: ["2024-06-21-img-0243-layout"],
        artworkIds: ["2024-06-21-img-0243"],
      },
      {
        id: "anchor:content:31",
        kind: "content",
        leftPageId: "layout:2024:2024-09-11-img-0247-layout",
        rightPageId: "layout:2024:2024-07-20-img-0248-layout",
        enginePageIndex: 31,
        year: 2024,
        layoutIds: ["2024-09-11-img-0247-layout", "2024-07-20-img-0248-layout"],
        artworkIds: ["2024-09-11-img-0247", "2024-07-20-img-0248"],
      },
      {
        id: "anchor:content:33",
        kind: "content",
        leftPageId: "layout:2024:2024-11-10-img-0250-layout:left",
        rightPageId: "layout:2024:2024-11-10-img-0250-layout:right",
        enginePageIndex: 33,
        year: 2024,
        layoutIds: ["2024-11-10-img-0250-layout"],
        artworkIds: ["2024-11-10-img-0250"],
      },
      {
        id: "anchor:year:2025",
        kind: "year-divider",
        leftPageId: "year:2025:blank",
        rightPageId: "year:2025",
        enginePageIndex: 35,
        year: 2025,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:37",
        kind: "content",
        leftPageId: "layout:2025:2025-02-11-img-0241-layout",
        rightPageId: "layout:2025:2025-02-14-img-0251-layout",
        enginePageIndex: 37,
        year: 2025,
        layoutIds: ["2025-02-11-img-0241-layout", "2025-02-14-img-0251-layout"],
        artworkIds: ["2025-02-11-img-0241", "2025-02-14-img-0251"],
      },
      {
        id: "anchor:content:39",
        kind: "content",
        leftPageId: "layout:2025:2025-02-10-img-0253-layout",
        rightPageId: "layout:2025:2025-02-11-img-0252-layout",
        enginePageIndex: 39,
        year: 2025,
        layoutIds: ["2025-02-10-img-0253-layout", "2025-02-11-img-0252-layout"],
        artworkIds: ["2025-02-10-img-0253", "2025-02-11-img-0252"],
      },
      {
        id: "anchor:content:41",
        kind: "content",
        leftPageId: "layout:2025:2025-02-18-img-0256-layout",
        rightPageId: "layout:2025:2025-01-29-img-0255-layout",
        enginePageIndex: 41,
        year: 2025,
        layoutIds: ["2025-02-18-img-0256-layout", "2025-01-29-img-0255-layout"],
        artworkIds: ["2025-02-18-img-0256", "2025-01-29-img-0255"],
      },
      {
        id: "anchor:content:43",
        kind: "content",
        leftPageId: "layout:2025:2025-02-09-img-0270-layout",
        rightPageId: "layout:2025:2025-02-12-img-0269-layout",
        enginePageIndex: 43,
        year: 2025,
        layoutIds: ["2025-02-09-img-0270-layout", "2025-02-12-img-0269-layout"],
        artworkIds: ["2025-02-09-img-0270", "2025-02-12-img-0269"],
      },
      {
        id: "anchor:content:45",
        kind: "content",
        leftPageId: "layout:2025:2025-06-06-img-0257-layout",
        rightPageId: "layout:2025:2025-01-12-img-0258-layout",
        enginePageIndex: 45,
        year: 2025,
        layoutIds: ["2025-06-06-img-0257-layout", "2025-01-12-img-0258-layout"],
        artworkIds: ["2025-06-06-img-0257", "2025-01-12-img-0258"],
      },
      {
        id: "anchor:content:47",
        kind: "content",
        leftPageId: "layout:2025:2025-02-20-img-0260-layout",
        rightPageId: "layout:2025:2025-01-20-img-0259-layout",
        enginePageIndex: 47,
        year: 2025,
        layoutIds: ["2025-02-20-img-0260-layout", "2025-01-20-img-0259-layout"],
        artworkIds: ["2025-02-20-img-0260", "2025-01-20-img-0259"],
      },
      {
        id: "anchor:content:49",
        kind: "content",
        leftPageId: "layout:2025:2025-03-03-img-0262-layout",
        rightPageId: "layout:2025:2025-05-13-img-0263-layout",
        enginePageIndex: 49,
        year: 2025,
        layoutIds: ["2025-03-03-img-0262-layout", "2025-05-13-img-0263-layout"],
        artworkIds: ["2025-03-03-img-0262", "2025-05-13-img-0263"],
      },
      {
        id: "anchor:content:51",
        kind: "content",
        leftPageId: "layout:2025:2025-05-12-img-0261-layout",
        rightPageId: "layout:2025:2025-08-29-img-0272-layout",
        enginePageIndex: 51,
        year: 2025,
        layoutIds: ["2025-05-12-img-0261-layout", "2025-08-29-img-0272-layout"],
        artworkIds: ["2025-05-12-img-0261", "2025-08-29-img-0272"],
      },
      {
        id: "anchor:content:53",
        kind: "content",
        leftPageId: "layout:2025:2025-07-09-img-0273-layout",
        rightPageId: "layout:2025:2025-07-09-giselle-layout",
        enginePageIndex: 53,
        year: 2025,
        layoutIds: ["2025-07-09-img-0273-layout", "2025-07-09-giselle-layout"],
        artworkIds: ["2025-07-09-img-0273", "2025-07-09-giselle"],
      },
      {
        id: "anchor:content:55",
        kind: "content",
        leftPageId: "layout:2025:2025-10-10-img-0266-layout",
        rightPageId: "layout:2025:2025-08-28-img-0265-layout",
        enginePageIndex: 55,
        year: 2025,
        layoutIds: ["2025-10-10-img-0266-layout", "2025-08-28-img-0265-layout"],
        artworkIds: ["2025-10-10-img-0266", "2025-08-28-img-0265"],
      },
      {
        id: "anchor:year:2026",
        kind: "year-divider",
        leftPageId: "year:2026:blank",
        rightPageId: "year:2026",
        enginePageIndex: 57,
        year: 2026,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:content:59",
        kind: "content",
        leftPageId: "layout:2026:2026-01-05-img-0268-layout",
        rightPageId: "layout:2026:2026-05-25-img-0267-layout",
        enginePageIndex: 59,
        year: 2026,
        layoutIds: ["2026-01-05-img-0268-layout", "2026-05-25-img-0267-layout"],
        artworkIds: ["2026-01-05-img-0268", "2026-05-25-img-0267"],
      },
      {
        id: "anchor:end",
        kind: "end",
        leftPageId: "compiler-blank:tail-align:60",
        rightPageId: "final-soft-recto",
        enginePageIndex: 61,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
      {
        id: "anchor:tail",
        kind: "tail",
        leftPageId: "final-soft-blank",
        rightPageId: "back-cover-inner",
        enginePageIndex: 63,
        year: null,
        layoutIds: [],
        artworkIds: [],
      },
    ],
    indexEntries: [
      { year: 2020, canonicalPageNumber: 5, anchorId: "anchor:year:2020" },
      { year: 2023, canonicalPageNumber: 13, anchorId: "anchor:year:2023" },
      { year: 2024, canonicalPageNumber: 25, anchorId: "anchor:year:2024" },
      { year: 2025, canonicalPageNumber: 35, anchorId: "anchor:year:2025" },
      { year: 2026, canonicalPageNumber: 57, anchorId: "anchor:year:2026" },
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
  assert.equal(book.artworkToAnchorId["2024-05-21-me"], "anchor:content:17");
});

test("imported 2020 batch preserves its current order and corrected image id", () => {
  const section2020 = ARTBOOK_CONTENT_MANIFEST.years.find((section) => section.year === 2020);

  assert.ok(section2020);
  assert.deepEqual(section2020.layouts, [
    {
      id: "2020-12-19-img-0230-layout",
      layout: "full",
      items: [{ artworkId: "2020-12-19-img-0230" }],
    },
    {
      id: "2020-12-19-img-0224-layout",
      layout: "full",
      items: [{ artworkId: "2020-12-19-img-0224" }],
    },
    {
      id: "2020-12-17-img-0228-layout",
      layout: "spread-full",
      items: [{ artworkId: "2020-12-17-img-0228" }],
    },
    {
      id: "2023-08-15-img-0232-layout",
      layout: "full",
      items: [{ artworkId: "2023-08-15-img-0232" }],
    },
  ]);
  assert.equal(
    ARTBOOK_CONTENT_MANIFEST.artworks.some((artwork) => artwork.id === "i2020-12-17-mg-0228"),
    false,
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
