import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createEditorApiHandler, EDITOR_REQUEST_HEADERS, MAX_UPLOAD_BYTES } from "./editorPlugin";
import { createArtbookServerConfig } from "../../scripts/editor";
import { createEditorViteConfig } from "../../vite.editor.config";
import normalViteConfig from "../../vite.config";
import type { ArtbookContentManifest } from "../../src/content/artbookContent";
import { useFakeDisplayJpegEncoder } from "./fakeDisplayJpegEncoder";

useFakeDisplayJpegEncoder();

const PNG_1X1 = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  ),
);
const JPEG_1X1 = Uint8Array.from(
  Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AYf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AYf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Aqf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IV//2gAMAwEAAgADAAAAEP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8QX//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QX//EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEAAT8QX//Z",
    "base64",
  ),
);
const WEBP_1X1 = Uint8Array.from(
  Buffer.from(
    "UklGRiIAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==",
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
      {
        id: "tail",
        title: "Tail",
        pageSrc: "/artworks/2023/tail.png",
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
          {
            id: "tail-layout",
            layout: "full",
            items: [{ artworkId: "tail" }],
          },
        ],
      },
    ],
  };
}

function complexManifest(): ArtbookContentManifest {
  const manifest = baseManifest();
  manifest.artworks.push(
    {
      id: "complex-main",
      title: "Complex main",
      pageSrc: "/artworks/2023/complex-main.png",
      width: 1,
      height: 1,
      date: { year: 2023 },
      hidden: false,
    },
    {
      id: "complex-small",
      title: "Complex small",
      pageSrc: "/artworks/2023/complex-small.png",
      width: 1,
      height: 1,
      date: { year: 2023 },
      hidden: false,
    },
  );
  manifest.years[0].layouts.push({
    id: "complex-layout",
    layout: "feature-pair",
    items: [
      {
        artworkId: "complex-main",
        placement: { x: 0.1, y: 0.1, width: 0.5, height: 0.6, fit: "contain" },
      },
      {
        artworkId: "complex-small",
        placement: { x: 0.65, y: 0.55, width: 0.2, height: 0.25, fit: "contain" },
      },
    ],
  });
  return manifest;
}

async function withTempRepo<T>(
  callback: (repoRoot: string) => Promise<T>,
  manifest: ArtbookContentManifest = baseManifest(),
): Promise<T> {
  const repoRoot = await mkdtemp(join(tmpdir(), "nene-artbook-editor-api-"));
  try {
    await mkdir(join(repoRoot, "src/content"), { recursive: true });
    await mkdir(join(repoRoot, "public/artworks"), { recursive: true });
    await writeFile(
      join(repoRoot, "src/content/artbookContent.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    return await callback(repoRoot);
  } finally {
    await rm(repoRoot, { recursive: true, force: true });
  }
}

type ApiResponse = {
  status: number;
  body: unknown;
  rawBody: Buffer;
};

async function startApi(repoRoot: string, artbookPreviewUrl = "http://127.0.0.1:5174/"): Promise<{
  server: Server;
  port: number;
}> {
  const handler = createEditorApiHandler({ repoRoot, artbookPreviewUrl });
  const server = createServer((request, response) => {
    void handler(request, response);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return { server, port: address.port };
}

async function stopApi(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function requestApi(
  port: number,
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: Uint8Array | string;
    host?: string;
  } = {},
): Promise<ApiResponse> {
  const body = options.body === undefined
    ? undefined
    : typeof options.body === "string"
      ? Buffer.from(options.body, "utf8")
      : Buffer.from(options.body);
  const headers = { ...(options.headers ?? {}) };
  if (body && headers["content-length"] === undefined) {
    headers["content-length"] = String(body.byteLength);
  }
  if (headers.host === undefined) {
    headers.host = options.host ?? `127.0.0.1:${port}`;
  }

  return await new Promise<ApiResponse>((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: options.method ?? "GET",
        headers,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          const rawBody = Buffer.concat(chunks);
          let parsed: unknown = rawBody.toString("utf8");
          try {
            parsed = JSON.parse(rawBody.toString("utf8"));
          } catch {
            // Keep non-JSON response bodies observable for test failures.
          }
          resolve({ status: response.statusCode ?? 0, body: parsed, rawBody });
        });
      },
    );
    request.on("error", reject);
    if (body) request.write(body);
    request.end();
  });
}

function jsonBody(response: ApiResponse): Record<string, any> {
  assert.equal(typeof response.body, "object");
  assert.ok(response.body);
  return response.body as Record<string, any>;
}

