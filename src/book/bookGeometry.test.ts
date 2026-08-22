import test from "node:test";
import assert from "node:assert/strict";
import {
  BOOK_X_LEFT_SLOT,
  BOOK_X_RIGHT_SLOT,
  calculateBookGeometry,
  TASK1_BOOK_BOUNDS,
} from "./bookGeometry";

test("Task 1 geometry keeps the full spread within the fit bounds", () => {
  const geometry = calculateBookGeometry(390, 844);

  assert.equal(geometry.bookBoundsWidth, TASK1_BOOK_BOUNDS.width);
  assert.equal(geometry.bookBoundsHeight, TASK1_BOOK_BOUNDS.height);
  assert.ok(geometry.bookScale > 0);
  assert.ok(geometry.bookScale < 1);
});

test("Task 1 geometry preserves the fixed left/right slot anchors", () => {
  assert.equal(BOOK_X_RIGHT_SLOT, 364);
  assert.equal(BOOK_X_LEFT_SLOT, -364);
});

test("safe-area insets reduce available fit space without changing the design bounds", () => {
  const withoutInsets = calculateBookGeometry(1024, 768);
  const withInsets = calculateBookGeometry(1024, 768, { top: 24, right: 12, bottom: 32, left: 12 });

  assert.ok(withInsets.availableWidth < withoutInsets.availableWidth);
  assert.ok(withInsets.availableHeight < withoutInsets.availableHeight);
  assert.equal(withInsets.bookBoundsWidth, withoutInsets.bookBoundsWidth);
  assert.equal(withInsets.bookBoundsHeight, withoutInsets.bookBoundsHeight);
});
