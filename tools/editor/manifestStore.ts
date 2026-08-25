import { createHash, randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { compileCanonicalBook } from "../../src/book/bookCompiler";
import {
  materializeArtbookContent,
  type ArtbookContentManifest,
} from "../../src/content/artbookContent";
import { analyzeImageBytes, type AnalyzedImage } from "./imageMetadata";

export type StagedArtwork = {
  token: string;
  originalName: string;
  stagedPath: string;
  analysis: AnalyzedImage;
};

type ManifestStore = {
  readManifest(): Promise<ArtbookContentManifest>;
  stageImage(originalName: string, bytes: Uint8Array): Promise<StagedArtwork>;
  saveImport(args: {
    staged: StagedArtwork;
    destinationRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void>;
  saveEdit(args: {
    sourceRelativePath: string;
    destinationRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void>;
  deleteAsset(args: {
    sourceRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void>;
  writeManifest(nextManifest: ArtbookContentManifest): Promise<void>;
};

function isWithin(root: string, candidate: string): boolean {
  const relativePath = relative(root, candidate);
  return (
    relativePath !== "" &&
    relativePath !== ".." &&
    !relativePath.startsWith(`..${sep}`) &&
    !isAbsolute(relativePath)
  );
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function validateManifest(nextManifest: ArtbookContentManifest): void {
  compileCanonicalBook(materializeArtbookContent(nextManifest));
}

function assertArtworkPath(
  artworkRoot: string,
  relativePath: string,
  label: "Source" | "Destination",
): string {
  if (
    !relativePath ||
    isAbsolute(relativePath) ||
    relativePath.includes("\\") ||
    relativePath.includes("\0")
  ) {
    throw new Error(`${label} must be a relative path under public/artworks`);
  }

  const segments = relativePath.split("/");
  if (segments.some((segment) => segment === ".." || segment === "." || segment === "")) {
    throw new Error(`${label} path contains an invalid segment`);
  }

  const resolvedPath = resolve(artworkRoot, relativePath);
  if (!isWithin(artworkRoot, resolvedPath)) {
    throw new Error(`${label} path escapes public/artworks`);
  }
  return resolvedPath;
}

function assertDestinationPath(artworkRoot: string, destinationRelativePath: string): string {
  return assertArtworkPath(artworkRoot, destinationRelativePath, "Destination");
}

function assertStagedPath(stagingRoot: string, staged: StagedArtwork): string {
  if (!/^[a-z0-9-]+$/i.test(staged.token)) {
    throw new Error("Invalid staged artwork token");
  }

  const expectedPath = resolve(stagingRoot, staged.token);
  const actualPath = resolve(staged.stagedPath);
  if (actualPath !== expectedPath || !isWithin(stagingRoot, actualPath)) {
    throw new Error("Staged artwork path escapes the staging directory");
  }
  return actualPath;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export function createManifestStore(repoRoot: string): ManifestStore {
  const root = resolve(repoRoot);
  const stagingRoot = resolve(root, ".artbook-editor/staging");
  const rollbackRoot = resolve(root, ".artbook-editor/rollback");
  const artworkRoot = resolve(root, "public/artworks");
  const manifestPath = resolve(root, "src/content/artbookContent.json");

  if (
    !isWithin(root, stagingRoot) ||
    !isWithin(root, rollbackRoot) ||
    !isWithin(root, artworkRoot) ||
    !isWithin(root, manifestPath)
  ) {
    throw new Error("Manifest store paths must remain inside repoRoot");
  }

  const readManifest = async (): Promise<ArtbookContentManifest> => {
    const source = await readFile(manifestPath, "utf8");
    return JSON.parse(source) as ArtbookContentManifest;
  };

  const writeManifest = async (nextManifest: ArtbookContentManifest): Promise<void> => {
    validateManifest(nextManifest);
    const temporaryPath = `${manifestPath}.tmp-${randomUUID()}`;
    const serialized = `${JSON.stringify(nextManifest, null, 2)}\n`;

    try {
      await writeFile(temporaryPath, serialized, { encoding: "utf8", flag: "wx" });
      await rename(temporaryPath, manifestPath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);
      throw new Error("Failed to atomically write manifest", { cause: error });
    }
  };

  const stageImage = async (originalName: string, bytes: Uint8Array): Promise<StagedArtwork> => {
    const analysis = analyzeImageBytes(bytes);
    const token = randomUUID();
    const stagedPath = resolve(stagingRoot, token);
    if (!isWithin(root, stagedPath) || !isWithin(stagingRoot, stagedPath)) {
      throw new Error("Staged artwork path escapes repoRoot");
    }

    await mkdir(stagingRoot, { recursive: true });
    await writeFile(stagedPath, bytes, { flag: "wx" });
    return { token, originalName, stagedPath, analysis };
  };

  const saveImport = async (args: {
    staged: StagedArtwork;
    destinationRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void> => {
    validateManifest(args.nextManifest);
    const destinationPath = assertDestinationPath(artworkRoot, args.destinationRelativePath);
    const stagedPath = assertStagedPath(stagingRoot, args.staged);
    if (await exists(destinationPath)) {
      throw new Error(`Destination already exists: ${args.destinationRelativePath}`);
    }

    const sourceBytes = await readFile(stagedPath);
    if (
      sourceBytes.byteLength !== args.staged.analysis.byteLength ||
      sha256(sourceBytes) !== args.staged.analysis.sha256
    ) {
      throw new Error("Staged artwork bytes do not match analyzed bytes");
    }

    let createdAsset = false;
    try {
      await mkdir(resolve(destinationPath, ".."), { recursive: true });
      await writeFile(destinationPath, sourceBytes, { flag: "wx" });
      createdAsset = true;

      const finalBytes = await readFile(destinationPath);
      if (
        finalBytes.byteLength !== args.staged.analysis.byteLength ||
        sha256(finalBytes) !== args.staged.analysis.sha256
      ) {
        throw new Error("Final artwork bytes do not match staged bytes");
      }

      await writeManifest(args.nextManifest);
    } catch (error) {
      if (createdAsset) {
        await unlink(destinationPath).catch(() => undefined);
      }
      throw error;
    }
  };

  const saveEdit = async (args: {
    sourceRelativePath: string;
    destinationRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void> => {
    validateManifest(args.nextManifest);
    const sourcePath = assertArtworkPath(artworkRoot, args.sourceRelativePath, "Source");
    const destinationPath = assertDestinationPath(artworkRoot, args.destinationRelativePath);
    if (extname(sourcePath).toLowerCase() !== extname(destinationPath).toLowerCase()) {
      throw new Error("Edited artwork destination must preserve the source extension");
    }
    const sourceBytes = await readFile(sourcePath);
    const sourceHash = sha256(sourceBytes);

    if (sourcePath === destinationPath) {
      await writeManifest(args.nextManifest);
      return;
    }
    if (await exists(destinationPath)) {
      throw new Error(`Destination already exists: ${args.destinationRelativePath}`);
    }

    let moved = false;
    try {
      await mkdir(dirname(destinationPath), { recursive: true });
      await rename(sourcePath, destinationPath);
      moved = true;

      const finalBytes = await readFile(destinationPath);
      if (sha256(finalBytes) !== sourceHash || finalBytes.byteLength !== sourceBytes.byteLength) {
        throw new Error("Moved artwork bytes do not match the source bytes");
      }
      await writeManifest(args.nextManifest);
    } catch (error) {
      if (moved) {
        await rename(destinationPath, sourcePath).catch(() => undefined);
      }
      throw error;
    }
  };

  const deleteAsset = async (args: {
    sourceRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void> => {
    validateManifest(args.nextManifest);
    const sourcePath = assertArtworkPath(artworkRoot, args.sourceRelativePath, "Source");
    const sourceBytes = await readFile(sourcePath);
    const sourceHash = sha256(sourceBytes);
    const rollbackPath = resolve(rollbackRoot, randomUUID());
    if (!isWithin(root, rollbackPath) || !isWithin(rollbackRoot, rollbackPath)) {
      throw new Error("Rollback artwork path escapes repoRoot");
    }

    await mkdir(rollbackRoot, { recursive: true });
    let moved = false;
    try {
      await rename(sourcePath, rollbackPath);
      moved = true;

      const retainedBytes = await readFile(rollbackPath);
      if (retainedBytes.byteLength !== sourceBytes.byteLength || sha256(retainedBytes) !== sourceHash) {
        throw new Error("Rollback artwork bytes do not match the source bytes");
      }

      await writeManifest(args.nextManifest);
      await unlink(rollbackPath).catch(() => undefined);
    } catch (error) {
      if (moved) {
        await rename(rollbackPath, sourcePath).catch(() => undefined);
      }
      throw error;
    }
  };

  return { readManifest, stageImage, saveImport, saveEdit, deleteAsset, writeManifest };
}
