import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { omitOriginalArtworksFromBuild } from "./tools/build/omitOriginalArtworks";

export default defineConfig({
  plugins: [
    react(),
    omitOriginalArtworksFromBuild(
      fileURLToPath(new URL("./src/content/artbookContent.json", import.meta.url)),
    ),
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
