import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const artworkDetail = readFileSync(new URL("./ArtworkDetail.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../uiCompletion.css", import.meta.url), "utf8");

test("Artwork Detail derives portrait or landscape from artwork dimensions", () => {
  assert.match(
    artworkDetail,
    /data-orientation=\{artwork\.height > artwork\.width \? "portrait" : "landscape"\}/,
  );
});

test("desktop Detail sizing gives portrait a smaller viewport-relative candidate", () => {
  assert.match(
    styles,
    /\.artwork-detail__panel\[data-orientation="portrait"\] \.artwork-detail__image\s*\{[\s\S]*?max-width:\s*min\(46vw,\s*520px\);[\s\S]*?max-height:\s*min\(66svh,\s*620px\);/,
  );
});

test("desktop Detail sizing lets landscape use more horizontal space", () => {
  assert.match(
    styles,
    /\.artwork-detail__panel\[data-orientation="landscape"\] \.artwork-detail__image\s*\{[\s\S]*?max-width:\s*min\(68vw,\s*900px\);[\s\S]*?max-height:\s*min\(58svh,\s*520px\);/,
  );
});

test("narrow Detail sizing widens portrait without inheriting desktop 46vw", () => {
  const mobileBlock = styles.match(
    /@media \(max-width: 720px\) \{([\s\S]*?)\n\}\s*\n\s*@media \(prefers-reduced-motion/,
  )?.[1] ?? "";

  assert.match(
    mobileBlock,
    /\.artwork-detail__panel\[data-orientation="portrait"\] \.artwork-detail__image\s*\{[\s\S]*?max-width:\s*min\(84vw,\s*520px\);[\s\S]*?max-height:\s*min\(68svh,\s*520px\);/,
  );
  assert.doesNotMatch(mobileBlock, /max-width:\s*min\(46vw/);
});

test("narrow Detail sizing keeps landscape responsive and contained", () => {
  const mobileBlock = styles.match(
    /@media \(max-width: 720px\) \{([\s\S]*?)\n\}\s*\n\s*@media \(prefers-reduced-motion/,
  )?.[1] ?? "";

  assert.match(
    mobileBlock,
    /\.artwork-detail__panel\[data-orientation="landscape"\] \.artwork-detail__image\s*\{[\s\S]*?max-width:\s*min\(92vw,\s*720px\);[\s\S]*?max-height:\s*min\(56svh,\s*420px\);/,
  );
  assert.match(styles, /\.artwork-detail__image\s*\{[\s\S]*?object-fit:\s*contain;/);
  assert.doesNotMatch(styles, /\.artwork-detail__image\s*\{[^}]*object-fit:\s*cover;/s);
});
