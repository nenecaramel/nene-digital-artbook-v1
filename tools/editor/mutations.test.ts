import test from "node:test";
import assert from "node:assert/strict";
import { compileCanonicalBook } from "../../src/book/bookCompiler";
import type { BookLayoutEntry, BookLayoutItem } from "../../src/book/bookModel";
import {
  ARTBOOK_CONTENT_MANIFEST,
  materializeArtbookContent,
  type ArtbookContentManifest,
  type ManifestArtwork,
} from "../../src/content/artbookContent";
import {
  deleteExistingArtwork,
  applyArtworkEdit,
  applyArtworkImport,
  insertBlankLayout,
  reorderLayout,
  type LayoutMode,
} from "./mutations";

function artwork(id: string, year = 2023): ManifestArtwork {
  return {
    id,
    title: id,
    pageSrc: `/artworks/${year}/${id}.png`,
    width: 1200,
    height: 1600,
    date: { year },
    hidden: false,
  };
}

function manifestWithLayouts(
  layouts: Array<{ id: string; layout: LayoutMode; artworkId?: string }>,
): ArtbookContentManifest {
  const artworks = layouts
    .filter((layout) => layout.artworkId !== undefined)
    .map((layout) => artwork(layout.artworkId!));

  return {
    artworks,
    years: [
      {
        year: 2023,
        layouts: layouts.map((layout) => ({
          id: layout.id,
          layout: layout.layout,
          items: layout.artworkId ? [{ artworkId: layout.artworkId }] : [],
        })),
      },
    ],
  };
}

function compileManifest(manifest: ArtbookContentManifest) {
  return compileCanonicalBook(materializeArtbookContent(manifest));
}

function importInput(
  id: string,
  layout: LayoutMode,
  intent: Parameters<typeof applyArtworkImport>[1]["intent"],
) {
  return {
    artwork: artwork(id),
    sectionYear: 2023,
    layoutId: `${id}-layout`,
    layout,
    intent,
  };
}

function pageForLayout(
  manifest: ArtbookContentManifest,
  layoutId: string,
) {
  return compileManifest(manifest).pages.find(
    (page) => page.ref.type === "layout" && page.ref.layoutId === layoutId,
  );
}

test("inserts imports before, after, and at the end of a YearSection", () => {
  const source = manifestWithLayouts([
    { id: "existing-layout", layout: "full", artworkId: "existing" },
    { id: "tail-layout", layout: "full", artworkId: "tail" },
  ]);

  const before = applyArtworkImport(
    source,
    importInput("before", "full", { kind: "before", layoutId: "existing-layout", sectionYear: 2023 }),
  );
  assert.deepEqual(before.years[0].layouts.map((layout) => layout.id), [
    "before-layout",
    "existing-layout",
    "tail-layout",
  ]);

  const after = applyArtworkImport(
    source,
    importInput("after", "full", { kind: "after", layoutId: "existing-layout", sectionYear: 2023 }),
  );
  assert.deepEqual(after.years[0].layouts.map((layout) => layout.id), [
    "existing-layout",
    "after-layout",
    "tail-layout",
  ]);

  const atEnd = applyArtworkImport(
    source,
    importInput("at-end", "full", { kind: "section-end", sectionYear: 2023 }),
  );
  assert.deepEqual(atEnd.years[0].layouts.map((layout) => layout.id), [
    "existing-layout",
    "tail-layout",
    "at-end-layout",
  ]);
  assert.deepEqual(source.years[0].layouts.map((layout) => layout.id), [
    "existing-layout",
    "tail-layout",
  ]);
});

test("creates every supported artwork import layout and validates the compiled result", () => {
  const cases: LayoutMode[] = ["full", "single", "spread-full", "spread-margin"];

  for (const layout of cases) {
    const result = applyArtworkImport(
      manifestWithLayouts([{ id: "existing-layout", layout: "full", artworkId: "existing" }]),
      importInput(`import-${layout}`, layout, { kind: "section-end", sectionYear: 2023 }),
    );
    const created = result.years[0].layouts.at(-1)!;

    assert.equal(created.id, `import-${layout}-layout`);
    assert.equal(created.layout, layout);
    assert.equal(created.items.length, 1);
    assert.doesNotThrow(() => compileManifest(result));
  }
});

