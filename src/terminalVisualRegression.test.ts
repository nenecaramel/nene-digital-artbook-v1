import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reduceBookState } from "./book/bookStateMachine";

const uiCss = readFileSync(new URL("./uiCompletion.css", import.meta.url), "utf8");
const fiveFixesCss = readFileSync(new URL("./fiveFixes.css", import.meta.url), "utf8");
const correctionCss = readFileSync(new URL("./assemblyCorrections.css", import.meta.url), "utf8");
const stylesCss = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
const assemblySource = readFileSync(new URL("./BookAssembly.tsx", import.meta.url), "utf8");

function ruleBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "s"));
  assert.ok(match, `missing CSS rule: ${selector}`);
  return match[1];
}

test("late UI skin does not overwrite physical-tab geometry owned by assembly.css", () => {
  const body = ruleBody(uiCss, ".physical-tab__visual");
  assert.doesNotMatch(body, /(?:^|[;\s])position\s*:/);
  assert.doesNotMatch(body, /(?:^|[;\s])top\s*:/);
  assert.doesNotMatch(body, /(?:^|[;\s])display\s*:/);
  assert.doesNotMatch(body, /(?:^|[;\s])width\s*:/);
  assert.doesNotMatch(body, /(?:^|[;\s])height\s*:/);
  assert.doesNotMatch(body, /(?:^|[;\s])place-items\s*:/);
  assert.doesNotMatch(body, /(?:^|[;\s])transform\s*:/);
});

test("terminal paper-stack styling never deletes the real right stack", () => {
  assert.doesNotMatch(
    fiveFixesCss,
    /\.paper-stack--right[\s\S]{0,700}(?:opacity:\s*0\s*!important|width:\s*0\s*!important)/,
  );
});

test("reopening from the closed back has its own state and no fake kraft base", () => {
  assert.equal(
    reduceBookState("closed-back-left", { type: "OPEN_REQUEST" }).state,
    "opening-back",
  );
  assert.doesNotMatch(
    correctionCss,
    /\.book-frame--opening-front:has\(\.book-page--back-cover-outer\[style\*="display: block"\]\)::before/,
  );
});

test("180-degree reset shell shares current cover geometry and front-cover appearance", () => {
  const trackBody = ruleBody(stylesCss, ".closed-shell-track");
  const shellBody = ruleBody(stylesCss, ".closed-shell");
  const edgeBody = ruleBody(stylesCss, ".closed-shell::before");

  assert.match(trackBody, /left:\s*calc\(var\(--nene-hard-cover-overhang[^)]*\)\s*\*\s*-1\)/);
  assert.match(trackBody, /width:\s*var\(--nene-hard-cover-width/);
  assert.match(shellBody, /width:\s*var\(--nene-hard-cover-width/);
  assert.match(edgeBody, /left:\s*var\(--nene-hard-cover-overhang/);

  assert.match(assemblySource, /className="page-cover-title">NENE<\/span>/);
  assert.match(assemblySource, /className="page-cover-years"/);
  assert.match(assemblySource, /className="page-cover-sticker-placeholder"/);
  assert.match(assemblySource, /className="page-cover-mark">NENE<\/span>/);
});
