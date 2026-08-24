import test from "node:test";
import assert from "node:assert/strict";
import { compileCanonicalBook } from "../../src/book/bookCompiler";
import {
  ARTBOOK_CONTENT_MANIFEST,
  materializeArtbookContent,
  type ArtbookContentManifest,
  type ManifestArtwork,
} from "../../src/content/artbookContent";
import {
  applyArtworkImport,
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

test("creates every supported import layout and validates the compiled result", () => {
  const cases: LayoutMode[] = ["full", "single", "spread-full", "spread-margin", "blank"];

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
    if (layout === "blank") {
      assert.deepEqual(created.items[0].placement, {
        x: 0.36,
        y: 0.36,
        width: 0.28,
        height: 0.28,
        fit: "contain",
      });
    }
  }
});

test("pair-right verifies canonical left/right pages and one visible anchor", () => {
  const source = manifestWithLayouts([
    { id: "left-layout", layout: "full", artworkId: "left" },
  ]);
  const result = applyArtworkImport(
    source,
    {
      ...importInput("right", "full", {
        kind: "pair-right",
        leftLayoutId: "left-layout",
        sectionYear: 2023,
      }),
    },
  );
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

test("pair-right rejects a selected layout that is not actually on the left", () => {
  const source = manifestWithLayouts([
    { id: "first-layout", layout: "full", artworkId: "first" },
    { id: "selected-layout", layout: "full", artworkId: "selected" },
  ]);
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(source, {
        ...importInput("right", "full", {
          kind: "pair-right",
          leftLayoutId: "selected-layout",
          sectionYear: 2023,
        }),
      }),
    /left page|visible spread|pair-right/i,
  );
  assert.deepEqual(source, snapshot);
});

test("pair-right rejects layouts that cannot form one visible spread", () => {
  const source = manifestWithLayouts([
    { id: "left-layout", layout: "full", artworkId: "left" },
  ]);
  const snapshot = structuredClone(source);

  assert.throws(
    () =>
      applyArtworkImport(source, {
        ...importInput("spread", "spread-full", {
          kind: "pair-right",
          leftLayoutId: "left-layout",
          sectionYear: 2023,
        }),
      }),
    /single|right page|visible spread|pair-right/i,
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
  for (const layoutId of ["feature-pair", "collage"] as const) {
    const source = structuredClone(ARTBOOK_CONTENT_MANIFEST);
    const originalLayout = source.years.find((section) => section.year === 2020)!.layouts.find(
      (layout) => layout.id === layoutId,
    )!;
    const originalItems = structuredClone(originalLayout.items);
    const result = reorderLayout(source, {
      sectionYear: 2020,
      layoutId,
      targetIndex: layoutId === "feature-pair" ? 4 : 0,
    });
    const reordered = result.years.find((section) => section.year === 2020)!.layouts.find(
      (layout) => layout.id === layoutId,
    )!;

    assert.deepEqual(reordered.items, originalItems);
    assert.doesNotThrow(() => compileManifest(result));
    assert.deepEqual(source, structuredClone(ARTBOOK_CONTENT_MANIFEST));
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
