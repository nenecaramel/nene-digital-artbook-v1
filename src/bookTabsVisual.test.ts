import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const assemblyCss = readFileSync(new URL("./assembly.css", import.meta.url), "utf8");
const personalizationUrl = new URL("./personalization.css", import.meta.url);
const personalizationCss = existsSync(personalizationUrl)
  ? readFileSync(personalizationUrl, "utf8")
  : "";
const pageFlipAdapterSource = readFileSync(new URL("./book/pageFlipAdapter.ts", import.meta.url), "utf8");

test("physical tab faces have no independent stack or portal owner", () => {
  assert.doesNotMatch(assemblyCss, /physical-tabs-portal/);
  assert.doesNotMatch(assemblyCss, /\.physical-tab-stack/);
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-owner="leaf-page"\]\s*\{[^}]*z-index:\s*40/s,
  );
});

test("hidden owner pages expose only their physical tab protrusion", () => {
  assert.match(
    assemblyCss,
    /\.book-page\[data-tab-parked-side\]\[style\*="display: none"\][\s\S]*display:\s*block\s*!important/s,
  );
  assert.match(
    assemblyCss,
    /\.book-page\[data-tab-parked-side="right"\]\[style\*="display: none"\][\s\S]*left:\s*720px\s*!important/s,
  );
  assert.match(
    assemblyCss,
    /\.book-page\[data-tab-parked-side="left"\]\[style\*="display: none"\][\s\S]*left:\s*0\s*!important/s,
  );
  assert.match(
    assemblyCss,
    /\.book-page\[data-tab-parked-side\]\[style\*="display: none"\] > \.page-surface\s*\{[^}]*visibility:\s*hidden/s,
  );
});

test("one physical tab face is visible during forward and reverse leaf turns", () => {
  assert.match(
    assemblyCss,
    /\.book-page\[data-tab-parked-side="right"\]:has\(\+ \.book-page\[style\*="z-index: 5"\] > \.physical-tab\[data-tab-face="verso"\]\)[\s\S]*> \.physical-tab\[data-tab-face="recto"\][\s\S]*visibility:\s*hidden/s,
  );
  assert.match(
    assemblyCss,
    /\.book-page\[style\*="z-index: 5"\]:has\(> \.physical-tab\[data-tab-face="recto"\]\)[\s\S]*\+ \.book-page\[data-tab-parked-side="left"\][\s\S]*> \.physical-tab\[data-tab-face="verso"\][\s\S]*visibility:\s*hidden/s,
  );
});

test("tab visual geometry is anchored by protrusion on the owning page fore-edge", () => {
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-side="right"\]\s*\{[^}]*right:\s*calc\(var\(--tab-protrusion\) \* -1\)/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-side="left"\]\s*\{[^}]*left:\s*calc\(var\(--tab-protrusion\) \* -1\)/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-side="right"\] \.physical-tab__visual\s*\{[^}]*right:\s*0/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-side="left"\] \.physical-tab__visual\s*\{[^}]*left:\s*0/s,
  );
});

test("final tab visuals use variable ~81px widths and face-aware text alignment", () => {
  assert.match(
    assemblyCss,
    /\.physical-tab__visual\s*\{[^}]*width:\s*var\(--tab-visual-width\)[^}]*height:\s*30px/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-side="right"\] \.physical-tab__visual\s*\{[^}]*justify-content:\s*flex-end[^}]*text-align:\s*right/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-side="left"\] \.physical-tab__visual\s*\{[^}]*justify-content:\s*flex-start[^}]*text-align:\s*left/s,
  );
});

test("closed-book tab hit targets stay outside the cover and preserve a 36px minimum", () => {
  assert.match(
    assemblyCss,
    /--tab-hit-width:\s*max\(var\(--tab-protrusion\),\s*calc\(36px \/ var\(--book-scale, 1\)\)\)/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-book-state="closed-front-centered"\]\[data-side="right"\][\s\S]*left:\s*100%[^}]*right:\s*auto/s,
  );
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-book-state="closed-back-left"\]\[data-side="left"\][\s\S]*right:\s*100%[^}]*left:\s*auto/s,
  );
});

test("PageFlip clip reads each physical tab's actual visual width", () => {
  assert.match(pageFlipAdapterSource, /cssNumber\(tab, "--tab-visual-width"\)/);
  assert.doesNotMatch(pageFlipAdapterSource, /const TAB_VISUAL_WIDTH\s*=\s*54/);
});

test("Task 12 makes INDEX YYYY END equally clickable and removes fake jump-sheet CSS", () => {
  assert.match(
    assemblyCss,
    /\.physical-tab\s*\{[^}]*pointer-events:\s*auto[^}]*cursor:\s*pointer/s,
  );
  assert.doesNotMatch(assemblyCss, /data-tab-kind="index"[^}]*pointer-events:\s*none/s);
  assert.doesNotMatch(assemblyCss, /data-tab-kind="final"[^}]*pointer-events:\s*none/s);
  assert.doesNotMatch(assemblyCss, /year-jump-hint|nene-year-hint/);
});

test("tabs use Patrick Hand and the approved seven-label palette without changing geometry", () => {
  assert.match(
    personalizationCss,
    /\.physical-tab__visual\s*\{[^}]*font-family:\s*"Patrick Hand"/s,
  );
  const expected = [
    ["tab:index", "#d8d9f0"],
    ["tab:year:2020", "#f4f4f2"],
    ["tab:year:2023", "#cfe1f3"],
    ["tab:year:2024", "#d1e8e3"],
    ["tab:year:2025", "#f4f4f2"],
    ["tab:year:2026", "#d8d9f0"],
    ["tab:final", "#cfe1f3"],
  ] as const;
  for (const [tabId, color] of expected) {
    assert.match(
      personalizationCss,
      new RegExp(`${tabId.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}[\\s\\S]*background:\\s*${color}`, "s"),
    );
  }
});