test("insertBlankLayout creates a true empty blank page", () => {
  const source = manifestWithLayouts([
    { id: "existing-layout", layout: "full", artworkId: "existing" },
  ]);
  const result = insertBlankLayout(source, {
    sectionYear: 2023,
    layoutId: "standalone-blank",
    intent: { kind: "section-end", sectionYear: 2023 },
  });
  const created = result.years[0].layouts.at(-1)!;

  assert.equal(created.layout, "blank");
  assert.deepEqual(created.items, []);
  assert.doesNotThrow(() => compileManifest(result));
  assert.deepEqual(source.years[0].layouts.map((layout) => layout.id), ["existing-layout"]);
});

test("applyArtworkImport rejects blank as an artwork layout", () => {
  const source = manifestWithLayouts([
    { id: "existing-layout", layout: "full", artworkId: "existing" },
  ]);
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(
        source,
        importInput("not-a-blank", "blank", { kind: "section-end", sectionYear: 2023 }),
      ),
    /blank.*empty|artwork.*layout|unsupported/i,
  );
  assert.deepEqual(source, snapshot);
});

test("edits a simple artwork immutably and preserves its stable id and layout unit", () => {
  const source = manifestWithLayouts([
    { id: "existing-layout", layout: "full", artworkId: "existing" },
    { id: "tail-layout", layout: "single", artworkId: "tail" },
  ]);
  const snapshot = structuredClone(source);

  const result = applyArtworkEdit(source, {
    artworkId: "existing",
    title: "Edited title",
    date: { year: 2024, month: 5, day: 21 },
    sectionYear: 2023,
    pageSrc: "/artworks/2023/edited.jpg",
    layout: "spread-margin",
  });

  assert.deepEqual(result.artworks.find((item) => item.id === "existing"), {
    ...snapshot.artworks.find((item) => item.id === "existing"),
    title: "Edited title",
    date: { year: 2024, month: 5, day: 21 },
    sectionYear: 2023,
    pageSrc: "/artworks/2023/edited.jpg",
  });
  assert.equal(result.years[0].layouts[0].id, "existing-layout");
  assert.equal(result.years[0].layouts[0].layout, "spread-margin");
  assert.deepEqual(result.years[0].layouts[0].items, [{ artworkId: "existing" }]);
  assert.deepEqual(source, snapshot);
  assert.doesNotThrow(() => compileManifest(result));
});

test("moving an edited artwork across sections appends its layout without disturbing unrelated order", () => {
  const source: ArtbookContentManifest = {
    artworks: [artwork("first"), artwork("moving"), artwork("tail")],
    years: [
      {
        year: 2023,
        layouts: [
          { id: "first-layout", layout: "full", items: [{ artworkId: "first" }] },
          { id: "moving-layout", layout: "single", items: [{ artworkId: "moving" }] },
          { id: "tail-layout", layout: "full", items: [{ artworkId: "tail" }] },
        ],
      },
      {
        year: 2025,
        layouts: [{ id: "destination-layout", layout: "full", items: [{ artworkId: "destination" }] }],
      },
    ],
  };
  source.artworks.push(artwork("destination", 2025));
  const snapshot = structuredClone(source);
  const movingLayout = structuredClone(source.years[0].layouts[1]);

  const result = applyArtworkEdit(source, {
    artworkId: "moving",
    title: "Moved",
    date: { year: 2023, month: 8, day: 13 },
    sectionYear: 2025,
    pageSrc: "/artworks/2025/moving.png",
    layout: "single",
  });

  assert.deepEqual(result.years[0].layouts.map((layout) => layout.id), ["first-layout", "tail-layout"]);
  assert.deepEqual(result.years[1].layouts.map((layout) => layout.id), ["destination-layout", "moving-layout"]);
  assert.deepEqual(result.years[1].layouts[1], movingLayout);
  assert.equal(result.artworks.find((item) => item.id === "moving")?.sectionYear, 2025);
  assert.deepEqual(source, snapshot);
  assert.doesNotThrow(() => compileManifest(result));
});

