import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { BOOK_ASSEMBLY_FIXTURE } from "./book/bookAssemblyFixture";
import { compileCanonicalBook } from "./book/bookCompiler";
import { derivePhysicalTabs } from "./book/bookTabs";

const mainSource = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");
const shellProxySource = readFileSync(new URL("./shellTabProxy.ts", import.meta.url), "utf8");
const tabCssUrl = new URL("./indexTabPersonalization.css", import.meta.url);
const tabCss = existsSync(tabCssUrl) ? readFileSync(tabCssUrl, "utf8") : "";

const tabs = derivePhysicalTabs(compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE));

function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tabCss.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "s"));
  assert.ok(match, `missing CSS rule: ${selector}`);
  return match[1];
}

test("physical tabs remain exactly INDEX, 2020, 2023, 2024, 2025, 2026, END", () => {
  assert.deepEqual(tabs.map((tab) => tab.label), [
    "INDEX",
    "2020",
    "2023",
    "2024",
    "2025",
    "2026",
    "END",
  ]);
});

test("tab labels use Patrick Hand without synthetic active bolding", () => {
  assert.match(mainSource, /indexTabPersonalization\.css/);
  assert.match(tabCss, /family=Patrick\+Hand/);

  const base = ruleBody(".physical-tab__visual");
  assert.match(base, /font-family:\s*"Patrick Hand",\s*cursive/);
  assert.match(base, /font-weight:\s*400/);
  assert.match(base, /font-synthesis:\s*none/);

  const active = ruleBody('.physical-tab[data-active="true"] .physical-tab__visual');
  assert.match(active, /font-weight:\s*400/);
});

test("seven logical tabs use the approved purple-white-blue-green-white-purple-blue palette", () => {
  const expected = [
    ['.physical-tab[data-tab-kind="index"] .physical-tab__visual', "#D8D9F0"],
    ['.physical-tab[data-year="2020"] .physical-tab__visual', "#F4F4F2"],
    ['.physical-tab[data-year="2023"] .physical-tab__visual', "#CFE1F3"],
    ['.physical-tab[data-year="2024"] .physical-tab__visual', "#D1E8E3"],
    ['.physical-tab[data-year="2025"] .physical-tab__visual', "#F4F4F2"],
    ['.physical-tab[data-year="2026"] .physical-tab__visual', "#D8D9F0"],
    ['.physical-tab[data-tab-kind="final"] .physical-tab__visual', "#CFE1F3"],
  ] as const;

  for (const [selector, color] of expected) {
    assert.match(ruleBody(selector), new RegExp(`background:\\s*${color}`, "i"));
  }
});

test("180-degree reset tab proxy carries the same tab identity and palette", () => {
  assert.match(shellProxySource, /leaf\.dataset\.tabKind\s*=\s*tab\.kind/);
  assert.match(
    shellProxySource,
    /if \(tab\.year !== null\) leaf\.dataset\.year\s*=\s*String\(tab\.year\)/,
  );

  const expected = [
    ['.closed-shell-tab-leaf[data-tab-kind="index"] .closed-shell-tab-face', "#D8D9F0"],
    ['.closed-shell-tab-leaf[data-year="2020"] .closed-shell-tab-face', "#F4F4F2"],
    ['.closed-shell-tab-leaf[data-year="2023"] .closed-shell-tab-face', "#CFE1F3"],
    ['.closed-shell-tab-leaf[data-year="2024"] .closed-shell-tab-face', "#D1E8E3"],
    ['.closed-shell-tab-leaf[data-year="2025"] .closed-shell-tab-face', "#F4F4F2"],
    ['.closed-shell-tab-leaf[data-year="2026"] .closed-shell-tab-face', "#D8D9F0"],
    ['.closed-shell-tab-leaf[data-tab-kind="final"] .closed-shell-tab-face', "#CFE1F3"],
  ] as const;

  for (const [selector, color] of expected) {
    assert.match(ruleBody(selector), new RegExp(`background:\\s*${color}`, "i"));
  }
});

test("tab personalization changes no physical geometry, clipping, texture, or shadows", () => {
  assert.doesNotMatch(
    tabCss,
    /(?:^|[;{]\s*)(?:position|top|right|bottom|left|width|height|transform|clip-path|-webkit-clip-path|box-shadow|background-image)\s*:/m,
  );
  assert.doesNotMatch(tabCss, /--tab-|paper-stack|drawShadow|maxShadowOpacity|stf__/);
});
