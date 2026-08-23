import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const assemblyCss = readFileSync(new URL("./assembly.css", import.meta.url), "utf8");
const baseCss = readFileSync(new URL("./styles.css", import.meta.url), "utf8");

test("buried physical tabs live behind page content on left/right book stacks, never in a floating portal", () => {
  assert.doesNotMatch(assemblyCss, /physical-tabs-portal/);
  assert.match(assemblyCss, /\.physical-tab-stack\s*\{/);
  assert.match(assemblyCss, /\.physical-tab-stack--left\s*\{[^}]*left:\s*0/s);
  assert.match(assemblyCss, /\.physical-tab-stack--right\s*\{[^}]*left:\s*1440px/s);
  assert.match(assemblyCss, /\.physical-tab-stack\s*\{[^}]*z-index:\s*1/s);
  assert.match(baseCss, /\.book-live\s*\{[^}]*z-index:\s*2/s);
});

test("tab stacks follow the exact closed-front slot translation instead of floating at spread edges", () => {
  assert.match(
    assemblyCss,
    /\.book-frame--closed-front-centered \.physical-tab-stack\s*\{[^}]*transform:\s*translateX\(-364px\)/s,
  );
  assert.match(
    assemblyCss,
    /\.book-frame--moving-to-right-slot \.physical-tab-stack\s*\{[^}]*transform:\s*translateX\(0\)[^}]*transition:\s*transform 420ms cubic-bezier\(\.22,\.61,\.36,1\)/s,
  );
  assert.match(
    assemblyCss,
    /\.book-frame--moving-front-to-center \.physical-tab-stack\s*\{[^}]*transform:\s*translateX\(-364px\)[^}]*transition:\s*transform 420ms cubic-bezier\(\.22,\.61,\.36,1\)/s,
  );
});

test("tab visual geometry is anchored by protrusion on the real fore-edge", () => {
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