test("editing artwork in a complex layout is rejected without mutation", () => {
  const source: ArtbookContentManifest = {
    artworks: [artwork("complex-main"), artwork("complex-small")],
    years: [{
      year: 2023,
      layouts: [{
        id: "complex-layout",
        layout: "feature-pair",
        items: [
          { artworkId: "complex-main", placement: { x: 0.1, y: 0.1, width: 0.5, height: 0.5, fit: "contain" } },
          { artworkId: "complex-small", placement: { x: 0.6, y: 0.6, width: 0.2, height: 0.2, fit: "contain" } },
        ],
      }],
    }],
  };
  const snapshot = structuredClone(source);

  assert.throws(
    () => applyArtworkEdit(source, {
      artworkId: "complex-main",
      title: "Do not edit",
      date: { year: 2023 },
      sectionYear: 2023,
      pageSrc: "/artworks/2023/complex-main.png",
      layout: "full",
    }),
    /complex|read-only|simple/i,
  );
  assert.deepEqual(source, snapshot);
});

test("editing rejects missing or multiply-owned artworks immutably", () => {
  const missingSource = manifestWithLayouts([{ id: "existing-layout", layout: "full", artworkId: "existing" }]);
  const missingSnapshot = structuredClone(missingSource);
  assert.throws(
    () => applyArtworkEdit(missingSource, {
      artworkId: "missing",
      date: { year: 2023 },
      sectionYear: 2023,
      pageSrc: "/artworks/2023/missing.png",
      layout: "full",
    }),
    /artwork.*exist|missing/i,
  );
  assert.deepEqual(missingSource, missingSnapshot);

  const duplicateSource = manifestWithLayouts([
    { id: "first-layout", layout: "full", artworkId: "existing" },
    { id: "second-layout", layout: "single", artworkId: "existing" },
  ]);
  const duplicateSnapshot = structuredClone(duplicateSource);
  assert.throws(
    () => applyArtworkEdit(duplicateSource, {
      artworkId: "existing",
      date: { year: 2023 },
      sectionYear: 2023,
      pageSrc: "/artworks/2023/existing.png",
      layout: "full",
    }),
    /one|multiple|owner/i,
  );
  assert.deepEqual(duplicateSource, duplicateSnapshot);
});

test("importing into a year the book lacks adds that year in order", () => {
  const source = manifestWithLayouts([{ id: "present-layout", layout: "full", artworkId: "present" }]);
  source.years.unshift({ year: 2020, layouts: [] });
  const snapshot = structuredClone(source);

  const result = applyArtworkImport(source, {
    artwork: artwork("first", 2021),
    sectionYear: 2021,
    layoutId: "first-layout",
    layout: "single",
    intent: { kind: "section-end", sectionYear: 2021 },
  });

  assert.deepEqual(source, snapshot);
  assert.deepEqual(result.years.map((section) => section.year), [2020, 2021, 2023]);
  assert.deepEqual(result.years[1].layouts.map((layout) => layout.id), ["first-layout"]);
});

test("moving artwork creates its new year and removes a year it leaves empty", () => {
  const source = manifestWithLayouts([
    { id: "a-layout", layout: "full", artworkId: "a" },
    { id: "b-layout", layout: "single", artworkId: "b" },
  ]);
  const move = (manifest: ArtbookContentManifest, id: string, sectionYear: number) =>
    applyArtworkEdit(manifest, {
      artworkId: id,
      date: { year: sectionYear },
      sectionYear,
      pageSrc: `/artworks/${sectionYear}/${id}.png`,
      layout: "full",
    });

  const first = move(source, "a", 2021);
  assert.deepEqual(first.years.map((section) => section.year), [2021, 2023]);
  const second = move(first, "b", 2021);
  assert.deepEqual(second.years.map((section) => section.year), [2021]);
  assert.deepEqual(second.years[0].layouts.map((layout) => layout.id), ["a-layout", "b-layout"]);
});

