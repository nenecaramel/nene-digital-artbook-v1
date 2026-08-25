import type { IncomingMessage, ServerResponse } from "node:http";
import { isAbsolute } from "node:path";
import type { Plugin } from "vite";
import {
  createManifestStore,
  type StagedArtwork,
} from "./manifestStore";
import {
  applyArtworkEdit,
  applyArtworkImport,
  deleteExistingArtwork,
  insertBlankLayout,
  reorderLayout,
  type InsertIntent,
  type LayoutMode,
} from "./mutations";
import type { ArtbookContentManifest, ManifestArtwork } from "../../src/content/artbookContent";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export const EDITOR_REQUEST_HEADERS = {
  originalName: "x-artbook-original-name",
  declaredMediaType: "x-artbook-declared-media-type",
} as const;

export type EditorState = {
  artbookPreviewUrl: string;
  manifest: ArtbookContentManifest;
  artworks: ArtbookContentManifest["artworks"];
  years: ArtbookContentManifest["years"];
};

type ManifestStore = ReturnType<typeof createManifestStore>;

type EditorApiOptions = {
  repoRoot: string;
  artbookPreviewUrl: string;
  store?: ManifestStore;
};

type EditorPluginOptions = {
  artbookPreviewUrl?: string;
  store?: ManifestStore;
};

class EditorHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "EditorHttpError";
    this.status = status;
  }
}

function sendJson(
  response: ServerResponse,
  status: number,
  payload: Record<string, unknown>,
): void {
  if (response.headersSent) return;
  const body = JSON.stringify(payload);
  response.statusCode = status;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("content-length", Buffer.byteLength(body));
  response.end(body);
}

function sendError(response: ServerResponse, status: number, message: string): void {
  sendJson(response, status, { error: message });
}

function headerValue(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return value;
}

function isLoopbackAddress(address: string | undefined): boolean {
  return (
    address === "127.0.0.1" ||
    address === "::1" ||
    address === "::ffff:127.0.0.1"
  );
}

function isAllowedHost(hostHeader: string | undefined, remoteAddress: string | undefined): boolean {
  if (!isLoopbackAddress(remoteAddress) || !hostHeader) return false;
  const trimmed = hostHeader.trim().toLowerCase();
  const hostname = trimmed.startsWith("[")
    ? trimmed.slice(1, trimmed.indexOf("]"))
    : trimmed.split(":", 1)[0];
  return hostname === "127.0.0.1" || hostname === "localhost";
}

async function readRawBody(request: IncomingMessage, ceiling: number): Promise<Uint8Array> {
  const lengthHeader = headerValue(request, "content-length");
  if (lengthHeader !== undefined) {
    const declaredLength = Number(lengthHeader);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new EditorHttpError(400, "Invalid Content-Length");
    }
    if (declaredLength > ceiling) {
      request.resume();
      throw new EditorHttpError(413, "Upload exceeds the 100 MiB limit");
    }
  }

  return await new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      request.resume();
      reject(error);
    };

    request.on("data", (chunk: Buffer | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += bytes.byteLength;
      if (total > ceiling) {
        fail(new EditorHttpError(413, "Upload exceeds the 100 MiB limit"));
        return;
      }
      chunks.push(bytes);
    });
    request.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    request.on("error", (error) => fail(new EditorHttpError(400, error.message)));
  });
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const contentType = headerValue(request, "content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new EditorHttpError(400, "Content-Type must be application/json");
  }
  const bytes = await readRawBody(request, MAX_UPLOAD_BYTES);
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(bytes).toString("utf8"));
  } catch {
    throw new EditorHttpError(400, "Malformed JSON body");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new EditorHttpError(400, "JSON body must be an object");
  }
  return parsed as Record<string, unknown>;
}

function requireString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== "string" || value.length === 0 || value.includes("\0")) {
    throw new EditorHttpError(400, `${field} must be a non-empty string`);
  }
  return value;
}

function requireInteger(body: Record<string, unknown>, field: string): number {
  const value = body[field];
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new EditorHttpError(400, `${field} must be an integer`);
  }
  return value;
}

