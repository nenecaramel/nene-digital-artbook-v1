import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const correctionsCss = readFileSync(new URL("./assemblyCorrections.css", import.meta.url), "utf8");
const assemblyCss = readFileSync(new URL("./assembly.css", import.meta.url), "utf8");
const assemblySource = readFileSync(new URL("./BookAssembly.tsx", import.meta.url), "utf8");

test("reverse opening from the closed back uses the real PageFlip hard face only", () => {
  assert.doesNotMatch(correctionsCss, /\.book-frame--opening-front:has\(/);
  assert.doesNotMatch(correctionsCss, /::before\s*\{/);
  assert.doesNotMatch(correctionsCss, /background:\s*#b79a72/);
});

test("whole-book reset proxy carries the same physical tabs while the real book is hidden", () => {
  assert.match(assemblySource, /ASSEMBLY_TABS\.map\(\(tab\)\s*=>/);
  assert.match(assemblySource, /closed-shell__tabs--back/);
  assert.match(assemblySource, /closed-shell__tabs--front/);
  assert.match(assemblySource, /--tab-protrusion/);
  assert.match(assemblySource, /--tab-visual-width/);
  assert.match(assemblyCss, /\.closed-shell-tab\s*\{/);
  assert.match(
    assemblyCss,
    /\.closed-shell__tabs--back \.closed-shell-tab[\s\S]*?left:\s*calc\(var\(--nene-hard-cover-overhang, 28px\) - var\(--tab-protrusion\)\)/,
  );
  assert.match(
    assemblyCss,
    /\.closed-shell__tabs--front \.closed-shell-tab[\s\S]*?right:\s*calc\(var\(--nene-hard-cover-overhang, 28px\) - var\(--tab-protrusion\)\)/,
  );
});
