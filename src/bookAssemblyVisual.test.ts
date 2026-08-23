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

test("whole-book reset proxy carries physical tabs only while the real book is hidden", () => {
  assert.match(mainSource, /installClosedShellTabProxy/);
  assert.match(proxySource, /ASSEMBLY_TABS/);
  assert.match(proxySource, /TAB_FIXED_PROTRUSION/);
  assert.match(proxySource, /tabSlotCenterY/);
  assert.match(proxySource, /tabVisualWidth/);
  assert.match(proxySource, /closed-shell__tabs--\$\{face\}/);
  assert.match(proxySource, /createShellTabFace\(shell, "back"\)/);
  assert.match(proxySource, /createShellTabFace\(shell, "front"\)/);
  assert.match(proxySource, /MutationObserver/);
  assert.match(proxySource, /\.closed-shell/);
  assert.match(proxySource, /physical-tab__visual/);
  assert.match(proxySource, /pointerEvents = "none"/);
  assert.doesNotMatch(proxySource, /drawShadow|maxShadowOpacity|boxShadow|box-shadow/);
});
