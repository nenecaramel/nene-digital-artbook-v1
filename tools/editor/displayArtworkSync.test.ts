import test from "node:test";
import assert from "node:assert/strict";
import { access, chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ArtbookContentManifest } from "../../src/content/artbookContent";
import { createManifestStore } from "./manifestStore";
import { FAKE_DISPLAY_JPEG, useFakeDisplayJpegEncoder } from "./fakeDisplayJpegEncoder";

useFakeDisplayJpegEncoder();

const PNG_1X1 = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  ),
);

function baseManifest(): ArtbookContentManifest {
  return {
    artworks: [
      {
        id: "existing",
        title: "Existing",
        pageSrc: "/artworks/2023/existing.png",
        width: 1,
        height: 1,
        date: { year: 2023 },
        hidden: false,
      },
    ],
    years: [
      {
        year: 2023,
        layouts: [
          {
            id: "existing-layout",
            layout: "full",
            items: [{ artworkId: "existing" }],
          },
        ],
      },
    ],
  };
}

function importedManifest(): ArtbookContentManifest {
  const manifest = baseManifest();
  manifest.artworks.push({
    id: "imported",
    title: "Imported",
    pageSrc: "/artworks/2023/imported.png",
    width: 1,
    height: 1,
    date: { year: 2023 },
    hidden: false,
  });
  manifest.years[0].layouts.push({
    id: "imported-layout",
    layout: "full",
    items: [{ artworkId: "imported" }],
  });
  return manifest;
}

async function withTempRepo<T>(callback: (repoRoot: string) => Promise<T>): Promise<T> {
  const repoRoot = await mkdtemp(join(tmpdir(), "nene-artbook-display-sync-"));
  try {
    await mkdir(join(repoRoot, "src/content"), { recursive: true });
    await mkdir(join(repoRoot, "public/artworks"), { recursive: true });
    await writeFile(
      join(repoRoot, "src/content/artbookContent.json"),
      `${JSON.stringify(baseManifest(), null, 2)}\n`,
      "utf8",
    );
    return await callback(repoRoot);
  } finally {
    await chmod(join(repoRoot, "src/content"), 0o755).catch(() => undefined);
    await rm(repoRoot, { recursive: true, force: true });
  }
}

async function missing(path: string): Promise<boolean> {
  try {
    await access(path);
    return false;
  } catch {
    return true;
  }
}

test("saveImport creates the matching display derivative", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);

    await store.saveImport({
      staged,
      destinationRelativePath: "2023/imported.png",
      nextManifest: importedManifest(),
    });

    assert.deepEqual(
      await readFile(join(repoRoot, "public/artworks-display/2023/imported.jpg")),
      Buffer.from(FAKE_DISPLAY_JPEG),
    );
  });
});

test("display generation failure rolls back an import and leaves the manifest unchanged", async () => {
  await withTempRepo(async (repoRoot) => {
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const store = createManifestStore(repoRoot, {
      writeDisplayDerivative: async () => {
        throw new Error("display derivative failed");
      },
    });
    const staged = await store.stageImage("source.png", PNG_1X1);

    await assert.rejects(
      store.saveImport({
        staged,
        destinationRelativePath: "2023/imported.png",
        nextManifest: importedManifest(),
      }),
      /display derivative failed/i,
    );

    assert.equal(await missing(join(repoRoot, "public/artworks/2023/imported.png")), true);
    assert.equal(await missing(join(repoRoot, "public/artworks-display/2023/imported.jpg")), true);
    assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
  });
});

test("saveEdit moves the display derivative with the original asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const source = join(repoRoot, "public/artworks/2023/existing.png");
    const sourceDisplay = join(repoRoot, "public/artworks-display/2023/existing.jpg");
    await mkdir(dirname(source), { recursive: true });
    await mkdir(dirname(sourceDisplay), { recursive: true });
    await writeFile(source, PNG_1X1);
    await writeFile(sourceDisplay, PNG_1X1);
    const nextManifest = baseManifest();
    nextManifest.artworks[0].pageSrc = "/artworks/2024/renamed.png";
    nextManifest.artworks[0].date = { year: 2024 };
    nextManifest.artworks[0].sectionYear = 2024;
    nextManifest.years = [{ year: 2024, layouts: nextManifest.years[0].layouts }];

    const store = createManifestStore(repoRoot);
    await store.saveEdit({
      sourceRelativePath: "2023/existing.png",
      destinationRelativePath: "2024/renamed.png",
      nextManifest,
    });

    assert.equal(await missing(source), true);
    assert.equal(await missing(sourceDisplay), true);
    assert.deepEqual(await readFile(join(repoRoot, "public/artworks/2024/renamed.png")), Buffer.from(PNG_1X1));
    assert.deepEqual(
      await readFile(join(repoRoot, "public/artworks-display/2024/renamed.jpg")),
      Buffer.from(FAKE_DISPLAY_JPEG),
    );
  });
});