async function analyze(port: number, bytes: Uint8Array, name: string, mediaType: string) {
  const response = await requestApi(port, "/api/editor/analyze", {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      [EDITOR_REQUEST_HEADERS.originalName]: name,
      [EDITOR_REQUEST_HEADERS.declaredMediaType]: mediaType,
    },
    body: bytes,
  });
  assert.equal(response.status, 200);
  return jsonBody(response);
}

function artworkSaveBody(token: string, overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    token,
    id: "imported",
    title: "Imported",
    date: { year: 2024, month: 5, day: 21 },
    sectionYear: 2023,
    destinationRelativePath: "2023/imported.png",
    layout: "full",
    intent: { kind: "section-end", sectionYear: 2023 },
    ...overrides,
  });
}

function artworkEditBody(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    artworkId: "existing",
    title: "Edited existing",
    date: { year: 2024, month: 5, day: 21 },
    sectionYear: 2023,
    destinationRelativePath: "2023/existing-renamed.png",
    layout: "spread-margin",
    width: 9999,
    height: 8888,
    sha256: "forged",
    sourceRelativePath: "/tmp/forged.png",
    ...overrides,
  });
}

function fakeResponse(): { response: ServerResponse; state: { statusCode: number; body: string } } {
  const state = { statusCode: 0, body: "" };
  const response = {
    headersSent: false,
    setHeader() {},
    end(body?: string | Uint8Array) {
      state.body = body === undefined ? "" : Buffer.from(body).toString("utf8");
    },
    get statusCode() {
      return state.statusCode;
    },
    set statusCode(value: number) {
      state.statusCode = value;
    },
  } as unknown as ServerResponse;
  return { response, state };
}

test("GET state returns the real preview URL and preserves complex layout data", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot, "http://127.0.0.1:6001/");
    try {
      const response = await requestApi(port, "/api/editor/state");
      assert.equal(response.status, 200);
      const body = jsonBody(response);
      assert.equal(body.artbookPreviewUrl, "http://127.0.0.1:6001/");
      assert.deepEqual(body.manifest, baseManifest());
      assert.deepEqual(body.artworks, baseManifest().artworks);
      assert.deepEqual(body.years, baseManifest().years);
    } finally {
      await stopApi(server);
    }
  });

  await withTempRepo(async (repoRoot) => {
    const manifest = complexManifest();
    await writeFile(
      join(repoRoot, "src/content/artbookContent.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/state");
      assert.deepEqual(jsonBody(response).manifest.years[0].layouts.at(-1), manifest.years[0].layouts.at(-1));
    } finally {
      await stopApi(server);
    }
  });
});

test("analyze accepts raw PNG, JPEG, and WebP bytes and returns authoritative metadata", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot);
    try {
      for (const [bytes, name, mediaType, format] of [
        [PNG_1X1, "source.png", "image/png", "png"],
        [JPEG_1X1, "source.jpg", "image/jpeg", "jpg"],
        [WEBP_1X1, "source.webp", "image/webp", "webp"],
      ] as const) {
        const result = await analyze(port, bytes, name, mediaType);
        assert.equal(result.originalName, name);
        assert.equal(result.format, format);
        assert.equal(result.width, 1);
        assert.equal(result.height, 1);
        assert.equal(result.byteLength, bytes.byteLength);
        assert.equal(typeof result.sha256, "string");
        assert.match(result.token, /^[a-f0-9-]+$/i);
      }
    } finally {
      await stopApi(server);
    }
  });
});

test("analyze rejects wrong content type and bodies over 100 MiB with JSON errors", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot);
    try {
      const wrongType = await requestApi(port, "/api/editor/analyze", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [EDITOR_REQUEST_HEADERS.originalName]: "source.png",
          [EDITOR_REQUEST_HEADERS.declaredMediaType]: "image/png",
        },
        body: PNG_1X1,
      });
      assert.equal(wrongType.status, 400);
      assert.equal(typeof jsonBody(wrongType).error, "string");

      const tooLarge = await requestApi(port, "/api/editor/analyze", {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          "content-length": String(MAX_UPLOAD_BYTES + 1),
          [EDITOR_REQUEST_HEADERS.originalName]: "large.png",
          [EDITOR_REQUEST_HEADERS.declaredMediaType]: "image/png",
        },
      });
      assert.equal(tooLarge.status, 413);
      assert.equal(typeof jsonBody(tooLarge).error, "string");
    } finally {
      await stopApi(server);
    }
  });
});

