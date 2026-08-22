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

test("open spread keeps both 728x976 hard-cover bases below the 720x960 paper", () => {
  assert.match(
    styles,
    /\.book-frame--open-spread::before,\s*\.book-frame--open-spread::after[\s\S]*?width:\s*728px;[\s\S]*?height:\s*976px;/,
  );
  assert.match(styles, /\.book-frame--open-spread::before\s*\{[\s\S]*?left:\s*-8px;/);
  assert.match(styles, /\.book-frame--open-spread::after\s*\{[\s\S]*?left:\s*720px;/);
});

test("terminal hard turn removes the stationary right hard-cover base", () => {
  assert.match(
    styles,
    /:has\(\.book-page--back-cover-outer:not\(\.--simple\)\[style\*="display: block"\]\)::after[\s\S]*?visibility:\s*hidden;/,
  );
});

test("closed reset shell exposes a recessed white page block between kraft covers", () => {
  assert.match(styles, /--closed-book-depth:\s*24px/);
  assert.match(styles, /\.closed-shell::before[\s\S]*?top:\s*8px;[\s\S]*?left:\s*8px;[\s\S]*?height:\s*960px;/);
  assert.match(styles, /#f7f4ec\s+3px\s+21px/);
  assert.match(styles, /\.closed-shell__face--back[\s\S]*?translateZ\(var\(--closed-book-half-depth\)\)/);
  assert.match(styles, /\.closed-shell__face--front[\s\S]*?rotateY\(180deg\)\s+translateZ\(var\(--closed-book-half-depth\)\)/);
});
