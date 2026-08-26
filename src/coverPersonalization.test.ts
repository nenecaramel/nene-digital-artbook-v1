import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const rendererSource = readFileSync(new URL("./book/bookPageRenderer.ts", import.meta.url), "utf8");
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

test("reset shell mirrors the same personalized front cover without placeholder chrome", () => {
  assert.match(
    coverCss,
    /\.closed-shell__face--front \.page-cover-title::after\s*\{[^}]*content:\s*"NENE ARTBOOK"/s,
  );
  assert.match(
    coverCss,
    /\.closed-shell__face--front \.page-cover-years\s*\{[^}]*display:\s*none/s,
  );
  assert.match(
    coverCss,
    /\.closed-shell__face--front \.page-cover-sticker-placeholder\s*\{[^}]*background:[^}]*nene-cover-sticker\.png[^}]*box-shadow:\s*none/s,
  );
});

test("cover skin keeps the approved Oswald title, enlarged, darker, left and lower", () => {
  assert.match(mainSource, /coverPersonalization\.css/);
  assert.match(coverCss, /family=Oswald:wght@650/);
  assert.match(
    coverCss,
    /\.page-cover-title\s*\{[^}]*top:\s*102px[^}]*right:\s*72px[^}]*font-family:\s*"Oswald"[^}]*font-weight:\s*650[^}]*color:\s*#68464f[^}]*font-size:\s*42px[^}]*writing-mode:\s*vertical-rl/s,
  );
  assert.match(coverCss, /\.page-cover-sticker\s*\{/);
  assert.doesNotMatch(coverCss, /physical-tab|drawShadow|maxShadowOpacity|page-year-number|page-final-note/);
});

test("the exact supplied transparent PNG is committed as the cover sticker asset", () => {
  assert.equal(existsSync(stickerPath), true);
  const bytes = readFileSync(stickerPath);
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(bytes.readUInt32BE(16), 500);
  assert.equal(bytes.readUInt32BE(20), 318);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "316f902edd01f480cfdae289df613fcec79d7c96183ef528b57598085fb43458",
  );
});