test("malformed JSON and unknown staging tokens return the required error contract", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot);
    try {
      const malformed = await requestApi(port, "/api/editor/reorder", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      });
      assert.equal(malformed.status, 400);
      assert.equal(typeof jsonBody(malformed).error, "string");

      const unknownToken = await requestApi(port, "/api/editor/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: "unknown-token" }),
      });
      assert.equal(unknownToken.status, 404);
      assert.equal(typeof jsonBody(unknownToken).error, "string");
    } finally {
      await stopApi(server);
    }
  });
});

test("artwork save uses server-side staged analysis and ignores forged metadata", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot);
    try {
      const analyzed = await analyze(port, PNG_1X1, "source.png", "image/png");
      const response = await requestApi(port, "/api/editor/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkSaveBody(analyzed.token, {
          width: 9999,
          height: 7777,
          sha256: "forged",
          stagedPath: "/tmp/forged.png",
          analysis: { width: 9999, height: 7777, sha256: "forged" },
          pageSrc: "/tmp/forged.png",
        }),
      });
      assert.equal(response.status, 200);
      const body = jsonBody(response);
      const imported = body.manifest.artworks.find((item: any) => item.id === "imported");
      assert.deepEqual(imported, {
        id: "imported",
        title: "Imported",
        pageSrc: "/artworks/2023/imported.png",
        width: 1,
        height: 1,
        date: { year: 2024, month: 5, day: 21 },
        sectionYear: 2023,
        hidden: false,
      });
      assert.deepEqual(
        [...await readFile(join(repoRoot, "public/artworks/2023/imported.png"))],
        [...PNG_1X1],
      );
    } finally {
      await stopApi(server);
    }
  });
});

test("edit endpoint derives the source asset and preserves its bytes while moving a simple layout across years", async () => {
  const manifest = baseManifest();
  manifest.years.push({ year: 2025, layouts: [] });
  await withTempRepo(async (repoRoot) => {
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkEditBody({ sectionYear: 2025, destinationRelativePath: "2025/existing-renamed.png" }),
      });
      assert.equal(response.status, 200);
      const body = jsonBody(response);
      const edited = body.manifest.artworks.find((item: any) => item.id === "existing");
      assert.equal(edited.id, "existing");
      assert.equal(edited.title, "Edited existing");
      assert.deepEqual(edited.date, { year: 2024, month: 5, day: 21 });
      assert.equal(edited.sectionYear, 2025);
      assert.equal(edited.pageSrc, "/artworks/2025/existing-renamed.png");
      assert.equal(edited.width, 1);
      assert.equal(edited.height, 1);
      assert.deepEqual(body.manifest.years[0].layouts.map((layout: any) => layout.id), ["tail-layout"]);
      assert.deepEqual(body.manifest.years[1].layouts.map((layout: any) => layout.id), ["existing-layout"]);
      assert.deepEqual(
        [...await readFile(join(repoRoot, "public/artworks/2025/existing-renamed.png"))],
        [...PNG_1X1],
      );
      await assert.rejects(stat(sourcePath));
    } finally {
      await stopApi(server);
    }
  }, manifest);
});

test("edit endpoint keeps complex layouts read-only and leaves files and manifest unchanged", async () => {
  await withTempRepo(async (repoRoot) => {
    const sourcePath = join(repoRoot, "public/artworks/2023/complex-main.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkEditBody({ artworkId: "complex-main", destinationRelativePath: "2023/complex-main-renamed.png" }),
      });
      assert.equal(response.status, 400);
      assert.match(String(jsonBody(response).error), /complex|read-only|simple/i);
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
      assert.deepEqual(await readFile(sourcePath), Buffer.from(PNG_1X1));
      await assert.rejects(stat(join(repoRoot, "public/artworks/2023/complex-main-renamed.png")));
    } finally {
      await stopApi(server);
    }
  }, complexManifest());
});

test("edit destination collisions return 409 without changing the source or manifest", async () => {
  await withTempRepo(async (repoRoot) => {
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    const destinationPath = join(repoRoot, "public/artworks/2023/existing-renamed.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    await writeFile(destinationPath, Buffer.from("collision", "utf8"));
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkEditBody(),
      });
      assert.equal(response.status, 409);
      assert.deepEqual(await readFile(sourcePath), Buffer.from(PNG_1X1));
      assert.deepEqual(await readFile(destinationPath), Buffer.from("collision", "utf8"));
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
    } finally {
      await stopApi(server);
    }
  });
});

