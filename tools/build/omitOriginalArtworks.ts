import { access, readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { Plugin, ResolvedConfig } from "vite";

type ManifestLike = {
  artworks: Array<{ id: string; pageSrc?: string; fixturePlaceholder?: boolean }>;
};

const ORIGINAL_PREFIX = "/artworks/";
const DISPLAY_PREFIX = "/artworks-display/";

/** Display-derivative paths (relative to the public dir) that the artbook needs at runtime. */
export function requiredDisplayPaths(manifest: ManifestLike): string[] {
  return manifest.artworks
    .map((artwork) => artwork.pageSrc)
    .filter((pageSrc): pageSrc is string => typeof pageSrc === "string" && pageSrc.startsWith(ORIGINAL_PREFIX))
    .map((pageSrc) => `${DISPLAY_PREFIX}${pageSrc.slice(ORIGINAL_PREFIX.length)}`.slice(1));
}

export async function findMissingDisplayArtworks(publicDir: string, manifest: ManifestLike): Promise<string[]> {
  const missing: string[] = [];
  for (const relativePath of requiredDisplayPaths(manifest)) {
    try {
      await access(resolve(publicDir, relativePath));
    } catch {
      missing.push(relativePath);
    }
  }
  return missing;
}

/**
 * The artbook shows /artworks-display/... at runtime. Full-size originals under
 * /artworks/... stay in the repo as the source of truth, but are not copied into
 * the production build, which keeps the deployed site several times smaller.
 * The build fails if any artwork lacks its display derivative, so the runtime
 * fallback to the original is never needed in production.
 */
export function omitOriginalArtworksFromBuild(manifestPath: string): Plugin {
  let config: ResolvedConfig;
  return {
    name: "nene:omit-original-artworks",
    apply: "build",
    configResolved(resolved) {
      config = resolved;
    },
    async buildStart() {
      if (!config.publicDir) return;
      const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as ManifestLike;
      const missing = await findMissingDisplayArtworks(config.publicDir, manifest);
      if (missing.length > 0) {
        this.error(
          `Missing display artwork derivatives (run "npm run artworks:display"):\n${missing.map((path) => `  - ${path}`).join("\n")}`,
        );
      }
    },
    async closeBundle() {
      const outDir = resolve(config.root, config.build.outDir);
      await rm(resolve(outDir, "artworks"), { recursive: true, force: true });
    },
  };
}
