import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const packageJsonUrl = new URL("../package.json", import.meta.url);
const generatorUrl = new URL("../scripts/generate-display-artworks.sh", import.meta.url);

test("display artwork pipeline keeps originals untouched and generates max-2400 copies", async () => {
  const packageJson = JSON.parse(await readFile(packageJsonUrl, "utf8")) as {
    scripts?: Record<string, string>;
  };
  assert.equal(packageJson.scripts?.["artworks:display"], "zsh scripts/generate-display-artworks.sh");

  const generator = await readFile(generatorUrl, "utf8");
  assert.match(generator, /SOURCE_ROOT=.*public\/artworks/);
  assert.match(generator, /OUTPUT_ROOT=.*public\/artworks-display/);
  assert.match(generator, /MAX_DIMENSION=.*2400/);
  assert.match(generator, /cp .*\$source.*\$output/);
  assert.match(generator, /sips -Z .*\$output/);
  assert.doesNotMatch(generator, /sips -Z .*\$source/);
});
