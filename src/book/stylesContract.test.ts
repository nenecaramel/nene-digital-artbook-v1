import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const stylesPath = fileURLToPath(new URL("../styles.css", import.meta.url));
const styles = readFileSync(stylesPath, "utf8");
const adapterSource = readFileSync(new URL("./pageFlipAdapter.ts", import.meta.url), "utf8");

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

test("terminal hard turn keeps the stationary right base hidden through its completed frame", () => {
  assert.match(
    styles,
    /:has\(\.book-page--back-cover-outer\[style\*="display: block"\]\)::after[\s\S]*?visibility:\s*hidden;/,
  );
  assert.doesNotMatch(styles, /book-page--back-cover-outer:not\(\.--simple\)/);
});

test("closing the opened front cover keeps the right base, then recenters the closed book", () => {
  assert.match(styles, /\.book-frame--closing-front::after/);
  const recenterRule = styles.match(/\.book-frame--moving-front-to-center \.book-live\s*\{([\s\S]*?)\}/)?.[1] ?? "";
  assert.match(recenterRule, /translateX\(-364px\)/);
  assert.match(recenterRule, /420ms/);
});

test("active physical hard faces explicitly hide their own back surface", () => {
  assert.match(
    styles,
    /\.book-page--hard:not\(\.\--simple\)\s*>\s*\.page-surface\s*\{[^}]*backface-visibility:\s*hidden;[^}]*-webkit-backface-visibility:\s*hidden;/s,
  );
});

test("closed reset shell keeps one coplanar kraft face at a time while retaining the recessed page edge", () => {
  assert.match(styles, /--closed-book-depth:\s*24px/);
  assert.match(styles, /\.closed-shell-track[\s\S]*?width:\s*var\(--nene-hard-cover-width,\s*748px\)/);
  assert.match(styles, /\.closed-shell\s*\{[\s\S]*?width:\s*var\(--nene-hard-cover-width,\s*748px\)/);
  assert.match(
    styles,
    /\.closed-shell::before[\s\S]*?top:\s*8px;[\s\S]*?left:\s*var\(--nene-hard-cover-overhang,\s*28px\);[\s\S]*?height:\s*960px;/,
  );
  assert.match(styles, /#f7f4ec\s+3px\s+21px/);
  assert.match(styles, /\.closed-shell__face--back[\s\S]*?transform:\s*translateZ\(0\)/);
  assert.match(styles, /\.closed-shell__face--front[\s\S]*?transform:\s*rotateY\(180deg\)\s+translateZ\(0\)/);
  assert.doesNotMatch(styles, /\.closed-shell__face--(?:back|front)[\s\S]{0,220}translateZ\(var\(--closed-book-half-depth\)\)/);
});

test("duplicate-face correction does not alter any requested shadow settings", () => {
  assert.match(adapterSource, /maxShadowOpacity:\s*0\.2/);
  assert.match(adapterSource, /drawShadow:\s*true/);
  assert.match(
    styles,
    /\.closed-shell__face\s*\{[^}]*box-shadow:\s*\n\s*inset 0 0 0 1px rgba\(157, 127, 92, \.24\),\s*\n\s*0 28px 58px rgba\(41, 35, 28,\.18\),\s*\n\s*0 8px 18px rgba\(41, 35, 28, \.10\);/s,
  );
});