test("a mistyped year is refused instead of becoming a new section", () => {
  const source = manifestWithLayouts([{ id: "a-layout", layout: "full", artworkId: "a" }]);
  for (const sectionYear of [202, 20211, 0]) {
    assert.throws(
      () => applyArtworkEdit(source, {
        artworkId: "a", date: { year: 2023 }, sectionYear, pageSrc: "/artworks/2023/a.png", layout: "full",
      }),
      /四位数/,
    );
  }
});

test("deletes a simple artwork and only its owning layout while preserving neighboring blanks", () => {
  const source = manifestWithLayouts([
    { id: "delete-layout", layout: "spread-full", artworkId: "delete-me" },
    { id: "neighbor-blank", layout: "blank" },
    { id: "keep-layout", layout: "single", artworkId: "keep-me" },
  ]);
  const snapshot = structuredClone(source);

  const result = deleteExistingArtwork(source, { artworkId: "delete-me" });

  assert.deepEqual(result.artworks.map((artwork) => artwork.id), ["keep-me"]);
  assert.deepEqual(result.years[0].layouts.map((layout) => layout.id), ["neighbor-blank", "keep-layout"]);
  assert.equal(result.years[0].layouts[0].layout, "blank");
  assert.deepEqual(source, snapshot);
  assert.doesNotThrow(() => compileManifest(result));
});

test("deleting the only artwork keeps its YearSection as an empty section", () => {
  const source = manifestWithLayouts([{ id: "only-layout", layout: "full", artworkId: "only" }]);

  const result = deleteExistingArtwork(source, { artworkId: "only" });

  assert.deepEqual(result.artworks, []);
  assert.deepEqual(result.years, [{ year: 2023, layouts: [] }]);
  assert.doesNotThrow(() => compileManifest(result));
});

test("deletion rejects an artwork whose pageSrc is shared by another artwork", () => {
  const source = manifestWithLayouts([
    { id: "shared-owner-layout", layout: "full", artworkId: "shared-owner" },
    { id: "other-layout", layout: "single", artworkId: "other" },
  ]);
  source.artworks.find((artwork) => artwork.id === "other")!.pageSrc = "/artworks/2023/shared-owner.png";
  const snapshot = structuredClone(source);

  assert.throws(
    () => deleteExistingArtwork(source, { artworkId: "shared-owner" }),
    /shared by another artwork|cannot be deleted safely/i,
  );
  assert.deepEqual(source, snapshot);
});

test("deletion rejects missing, zero-owned, multiply-owned, multi-item, complex, and invalid-path artworks immutably", () => {
  const cases: Array<{ name: string; manifest: ArtbookContentManifest; artworkId: string; error: RegExp }> = [
    {
      name: "missing",
      manifest: manifestWithLayouts([{ id: "layout", layout: "full", artworkId: "present" }]),
      artworkId: "missing",
      error: /does not exist/i,
    },
    {
      name: "zero-owned",
      manifest: { artworks: [artwork("orphan")], years: [{ year: 2023, layouts: [] }] },
      artworkId: "orphan",
      error: /owning layout/i,
    },
    {
      name: "multiply-owned",
      manifest: {
        artworks: [artwork("duplicate")],
        years: [{
          year: 2023,
          layouts: [
            { id: "first", layout: "full", items: [{ artworkId: "duplicate" }] },
            { id: "second", layout: "single", items: [{ artworkId: "duplicate" }] },
          ],
        }],
      },
      artworkId: "duplicate",
      error: /exactly one|multiple/i,
    },
    {
      name: "multi-item",
      manifest: {
        artworks: [artwork("multi-a"), artwork("multi-b")],
        years: [{
          year: 2023,
          layouts: [{ id: "multi", layout: "feature-pair", items: [
            { artworkId: "multi-a", placement: { x: 0.1, y: 0.1, width: 0.4, height: 0.4, fit: "contain" } },
            { artworkId: "multi-b", placement: { x: 0.5, y: 0.5, width: 0.4, height: 0.4, fit: "contain" } },
          ] }],
        }],
      },
      artworkId: "multi-a",
      error: /complex|read-only|simple/i,
    },
    {
      name: "complex",
      manifest: {
        artworks: [artwork("complex")],
        years: [{ year: 2023, layouts: [{
          id: "complex-layout",
          layout: "collage",
          items: [{ artworkId: "complex", placement: { x: 0.1, y: 0.1, width: 0.4, height: 0.4, fit: "contain", rotationDeg: 0 } }],
        }] }],
      },
      artworkId: "complex",
      error: /complex|read-only|simple/i,
    },
  ];

  for (const current of cases) {
    const snapshot = structuredClone(current.manifest);
    assert.throws(
      () => deleteExistingArtwork(current.manifest, { artworkId: current.artworkId }),
      current.error,
      current.name,
    );
    assert.deepEqual(current.manifest, snapshot, current.name);
  }

  const invalidPath = manifestWithLayouts([{ id: "invalid-path-layout", layout: "full", artworkId: "invalid-path" }]);
  invalidPath.artworks[0].pageSrc = "/tmp/invalid-path.png";
  const invalidSnapshot = structuredClone(invalidPath);
  assert.throws(
    () => deleteExistingArtwork(invalidPath, { artworkId: "invalid-path" }),
    /artworks|path|relative/i,
  );
  assert.deepEqual(invalidPath, invalidSnapshot);
});

