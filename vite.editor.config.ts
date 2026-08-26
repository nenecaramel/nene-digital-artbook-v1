import { defineConfig, type InlineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createArtbookEditorPlugin } from "./tools/editor/editorPlugin";

export type EditorViteConfigOptions = {
  repoRoot?: string;
  artbookPreviewUrl?: string;
};

export function createEditorViteConfig(options: EditorViteConfigOptions = {}): InlineConfig {
  return {
    configFile: false,
    plugins: [
      react(),
      createArtbookEditorPlugin(options.repoRoot ?? process.cwd(), {
        artbookPreviewUrl: options.artbookPreviewUrl ?? "",
      }),
    ],
    server: {
      host: "127.0.0.1",
      port: 5190,
      strictPort: true,
      open: "/editor.html",
    },
  };
}

export default defineConfig(createEditorViteConfig());
