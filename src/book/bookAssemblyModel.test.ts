import test from "node:test";
import assert from "node:assert/strict";
import { compileCanonicalBook } from "./bookCompiler";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import {
  INDEX_TAB_SLOT_INDEX,
  YEAR_TAB_FIRST_SLOT_INDEX,
  tabSlotCenterY,
  derivePhysicalTabs,
} from "./bookTabs";
import { paperStackThickness } from "./paperStack";

// Everything the editor can create. The book may use any of them.
const EDITOR_LAYOUTS = new Set(["full", "single", "spread-full", "spread-margin", "blank"]);

test("current fixture covers its layouts and compiler alignment behavior", () => {
  const layouts = new Set(
    BOOK_ASSEMBLY_FIXTURE.years.flatMap((section) =>
      section.layouts.map((layout) => layout.layout),
    ),
  );
  assert.ok(layouts.size > 0);
  for (const layout of layouts) assert.ok(EDITOR_LAYOUTS.has(layout), `unexpected layout ${layout}`);

  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const blankReasons = book.pages
    .filter((page) => page.ref.type === "compiler-blank")
    .map((page) => page.ref.type === "compiler-blank" ? page.ref.reason : null);

  // Blanks may appear before a year, a spread or the end, at most one in a row.
  const isAdded = (page?: (typeof book.pages)[number]) => page?.ref.type === "compiler-blank";
  assert.ok(!book.pages.some((page, index) => isAdded(page) && isAdded(book.pages[index + 1])));
  assert.ok(blankReasons.filter((reason) => reason === "tail-align").length <= 1);
  assert.equal(book.yearRange.start, BOOK_ASSEMBLY_FIXTURE.years[0].year);
  assert.equal(book.yearRange.end, BOOK_ASSEMBLY_FIXTURE.years.at(-1)!.year);
});

test("physical tabs have one identity and pair odd/right recto with following even/left verso", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const tabs = derivePhysicalTabs(book);

  assert.equal(new Set(tabs.map((tab) => tab.id)).size, tabs.length);

  const indexTab = tabs.find((tab) => tab.kind === "index");
  assert.ok(indexTab);
  assert.equal(indexTab.label, "INDEX");
  assert.equal(indexTab.rectoPageId, "index");
  assert.equal(indexTab.rectoCanonicalPageNumber, 3);
  assert.equal(indexTab.versoCanonicalPageNumber, 4);

  const finalTab = tabs.find((tab) => tab.kind === "final");
  assert.ok(finalTab);
  assert.equal(finalTab.label, "END");
  assert.equal(finalTab.versoPageId, "final-soft-blank");
  assert.equal(finalTab.versoCanonicalPageNumber % 2, 0);
  assert.equal(finalTab.rectoCanonicalPageNumber, finalTab.versoCanonicalPageNumber - 1);

  const yearTabs = tabs.filter((tab) => tab.kind === "year");
  assert.equal(yearTabs.length, BOOK_ASSEMBLY_FIXTURE.years.length);
  assert.deepEqual(yearTabs.map((tab) => tab.year), BOOK_ASSEMBLY_FIXTURE.years.map((section) => section.year));

  for (const tab of tabs) {
    const recto = book.pages.find((page) => page.id === tab.rectoPageId);
    const verso = book.pages.find((page) => page.id === tab.versoPageId);
    assert.ok(recto);
    assert.ok(verso);
    assert.equal(recto.side, "right");
    assert.equal(verso.side, "left");
    assert.equal(recto.canonicalPageNumber! % 2, 1);
    assert.equal(verso.canonicalPageNumber! % 2, 0);
    assert.equal(verso.canonicalPageNumber, recto.canonicalPageNumber! + 1);
  }
});

test("structural tab slots bracket year slots without overlap", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const tabs = derivePhysicalTabs(book);
  const centers = tabs.map((tab) => tabSlotCenterY(tab.slotIndex)).sort((a, b) => a - b);

  assert.equal(INDEX_TAB_SLOT_INDEX, YEAR_TAB_FIRST_SLOT_INDEX - 1);
  assert.equal(tabs.find((tab) => tab.kind === "index")?.slotIndex, -1);
  assert.equal(tabs.find((tab) => tab.kind === "final")?.slotIndex, BOOK_ASSEMBLY_FIXTURE.years.length);

  for (let index = 1; index < centers.length; index += 1) {
    assert.ok(centers[index] - centers[index - 1] >= 30);
  }
});

test("PaperStack is exact linear canonical progress with 18px maximum", () => {
  assert.deepEqual(paperStackThickness(0), { left: 0, right: 18 });
  assert.deepEqual(paperStackThickness(0.5), { left: 9, right: 9 });
  assert.deepEqual(paperStackThickness(1), { left: 18, right: 0 });
  assert.deepEqual(paperStackThickness(-1), { left: 0, right: 18 });
  assert.deepEqual(paperStackThickness(2), { left: 18, right: 0 });
  assert.throws(() => paperStackThickness(Number.NaN), /finite/i);
});
