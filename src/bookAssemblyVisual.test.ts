import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./assemblyCorrections.css", import.meta.url), "utf8");

test("reverse opening from the closed back uses the real PageFlip hard face only", () => {
  assert.doesNotMatch(css, /\.book-frame--opening-front:has\(/);
  assert.doesNotMatch(css, /::before\s*\{/);
  assert.doesNotMatch(css, /background:\s*#b79a72/);
});
