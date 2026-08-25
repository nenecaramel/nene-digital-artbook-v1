import type { ArtbookContentManifest, ManifestArtwork } from "../content/artbookContent";

export type EditorState = {
  artbookPreviewUrl: string;
  manifest: ArtbookContentManifest;
  artworks: ManifestArtwork[];
  years: ArtbookContentManifest["years"];
};

export type AnalyzeResult = {
  token: string;
  originalName: string;
  format: "png" | "jpg" | "webp";
  width: number;
  height: number;
  byteLength: number;
  sha256: string;
};

export type ArtworkLayout = "full" | "single" | "spread-full" | "spread-margin";

export type AuthoringIntent =
  | { kind: "section-end"; sectionYear: number }
  | { kind: "before" | "after"; layoutId: string; sectionYear: number }
  | { kind: "left-of" | "right-of"; siblingLayoutId: string; sectionYear: number };

export type SaveArtworkInput = {
  token: string;
  id: string;
  title?: string;
  date: { year: number; month?: number; day?: number };
  sectionYear: number;
  destinationRelativePath: string;
  layout: ArtworkLayout;
  intent: AuthoringIntent;
};

export type SaveBlankInput = {
  layout: "blank";
  layoutId: string;
  sectionYear: number;
  intent: Exclude<AuthoringIntent, { kind: "left-of" | "right-of" }>;
};

export type EditArtworkInput = {
  artworkId: string;
  title?: string;
  date: { year: number; month?: number; day?: number };
  sectionYear: number;
  destinationRelativePath: string;
  layout: ArtworkLayout;
};

export type DeleteArtworkInput = {
  artworkId: string;
};

export type ReorderInput = {
  sectionYear: number;
  layoutId: string;
  targetIndex: number;
};

export type EditorApi = {
  fetchEditorState: () => Promise<EditorState>;
  analyzeArtwork: (file: File) => Promise<AnalyzeResult>;
  saveArtwork: (input: SaveArtworkInput) => Promise<EditorState>;
  editArtwork: (input: EditArtworkInput) => Promise<EditorState>;
  deleteArtwork: (input: DeleteArtworkInput) => Promise<EditorState>;
  saveBlank: (input: SaveBlankInput) => Promise<EditorState>;
  reorderArtwork: (input: ReorderInput) => Promise<EditorState>;
};

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  if (!response.ok) {
    const errorValue = payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>).error
      : undefined;
    const message = typeof errorValue === "string"
      ? errorValue
      : `Editor request failed with status ${response.status}`;
    throw new Error(message);
  }
  return payload as T;
}

function jsonRequest<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const editorApi: EditorApi = {
  fetchEditorState: () => requestJson<EditorState>("/api/editor/state"),

  analyzeArtwork: (file) => requestJson<AnalyzeResult>("/api/editor/analyze", {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "x-artbook-original-name": file.name,
      "x-artbook-declared-media-type": file.type || "application/octet-stream",
    },
    body: file,
  }),

  saveArtwork: (input) => jsonRequest<EditorState>("/api/editor/save", input),

  editArtwork: (input) => jsonRequest<EditorState>("/api/editor/edit", input),

  deleteArtwork: (input) => jsonRequest<EditorState>("/api/editor/delete", input),

  saveBlank: (input) => jsonRequest<EditorState>("/api/editor/save", input),

  reorderArtwork: (input) => jsonRequest<EditorState>("/api/editor/reorder", input),
};

export const {
  fetchEditorState,
  analyzeArtwork,
  saveArtwork,
  editArtwork,
  deleteArtwork,
  saveBlank,
  reorderArtwork,
} = editorApi;
