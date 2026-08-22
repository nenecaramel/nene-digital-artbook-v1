import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const stylesPath = fileURLToPath(new URL("../styles.css", import.meta.url));
const styles = readFileSync(stylesPath, "utf8");

test("PageFlip dynamic items remain absolutely positioned during a turn", () => {
  const bookPageRule = styles.match(/\.book-page\s*\{([\s\S]*?)\}/)?.[1] ?? "";
  assert.match(bookPageRule, /position:\s*absolute/);
  assert.doesNotMatch(bookPageRule, /position:\s*relative/);
});
