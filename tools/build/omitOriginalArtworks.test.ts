import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findMissingDisplayArtworks, requiredDisplayPaths } from "./omitOriginalArtworks";

test("required display paths mirror original artwork paths", () => {
  assert.deepEqual(
    requiredDisplayPaths({
      artworks: [
        { id: "a", pageSrc: "/artworks/2023/a.png" },
        { id: "b", fixturePlaceholder: true },
        { id: "c", pageSrc: "data:image/svg+xml,x" },
      ],
    }),
    ["artworks-display/2023/a.png"],
  );
});

test("missing display derivatives are reported", async () => {
  const dir = await mkdtemp(join(tmpdir(), "nene-public-"));
  try {
    await mkdir(join(dir, "artworks-display/2023"), { recursive: true });
    await writeFile(join(dir, "artworks-display/2023/a.png"), "x");
    const missing = await findMissingDisplayArtworks(dir, {
      artworks: [
        { id: "a", pageSrc: "/artworks/2023/a.png" },
        { id: "b", pageSrc: "/artworks/2023/b.png" },
      ],
    });
    assert.deepEqual(missing, ["artworks-display/2023/b.png"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("every artwork in the real manifest has a display derivative", async () => {
  const publicDir = new URL("../../public", import.meta.url).pathname;
  const manifest = JSON.parse(
    await readFile(new URL("../../src/content/artbookContent.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(await findMissingDisplayArtworks(publicDir, manifest), []);
});
