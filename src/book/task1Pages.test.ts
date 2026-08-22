import test from "node:test";
import assert from "node:assert/strict";
import { TASK1_PAGES } from "./task1Pages";

test("Task 1 models the visible faces needed for continuous front-open and back-close spreads", () => {
  assert.deepEqual(
    TASK1_PAGES.map((page) => [page.id, page.density, page.role]),
    [
      ["front-cover-outer", "hard", "front-cover-outer"],
      ["front-cover-inner", "hard", "front-cover-inner"],
      ["title-recto", "hard", "title-recto"],
      ["title-verso", "hard", "title-verso"],
      ["soft-a-front", "soft", "soft"],
      ["soft-a-back", "soft", "soft"],
      ["soft-b-front", "soft", "soft"],
      ["final-soft-blank", "soft", "final-soft-blank"],
      ["back-cover-inner", "hard", "back-cover-inner"],
      ["back-cover-outer", "hard", "back-cover-outer"],
    ],
  );
});

test("paper color and physical density are independent concepts", () => {
  const title = TASK1_PAGES.find((page) => page.id === "title-recto");
  const front = TASK1_PAGES.find((page) => page.id === "front-cover-outer");

  assert.equal(title?.density, "hard");
  assert.equal(title?.surface, "paper");
  assert.equal(front?.density, "hard");
  assert.equal(front?.surface, "kraft");
});
