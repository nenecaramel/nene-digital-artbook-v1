import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const correctionsCss = readFileSync(new URL("./assemblyCorrections.css", import.meta.url), "utf8");
const mainSource = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");
const proxyUrl = new URL("./shellTabProxy.ts", import.meta.url);
const proxySource = existsSync(proxyUrl) ? readFileSync(proxyUrl, "utf8") : "";

test("reverse opening from the closed back uses the real PageFlip hard face only", () => {
  assert.doesNotMatch(correctionsCss, /\.book-frame--opening-front:has\(/);
  assert.doesNotMatch(correctionsCss, /::before\s*\{/);
  assert.doesNotMatch(correctionsCss, /background:\s*#b79a72/);
});

test("whole-book reset keeps every tab on its own leaf depth inside the closed paper block", () => {
  assert.match(mainSource, /installClosedShellTabProxy/);
  assert.match(proxySource, /ASSEMBLY_BOOK/);
  assert.match(proxySource, /ASSEMBLY_TABS/);
  assert.match(proxySource, /TAB_FIXED_PROTRUSION/);
  assert.match(proxySource, /tabSlotCenterY/);
  assert.match(proxySource, /tabVisualWidth/);
  assert.match(proxySource, /shellTabDepth/);
  assert.match(proxySource, /rectoCanonicalPageNumber/);
  assert.match(proxySource, /versoCanonicalPageNumber/);
  assert.match(proxySource, /closed-shell__tab-stack/);
  assert.match(proxySource, /closed-shell-tab-leaf/);
  assert.match(proxySource, /closed-shell-tab-face--\$\{face\}/);
  assert.match(proxySource, /createTabFace\(documentHost, "verso", tab\.label\)/);
  assert.match(proxySource, /createTabFace\(documentHost, "recto", tab\.label\)/);
  assert.match(proxySource, /translateZ\(\$\{depth\}px\)/);
  assert.match(proxySource, /rotateY\(180deg\)/);
  assert.doesNotMatch(proxySource, /createShellTabFace/);
  assert.doesNotMatch(proxySource, /closed-shell__tabs--\$\{face\}/);
  assert.match(proxySource, /MutationObserver/);
  assert.match(proxySource, /\.closed-shell/);
  assert.match(proxySource, /pointerEvents = "none"/);
  assert.doesNotMatch(proxySource, /drawShadow|maxShadowOpacity|boxShadow|box-shadow/);
});
