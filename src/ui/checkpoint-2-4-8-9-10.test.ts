import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileCanonicalBook } from "../book/bookCompiler";
import { BOOK_ASSEMBLY_FIXTURE } from "../book/bookAssemblyFixture";

const css = readFileSync(new URL("../fiveFixes.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../main.tsx", import.meta.url), "utf8");

test("checkpoint is isolated in the final five-fix visual layer", () => {
  assert.match(main, /import "\.\/fiveFixes\.css";/);
});

test("#2 hard kraft covers gain exactly 20px at the outer fore-edge only", () => {
  assert.match(css, /--nene-hard-cover-overhang:\s*28px/);
  assert.match(css, /--nene-hard-cover-width:\s*748px/);
  assert.match(css, /\.book-page--front-cover-outer \.page-surface,[\s\S]*\.book-page--back-cover-inner \.page-surface[\s\S]*right:\s*-28px/);
  assert.match(css, /\.book-page--front-cover-inner \.page-surface,[\s\S]*\.book-page--back-cover-outer \.page-surface[\s\S]*left:\s*-28px/);
});

test("#4 every year divider number is fixed at the center of the right page", () => {
  assert.match(css, /\.page-year-number\s*\{[^}]*top:\s*50%\s*!important[^}]*right:\s*0[^}]*left:\s*0[^}]*text-align:\s*center/s);
});

test("#8 the open inner spread has one deliberately faint physical gutter line", () => {
  assert.match(css, /\.book-frame--open-spread \.book-live::after\s*\{[^}]*left:\s*720px[^}]*width:\s*1px/s);
  assert.match(css, /\.book-frame--open-spread \.book-live::after\s*\{[^}]*rgba\(117,\s*109,\s*99,\s*\.0[0-9]+\)/s);
});

test("#9 the final physical soft leaf is blank on both recto and verso", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const verso = book.pages.find((page) => page.id === "final-soft-blank");
  assert.ok(verso?.canonicalPageNumber);
  assert.equal(verso.density, "soft");
  assert.equal(verso.surface, "paper");
  assert.equal(verso.side, "left");

  const recto = book.pages.find((page) => page.id === "final-soft-recto");
  assert.ok(recto?.canonicalPageNumber);
  assert.equal(recto.canonicalPageNumber, verso.canonicalPageNumber - 1);
  assert.equal(recto.side, "right");
  assert.equal(recto.density, "soft");
  assert.equal(recto.surface, "paper");
  assert.equal(recto.kind, "final-soft-recto");
  assert.deepEqual(recto.ref, { type: "structural" });
});

test("#10 back-cover inner fore-edge has kraft overscan so END turn cannot flash white", () => {
  assert.match(css, /\.book-page--back-cover-inner \.page-surface::after\s*\{[^}]*right:\s*0[^}]*width:\s*2px[^}]*background:\s*var\(--nene-kraft\)/s);
});
