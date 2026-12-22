import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { BOOK_ASSEMBLY_FIXTURE } from "./book/bookAssemblyFixture";
import { compileCanonicalBook } from "./book/bookCompiler";
import { derivePhysicalTabs, yearTabTones } from "./book/bookTabs";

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

test("physical tabs are INDEX, every year of the book in order, then END", () => {
  assert.deepEqual(tabs.map((tab) => tab.label), [
    "INDEX",
    ...BOOK_ASSEMBLY_FIXTURE.years.map((section) => String(section.year)),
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

const PALETTE = { purple: "#D8D9F0", white: "#F4F4F2", blue: "#CFE1F3", green: "#D1E8E3" } as const;

test("each tone keeps its approved color on the page tab and on the reset proxy", () => {
  for (const [tone, color] of Object.entries(PALETTE)) {
    for (const selector of [
      `.physical-tab[data-tab-tone="${tone}"] .physical-tab__visual`,
      `.closed-shell-tab-leaf[data-tab-tone="${tone}"] .closed-shell-tab-face`,
    ]) {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      assert.match(tabCss, new RegExp(`${escaped}[^{}]*\\{[^}]*background:\\s*${color}`, "i"));
    }
  }
});

test("existing years keep the tones that were picked for them", () => {
  assert.deepEqual(yearTabTones([2020, 2021, 2023, 2024, 2025, 2026]), [
    "white", "green", "blue", "green", "white", "purple",
  ]);
  assert.equal(tabs[0].tone, "purple");
  assert.equal(tabs.at(-1)!.tone, "blue");
});

test("a new year picks a tone that differs from both neighbors", () => {
  for (const years of [
    [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027],
    [2026, 2027, 2028, 2029, 2030],
    [2015],
  ]) {
    const tones = ["purple", ...yearTabTones(years), "blue"];
    years.forEach((year, index) => {
      if (year >= 2020 && year <= 2026 && year !== 2022) return;
      assert.notEqual(tones[index + 1], tones[index], `${year} matches the tab above`);
      assert.notEqual(tones[index + 1], tones[index + 2], `${year} matches the tab below`);
    });
  }
});

test("180-degree reset tab proxy carries the same tab identity and tone", () => {
  assert.match(shellProxySource, /leaf\.dataset\.tabKind\s*=\s*tab\.kind/);
  assert.match(shellProxySource, /leaf\.dataset\.tabTone\s*=\s*tab\.tone/);
  assert.match(
    shellProxySource,
    /if \(tab\.year !== null\) leaf\.dataset\.year\s*=\s*String\(tab\.year\)/,
  );
});

test("tab personalization changes no physical geometry, clipping, texture, or shadows", () => {
  assert.doesNotMatch(
    tabCss,
    /(?:^|[;{]\s*)(?:position|top|right|bottom|left|width|height|transform|clip-path|-webkit-clip-path|box-shadow|background-image)\s*:/m,
  );
  assert.doesNotMatch(tabCss, /--tab-|paper-stack|drawShadow|maxShadowOpacity|stf__/);
});
