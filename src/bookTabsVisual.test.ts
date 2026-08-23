import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const assemblyCss = readFileSync(new URL("./assembly.css", import.meta.url), "utf8");

test("physical tab faces have no independent stack or portal owner", () => {
  assert.doesNotMatch(assemblyCss, /physical-tabs-portal/);
  assert.doesNotMatch(assemblyCss, /\.physical-tab-stack/);
  assert.match(
    assemblyCss,
    /\.physical-tab\[data-owner="leaf-page"\]\s*\{[^}]*z-index:\s*40/s,
  );
});

test("tab visual geometry is anchored by protrusion on the owning page fore-edge", () => {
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
