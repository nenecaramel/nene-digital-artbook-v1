import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const rendererSource = readFileSync(new URL("./book/bookPageRenderer.ts", import.meta.url), "utf8");
const shellProxySource = readFileSync(new URL("./shellTabProxy.ts", import.meta.url), "utf8");
const mainSource = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");
const coverCssUrl = new URL("./coverPersonalization.css", import.meta.url);
const coverCss = existsSync(coverCssUrl) ? readFileSync(coverCssUrl, "utf8") : "";
const microCssUrl = new URL("./coverMicroTuning.css", import.meta.url);
const microCss = existsSync(microCssUrl) ? readFileSync(microCssUrl, "utf8") : "";

test("front cover uses NENE ARTBOOK plus a non-replaced sticker surface", () => {
  assert.match(rendererSource, /case "front-cover-outer"[\s\S]*NENE ARTBOOK/);
  const stickerHelper = rendererSource.match(/function appendCoverSticker[\s\S]*?\n}/)?.[0] ?? "";
  assert.match(stickerHelper, /createElement\("span"\)/);
  assert.match(stickerHelper, /page-cover-sticker/);
  assert.doesNotMatch(stickerHelper, /createElement\("img"\)|\.src\s*=|addEventListener\("error"/);
  assert.doesNotMatch(rendererSource, /COVER_STICKER_URL|nene-cover-sticker\.png/);

  const frontCoverBlock = rendererSource.match(/case "front-cover-outer"[\s\S]*?break;/)?.[0] ?? "";
  assert.doesNotMatch(frontCoverBlock, /page-cover-years|yearRange\.start|yearRange\.end/);
});

test("embedded sticker is a complete transparent PNG at its display resolution", () => {
  const encoded = coverCss.match(
    /--nene-cover-sticker-image:\s*url\("data:image\/png;base64,([^\"]+)"\)/,
  )?.[1];
  assert.ok(encoded, "expected one embedded cover sticker data URL");

  const bytes = Buffer.from(encoded, "base64");
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(bytes.readUInt32BE(16), 222);
  assert.equal(bytes.readUInt32BE(20), 141);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "b493bd6e371be4fcf70fc33420efad3ce9daf18efc1c0f9948183a56aec34d4b",
  );
  assert.equal(bytes.subarray(-8).toString("hex"), "49454e44ae426082");
});

test("real cover and reset shell use the same slightly smaller sticker", () => {
  assert.match(mainSource, /coverPersonalization\.css[\s\S]*coverMicroTuning\.css/);
  assert.match(
    microCss,
    /\.page-cover-sticker,\s*\n\.closed-shell__face--front \.page-cover-sticker-placeholder\s*\{[^}]*width:\s*212px[^}]*height:\s*135px/s,
  );
  assert.match(
    coverCss,
    /\.page-cover-sticker\s*\{[^}]*background:\s*var\(--nene-cover-sticker-image\)[^}]*contain/s,
  );
  assert.match(
    coverCss,
    /\.closed-shell__face--front \.page-cover-sticker-placeholder\s*\{[^}]*background:\s*var\(--nene-cover-sticker-image\)[^}]*box-shadow:\s*none/s,
  );
  assert.match(
    coverCss,
    /\.closed-shell__face--front \.page-cover-years\s*\{[^}]*display:\s*none/s,
  );
  assert.doesNotMatch(coverCss + microCss, /nene-cover-sticker\.png/);
});

test("reset shell normalizes its title to the same real NENE ARTBOOK text and skin", () => {
  assert.match(coverCss, /family=Oswald:wght@650/);
  assert.match(
    coverCss,
    /\.page-cover-title\s*\{[^}]*top:\s*102px[^}]*right:\s*72px[^}]*font-family:\s*"Oswald"[^}]*font-weight:\s*650[^}]*color:\s*#68464f[^}]*writing-mode:\s*vertical-rl/s,
  );
  assert.match(microCss, /\.page-cover-title\s*\{[^}]*font-size:\s*36px/s);
  assert.match(
    shellProxySource,
    /title\.textContent\s*=\s*"NENE ARTBOOK"/,
  );
  assert.match(
    microCss,
    /\.closed-shell__face--front \.page-cover-title\s*\{[^}]*font-size:\s*36px/s,
  );
  assert.match(
    microCss,
    /\.closed-shell__face--front \.page-cover-title::after\s*\{[^}]*content:\s*none/s,
  );
  assert.doesNotMatch(microCss, /physical-tab|drawShadow|maxShadowOpacity|page-year-number|page-final-note/);
});

test("reset shell title synchronization is idempotent under MutationObserver", () => {
  assert.match(
    shellProxySource,
    /if \(title && title\.textContent !== "NENE ARTBOOK"\)\s*title\.textContent = "NENE ARTBOOK"/,
  );
});
