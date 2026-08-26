import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileCanonicalBook } from "../book/bookCompiler";
import { BOOK_ASSEMBLY_FIXTURE } from "../book/bookAssemblyFixture";

const css = readFileSync(new URL("../fiveFixes.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../main.tsx", import.meta.url), "utf8");
const adapter = readFileSync(new URL("../book/pageFlipAdapter.ts", import.meta.url), "utf8");

function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "s"));
  assert.ok(match, `missing CSS rule: ${selector}`);
  return match[1];
}

test("checkpoint is isolated in the final five-fix visual layer", () => {
  assert.match(main, /import "\.\/fiveFixes\.css";/);
});

test("#2 hard kraft covers gain exactly 20px at the outer fore-edge only", () => {
  assert.match(css, /--nene-hard-cover-overhang:\s*28px/);
  assert.match(css, /--nene-hard-cover-width:\s*748px/);
  assert.match(css, /\.book-page--front-cover-outer \.page-surface,[\s\S]*\.book-page--back-cover-inner \.page-surface[\s\S]*right:\s*-28px/);
  assert.match(css, /\.book-page--front-cover-inner \.page-surface,[\s\S]*\.book-page--back-cover-outer \.page-surface[\s\S]*left:\s*-28px/);
});

test("#4 every year divider number is fixed at the center of the right page", () => {
  assert.match(css, /\.page-year-number\s*\{[^}]*top:\s*50%\s*!important[^}]*right:\s*0[^}]*left:\s*0[^}]*text-align:\s*center/s);
});

test("#8 gutter is page-local so a turning sheet can physically cover it", () => {
  assert.match(css, /\.book-frame--open-spread \.book-live::after\s*\{[^}]*content:\s*none\s*!important/s);
  assert.match(css, /\.book-frame--open-spread \.book-page--surface-paper\.\--left \.page-surface::after/s);
  assert.match(css, /\.book-frame--open-spread \.book-page--surface-paper\.\--right \.page-surface::after/s);
  assert.match(css, /\.book-page--surface-paper\.\--left \.page-surface::after\s*\{[^}]*right:\s*0/s);
  assert.match(css, /\.book-page--surface-paper\.\--right \.page-surface::after\s*\{[^}]*left:\s*0/s);
  assert.match(css, /rgba\(117,\s*109,\s*99,\s*\.0[0-4][0-9]\)/);
});

test("#9 the final physical soft leaf is blank on both recto and verso", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const verso = book.pages.find((page) => page.id === "final-soft-blank");
  assert.ok(verso?.canonicalPageNumber);
  assert.equal(verso.density, "soft");
  assert.equal(verso.surface, "paper");
  assert.equal(verso.side, "left");

  const recto = book.pages.find((page) => page.id === "final-soft-recto");
  assert.ok(recto?.canonicalPageNumber);
  assert.equal(recto.canonicalPageNumber, verso.canonicalPageNumber - 1);
  assert.equal(recto.side, "right");
  assert.equal(recto.density, "soft");
  assert.equal(recto.surface, "paper");
  assert.equal(recto.kind, "final-soft-recto");
  assert.deepEqual(recto.ref, { type: "structural" });
});

test("#10 keeps the real right stack but contains it under the hard board once inside back cover is revealed", () => {
  assert.doesNotMatch(css, /\.book-page--back-cover-inner \.page-surface::after/);
  assert.doesNotMatch(css, /\.paper-stack--right[\s\S]{0,300}width:\s*0/);
  assert.doesNotMatch(css, /\.paper-stack--right[\s\S]{0,300}opacity:\s*0\s*!important/);

  const finalStackRule = ruleBody(
    '.book-frame--open-spread:has(.book-page--back-cover-inner[style*="display: block"]) .paper-stack--right',
  );
  assert.match(finalStackRule, /opacity:\s*1/);
  assert.match(finalStackRule, /right:\s*0/);
  assert.match(finalStackRule, /clip-path:\s*inset\(0\)/);
  assert.doesNotMatch(finalStackRule, /width:\s*0|box-shadow\s*:/);

  assert.doesNotMatch(
    css,
    /\.book-frame--open-spread:has\(\.book-page--back-cover-inner\[style\*="display: block"\]\)::after\s*\{[^}]*z-index/s,
  );
});

test("#10 preserves the full END flipping leaf and extends only the bottom inside-back-cover polygon", () => {
  assert.doesNotMatch(
    css,
    /\.book-frame--open-spread \.book-page--back-cover-inner\[style\*="clip-path: polygon"\][\s\S]*clip-path:\s*inset\([^}]*!important/,
  );
  assert.match(adapter, /applyTerminalBackCoverBottomClip/);
  assert.match(
    adapter,
    /applyTerminalBackCoverBottomClip\(\s*render\.bottomPage,\s*pageWidth,\s*terminalParkedFinalTabBand\(host,\s*flippingElement,\s*TAB_VISUAL_HEIGHT\),\s*\)/s,
  );
  assert.doesNotMatch(adapter, /visibleTerminalTabBand/);
  assert.doesNotMatch(adapter, /applyTerminalBackCoverBottomClip\(\s*render\.flippingPage/);
  assert.match(adapter, /element\.dataset\.role\s*!==\s*"back-cover-inner"/);
});
