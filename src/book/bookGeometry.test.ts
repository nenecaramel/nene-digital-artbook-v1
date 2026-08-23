import test from "node:test";
import assert from "node:assert/strict";
import {
  COVER_SLOT_CENTER_OFFSET,
  DESIGN_SPREAD_WIDTH,
  HARD_COVER_FORE_EDGE_OVERHANG,
  HARD_COVER_HEIGHT,
  HARD_COVER_WIDTH,
  SHADOW_SAFE_ZONE,
  calculateBookGeometry,
  clientPointToBookPoint,
  TASK1_BOOK_BOUNDS,
} from "./bookGeometry";

test("fit bounds include the widened outer hard-cover fore-edges without moving Task 1 slots", () => {
  assert.equal(HARD_COVER_FORE_EDGE_OVERHANG, 28);
  assert.equal(HARD_COVER_WIDTH, 748);
  assert.equal(HARD_COVER_HEIGHT, 976);
  assert.equal(COVER_SLOT_CENTER_OFFSET, 364);
  assert.equal(
    TASK1_BOOK_BOUNDS.width,
    DESIGN_SPREAD_WIDTH + HARD_COVER_FORE_EDGE_OVERHANG * 2 + SHADOW_SAFE_ZONE * 2,
  );
  assert.equal(TASK1_BOOK_BOUNDS.height, HARD_COVER_HEIGHT + SHADOW_SAFE_ZONE * 2);
});

test("Task 1 geometry keeps the full physical book within the viewport fit bounds", () => {
  const geometry = calculateBookGeometry(390, 844);

  assert.equal(geometry.bookBoundsWidth, TASK1_BOOK_BOUNDS.width);
  assert.equal(geometry.bookBoundsHeight, TASK1_BOOK_BOUNDS.height);
  assert.ok(geometry.bookScale > 0);
  assert.ok(geometry.bookScale < 1);
});

test("safe-area insets reduce available fit space without changing the physical book bounds", () => {
  const withoutInsets = calculateBookGeometry(1024, 768);
  const withInsets = calculateBookGeometry(1024, 768, { top: 24, right: 12, bottom: 32, left: 12 });

  assert.ok(withInsets.availableWidth < withoutInsets.availableWidth);
  assert.ok(withInsets.availableHeight < withoutInsets.availableHeight);
  assert.equal(withInsets.bookBoundsWidth, withoutInsets.bookBoundsWidth);
  assert.equal(withInsets.bookBoundsHeight, withoutInsets.bookBoundsHeight);
});

test("pointer coordinates are converted from scaled viewport pixels back into fixed book coordinates", () => {
  const rect = { left: 100, top: 50, width: 720, height: 480 };

  assert.deepEqual(clientPointToBookPoint(rect, 460, 290), { x: 720, y: 480 });
  assert.deepEqual(clientPointToBookPoint(rect, 820, 530), { x: 1440, y: 960 });
});
