import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const stylesPath = fileURLToPath(new URL("../styles.css", import.meta.url));
const hardShadowPolicyPath = fileURLToPath(
  new URL("../hardPageShadowPolicy.css", import.meta.url),
);
const styles = readFileSync(stylesPath, "utf8");
const hardShadowPolicy = readFileSync(hardShadowPolicyPath, "utf8");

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
  const terminalBaseRule =
    styles.match(
      /\.book-frame--open-spread:has\(\.book-page--back-cover-outer\[style\*="display: block"\]\)::after\s*\{[\s\S]*?\}/,
    )?.[0] ?? "";
  assert.match(terminalBaseRule, /visibility:\s*hidden/);
  assert.doesNotMatch(terminalBaseRule, /:not\(\.--simple\)/);
});

test("closing the opened front cover keeps the right base, then recenters the closed book", () => {
  assert.match(styles, /\.book-frame--closing-front::after/);
  const recenterRule = styles.match(/\.book-frame--moving-front-to-center \.book-live\s*\{([\s\S]*?)\}/)?.[1] ?? "";
  assert.match(recenterRule, /translateX\(-364px\)/);
  assert.match(recenterRule, /420ms/);
});

test("hard-page gradient wash is removed while outer-shadow geometry stays dynamic", () => {
  const innerRule = hardShadowPolicy.match(/\.page-flip-engine-root \.stf__hardInnerShadow\s*\{([\s\S]*?)\}/)?.[1] ?? "";
  const outerRule = hardShadowPolicy.match(/\.page-flip-engine-root \.stf__hardShadow\s*\{([\s\S]*?)\}/)?.[1] ?? "";

  assert.match(innerRule, /display:\s*none\s*!important/);
  assert.match(outerRule, /background:\s*transparent\s*!important/);
  assert.match(outerRule, /box-shadow:\s*inset -30px 0 30px -28px rgba\(41, 35, 28, \.28\)\s*!important/);
  assert.doesNotMatch(outerRule, /width:/);
  assert.doesNotMatch(outerRule, /transform:/);
  assert.doesNotMatch(outerRule, /left:/);
  assert.match(
    hardShadowPolicy,
    /\.book-page--surface-kraft:not\(\.--simple\)[\s\S]*?\.page-surface\s*\{[\s\S]*?inset 0 0 0 1px/,
  );
  assert.doesNotMatch(hardShadowPolicy, /\.stf__outerShadow/);
  assert.doesNotMatch(hardShadowPolicy, /\.stf__innerShadow/);
  assert.doesNotMatch(hardShadowPolicy, /linear-gradient/);
  assert.match(styles, /\.book-page--surface-kraft\.--simple \.page-surface[\s\S]*?box-shadow:/);
});

test("closed reset shell exposes a recessed white page block between kraft covers", () => {
  assert.match(styles, /--closed-book-depth:\s*24px/);
  assert.match(styles, /\.closed-shell::before[\s\S]*?top:\s*8px;[\s\S]*?left:\s*8px;[\s\S]*?height:\s*960px;/);
  assert.match(styles, /#f7f4ec\s+3px\s+21px/);
  assert.match(styles, /\.closed-shell__face--back[\s\S]*?translateZ\(var\(--closed-book-half-depth\)\)/);
  assert.match(styles, /\.closed-shell__face--front[\s\S]*?rotateY\(180deg\)\s+translateZ\(var\(--closed-book-half-depth\)\)/);
});
