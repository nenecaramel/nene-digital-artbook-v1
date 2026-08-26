import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const rendererSource = readFileSync(new URL("./book/bookPageRenderer.ts", import.meta.url), "utf8");
const assemblySource = readFileSync(new URL("./BookAssembly.tsx", import.meta.url), "utf8");
const mainSource = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");
const coverCssUrl = new URL("./coverPersonalization.css", import.meta.url);
const coverCss = existsSync(coverCssUrl) ? readFileSync(coverCssUrl, "utf8") : "";
const stickerPath = new URL("../public/nene-cover-sticker.png", import.meta.url);

test("front cover uses only NENE ARTBOOK plus the supplied sticker", () => {
  assert.match(rendererSource, /case "front-cover-outer"[\s\S]*NENE ARTBOOK/);
  assert.match(rendererSource, /page-cover-sticker[\s\S]*nene-cover-sticker\.png/);
  const frontCoverBlock = rendererSource.match(/case "front-cover-outer"[\s\S]*?break;/)?.[0] ?? "";
  assert.doesNotMatch(frontCoverBlock, /page-cover-years|yearRange\.start|yearRange\.end/);
});

test("reset shell mirrors the same personalized front cover", () => {
  const shellFront = assemblySource.match(/closed-shell__face closed-shell__face--front[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.match(shellFront, /NENE ARTBOOK/);
  assert.match(shellFront, /page-cover-sticker/);
  assert.match(shellFront, /nene-cover-sticker\.png/);
  assert.doesNotMatch(shellFront, /page-cover-years|yearRange\.start|yearRange\.end|sticker-placeholder/);
});

test("cover skin is isolated and keeps the approved Oswald title treatment", () => {
  assert.match(mainSource, /coverPersonalization\.css/);
  assert.match(coverCss, /family=Oswald:wght@650/);
  assert.match(
    coverCss,
    /\.page-cover-title\s*\{[^}]*font-family:\s*"Oswald"[^}]*font-weight:\s*650[^}]*color:\s*#75505a[^}]*writing-mode:\s*vertical-rl/s,
  );
  assert.match(coverCss, /\.page-cover-sticker\s*\{/);
});

test("supplied transparent PNG is committed as the cover sticker asset", () => {
  assert.equal(existsSync(stickerPath), true);
  const bytes = readFileSync(stickerPath);
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(bytes[25], 6, "PNG color type must remain RGBA");
});
