import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createServer, type InlineConfig, type ViteDevServer } from "vite";
import { createEditorViteConfig } from "../vite.editor.config";

export const ARTBOOK_PREFERRED_PORT = 5173;
export const EDITOR_PORT = 5190;

export function createArtbookServerConfig(repoRoot: string): InlineConfig {
  return {
    configFile: resolve(repoRoot, "vite.config.ts"),
    server: {
      host: "127.0.0.1",
      port: ARTBOOK_PREFERRED_PORT,
      strictPort: false,
      open: false,
    },
  };
}

export async function runEditor(repoRoot = process.cwd()): Promise<void> {
  let artbookServer: ViteDevServer | undefined;
  let editorServer: ViteDevServer | undefined;
  let releaseLifetime: (() => void) | undefined;
  let shutdownRequested = false;
  const requestStop = () => {
    shutdownRequested = true;
    releaseLifetime?.();
  };

  process.once("SIGINT", requestStop);
  process.once("SIGTERM", requestStop);
  try {
    artbookServer = await createServer(createArtbookServerConfig(repoRoot));
    await artbookServer.listen();
    const artbookPreviewUrl = artbookServer.resolvedUrls?.local?.[0];
    if (!artbookPreviewUrl) {
      throw new Error("Artbook server did not expose a local preview URL");
    }
    if (shutdownRequested) return;

    editorServer = await createServer(
      createEditorViteConfig({ repoRoot, artbookPreviewUrl }),
    );
    await editorServer.listen();
    if (shutdownRequested) return;
    editorServer.openBrowser();

    await new Promise<void>((resolveLifetime) => {
      releaseLifetime = resolveLifetime;
      if (shutdownRequested) resolveLifetime();
    });
  } finally {
    process.removeListener("SIGINT", requestStop);
    process.removeListener("SIGTERM", requestStop);
    await editorServer?.close();
    await artbookServer?.close();
  }
}

const entryPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (entryPath === fileURLToPath(import.meta.url)) {
  runEditor().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
