import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, chmod, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, sep } from "node:path";
import { compileCanonicalBook } from "../../src/book/bookCompiler";
import { materializeArtbookContent } from "../../src/content/artbookContent";
import type { ArtbookContentManifest } from "../../src/content/artbookContent";
import { createManifestStore } from "./manifestStore";
import { useFakeDisplayJpegEncoder } from "./fakeDisplayJpegEncoder";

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
  const repoRoot = await mkdtemp(join(tmpdir(), "nene-artbook-manifest-store-"));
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

async function assertExists(path: string): Promise<void> {
  await access(path);
}

function finalAssetPath(repoRoot: string, destinationRelativePath = "2023/imported.png"): string {
  return join(repoRoot, "public/artworks", destinationRelativePath);
}

test("stageImage stores original bytes under repo-root staging", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const stagedRelativePath = relative(repoRoot, staged.stagedPath);

    assert.match(staged.token, /^[a-f0-9-]+$/i);
    assert.equal(staged.originalName, "source.png");
    assert.equal(stagedRelativePath, `.artbook-editor${sep}staging${sep}${staged.token}`);
    assert.equal(pathEscapesRoot(repoRoot, staged.stagedPath), false);
    assert.deepEqual([...await readFile(staged.stagedPath)], [...PNG_1X1]);
    assert.equal(staged.analysis.sha256, sha256(PNG_1X1));
  });
});

test("saveImport preserves exact staged bytes in the final asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const destination = finalAssetPath(repoRoot);

    await store.saveImport({
      staged,
      destinationRelativePath: "2023/imported.png",
      nextManifest: importedManifest(),
    });

    const finalBytes = await readFile(destination);
    assert.deepEqual([...finalBytes], [...PNG_1X1]);
    assert.equal(sha256(finalBytes), staged.analysis.sha256);
    assert.equal((await stat(destination)).size, staged.analysis.byteLength);
  });
});

test("saveEdit moves an existing asset byte-for-byte and updates only through the manifest write", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    const destinationPath = join(repoRoot, "public/artworks/2023/renamed.png");
    const originalBytes = Buffer.from(PNG_1X1);
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, originalBytes);
    const nextManifest = baseManifest();
    nextManifest.artworks[0].title = "Renamed artwork";
    nextManifest.artworks[0].pageSrc = "/artworks/2023/renamed.png";

    await store.saveEdit({
      sourceRelativePath: "2023/existing.png",
      destinationRelativePath: "2023/renamed.png",
      nextManifest,
    });

    await assert.rejects(access(sourcePath));
    assert.deepEqual(await readFile(destinationPath), originalBytes);
    assert.equal(sha256(await readFile(destinationPath)), sha256(originalBytes));
    assert.deepEqual(await store.readManifest(), nextManifest);
  });
});

test("saveEdit rejects destination collisions and preserves the source and manifest", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    const destinationPath = join(repoRoot, "public/artworks/2023/renamed.png");
    const sourceBytes = Buffer.from(PNG_1X1);
    const destinationBytes = Buffer.from("existing destination", "utf8");
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, sourceBytes);
    await writeFile(destinationPath, destinationBytes);
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const nextManifest = baseManifest();
    nextManifest.artworks[0].pageSrc = "/artworks/2023/renamed.png";

    await assert.rejects(
      store.saveEdit({
        sourceRelativePath: "2023/existing.png",
        destinationRelativePath: "2023/renamed.png",
        nextManifest,
      }),
      /already exists|collision|destination/i,
    );
    assert.deepEqual(await readFile(sourcePath), sourceBytes);
    assert.deepEqual(await readFile(destinationPath), destinationBytes);
    assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
  });
});

test("saveEdit rejects changing the source extension", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    const nextManifest = baseManifest();
    nextManifest.artworks[0].pageSrc = "/artworks/2023/existing.jpg";

    await assert.rejects(
      store.saveEdit({
        sourceRelativePath: "2023/existing.png",
        destinationRelativePath: "2023/existing.jpg",
        nextManifest,
      }),
      /extension/i,
    );
    assert.deepEqual(await readFile(sourcePath), Buffer.from(PNG_1X1));
    await assert.rejects(access(join(repoRoot, "public/artworks/2023/existing.jpg")));
  });
});

