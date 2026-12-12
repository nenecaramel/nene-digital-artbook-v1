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
  const manifestSnapshot = canonicalSnapshot(
    materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST),
  );
  const fixtureSnapshot = canonicalSnapshot(BOOK_ASSEMBLY_FIXTURE);

  assert.deepEqual(manifestSnapshot, fixtureSnapshot);
  assert.equal(manifestSnapshot.pages.length, 58);
  assert.ok(
    !manifestSnapshot.pages.some((page) => page.id.includes("2023-08-15-img-0232")),
  );
  assert.deepEqual(manifestSnapshot.indexEntries, [
    { year: 2020, canonicalPageNumber: 5, anchorId: "anchor:year:2020" },
    { year: 2023, canonicalPageNumber: 11, anchorId: "anchor:year:2023" },
    { year: 2024, canonicalPageNumber: 21, anchorId: "anchor:year:2024" },
    { year: 2025, canonicalPageNumber: 31, anchorId: "anchor:year:2025" },
    { year: 2026, canonicalPageNumber: 47, anchorId: "anchor:year:2026" },
  ]);

  const anchorById = new Map(manifestSnapshot.anchors.map((anchor) => [anchor.id, anchor]));
  assert.equal(anchorById.get("anchor:year:2023")?.enginePageIndex, 11);
  assert.equal(anchorById.get("anchor:end")?.enginePageIndex, 53);
  assert.equal(anchorById.get("anchor:end")?.leftPageId, "compiler-blank:tail-align:52");
  assert.equal(anchorById.get("anchor:tail")?.enginePageIndex, 55);

  assert.deepEqual(manifestSnapshot.realArtworkPlacements, [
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
  ]);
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
  assert.equal(book.artworkToAnchorId["2024-05-21-me"], "anchor:content:15");
});

test("imported 2020 batch preserves its current order and deleted artwork stays removed", () => {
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
  ]);
  assert.ok(
    ARTBOOK_CONTENT_MANIFEST.artworks.find((artwork) => artwork.id === "2020-12-17-img-0228"),
  );
  assert.equal(
    ARTBOOK_CONTENT_MANIFEST.artworks.find((artwork) => artwork.id === "2023-08-15-img-0232"),
    undefined,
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