test("delete endpoint removes only the selected simple artwork, layout, and server-derived asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artworkId: "existing", sourceRelativePath: "/tmp/forged.png" }),
      });
      assert.equal(response.status, 200);
      const manifest = jsonBody(response).manifest;
      assert.equal(manifest.artworks.some((artwork: any) => artwork.id === "existing"), false);
      assert.deepEqual(manifest.years[0].layouts.map((layout: any) => layout.id), ["tail-layout"]);
      await assert.rejects(stat(sourcePath));
    } finally {
      await stopApi(server);
    }
  });
});

test("delete endpoint rejects a shared asset without changing the manifest or bytes", async () => {
  const manifest = baseManifest();
  manifest.artworks.push({
    id: "shared-artwork",
    title: "Shared artwork",
    pageSrc: "/artworks/2023/existing.png",
    width: 1,
    height: 1,
    date: { year: 2023 },
    hidden: false,
  });
  manifest.years[0].layouts.push({
    id: "shared-artwork-layout",
    layout: "single",
    items: [{ artworkId: "shared-artwork" }],
  });

  await withTempRepo(async (repoRoot) => {
    const sourcePath = join(repoRoot, "public/artworks/2023/existing.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(sourcePath, PNG_1X1);
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const originalAsset = await readFile(sourcePath);
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artworkId: "existing" }),
      });
      assert.equal(response.status, 400);
      assert.match(String(jsonBody(response).error), /shared by another artwork|cannot be deleted safely/i);
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
      assert.deepEqual(await readFile(sourcePath), originalAsset);
    } finally {
      await stopApi(server);
    }
  }, manifest);
});

test("delete endpoint rejects missing assets and complex artworks without writing", async () => {
  await withTempRepo(async (repoRoot) => {
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const missingAsset = await requestApi(port, "/api/editor/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artworkId: "existing" }),
      });
      assert.equal(missingAsset.status, 404);
      assert.equal(typeof jsonBody(missingAsset).error, "string");
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
    } finally {
      await stopApi(server);
    }
  });

  await withTempRepo(async (repoRoot) => {
    const manifest = complexManifest();
    await writeFile(
      join(repoRoot, "src/content/artbookContent.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    const complexPath = join(repoRoot, "public/artworks/2023/complex-main.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(complexPath, PNG_1X1);
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artworkId: "complex-main" }),
      });
      assert.equal(response.status, 400);
      assert.match(String(jsonBody(response).error), /complex|read-only|simple/i);
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
      assert.deepEqual(await readFile(complexPath), Buffer.from(PNG_1X1));
    } finally {
      await stopApi(server);
    }
  });
});

test("standalone blank save creates an empty layout without an upload token", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          layout: "blank",
          layoutId: "api-blank",
          sectionYear: 2023,
          intent: { kind: "section-end", sectionYear: 2023 },
        }),
      });
      assert.equal(response.status, 200);
      const blank = jsonBody(response).manifest.years[0].layouts.at(-1);
      assert.equal(blank.layout, "blank");
      assert.deepEqual(blank.items, []);
    } finally {
      await stopApi(server);
    }
  });
});

test("reorder persists layout order without touching artwork files", async () => {
  await withTempRepo(async (repoRoot) => {
    const existingAssetPath = join(repoRoot, "public/artworks/2023/existing.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(existingAssetPath, Buffer.from("existing-artwork", "utf8"));
    const originalAsset = await readFile(existingAssetPath);
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/reorder", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sectionYear: 2023, layoutId: "tail-layout", targetIndex: 0 }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(
        jsonBody(response).manifest.years[0].layouts.map((layout: any) => layout.id),
        ["tail-layout", "existing-layout"],
      );
      assert.equal(
        (await readFile(join(repoRoot, "src/content/artbookContent.json"))).toString("utf8"),
        `${JSON.stringify(jsonBody(response).manifest, null, 2)}\n`,
      );
      assert.deepEqual(await readFile(existingAssetPath), originalAsset);
      assert.notEqual(originalManifest.toString(), "");
    } finally {
      await stopApi(server);
    }
  });
});