test("saveEdit rolls back an exact move when the manifest write fails", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    const destinationPath = join(repoRoot, "public/artworks/2023/renamed.png");
    const sourceBytes = Buffer.from(PNG_1X1);
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, sourceBytes);
    const manifestDirectory = join(repoRoot, "src/content");
    const originalManifest = await readFile(join(manifestDirectory, "artbookContent.json"));
    const nextManifest = baseManifest();
    nextManifest.artworks[0].pageSrc = "/artworks/2023/renamed.png";

    await chmod(manifestDirectory, 0o555);
    try {
      await assert.rejects(
        store.saveEdit({
          sourceRelativePath: "2023/existing.png",
          destinationRelativePath: "2023/renamed.png",
          nextManifest,
        }),
        /manifest|write|permission|read-only/i,
      );
    } finally {
      await chmod(manifestDirectory, 0o755);
    }

    assert.deepEqual(await readFile(sourcePath), sourceBytes);
    await assert.rejects(access(destinationPath));
    assert.deepEqual(await readFile(join(manifestDirectory, "artbookContent.json")), originalManifest);
  });
});

test("destination collisions reject without overwriting the existing asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const destination = finalAssetPath(repoRoot);
    const existingBytes = Buffer.from("existing asset bytes", "utf8");
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, existingBytes);

    await assert.rejects(
      store.saveImport({
        staged,
        destinationRelativePath: "2023/imported.png",
        nextManifest: importedManifest(),
      }),
      /already exists|collision|destination/i,
    );
    assert.deepEqual(await readFile(destination), existingBytes);
  });
});

test("absolute, parent, and escaped destination paths reject before writing", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const rejectedPaths = [
      "/tmp/imported.png",
      "../imported.png",
      "2023/../../imported.png",
      "2023/../../../imported.png",
    ];

    for (const destinationRelativePath of rejectedPaths) {
      await assert.rejects(
        store.saveImport({
          staged,
          destinationRelativePath,
          nextManifest: importedManifest(),
        }),
        /destination|path|artworks|relative/i,
      );
    }

    assert.equal(await countFiles(join(repoRoot, "public/artworks")), 0);
    await assertExists(staged.stagedPath);
  });
});

test("rejects a parent escape written with the current platform separator", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const parentEscape = join("2023", "..", "..", "imported.png");

    await assert.rejects(
      store.saveImport({
        staged,
        destinationRelativePath: parentEscape,
        nextManifest: importedManifest(),
      }),
      /destination|path|artworks|relative/i,
    );
    assert.equal(await countFiles(join(repoRoot, "public/artworks")), 0);
  });
});

test("writeManifest replaces the manifest through a completed atomic write", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const nextManifest = importedManifest();
    await store.writeManifest(nextManifest);

    assert.deepEqual(await store.readManifest(), nextManifest);
    const manifestDirectory = join(repoRoot, "src/content");
    const siblingNames = await readdir(manifestDirectory);
    assert.deepEqual(siblingNames.filter((name) => name.includes("artbookContent.json.tmp")), []);
  });
});

test("manifest write failure rolls back only the new final asset and keeps staging", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const destination = finalAssetPath(repoRoot);
    const manifestPath = join(repoRoot, "src/content");
    const originalManifestBytes = await readFile(join(manifestPath, "artbookContent.json"));

    await chmod(manifestPath, 0o555);
    try {
      await assert.rejects(
        store.saveImport({
          staged,
          destinationRelativePath: "2023/imported.png",
          nextManifest: importedManifest(),
        }),
        /manifest|write|permission|read-only/i,
      );
    } finally {
      await chmod(manifestPath, 0o755);
    }

    await assert.rejects(access(destination));
    assert.deepEqual(await readFile(join(manifestPath, "artbookContent.json")), originalManifestBytes);
    await assertExists(staged.stagedPath);
  });
});