function parseDate(value: unknown): { year: number; month?: number; day?: number } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new EditorHttpError(400, "date must be an object");
  }
  const date = value as Record<string, unknown>;
  if (typeof date.year !== "number" || !Number.isInteger(date.year)) {
    throw new EditorHttpError(400, "date.year must be an integer");
  }
  const parsed: { year: number; month?: number; day?: number } = { year: date.year };
  if (date.month !== undefined) {
    if (typeof date.month !== "number" || !Number.isInteger(date.month)) {
      throw new EditorHttpError(400, "date.month must be an integer");
    }
    parsed.month = date.month;
  }
  if (date.day !== undefined) {
    if (typeof date.day !== "number" || !Number.isInteger(date.day)) {
      throw new EditorHttpError(400, "date.day must be an integer");
    }
    parsed.day = date.day;
  }
  return parsed;
}

function parseIntent(value: unknown): InsertIntent {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new EditorHttpError(400, "intent must be an object");
  }
  const intent = value as Record<string, unknown>;
  const sectionYear = intent.sectionYear;
  if (typeof sectionYear !== "number" || !Number.isInteger(sectionYear)) {
    throw new EditorHttpError(400, "intent.sectionYear must be an integer");
  }
  const kind = intent.kind;
  if (kind === "section-end") return { kind, sectionYear };
  if (kind === "before" || kind === "after") {
    const layoutId = intent.layoutId;
    if (typeof layoutId !== "string" || layoutId.length === 0) {
      throw new EditorHttpError(400, "intent.layoutId must be a non-empty string");
    }
    return { kind, layoutId, sectionYear };
  }
  if (kind === "right-of" || kind === "left-of") {
    const siblingLayoutId = intent.siblingLayoutId;
    if (typeof siblingLayoutId !== "string" || siblingLayoutId.length === 0) {
      throw new EditorHttpError(400, "intent.siblingLayoutId must be a non-empty string");
    }
    return { kind, siblingLayoutId, sectionYear };
  }
  throw new EditorHttpError(400, "intent.kind is unsupported");
}

function parseDestination(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.includes("\0")) {
    throw new EditorHttpError(400, "destinationRelativePath must be a relative path");
  }
  if (isAbsolute(value) || value.includes("\\")) {
    throw new EditorHttpError(400, "destinationRelativePath must be a relative path");
  }
  const segments = value.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new EditorHttpError(400, "destinationRelativePath contains an invalid segment");
  }
  return value;
}

function sourceRelativePath(pageSrc: string | undefined): string {
  if (typeof pageSrc !== "string" || !pageSrc.startsWith("/artworks/")) {
    throw new EditorHttpError(400, "Existing artwork pageSrc must remain under /artworks");
  }
  return parseDestination(pageSrc.slice("/artworks/".length));
}

function editorState(manifest: ArtbookContentManifest, artbookPreviewUrl: string): EditorState {
  return {
    artbookPreviewUrl,
    manifest,
    artworks: manifest.artworks,
    years: manifest.years,
  };
}

function mutationError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (/duplicate|already exists|collision/i.test(message)) {
    throw new EditorHttpError(409, message);
  }
  if (/does not exist|not found|missing target/i.test(message)) {
    throw new EditorHttpError(404, message);
  }
  throw new EditorHttpError(400, message);
}

function storeError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (/ENOENT|no such file|missing asset|asset does not exist/i.test(message)) {
    throw new EditorHttpError(404, "Artwork asset does not exist");
  }
  if (/destination already exists/i.test(message)) {
    throw new EditorHttpError(409, message);
  }
  if (/destination|path|relative|escapes/i.test(message)) {
    throw new EditorHttpError(400, message);
  }
  throw new EditorHttpError(500, "Failed to persist editor changes");
}

function analyzeError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (/image|format|dimension|header|unsupported/i.test(message)) {
    throw new EditorHttpError(400, message);
  }
  throw new EditorHttpError(500, "Failed to stage artwork");
}

