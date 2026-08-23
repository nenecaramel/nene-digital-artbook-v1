import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const assemblyCss = readFileSync(new URL("./assembly.css", import.meta.url), "utf8");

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

test("Task 12 makes INDEX YYYY END equally clickable and removes fake jump-sheet CSS", () => {
  assert.match(
    assemblyCss,
    /\.physical-tab\s*\{[^}]*pointer-events:\s*auto[^}]*cursor:\s*pointer/s,
  );
  assert.doesNotMatch(assemblyCss, /data-tab-kind="index"[^}]*pointer-events:\s*none/s);
  assert.doesNotMatch(assemblyCss, /data-tab-kind="final"[^}]*pointer-events:\s*none/s);
  assert.doesNotMatch(assemblyCss, /year-jump-hint|nene-year-hint/);
});