test("deleteAsset removes the exact source asset only after validating the next manifest", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    const sourceBytes = Buffer.from(PNG_1X1);
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, sourceBytes);
    const nextManifest = baseManifest();
    nextManifest.artworks = [];
    nextManifest.years[0].layouts = [];

    await store.deleteAsset({
      sourceRelativePath: "2023/existing.png",
      nextManifest,
    });

    await assert.rejects(access(sourcePath));
    assert.deepEqual(await store.readManifest(), nextManifest);
  });
});

test("deleteAsset restores exact bytes and leaves the manifest unchanged when the atomic write fails", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    const sourceBytes = Buffer.from(PNG_1X1);
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, sourceBytes);
    const manifestDirectory = join(repoRoot, "src/content");
    const manifestPath = join(manifestDirectory, "artbookContent.json");
    const originalManifestBytes = await readFile(manifestPath);
    const nextManifest = baseManifest();
    nextManifest.artworks = [];
    nextManifest.years[0].layouts = [];

    await chmod(manifestDirectory, 0o555);
    try {
      await assert.rejects(
        store.deleteAsset({
          sourceRelativePath: "2023/existing.png",
          nextManifest,
        }),
        /manifest|write|permission|read-only/i,
      );
    } finally {
      await chmod(manifestDirectory, 0o755);
    }

    assert.deepEqual(await readFile(sourcePath), sourceBytes);
    assert.deepEqual(await readFile(manifestPath), originalManifestBytes);
    assert.deepEqual(await readdir(join(repoRoot, ".artbook-editor/rollback")).catch(() => []), []);
  });
});

test("deleteAsset validates the manifest and source path before touching the asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    await mkdir(dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    const originalManifestBytes = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const invalidManifest = baseManifest();
    invalidManifest.years[0].layouts[0].items = [{ artworkId: "missing" }];

    await assert.rejects(
      store.deleteAsset({ sourceRelativePath: "2023/existing.png", nextManifest: invalidManifest }),
      /missing artwork|layout/i,
    );
    assert.deepEqual(await readFile(sourcePath), Buffer.from(PNG_1X1));
    assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifestBytes);

    await assert.rejects(
      store.deleteAsset({ sourceRelativePath: "../existing.png", nextManifest: baseManifest() }),
      /source|path|artworks|relative/i,
    );
    assert.deepEqual(await readFile(sourcePath), Buffer.from(PNG_1X1));
  });
});

test("invalid manifest is rejected before any asset or manifest write", async () => {
  await withTempRepo(async (repoRoot) => {
    const store = createManifestStore(repoRoot);
    const staged = await store.stageImage("source.png", PNG_1X1);
    const invalidManifest = importedManifest();
    invalidManifest.years[0].layouts[1].items = [{ artworkId: "missing" }];
    const originalManifestBytes = await readFile(join(repoRoot, "src/content/artbookContent.json"));

    await assert.rejects(
      store.saveImport({
        staged,
        destinationRelativePath: "2023/imported.png",
        nextManifest: invalidManifest,
      }),
      /missing artwork|layout/i,
    );
    assert.equal(await countFiles(join(repoRoot, "public/artworks")), 0);
    assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifestBytes);
    await assertExists(staged.stagedPath);
  });
});

test(".artbook-editor is ignored as local editor state", async () => {
  const gitignore = await readFile(new URL("../../.gitignore", import.meta.url), "utf8");
  assert.match(gitignore, /^\.artbook-editor\/$/m);
});

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function pathEscapesRoot(repoRoot: string, candidate: string): boolean {
  const relativePath = relative(repoRoot, candidate);
  return relativePath === ".." || relativePath.startsWith(`..${sep}`) || relativePath.startsWith(sep);
}

async function countFiles(directory: string): Promise<number> {
  const entries = await readdir(directory, { withFileTypes: true });
  return entries.reduce((count, entry) => count + (entry.isFile() ? 1 : 0), 0);
}
