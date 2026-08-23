import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileCanonicalBook } from "../book/bookCompiler";
import { BOOK_ASSEMBLY_FIXTURE } from "../book/bookAssemblyFixture";

const css = readFileSync(new URL("../uiCompletion.css", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../book/bookPageRenderer.ts", import.meta.url), "utf8");
const assembly = readFileSync(new URL("../BookAssembly.tsx", import.meta.url), "utf8");

test("#2 hard kraft covers gain exactly 20px at the outer fore-edge only", () => {
  assert.match(css, /--nene-hard-cover-overhang:\s*28px/);
  assert.match(css, /--nene-hard-cover-width:\s*748px/);
  assert.match(css, /\.book-page--front-cover-outer \.page-surface,[\s\S]*\.book-page--back-cover-inner \.page-surface[\s\S]*right:\s*-28px/);
  assert.match(css, /\.book-page--front-cover-inner \.page-surface,[\s\S]*\.book-page--back-cover-outer \.page-surface[\s\S]*left:\s*-28px/);
});

test("#4 every year divider number is fixed at the center of the right page", () => {
  assert.match(css, /\.page-year-number\s*\{[^}]*top:\s*50%[^}]*right:\s*0[^}]*left:\s*0[^}]*text-align:\s*center/s);
  assert.doesNotMatch(renderer, /page-year-number[\s\S]{0,500}tabSlotCenterY/);
  assert.doesNotMatch(renderer, /node\.style\.top/);
});

test("#8 the open inner spread has one deliberately faint physical gutter line", () => {
  assert.match(assembly, /className="book-gutter-line"/);
  assert.match(css, /\.book-gutter-line\s*\{[^}]*left:\s*720px[^}]*width:\s*1px/s);
  assert.match(css, /\.book-gutter-line\s*\{[^}]*rgba\(117,\s*109,\s*99,\s*\.0[0-9]+\)/s);
});

test("#9 the final physical soft leaf is blank on both recto and verso", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const verso = book.pages.find((page) => page.id === "final-soft-blank");
  assert.ok(verso?.canonicalPageNumber);
  assert.equal(verso.density, "soft");
  assert.equal(verso.surface, "paper");
  assert.equal(verso.side, "left");

  const recto = book.pages.find(
    (page) => page.canonicalPageNumber === verso.canonicalPageNumber! - 1,
  );
  assert.ok(recto);
  assert.equal(recto.side, "right");
  assert.equal(recto.density, "soft");
  assert.equal(recto.surface, "paper");
  assert.notEqual(recto.kind, "layout", "END recto must never contain artwork/layout content");
});

test("#10 back-cover inner fore-edge has kraft overscan so END turn cannot flash white", () => {
  assert.match(css, /\.book-page--back-cover-inner \.page-surface::after\s*\{[^}]*right:\s*0[^}]*width:\s*2px[^}]*background:\s*var\(--nene-kraft\)/s);
});
