import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { displayArtworkSrc, toDisplayRelativePath } from "./content/displayArtworkPath";

const packageJsonUrl = new URL("../package.json", import.meta.url);
const generatorUrl = new URL("../scripts/generate-display-artworks.sh", import.meta.url);

test("display artwork pipeline keeps originals untouched and generates max-2400 JPEG copies", async () => {
  const packageJson = JSON.parse(await readFile(packageJsonUrl, "utf8")) as {
    scripts?: Record<string, string>;
  };
  assert.equal(packageJson.scripts?.["artworks:display"], "zsh scripts/generate-display-artworks.sh");

  const generator = await readFile(generatorUrl, "utf8");
  assert.match(generator, /SOURCE_ROOT=.*public\/artworks/);
  assert.match(generator, /OUTPUT_ROOT=.*public\/artworks-display/);
  assert.match(generator, /MAX_DIMENSION=.*2400/);
  assert.match(generator, /cp .*\$source.*\$output/);
  assert.match(generator, /sips -s format jpeg .*\$source.* --out .*\$output/);
  assert.doesNotMatch(generator, /sips -Z .*\$source/);
  assert.doesNotMatch(generator, /--out .*\$source/);
});

test("display derivatives are JPEG paths", () => {
  assert.equal(toDisplayRelativePath("2023/a.png"), "2023/a.jpg");
  assert.equal(toDisplayRelativePath("2023/a.PNG"), "2023/a.jpg");
  assert.equal(toDisplayRelativePath("2023/a.webp"), "2023/a.jpg");
  assert.equal(toDisplayRelativePath("2023/a.jpg"), "2023/a.jpg");
  assert.equal(toDisplayRelativePath("2023/a.jpeg"), "2023/a.jpeg");
  assert.equal(displayArtworkSrc("/artworks/2023/a.png"), "/artworks-display/2023/a.jpg");
  assert.equal(displayArtworkSrc("data:image/svg+xml,x"), "data:image/svg+xml,x");
});
