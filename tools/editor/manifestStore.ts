import { createHash, randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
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

function assertDestinationPath(artworkRoot: string, destinationRelativePath: string): string {
  if (
    !destinationRelativePath ||
    isAbsolute(destinationRelativePath) ||
    destinationRelativePath.includes("\\") ||
    destinationRelativePath.includes("\0")
  ) {
    throw new Error("Destination must be a relative path under public/artworks");
  }

  const segments = destinationRelativePath.split("/");
  if (segments.some((segment) => segment === ".." || segment === "." || segment === "")) {
    throw new Error("Destination path contains an invalid segment");
  }

  const destinationPath = resolve(artworkRoot, destinationRelativePath);
  if (!isWithin(artworkRoot, destinationPath)) {
    throw new Error("Destination path escapes public/artworks");
  }
  return destinationPath;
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
  const artworkRoot = resolve(root, "public/artworks");
  const manifestPath = resolve(root, "src/content/artbookContent.json");

  if (!isWithin(root, stagingRoot) || !isWithin(root, artworkRoot) || !isWithin(root, manifestPath)) {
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

  return { readManifest, stageImage, saveImport, writeManifest };
}