test("right-of verifies canonical left/right pages and one visible anchor", () => {
  const source = manifestWithLayouts([
    { id: "left-layout", layout: "full", artworkId: "left" },
  ]);
  const baselinePage = pageForLayout(source, "left-layout");
  assert.ok(baselinePage);
  assert.equal(baselinePage.side, "left");

  const result = applyArtworkImport(
    source,
    {
      ...importInput("right", "full", {
        kind: "right-of",
        siblingLayoutId: "left-layout",
        sectionYear: 2023,
      }),
    },
  );
  assert.deepEqual(result.years[0].layouts.map((layout) => layout.id), [
    "left-layout",
    "right-layout",
  ]);
  const book = compileManifest(result);
  const leftPage = book.pages.find(
    (page) => page.ref.type === "layout" && page.ref.layoutId === "left-layout",
  );
  const rightPage = book.pages.find(
    (page) => page.ref.type === "layout" && page.ref.layoutId === "right-layout",
  );
  assert.ok(leftPage);
  assert.ok(rightPage);
  assert.equal(leftPage.side, "left");
  assert.equal(rightPage.side, "right");

  const sharedAnchor = book.anchors.find(
    (anchor) =>
      anchor.leftPageId === leftPage.id &&
      anchor.rightPageId === rightPage.id &&
      anchor.layoutIds.includes("left-layout") &&
      anchor.layoutIds.includes("right-layout"),
  );
  assert.ok(sharedAnchor);
  assert.equal(book.artworkToAnchorId.left, sharedAnchor.id);
  assert.equal(book.artworkToAnchorId.right, sharedAnchor.id);
});

test("right-of rejects a selected layout that is not actually on the left", () => {
  const source = manifestWithLayouts([
    { id: "first-layout", layout: "full", artworkId: "first" },
    { id: "selected-layout", layout: "full", artworkId: "selected" },
  ]);
  const baselinePage = pageForLayout(source, "selected-layout");
  assert.ok(baselinePage);
  assert.equal(baselinePage.side, "right");
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(source, {
        ...importInput("right", "full", {
          kind: "right-of",
          siblingLayoutId: "selected-layout",
          sectionYear: 2023,
        }),
      }),
    /left page|visible spread|right-of/i,
  );
  assert.deepEqual(source, snapshot);
});