test("destination collision returns 409 without overwriting or changing the manifest", async () => {
  await withTempRepo(async (repoRoot) => {
    const destination = join(repoRoot, "public/artworks/2023/imported.png");
    await mkdir(join(repoRoot, "public/artworks/2023"), { recursive: true });
    await writeFile(destination, Buffer.from("existing", "utf8"));
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const analyzed = await analyze(port, PNG_1X1, "source.png", "image/png");
      const response = await requestApi(port, "/api/editor/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkSaveBody(analyzed.token),
      });
      assert.equal(response.status, 409);
      assert.equal(typeof jsonBody(response).error, "string");
      assert.deepEqual(await readFile(destination), Buffer.from("existing", "utf8"));
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
    } finally {
      await stopApi(server);
    }
  });
});

test("invalid Host is rejected with 403", async () => {
  await withTempRepo(async (repoRoot) => {
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/state", { host: "evil.example" });
      assert.equal(response.status, 403);
      assert.equal(typeof jsonBody(response).error, "string");
    } finally {
      await stopApi(server);
    }
  });
});

test("unknown or missing remote addresses are rejected even with a localhost Host", async () => {
  await withTempRepo(async (repoRoot) => {
    const handler = createEditorApiHandler({
      repoRoot,
      artbookPreviewUrl: "http://127.0.0.1:5173/",
    });
    for (const remoteAddress of ["203.0.113.10", "", undefined] as const) {
      const request = {
        method: "GET",
        url: "/api/editor/state",
        headers: { host: "127.0.0.1" },
        socket: { remoteAddress },
      } as unknown as IncomingMessage;
      const captured = fakeResponse();
      await handler(request, captured.response);
      assert.equal(captured.state.statusCode, 403);
      assert.deepEqual(JSON.parse(captured.state.body), {
        error: "Editor API accepts loopback requests only",
      });
    }
  });
});

test("missing reorder target returns 404 without changing the manifest", async () => {
  await withTempRepo(async (repoRoot) => {
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const response = await requestApi(port, "/api/editor/reorder", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sectionYear: 2023, layoutId: "missing-layout", targetIndex: 0 }),
      });
      assert.equal(response.status, 404);
      assert.equal(typeof jsonBody(response).error, "string");
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
    } finally {
      await stopApi(server);
    }
  });
});

test("missing before target returns 404 without writing a manifest or final asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const analyzed = await analyze(port, PNG_1X1, "source.png", "image/png");
      const response = await requestApi(port, "/api/editor/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkSaveBody(analyzed.token, {
          intent: { kind: "before", layoutId: "missing-layout", sectionYear: 2023 },
        }),
      });
      assert.equal(response.status, 404);
      assert.equal(typeof jsonBody(response).error, "string");
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
      await assert.rejects(stat(join(repoRoot, "public/artworks/2023/imported.png")));
    } finally {
      await stopApi(server);
    }
  });
});

test("failed pairing mutation writes neither the manifest nor an asset", async () => {
  await withTempRepo(async (repoRoot) => {
    const originalManifest = await readFile(join(repoRoot, "src/content/artbookContent.json"));
    const { server, port } = await startApi(repoRoot);
    try {
      const analyzed = await analyze(port, PNG_1X1, "source.png", "image/png");
      const response = await requestApi(port, "/api/editor/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: artworkSaveBody(analyzed.token, {
          intent: { kind: "right-of", siblingLayoutId: "tail-layout", sectionYear: 2023 },
        }),
      });
      assert.equal(response.status, 400);
      assert.equal(typeof jsonBody(response).error, "string");
      assert.deepEqual(await readFile(join(repoRoot, "src/content/artbookContent.json")), originalManifest);
      await assert.rejects(stat(join(repoRoot, "public/artworks/2023/imported.png")));
    } finally {
      await stopApi(server);
    }
  });
});

test("server configs reserve non-strict artbook 5173 and strict editor 5190", () => {
  const artbookConfig = createArtbookServerConfig("/repo");
  assert.equal(artbookConfig.server?.host, "127.0.0.1");
  assert.equal(artbookConfig.server?.port, 5173);
  assert.equal(artbookConfig.server?.strictPort, false);

  const editorConfig = createEditorViteConfig({
    repoRoot: "/repo",
    artbookPreviewUrl: "http://127.0.0.1:6001/",
  });
  assert.equal(editorConfig.server?.host, "127.0.0.1");
  assert.equal(editorConfig.server?.port, 5190);
  assert.equal(editorConfig.server?.strictPort, true);
  assert.equal(editorConfig.server?.open, "/editor.html");
  assert.equal((editorConfig as { configFile?: boolean }).configFile, false);
  assert.equal(
    (normalViteConfig.plugins ?? []).some((plugin) => plugin && "name" in plugin && plugin.name === "artbook-editor-api"),
    false,
  );
});
