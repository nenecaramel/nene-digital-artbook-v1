import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../uiCompletion.css", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../book/bookPageRenderer.ts", import.meta.url), "utf8");

test("Task 9 owns one frozen visual token set for the complete UI", () => {
  for (const token of [
    "--nene-stage: #ece9e3",
    "--nene-paper: #f7f4ec",
    "--nene-kraft: #b79a72",
    "--nene-kraft-edge: #9d7f5c",
    "--nene-ink: #28241f",
    "--nene-muted-ink: #756d63",
    "--nene-tab: #e7ddcc",
    "--nene-book-shadow: 0 28px 58px rgba(41, 35, 28, .18), 0 8px 18px rgba(41, 35, 28, .10)",
  ]) {
    assert.ok(css.toLowerCase().includes(token), `missing ${token}`);
  }
});

test("final physical-tab skin remains paper-like without owning physical geometry", () => {
  assert.match(css, /\.physical-tab__visual\s*\{[^}]*background:\s*var\(--nene-tab\)/s);
  assert.match(css, /\.physical-tab__visual\s*\{[^}]*border:\s*0/s);
  assert.match(css, /\.physical-tab__visual\s*\{[^}]*border-radius:\s*1px/s);
  assert.doesNotMatch(css, /\.physical-tab__visual\s*\{[^}]*width:\s*54px/s);
  assert.doesNotMatch(css, /\.physical-tab__visual\s*\{[^}]*display:\s*grid/s);
  assert.match(css, /\.physical-tab\[data-active="true"\] \.physical-tab__visual/);
  assert.doesNotMatch(css, /physical-tabs-portal/);
});

test("final book surfaces use quiet paper/kraft treatments without filtering artwork pixels", () => {
  assert.match(css, /\.book-page--surface-paper \.page-surface/);
  assert.match(css, /\.book-page--surface-kraft \.page-surface/);
  assert.doesNotMatch(css, /\.artwork-image[^}]*filter\s*:/s);
  assert.doesNotMatch(renderer, /image\.style\.filter/);
});

test("speaker and Detail stay viewport UI while the book remains the only stage object", () => {
  assert.match(css, /\.speaker-control\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /\.artwork-detail\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /\.artwork-detail__image\s*\{[^}]*object-fit:\s*contain/s);
  assert.match(css, /body\[data-artwork-detail-open="true"\] \.book-stage\s*\{[^}]*pointer-events:\s*none/s);
});

test("Task 9 explicitly closes the remaining book UI: cover, Index, year, stack, hint and reset shell", () => {
  for (const selector of [
    ".page-cover-title",
    ".page-index-title",
    ".page-index-row",
    ".page-year-number",
    ".paper-stack",
    ".book-hint",
    ".closed-shell__face",
  ]) {
    assert.ok(css.includes(selector), `missing final UI ownership for ${selector}`);
  }
});
