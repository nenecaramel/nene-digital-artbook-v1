import { execFile } from "node:child_process";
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
import { toDisplayRelativePath } from "../../src/content/displayArtworkPath";
import { analyzeImageBytes, type AnalyzedImage } from "./imageMetadata";
import { stripImageLocation } from "./stripLocation";

const DISPLAY_MAX_DIMENSION = 2400;
const DISPLAY_JPEG_QUALITY = 90;

export type StagedArtwork = {
  token: string;
  originalName: string;
  stagedPath: string;
  analysis: AnalyzedImage;
};

type WriteDisplayDerivative = (sourcePath: string, destinationPath: string) => Promise<void>;

export type ManifestStoreOptions = {
  writeDisplayDerivative?: WriteDisplayDerivative;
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

function assertDisplayPath(displayRoot: string, originalRelativePath: string): string {
  const resolvedPath = resolve(displayRoot, toDisplayRelativePath(originalRelativePath));
  if (!isWithin(displayRoot, resolvedPath)) {
    throw new Error("Display artwork path escapes public/artworks-display");
  }
  return resolvedPath;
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

function runSips(args: string[]): Promise<void> {
  return new Promise<void>((resolvePromise, rejectPromise) => {
    execFile("sips", args, (error) => {
      if (error) rejectPromise(error);
      else resolvePromise();
    });
  });
}

export type DisplayJpegEncoder = (
  sourcePath: string,
  outputPath: string,
  resize: boolean,
) => Promise<void>;

let displayJpegEncoder: DisplayJpegEncoder = (sourcePath, outputPath, resize) =>
  writeJpegWithSips(sourcePath, outputPath, resize);

/** Replaces the sips-based JPEG encoder (used by tests, which also run on Linux CI). Returns a restore function. */
export function setDisplayJpegEncoder(encoder: DisplayJpegEncoder): () => void {
  const previous = displayJpegEncoder;
  displayJpegEncoder = encoder;
  return () => {
    displayJpegEncoder = previous;
  };
}

async function writeJpegWithSips(sourcePath: string, outputPath: string, resize: boolean): Promise<void> {
  await runSips([
    "-s", "format", "jpeg",
    "-s", "formatOptions", String(DISPLAY_JPEG_QUALITY),
    ...(resize ? ["-Z", String(DISPLAY_MAX_DIMENSION)] : []),
    sourcePath,
    "--out", outputPath,
  ]);
}

async function defaultWriteDisplayDerivative(sourcePath: string, destinationPath: string): Promise<void> {
  const sourceBytes = await readFile(sourcePath);
  const sourceAnalysis = analyzeImageBytes(sourceBytes);
  const temporaryPath = `${destinationPath}.tmp-${randomUUID()}`;

  await mkdir(dirname(destinationPath), { recursive: true });
  try {
    const needsResize =
      sourceAnalysis.width > DISPLAY_MAX_DIMENSION ||
      sourceAnalysis.height > DISPLAY_MAX_DIMENSION;
    if (sourceAnalysis.format === "jpg" && !needsResize) {
      await writeFile(temporaryPath, sourceBytes, { flag: "wx" });
    } else {
      // One sips pass converts to JPEG and resizes, so the image is encoded only once.
      await displayJpegEncoder(sourcePath, temporaryPath, needsResize);
    }

    const displayBytes = await readFile(temporaryPath);
    const displayAnalysis = analyzeImageBytes(displayBytes);
    if (
      displayAnalysis.width > DISPLAY_MAX_DIMENSION ||
      displayAnalysis.height > DISPLAY_MAX_DIMENSION
    ) {
      throw new Error(`Display derivative exceeds ${DISPLAY_MAX_DIMENSION}px`);
    }
    if (displayAnalysis.format !== "jpg") {
      throw new Error("Display derivative must be a JPEG");
    }

    await rename(temporaryPath, destinationPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw new Error("Failed to generate display derivative", { cause: error });
  }
}

export function createManifestStore(
  repoRoot: string,
  options: ManifestStoreOptions = {},
): ManifestStore {
  const root = resolve(repoRoot);
  const stagingRoot = resolve(root, ".artbook-editor/staging");
  const rollbackRoot = resolve(root, ".artbook-editor/rollback");
  const artworkRoot = resolve(root, "public/artworks");
  const displayRoot = resolve(root, "public/artworks-display");
  const manifestPath = resolve(root, "src/content/artbookContent.json");
  const writeDisplayDerivative = options.writeDisplayDerivative ?? defaultWriteDisplayDerivative;

  if (
    !isWithin(root, stagingRoot) ||
    !isWithin(root, rollbackRoot) ||
    !isWithin(root, artworkRoot) ||
    !isWithin(root, displayRoot) ||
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

  const stageImage = async (originalName: string, uploaded: Uint8Array): Promise<StagedArtwork> => {
    // Both the original and its display copy are published, so clean it before either exists.
    const bytes = stripImageLocation(uploaded);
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
    const displayDestinationPath = assertDisplayPath(displayRoot, args.destinationRelativePath);
    const stagedPath = assertStagedPath(stagingRoot, args.staged);
    if (await exists(destinationPath)) {
      throw new Error(`Destination already exists: ${args.destinationRelativePath}`);
    }
    if (await exists(displayDestinationPath)) {
      throw new Error(`Display destination already exists: ${args.destinationRelativePath}`);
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
      await mkdir(dirname(destinationPath), { recursive: true });
      await writeFile(destinationPath, sourceBytes, { flag: "wx" });
      createdAsset = true;

      const finalBytes = await readFile(destinationPath);
      if (
        finalBytes.byteLength !== args.staged.analysis.byteLength ||
        sha256(finalBytes) !== args.staged.analysis.sha256
      ) {
        throw new Error("Final artwork bytes do not match staged bytes");
      }

      await writeDisplayDerivative(destinationPath, displayDestinationPath);
      if (!(await exists(displayDestinationPath))) {
        throw new Error("Display derivative was not created");
      }

      await writeManifest(args.nextManifest);
    } catch (error) {
      await unlink(displayDestinationPath).catch(() => undefined);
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
    const sourceDisplayPath = assertDisplayPath(displayRoot, args.sourceRelativePath);
    const destinationDisplayPath = assertDisplayPath(displayRoot, args.destinationRelativePath);
    if (extname(sourcePath).toLowerCase() !== extname(destinationPath).toLowerCase()) {
      throw new Error("Edited artwork destination must preserve the source extension");
    }
    const sourceBytes = await readFile(sourcePath);
    const sourceHash = sha256(sourceBytes);

    if (sourcePath === destinationPath) {
      const displayAlreadyExists = await exists(sourceDisplayPath);
      try {
        if (!displayAlreadyExists) {
          await writeDisplayDerivative(sourcePath, sourceDisplayPath);
          if (!(await exists(sourceDisplayPath))) {
            throw new Error("Display derivative was not created");
          }
        }
        await writeManifest(args.nextManifest);
      } catch (error) {
        if (!displayAlreadyExists) {
          await unlink(sourceDisplayPath).catch(() => undefined);
        }
        throw error;
      }
      return;
    }
    if (await exists(destinationPath)) {
      throw new Error(`Destination already exists: ${args.destinationRelativePath}`);
    }
    if (await exists(destinationDisplayPath)) {
      throw new Error(`Display destination already exists: ${args.destinationRelativePath}`);
    }

    const sourceDisplayExists = await exists(sourceDisplayPath);
    const displayRollbackPath = resolve(rollbackRoot, randomUUID());
    if (!isWithin(root, displayRollbackPath) || !isWithin(rollbackRoot, displayRollbackPath)) {
      throw new Error("Display rollback path escapes repoRoot");
    }

    let moved = false;
    let movedDisplay = false;
    try {
      if (sourceDisplayExists) {
        await mkdir(rollbackRoot, { recursive: true });
        await rename(sourceDisplayPath, displayRollbackPath);
        movedDisplay = true;
      }

      await mkdir(dirname(destinationPath), { recursive: true });
      await rename(sourcePath, destinationPath);
      moved = true;

      const finalBytes = await readFile(destinationPath);
      if (sha256(finalBytes) !== sourceHash || finalBytes.byteLength !== sourceBytes.byteLength) {
        throw new Error("Moved artwork bytes do not match the source bytes");
      }

      await writeDisplayDerivative(destinationPath, destinationDisplayPath);
      if (!(await exists(destinationDisplayPath))) {
        throw new Error("Display derivative was not created");
      }

      await writeManifest(args.nextManifest);
      if (movedDisplay) {
        await unlink(displayRollbackPath).catch(() => undefined);
      }
    } catch (error) {
      await unlink(destinationDisplayPath).catch(() => undefined);
      if (moved) {
        await rename(destinationPath, sourcePath).catch(() => undefined);
      }
      if (movedDisplay) {
        await mkdir(dirname(sourceDisplayPath), { recursive: true }).catch(() => undefined);
        await rename(displayRollbackPath, sourceDisplayPath).catch(() => undefined);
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
    const sourceDisplayPath = assertDisplayPath(displayRoot, args.sourceRelativePath);
    const sourceBytes = await readFile(sourcePath);
    const sourceHash = sha256(sourceBytes);
    const sourceDisplayExists = await exists(sourceDisplayPath);
    const sourceDisplayBytes = sourceDisplayExists ? await readFile(sourceDisplayPath) : null;
    const sourceDisplayHash = sourceDisplayBytes ? sha256(sourceDisplayBytes) : null;
    const rollbackPath = resolve(rollbackRoot, randomUUID());
    const displayRollbackPath = resolve(rollbackRoot, randomUUID());
    if (
      !isWithin(root, rollbackPath) ||
      !isWithin(rollbackRoot, rollbackPath) ||
      !isWithin(root, displayRollbackPath) ||
      !isWithin(rollbackRoot, displayRollbackPath)
    ) {
      throw new Error("Rollback artwork path escapes repoRoot");
    }

    await mkdir(rollbackRoot, { recursive: true });
    let moved = false;
    let movedDisplay = false;
    try {
      await rename(sourcePath, rollbackPath);
      moved = true;

      const retainedBytes = await readFile(rollbackPath);
      if (retainedBytes.byteLength !== sourceBytes.byteLength || sha256(retainedBytes) !== sourceHash) {
        throw new Error("Rollback artwork bytes do not match the source bytes");
      }

      if (sourceDisplayExists) {
        await rename(sourceDisplayPath, displayRollbackPath);
        movedDisplay = true;
        const retainedDisplayBytes = await readFile(displayRollbackPath);
        if (
          retainedDisplayBytes.byteLength !== sourceDisplayBytes!.byteLength ||
          sha256(retainedDisplayBytes) !== sourceDisplayHash
        ) {
          throw new Error("Rollback display artwork bytes do not match the source bytes");
        }
      }

      await writeManifest(args.nextManifest);
      await unlink(rollbackPath).catch(() => undefined);
      if (movedDisplay) {
        await unlink(displayRollbackPath).catch(() => undefined);
      }
    } catch (error) {
      if (moved) {
        await mkdir(dirname(sourcePath), { recursive: true }).catch(() => undefined);
        await rename(rollbackPath, sourcePath).catch(() => undefined);
      }
      if (movedDisplay) {
        await mkdir(dirname(sourceDisplayPath), { recursive: true }).catch(() => undefined);
        await rename(displayRollbackPath, sourceDisplayPath).catch(() => undefined);
      }
      throw error;
    }
  };

  return { readManifest, stageImage, saveImport, saveEdit, deleteAsset, writeManifest };
}