function analyzedResponse(staged: StagedArtwork): Record<string, unknown> {
  return {
    token: staged.token,
    originalName: staged.originalName,
    format: staged.analysis.format,
    width: staged.analysis.width,
    height: staged.analysis.height,
    byteLength: staged.analysis.byteLength,
    sha256: staged.analysis.sha256,
  };
}

export function createEditorApiHandler(options: EditorApiOptions) {
  const store = options.store ?? createManifestStore(options.repoRoot);
  const stagedByToken = new Map<string, StagedArtwork>();

  return async function editorApiHandler(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    if (!isAllowedHost(headerValue(request, "host"), request.socket?.remoteAddress)) {
      sendError(response, 403, "Editor API accepts loopback requests only");
      return;
    }

    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    try {
      if (request.method === "GET" && url.pathname === "/api/editor/state") {
        const manifest = await store.readManifest();
        sendJson(response, 200, editorState(manifest, options.artbookPreviewUrl));
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/editor/analyze") {
        if (headerValue(request, "content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/octet-stream") {
          throw new EditorHttpError(400, "Content-Type must be application/octet-stream");
        }
        const originalName = headerValue(request, EDITOR_REQUEST_HEADERS.originalName);
        const declaredMediaType = headerValue(request, EDITOR_REQUEST_HEADERS.declaredMediaType);
        if (!originalName || originalName.includes("\0") || !declaredMediaType) {
          throw new EditorHttpError(400, "Original name and declared media type headers are required");
        }
        const bytes = await readRawBody(request, MAX_UPLOAD_BYTES);
        let staged: StagedArtwork;
        try {
          staged = await store.stageImage(originalName, bytes);
        } catch (error) {
          analyzeError(error);
        }
        stagedByToken.set(staged.token, staged);
        sendJson(response, 200, analyzedResponse(staged));
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/editor/save") {
        const body = await readJson(request);
        const requestedLayout = body.layout;
        if (requestedLayout === "blank") {
          if (body.token !== undefined) {
            throw new EditorHttpError(400, "Standalone blank save must not include an upload token");
          }
          const nextInput = {
            layoutId: requireString(body, "layoutId"),
            sectionYear: requireInteger(body, "sectionYear"),
            intent: parseIntent(body.intent),
          };
          const current = await store.readManifest();
          let nextManifest: ArtbookContentManifest;
          try {
            nextManifest = insertBlankLayout(current, nextInput);
          } catch (error) {
            mutationError(error);
          }
          try {
            await store.writeManifest(nextManifest);
          } catch (error) {
            storeError(error);
          }
          sendJson(response, 200, editorState(await store.readManifest(), options.artbookPreviewUrl));
          return;
        }

        const token = requireString(body, "token");
        const staged = stagedByToken.get(token);
        if (!staged) {
          throw new EditorHttpError(404, "Unknown staging token");
        }
        const id = requireString(body, "id");
        const title = body.title === undefined ? undefined : requireString(body, "title");
        const date = parseDate(body.date);
        const sectionYear = requireInteger(body, "sectionYear");
        const destinationRelativePath = parseDestination(body.destinationRelativePath);
        const layout = requireString(body, "layout") as Exclude<LayoutMode, "blank">;
        const intent = parseIntent(body.intent);
        const artwork: ManifestArtwork = {
          id,
          ...(title === undefined ? {} : { title }),
          pageSrc: `/artworks/${destinationRelativePath}`,
          width: staged.analysis.width,
          height: staged.analysis.height,
          date,
          sectionYear,
          hidden: false,
        };
        const current = await store.readManifest();
        let nextManifest: ArtbookContentManifest;
        try {
          nextManifest = applyArtworkImport(current, {
            artwork,
            sectionYear,
            layout,
            layoutId: `${id}-layout`,
            intent,
          });
        } catch (error) {
          mutationError(error);
        }
        try {
          await store.saveImport({ staged, destinationRelativePath, nextManifest });
        } catch (error) {
          storeError(error);
        }
        stagedByToken.delete(token);
        sendJson(response, 200, editorState(await store.readManifest(), options.artbookPreviewUrl));
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/editor/edit") {
        const body = await readJson(request);
        const artworkId = requireString(body, "artworkId");
        const title = body.title === undefined ? undefined : requireString(body, "title");
        const date = parseDate(body.date);
        const sectionYear = requireInteger(body, "sectionYear");
        const destinationRelativePath = parseDestination(body.destinationRelativePath);
        const layout = requireString(body, "layout") as Exclude<LayoutMode, "blank">;
        const current = await store.readManifest();
        const existingArtwork = current.artworks.find((artwork) => artwork.id === artworkId);
        if (!existingArtwork) {
          throw new EditorHttpError(404, `Artwork ${artworkId} does not exist`);
        }
        const sourcePath = sourceRelativePath(existingArtwork.pageSrc);
        let nextManifest: ArtbookContentManifest;
        try {
          nextManifest = applyArtworkEdit(current, {
            artworkId,
            ...(title === undefined ? {} : { title }),
            date,
            sectionYear,
            pageSrc: `/artworks/${destinationRelativePath}`,
            layout,
          });
        } catch (error) {
          mutationError(error);
        }
        try {
          await store.saveEdit({ sourceRelativePath: sourcePath, destinationRelativePath, nextManifest });
        } catch (error) {
          storeError(error);
        }
        sendJson(response, 200, editorState(await store.readManifest(), options.artbookPreviewUrl));
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/editor/delete") {
        const body = await readJson(request);
        const artworkId = requireString(body, "artworkId");
        const current = await store.readManifest();
        const existingArtwork = current.artworks.find((artwork) => artwork.id === artworkId);
        if (!existingArtwork) {
          throw new EditorHttpError(404, `Artwork ${artworkId} does not exist`);
        }
        const sourcePath = sourceRelativePath(existingArtwork.pageSrc);
        let nextManifest: ArtbookContentManifest;
        try {
          nextManifest = deleteExistingArtwork(current, { artworkId });
        } catch (error) {
          mutationError(error);
        }
        try {
          await store.deleteAsset({ sourceRelativePath: sourcePath, nextManifest });
        } catch (error) {
          storeError(error);
        }
        sendJson(response, 200, editorState(await store.readManifest(), options.artbookPreviewUrl));
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/editor/reorder") {
        const body = await readJson(request);
        const current = await store.readManifest();
        let nextManifest: ArtbookContentManifest;
        try {
          nextManifest = reorderLayout(current, {
            sectionYear: requireInteger(body, "sectionYear"),
            layoutId: requireString(body, "layoutId"),
            targetIndex: requireInteger(body, "targetIndex"),
          });
        } catch (error) {
          mutationError(error);
        }
        try {
          await store.writeManifest(nextManifest);
        } catch (error) {
          storeError(error);
        }
        sendJson(response, 200, editorState(await store.readManifest(), options.artbookPreviewUrl));
        return;
      }

      sendError(response, 404, "Editor endpoint not found");
    } catch (error) {
      if (error instanceof EditorHttpError) {
        sendError(response, error.status, error.message);
        return;
      }
      sendError(response, 500, "Unexpected editor server failure");
    }
  };
}

export function createArtbookEditorPlugin(
  repoRoot: string,
  options: EditorPluginOptions | string = {},
): Plugin {
  const normalizedOptions: EditorPluginOptions =
    typeof options === "string" ? { artbookPreviewUrl: options } : options;
  const handler = createEditorApiHandler({
    repoRoot,
    artbookPreviewUrl: normalizedOptions.artbookPreviewUrl ?? "",
    store: normalizedOptions.store,
  });

  return {
    name: "artbook-editor-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!isAllowedHost(headerValue(request, "host"), request.socket?.remoteAddress)) {
          sendError(response, 403, "Editor API accepts loopback requests only");
          return;
        }
        if (!request.url?.startsWith("/api/editor/")) {
          next();
          return;
        }
        void handler(request, response);
      });
    },
  };
}
