import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const main = readFileSync(new URL("../main.tsx", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../book/bookPageRenderer.ts", import.meta.url), "utf8");
const model = readFileSync(new URL("../book/bookModel.ts", import.meta.url), "utf8");
const fixture = readFileSync(new URL("../book/bookAssemblyFixture.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../uiCompletion.css", import.meta.url), "utf8");

test("V1 has no Artwork Detail runtime or trigger", () => {
  assert.doesNotMatch(main, /ArtworkDetail/);
  assert.doesNotMatch(renderer, /artworkDetailModel|requestArtworkDetail|makeArtworkInteractive|detailGesture|Open artwork detail|dblclick/);
  assert.equal(existsSync(new URL("./ArtworkDetail.tsx", import.meta.url)), false);
  assert.equal(existsSync(new URL("./ArtworkDetailController.tsx", import.meta.url)), false);
  assert.equal(existsSync(new URL("./artworkDetailModel.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("./artworkDetailModel.test.ts", import.meta.url)), false);
});

test("V1 artwork schema and fixture require only page-display images", () => {
  assert.doesNotMatch(model, /detailSrc/);
  assert.doesNotMatch(fixture, /detailSrc/);
});

test("V1 UI no longer advertises or styles artwork zoom/detail interaction", () => {
  assert.doesNotMatch(css, /\.artwork-detail|zoom-in|data-artwork-detail-open/);
});
