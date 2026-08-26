import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const rendererSource = readFileSync(new URL("./book/bookPageRenderer.ts", import.meta.url), "utf8");
const mainSource = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");
const handwritingCssUrl = new URL("./innerPageHandwriting.css", import.meta.url);
const handwritingCss = existsSync(handwritingCssUrl)
  ? readFileSync(handwritingCssUrl, "utf8")
  : "";
const structuralRenderer = rendererSource.match(
  /function renderStructuralSurface[\s\S]*?export function buildCanonicalPageDescriptors/,
)?.[0] ?? "";

test("title recto shows the latest year without changing the NENE mark", () => {
  const titleBlock = structuralRenderer.match(/case "title-recto"[\s\S]*?break;/)?.[0] ?? "";
  assert.match(titleBlock, /page-title-mark", "NENE"/);
  assert.match(titleBlock, /page-title-year", String\(book\.yearRange\.end\)/);
  assert.doesNotMatch(titleBlock, /book\.yearRange\.start/);
});

test("END recto carries only the approved final note", () => {
  const finalBlock = structuralRenderer.match(/case "final-soft-recto"[\s\S]*?break;/)?.[0] ?? "";
  assert.match(finalBlock, /page-final-note", "still drawing\.\.\."/);
  assert.doesNotMatch(finalBlock, /made by|2020|2026/);
});

test("year dividers and final note use the Nanum pencil skin", () => {
  assert.match(mainSource, /innerPageHandwriting\.css/);
  assert.match(handwritingCss, /family=Nanum\+Pen\+Script/);
  assert.match(
    handwritingCss,
    /\.page-year-number\s*\{[^}]*font-family:\s*"Nanum Pen Script"[^}]*font-size:\s*74px[^}]*color:\s*rgba\(58, 54, 51, \.78\)[^}]*text-shadow:\s*\.16px \.22px rgba\(49, 45, 42, \.10\)[^}]*mix-blend-mode:\s*multiply/s,
  );
  assert.match(
    handwritingCss,
    /\.page-final-note\s*\{[^}]*right:\s*92px[^}]*bottom:\s*108px[^}]*font-family:\s*"Nanum Pen Script"[^}]*font-size:\s*34px[^}]*color:\s*rgba\(65, 60, 56, \.78\)[^}]*rotate\(-1deg\)[^}]*mix-blend-mode:\s*multiply/s,
  );
});

test("inner handwriting skin stays away from frozen mechanics and tabs", () => {
  assert.doesNotMatch(
    handwritingCss,
    /physical-tab|closed-shell-tab|drawShadow|maxShadowOpacity|clip-path|paper-stack|book-live|stf__/,
  );
});