test("left-of inserts one explicit alignment blank when parity requires it", () => {
  const source = manifestWithLayouts([
    { id: "first-layout", layout: "full", artworkId: "first" },
    { id: "right-layout", layout: "full", artworkId: "right" },
  ]);
  const baselinePage = pageForLayout(source, "right-layout");
  assert.ok(baselinePage);
  assert.equal(baselinePage.side, "right");

  const result = applyArtworkImport(
    source,
    importInput("left", "full", {
      kind: "left-of",
      siblingLayoutId: "right-layout",
      sectionYear: 2023,
    }),
  );
  assert.deepEqual(result.years[0].layouts.map((layout) => layout.id), [
    "first-layout",
    "left-layout-pair-align",
    "left-layout",
    "right-layout",
  ]);
  const alignmentBlank = result.years[0].layouts[1];
  assert.equal(alignmentBlank.layout, "blank");
  assert.deepEqual(alignmentBlank.items, []);

  const book = compileManifest(result);
  const newPage = book.pages.find(
    (page) => page.ref.type === "layout" && page.ref.layoutId === "left-layout",
  );
  const selectedPage = book.pages.find(
    (page) => page.ref.type === "layout" && page.ref.layoutId === "right-layout",
  );
  assert.ok(newPage);
  assert.ok(selectedPage);
  assert.equal(newPage.side, "left");
  assert.equal(selectedPage.side, "right");
  assert.ok(
    book.anchors.some(
      (anchor) =>
        anchor.leftPageId === newPage.id &&
        anchor.rightPageId === selectedPage.id &&
        anchor.layoutIds.includes("left-layout") &&
        anchor.layoutIds.includes("right-layout"),
    ),
  );
});

test("left-of rejects a selected layout that is not actually on the right", () => {
  const source = manifestWithLayouts([
    { id: "left-layout", layout: "full", artworkId: "left" },
  ]);
  const baselinePage = pageForLayout(source, "left-layout");
  assert.ok(baselinePage);
  assert.equal(baselinePage.side, "left");
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(
        source,
        importInput("new-left", "full", {
          kind: "left-of",
          siblingLayoutId: "left-layout",
          sectionYear: 2023,
        }),
      ),
    /right page|visible spread|left-of/i,
  );
  assert.deepEqual(source, snapshot);
});

test("pairing rejects spread and complex layouts as single-page siblings", () => {
  const cases: Array<{ layout: BookLayoutEntry["layout"]; items: BookLayoutItem[] }> = [
    { layout: "spread-full", items: [{ artworkId: "sibling" }] },
    { layout: "spread-margin", items: [{ artworkId: "sibling" }] },
    {
      layout: "feature-pair",
      items: [
        { artworkId: "sibling", placement: { x: 0.1, y: 0.1, width: 0.4, height: 0.4, fit: "contain" } },
        { artworkId: "detail", placement: { x: 0.5, y: 0.5, width: 0.3, height: 0.3, fit: "contain" } },
      ],
    },
    {
      layout: "collage",
      items: [
        { artworkId: "sibling", placement: { x: 0.1, y: 0.1, width: 0.4, height: 0.4, fit: "contain", rotationDeg: -1 } },
        { artworkId: "detail", placement: { x: 0.5, y: 0.5, width: 0.3, height: 0.3, fit: "contain", rotationDeg: 1 } },
      ],
    },
  ];

  for (const { layout, items } of cases) {
    const source: ArtbookContentManifest = {
      artworks: [...new Set(items.map((item) => item.artworkId))].map((id) => artwork(id)),
      years: [{ year: 2023, layouts: [{ id: "sibling-layout", layout, items }] }],
    };
    const snapshot = structuredClone(source);

    assert.throws(
      () =>
        applyArtworkImport(source, {
          ...importInput("new", "full", {
            kind: "right-of",
            siblingLayoutId: "sibling-layout",
            sectionYear: 2023,
          }),
        }),
      /single-page|pairing|right-of|unsupported/i,
    );
    assert.deepEqual(source, snapshot);
  }
});

test("pair alignment blank id collisions are rejected without renaming", () => {
  const source = manifestWithLayouts([
    { id: "first-layout", layout: "full", artworkId: "first" },
    { id: "right-layout", layout: "full", artworkId: "right" },
    { id: "new-layout-pair-align", layout: "blank" },
  ]);
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(source, {
        ...importInput("new", "full", {
          kind: "left-of",
          siblingLayoutId: "right-layout",
          sectionYear: 2023,
        }),
      }),
    /collision|pair-align|duplicate layout/i,
  );
  assert.deepEqual(source, snapshot);
});

