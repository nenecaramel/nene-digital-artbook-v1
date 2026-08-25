import test from "node:test";
import assert from "node:assert/strict";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import { compileCanonicalBook } from "./bookCompiler";
import {
  activeYearForAnchor,
  indexRows,
  planAnchorJump,
  targetAnchorForTab,
} from "./bookNavigation";
import { derivePhysicalTabs } from "./bookTabs";
import type { LogicalAnchor } from "./bookModel";

function anchor(id: string, enginePageIndex: number, year: number | null): LogicalAnchor {
  return {
    id,
    kind: year === null ? "index" : "content",
    leftPageId: `${id}:left`,
    rightPageId: `${id}:right`,
    enginePageIndex,
    year,
    layoutIds: [],
    artworkIds: [],
    bookProgress: 0,
  };
}

test("anchor jump planning uses real 800ms turns for 1-2 spreads and real 280ms turns for farther jumps", () => {
  const anchors = [
    anchor("a0", 1, 2020),
    anchor("a1", 3, 2020),
    anchor("a2", 5, 2021),
    anchor("a3", 7, 2021),
    anchor("a4", 9, 2022),
  ];

  assert.deepEqual(planAnchorJump(anchors[0], anchors[1], anchors), {
    mode: "near",
    direction: "next",
    distance: 1,
    turns: 1,
    turnMs: 800,
    targetAnchorId: "a1",
    targetEnginePageIndex: 3,
  });

  assert.deepEqual(planAnchorJump(anchors[3], anchors[1], anchors), {
    mode: "near",
    direction: "previous",
    distance: 2,
    turns: 2,
    turnMs: 800,
    targetAnchorId: "a1",
    targetEnginePageIndex: 3,
  });

  assert.deepEqual(planAnchorJump(anchors[0], anchors[4], anchors), {
    mode: "far",
    direction: "next",
    distance: 4,
    turns: 4,
    turnMs: 280,
    targetAnchorId: "a4",
    targetEnginePageIndex: 9,
  });
});

test("INDEX, year, and END tabs resolve through canonical anchors", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const tabs = derivePhysicalTabs(book);

  const indexTab = tabs.find((tab) => tab.kind === "index")!;
  const yearTab = tabs.find((tab) => tab.kind === "year" && tab.year === 2024)!;
  const endTab = tabs.find((tab) => tab.kind === "final")!;

  const indexTarget = targetAnchorForTab(book, indexTab);
  const yearTarget = targetAnchorForTab(book, yearTab);
  const endTarget = targetAnchorForTab(book, endTab);

  assert.equal(indexTarget.kind, "index");
  assert.equal(yearTarget.kind, "year-divider");
  assert.equal(yearTarget.year, 2024);
  assert.equal(endTarget.rightPageId, endTab.rectoPageId);
  assert.equal(endTarget.enginePageIndex, book.pageIndexById[endTab.rectoPageId] - 1);
});

test("active year exists only for settled open divider/content anchors", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const year = book.anchors.find((item) => item.kind === "year-divider" && item.year === 2024)!;
  const content = book.anchors.find((item) => item.kind === "content" && item.year === 2020)!;
  const index = book.anchors.find((item) => item.kind === "index")!;
  const tail = book.anchors.find((item) => item.kind === "tail")!;

  assert.equal(activeYearForAnchor(year, "open-spread"), 2024);
  assert.equal(activeYearForAnchor(content, "open-spread"), 2020);
  assert.equal(activeYearForAnchor(index, "open-spread"), null);
  assert.equal(activeYearForAnchor(tail, "open-spread"), null);
  assert.equal(activeYearForAnchor(year, "closed-front-centered"), null);
  assert.equal(activeYearForAnchor(year, "closed-back-left"), null);
});

test("Index rows mirror compiler indexEntries and pad only single-digit page numbers", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  assert.deepEqual(
    indexRows(book),
    book.indexEntries.map((entry) => ({
      year: entry.year,
      pageNumber: entry.canonicalPageNumber,
      pageLabel: entry.canonicalPageNumber < 10
        ? `0${entry.canonicalPageNumber}`
        : String(entry.canonicalPageNumber),
      anchorId: entry.anchorId,
    })),
  );
});
