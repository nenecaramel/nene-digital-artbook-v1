import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ASSEMBLY_BOOK,
  ASSEMBLY_PAGE_DESCRIPTORS,
  ASSEMBLY_TABS,
  currentAnchorForEnginePageIndex,
  hintForBook,
  RETURN_HINT,
  TURN_HINT,
} from "./BookAssembly";
import { paperStackThickness } from "./book/paperStack";

const assemblySource = readFileSync(new URL("./BookAssembly.tsx", import.meta.url), "utf8");

test("BookAssembly is driven by one compiled canonical fixture book", () => {
  assert.deepEqual(
    ASSEMBLY_PAGE_DESCRIPTORS.map((page) => page.id),
    ASSEMBLY_BOOK.pages.map((page) => page.id),
  );
  assert.equal(ASSEMBLY_TABS.filter((tab) => tab.kind === "index").length, 1);
  assert.equal(ASSEMBLY_TABS.filter((tab) => tab.kind === "final").length, 1);
  assert.equal(
    ASSEMBLY_TABS.filter((tab) => tab.kind === "year").length,
    ASSEMBLY_BOOK.indexEntries.length,
  );
});

test("stable engine page indices resolve canonical anchors and PaperStack consumes their progress", () => {
  for (const anchor of ASSEMBLY_BOOK.anchors) {
    const resolved = currentAnchorForEnginePageIndex(ASSEMBLY_BOOK, anchor.enginePageIndex);
    assert.equal(resolved?.id, anchor.id);
    assert.deepEqual(paperStackThickness(resolved!.bookProgress), {
      left: 18 * resolved!.bookProgress,
      right: 18 * (1 - resolved!.bookProgress),
    });
  }

  assert.equal(currentAnchorForEnginePageIndex(ASSEMBLY_BOOK, -1), null);
});

test("Task 12 uses canonical real-turn navigation and removes the fake far-jump path", () => {
  assert.match(assemblySource, /planAnchorJump/);
  assert.match(assemblySource, /targetAnchorForTab/);
  assert.match(assemblySource, /setFlippingTime\(plan\.turnMs\)/);
  assert.doesNotMatch(assemblySource, /FAR_HINT_MS|JumpHint|setJumpHint|year-jump-hint/);
  assert.doesNotMatch(assemblySource, /turnToPage\(plan\.targetEnginePageIndex\)/);
});

test("hints appear only on the first spread and the closed back cover", () => {
  assert.equal(hintForBook("closed-front-centered", 0), null);
  assert.equal(hintForBook("opening-front", 1), null);
  assert.equal(hintForBook("open-spread", 1), TURN_HINT);
  assert.equal(hintForBook("open-spread", 3), null);
  assert.equal(hintForBook("closed-back-left", ASSEMBLY_PAGE_DESCRIPTORS.length - 1), RETURN_HINT);
  assert.equal(hintForBook("rotating-to-right", ASSEMBLY_PAGE_DESCRIPTORS.length - 1), null);
});
