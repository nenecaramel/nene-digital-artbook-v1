import test from "node:test";
import assert from "node:assert/strict";
import type { BookLayoutEntry } from "./bookModel";
import { resolveLayoutArtworkRects, sliceSpreadRectForPage } from "./layoutRenderer";

function layout(value: BookLayoutEntry): BookLayoutEntry {
  return value;
}

test("default single/full/spread geometry matches the frozen normalized contracts", () => {
  assert.deepEqual(
    resolveLayoutArtworkRects(layout({ id: "single", layout: "single", items: [{ artworkId: "a" }] })),
    [{ artworkId: "a", x: 0.08, y: 0.08, width: 0.84, height: 0.84, fit: "contain", rotationDeg: 0, coordinateSpace: "page" }],
  );

  assert.deepEqual(
    resolveLayoutArtworkRects(layout({ id: "full", layout: "full", items: [{ artworkId: "a" }] })),
    [{ artworkId: "a", x: 0, y: 0, width: 1, height: 1, fit: "cover", rotationDeg: 0, coordinateSpace: "page" }],
  );

  assert.deepEqual(
    resolveLayoutArtworkRects(layout({ id: "spread-full", layout: "spread-full", items: [{ artworkId: "a" }] })),
    [{ artworkId: "a", x: 0, y: 0, width: 1, height: 1, fit: "cover", rotationDeg: 0, coordinateSpace: "spread" }],
  );

  assert.deepEqual(
    resolveLayoutArtworkRects(layout({ id: "spread-margin", layout: "spread-margin", items: [{ artworkId: "a" }] })),
    [{ artworkId: "a", x: 0.045, y: 0.06, width: 0.91, height: 0.88, fit: "contain", rotationDeg: 0, coordinateSpace: "spread" }],
  );
});

test("explicit placement is preserved verbatim for manual layout kinds", () => {
  const placement = { x: 0.11, y: 0.22, width: 0.33, height: 0.44, fit: "cover" as const, rotationDeg: -1.5 };
  const feature = resolveLayoutArtworkRects(layout({
    id: "feature",
    layout: "feature-pair",
    items: [
      { artworkId: "a", placement },
      { artworkId: "b", placement: { ...placement, x: 0.55, rotationDeg: 1 } },
    ],
  }));

  assert.deepEqual(feature[0], { artworkId: "a", ...placement, coordinateSpace: "page" });
  assert.deepEqual(feature[1], { artworkId: "b", ...placement, x: 0.55, rotationDeg: 1, coordinateSpace: "page" });

  const collage = resolveLayoutArtworkRects(layout({
    id: "collage",
    layout: "collage",
    items: [
      { artworkId: "a", placement },
      { artworkId: "b", placement: { ...placement, x: 0.55 } },
    ],
  }));
  assert.equal(collage[0].rotationDeg, -1.5);

  const blank = resolveLayoutArtworkRects(layout({
    id: "blank",
    layout: "blank",
    items: [{ artworkId: "a", placement: { x: 0.4, y: 0.4, width: 0.2, height: 0.2, fit: "contain" } }],
  }));
  assert.deepEqual(blank[0], {
    artworkId: "a",
    x: 0.4,
    y: 0.4,
    width: 0.2,
    height: 0.2,
    fit: "contain",
    rotationDeg: 0,
    coordinateSpace: "page",
  });

  assert.deepEqual(resolveLayoutArtworkRects(layout({ id: "empty", layout: "blank", items: [] })), []);
});

test("explicit placement can override the default single/full geometry without component guesswork", () => {
  const custom = { x: 0.2, y: 0.15, width: 0.6, height: 0.7, fit: "contain" as const };
  const resolved = resolveLayoutArtworkRects(layout({
    id: "custom-single",
    layout: "single",
    items: [{ artworkId: "a", placement: custom }],
  }));
  assert.deepEqual(resolved[0], { artworkId: "a", ...custom, rotationDeg: 0, coordinateSpace: "page" });
});

test("spread slicing preserves one shared spread box in page-local coordinates", () => {
  const full = { x: 0, y: 0, width: 1, height: 1 };
  assert.deepEqual(sliceSpreadRectForPage(full, "left"), { x: 0, y: 0, width: 2, height: 1 });
  assert.deepEqual(sliceSpreadRectForPage(full, "right"), { x: -1, y: 0, width: 2, height: 1 });

  const margin = { x: 0.045, y: 0.06, width: 0.91, height: 0.88 };
  assert.deepEqual(sliceSpreadRectForPage(margin, "left"), { x: 0.09, y: 0.06, width: 1.82, height: 0.88 });
  assert.deepEqual(sliceSpreadRectForPage(margin, "right"), { x: -0.91, y: 0.06, width: 1.82, height: 0.88 });
});