test("display generation failure restores an edited source and its previous display derivative", async () => {
  await withTempRepo(async (repoRoot) => {
    const source = join(repoRoot, "public/artworks/2023/existing.png");
    const sourceDisplay = join(repoRoot, "public/artworks-display/2023/existing.jpg");
    await mkdir(dirname(source), { recursive: true });
    await mkdir(dirname(sourceDisplay), { recursive: true });
    await writeFile(source, PNG_1X1);
    await writeFile(sourceDisplay, PNG_1X1);
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const nextManifest = baseManifest();
    nextManifest.artworks[0].pageSrc = "/artworks/2024/renamed.png";
    nextManifest.artworks[0].date = { year: 2024 };
    nextManifest.artworks[0].sectionYear = 2024;
    nextManifest.years = [{ year: 2024, layouts: nextManifest.years[0].layouts }];
    const store = createManifestStore(repoRoot, {
      writeDisplayDerivative: async () => {
        throw new Error("display derivative failed");
      },
    });

    await assert.rejects(
      store.saveEdit({
        sourceRelativePath: "2023/existing.png",
        destinationRelativePath: "2024/renamed.png",
        nextManifest,
      }),
      /display derivative failed/i,
    );

    assert.deepEqual(await readFile(source), Buffer.from(PNG_1X1));
    assert.deepEqual(await readFile(sourceDisplay), Buffer.from(PNG_1X1));
    assert.equal(await missing(join(repoRoot, "public/artworks/2024/renamed.png")), true);
    assert.equal(await missing(join(repoRoot, "public/artworks-display/2024/renamed.jpg")), true);
    assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
  });
});

test("deleteAsset removes the matching display derivative", async () => {
  await withTempRepo(async (repoRoot) => {
    const source = join(repoRoot, "public/artworks/2023/existing.png");
    const display = join(repoRoot, "public/artworks-display/2023/existing.jpg");
    await mkdir(dirname(source), { recursive: true });
    await mkdir(dirname(display), { recursive: true });
    await writeFile(source, PNG_1X1);
    await writeFile(display, PNG_1X1);
    const nextManifest = baseManifest();
    nextManifest.artworks = [];
    nextManifest.years[0].layouts = [];

    const store = createManifestStore(repoRoot);
    await store.deleteAsset({ sourceRelativePath: "2023/existing.png", nextManifest });

    assert.equal(await missing(source), true);
    assert.equal(await missing(display), true);
  });
});

test("delete manifest failure restores both original and display assets", async () => {
  await withTempRepo(async (repoRoot) => {
    const source = join(repoRoot, "public/artworks/2023/existing.png");
    const display = join(repoRoot, "public/artworks-display/2023/existing.jpg");
    await mkdir(dirname(source), { recursive: true });
    await mkdir(dirname(display), { recursive: true });
    await writeFile(source, PNG_1X1);
    await writeFile(display, PNG_1X1);
    const nextManifest = baseManifest();
    nextManifest.artworks = [];
    nextManifest.years[0].layouts = [];
    const manifestDirectory = join(repoRoot, "src/content");
    const store = createManifestStore(repoRoot);

    await chmod(manifestDirectory, 0o555);
    try {
      await assert.rejects(
        store.deleteAsset({ sourceRelativePath: "2023/existing.png", nextManifest }),
        /manifest|write|permission|read-only/i,
      );
    } finally {
      await chmod(manifestDirectory, 0o755);
    }

    assert.deepEqual(await readFile(source), Buffer.from(PNG_1X1));
    assert.deepEqual(await readFile(display), Buffer.from(PNG_1X1));
  });
});
