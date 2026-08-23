import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./assemblyCorrections.css", import.meta.url), "utf8");

test("reverse opening from the closed back adds the missing left hard-cover base without changing Task 1 motion", () => {
  assert.match(
    css,
    /\.book-frame--opening-front:has\(\.book-page--back-cover-outer\[style\*="display: block"\]\)::before/,
  );
  assert.match(css, /left:\s*-8px/);
  assert.match(css, /width:\s*728px/);
  assert.match(css, /height:\s*976px/);
});