test("duplicate artwork and layout ids are rejected immutably", () => {
  const source = manifestWithLayouts([
    { id: "existing-layout", layout: "full", artworkId: "existing" },
  ]);
  const snapshot = structuredClone(source);

  assert.throws(
    () => applyArtworkImport(source, importInput("existing", "full", { kind: "section-end", sectionYear: 2023 })),
    /duplicate artwork/i,
  );
  assert.deepEqual(source, snapshot);

  assert.throws(
    () =>
      applyArtworkImport(source, {
        ...importInput("new", "full", { kind: "section-end", sectionYear: 2023 }),
        layoutId: "existing-layout",
      }),
    /duplicate layout/i,
  );
  assert.deepEqual(source, snapshot);
});

test("reordering feature-pair and collage moves complete layouts without changing placements", () => {
  const source = {
    artworks: [
      artwork("feature-main"),
      artwork("feature-small"),
      artwork("collage-a"),
      artwork("collage-b"),
      artwork("collage-c"),
      artwork("plain"),
    ],
    years: [
      {
        year: 2023,
        layouts: [
          {
            id: "feature-pair",
            layout: "feature-pair" as const,
            items: [
              {
                artworkId: "feature-main",
                placement: { x: 0.08, y: 0.1, width: 0.58, height: 0.72, fit: "contain" as const },
              },
              {
                artworkId: "feature-small",
                placement: { x: 0.7, y: 0.54, width: 0.22, height: 0.24, fit: "contain" as const },
              },
            ],
          },
          {
            id: "collage",
            layout: "collage" as const,
            items: [
              {
                artworkId: "collage-a",
                placement: { x: 0.08, y: 0.1, width: 0.42, height: 0.48, rotationDeg: -1.2, fit: "contain" as const },
              },
              {
                artworkId: "collage-b",
                placement: { x: 0.5, y: 0.2, width: 0.38, height: 0.34, rotationDeg: 1.1, fit: "contain" as const },
              },
              {
                artworkId: "collage-c",
                placement: { x: 0.3, y: 0.58, width: 0.34, height: 0.3, rotationDeg: -0.6, fit: "contain" as const },
              },
            ],
          },
          {
            id: "plain-layout",
            layout: "full" as const,
            items: [{ artworkId: "plain" }],
          },
        ],
      },
    ],
  } satisfies ArtbookContentManifest;
  const sourceSnapshot = structuredClone(source);

  for (const layoutId of ["feature-pair", "collage"] as const) {
    const originalLayout = source.years.find((section) => section.year === 2023)!.layouts.find(
      (layout) => layout.id === layoutId,
    )!;
    const originalLayoutSnapshot = structuredClone(originalLayout);
    const result = reorderLayout(source, {
      sectionYear: 2023,
      layoutId,
      targetIndex: layoutId === "feature-pair" ? 2 : 0,
    });
    const reordered = result.years.find((section) => section.year === 2023)!.layouts.find(
      (layout) => layout.id === layoutId,
    )!;

    assert.deepEqual(reordered, originalLayoutSnapshot);
    assert.doesNotThrow(() => compileManifest(result));
    assert.deepEqual(source, sourceSnapshot);
  }
});

test("invalid mutations leave the source manifest unchanged", () => {
  const source = manifestWithLayouts([
    { id: "existing-layout", layout: "full", artworkId: "existing" },
  ]);
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(source, {
        ...importInput("hidden", "full", { kind: "section-end", sectionYear: 2023 }),
        artwork: { ...artwork("hidden"), hidden: true },
      }),
    /hidden|layout|artwork/i,
  );
  assert.deepEqual(source, snapshot);

  assert.throws(
    () => reorderLayout(source, { sectionYear: 2023, layoutId: "missing-layout", targetIndex: 0 }),
    /layout|section/i,
  );
  assert.deepEqual(source, snapshot);
});
