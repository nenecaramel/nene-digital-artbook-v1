# Local Artbook Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-only browser editor that imports original artwork bytes, reads authoritative dimensions, edits book sequencing/layout metadata, writes directly to the local repository, and opens the existing artbook preview without requiring Codex for ordinary imports.

**Architecture:** Use one Vite development server configured by `vite.editor.config.ts`. It serves the existing artbook at `/`, the editor at `/editor.html`, and localhost-only `/api/editor/*` routes implemented by a Vite plugin. Move authored book content into a JSON manifest consumed by a thin compatibility loader; keep `compileCanonicalBook` and all physical-book runtime logic intact.

**Tech Stack:** React 19, TypeScript 5.8, Vite 7, Node 24 APIs, `image-size` for metadata-only PNG/JPEG/WebP dimension detection, existing `tsx --test` test runner.

**Spec:** `docs/superpowers/specs/2026-08-24-local-artbook-editor-design.md`

## Global Constraints

- Never generate, redraw, repair, expand, crop, compress, resize, re-encode, or otherwise transform imported artwork bytes.
- Imported image bytes must be byte-identical at destination; verify SHA-256 before/after save.
- Supported V1 imports: PNG, JPG/JPEG, WebP.
- Source pixel dimensions come from the local file bytes, never chat/preview dimensions.
- No Artwork Detail or `detailSrc`.
- Do not modify PageFlip mechanics, physical tabs, `src/book/bookNavigation.ts`, terminal/back-cover clip behavior, physical-tab frame sync, hard-cover geometry, `drawShadow`, `maxShadowOpacity`, or any existing `box-shadow`.
- Editor writes only to the local working tree. No commit, push, merge, deploy, or production controls.
- Existing `feature-pair` / `collage` entries round-trip verbatim and are treated as opaque layout units in V1.
- Production runtime must not expose editor APIs.

---

## File Structure

Create or modify only the following feature files unless a test exposes a necessary adjacent change:

- `src/content/artbookContent.json` — machine-editable authored content manifest.
- `src/content/artbookContent.ts` — manifest types/materializer and legacy placeholder generation.
- `src/book/bookAssemblyFixture.ts` — thin compatibility export only.
- `src/book/bookModel.ts` — add optional `sectionYear` to `Artwork`.
- `src/book/bookCompiler.ts` — validate section ownership with `sectionYear ?? date.year`.
- `src/content/artbookContent.test.ts` — migration equivalence and section-year tests.
- `tools/editor/imageMetadata.ts` — metadata-only format/dimension/hash parser wrapper.
- `tools/editor/manifestStore.ts` — filesystem reads, atomic manifest writes, staging/final asset persistence and rollback.
- `tools/editor/mutations.ts` — pure import/reorder/layout mutation logic and compiled-side verification.
- `tools/editor/editorPlugin.ts` — localhost-only Vite API middleware.
- `tools/editor/*.test.ts` — Node-side service tests.
- `vite.editor.config.ts` — editor-only Vite config/plugin registration.
- `editor.html` — editor HTML entry.
- `src/editor/main.tsx` — editor React entry.
- `src/editor/EditorApp.tsx` — editor state/UI orchestration.
- `src/editor/editorApi.ts` — typed browser API client.
- `src/editor/editor.css` — editor-only styling.
- `src/editor/editorUi.test.ts` — basic editor UI behavior in jsdom.
- `package.json` / `package-lock.json` — `editor` script and `image-size` dev dependency.
- `tsconfig.node.json` — typecheck Vite editor config/tools.
- `.gitignore` — `.artbook-editor/` staging directory.

Do not touch frozen physical-book files.

---

### Task 1: Introduce a manifest-backed content source without changing the compiled book

**Files:**
- Create: `src/content/artbookContent.json`
- Create: `src/content/artbookContent.ts`
- Create: `src/content/artbookContent.test.ts`
- Modify: `src/book/bookAssemblyFixture.ts`
- Modify: `src/book/bookModel.ts`
- Modify: `src/book/bookCompiler.ts`

**Interfaces:**
- Produces: `materializeArtbookContent(manifest: ArtbookContentManifest): CompileCanonicalBookInput`
- Produces: `ARTBOOK_CONTENT_MANIFEST: ArtbookContentManifest`
- Produces: `Artwork.sectionYear?: number`
- Preserves: `BOOK_ASSEMBLY_FIXTURE: CompileCanonicalBookInput`

- [ ] **Step 1: Write migration-equivalence RED tests**

In `src/content/artbookContent.test.ts`, snapshot the current canonical semantics before replacing `bookAssemblyFixture.ts`: canonical page ids/kinds/sides, anchors, index entries, year mapping, and the four real artwork placements. Add a test that requires `ME` to carry true `date: { year: 2024, month: 5, day: 21 }` plus `sectionYear: 2023` while compiling in the same 2023 position.

Use assertions shaped like:

```ts
const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
assert.deepEqual(
  book.pages.map(({ id, kind, side }) => ({ id, kind, side })),
  EXPECTED_BASELINE_PAGES,
);

const me = BOOK_ASSEMBLY_FIXTURE.artworks.find((item) => item.id === "2024-05-21-me");
assert.ok(me);
assert.deepEqual(me.date, { year: 2024, month: 5, day: 21 });
assert.equal(me.sectionYear, 2023);
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
npm test -- src/content/artbookContent.test.ts
```

Expected: failure because the manifest/materializer and `sectionYear` do not exist and `ME` still has fake 2023 metadata.

- [ ] **Step 3: Add the smallest content-model change**

In `src/book/bookModel.ts`:

```ts
export type Artwork = {
  id: string;
  title?: string;
  pageSrc: string;
  width: number;
  height: number;
  date: ArtworkDate;
  sectionYear?: number;
  medium?: string;
  hidden: boolean;
  crop?: NormalizedCrop;
};
```

In `src/book/bookCompiler.ts`, replace only the cross-year ownership check with:

```ts
const assignedYear = artwork.sectionYear ?? artwork.date.year;
if (assignedYear !== section.year) {
  throw new Error(
    `Layout ${layout.id} has cross-year artwork ${item.artworkId}: section ${assignedYear} != ${section.year}`,
  );
}
```

Do not change page construction, anchors, navigation, tabs, or PageFlip logic.

- [ ] **Step 4: Create and materialize the manifest**

Define in `src/content/artbookContent.ts`:

```ts
export type ManifestArtwork = Omit<Artwork, "pageSrc"> & {
  pageSrc?: string;
  fixturePlaceholder?: boolean;
};

export type ArtbookContentManifest = {
  artworks: ManifestArtwork[];
  years: YearSection[];
};

export function materializeArtbookContent(
  manifest: ArtbookContentManifest,
): CompileCanonicalBookInput;
```

For `fixturePlaceholder: true`, generate the exact same placeholder data URI logic currently in `bookAssemblyFixture.ts`. For a real artwork require `pageSrc` and preserve it verbatim. Put the full current 2020–2023 authored structure into `src/content/artbookContent.json`; migrate `ME` to true date + `sectionYear: 2023` without changing its current layout order.

Make `src/book/bookAssemblyFixture.ts` only import and export the materialized manifest:

```ts
import { ARTBOOK_CONTENT_MANIFEST, materializeArtbookContent } from "../content/artbookContent";

export const BOOK_ASSEMBLY_FIXTURE = materializeArtbookContent(ARTBOOK_CONTENT_MANIFEST);
```

- [ ] **Step 5: Run migration and full existing tests**

```bash
npm test -- src/content/artbookContent.test.ts
npm test
npm run typecheck
npm run build
```

Expected: all pass; compiled canonical semantics remain unchanged except `ME` now has truthful metadata.

- [ ] **Step 6: Commit**

```bash
git add src/content src/book/bookAssemblyFixture.ts src/book/bookModel.ts src/book/bookCompiler.ts
git commit -m "refactor: move artbook content into manifest"
```

---

### Task 2: Add authoritative image analysis with exact byte preservation

**Files:**
- Create: `tools/editor/imageMetadata.ts`
- Create: `tools/editor/imageMetadata.test.ts`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `tsconfig.node.json`

**Interfaces:**
- Produces:

```ts
export type AnalyzedImage = {
  format: "png" | "jpg" | "webp";
  width: number;
  height: number;
  byteLength: number;
  sha256: string;
};

export function analyzeImageBytes(bytes: Uint8Array): AnalyzedImage;
```

- [ ] **Step 1: Add `image-size` and RED parser tests**

Install metadata-only dependency:

```bash
npm install --save-dev image-size
```

Create tests using small committed/test-generated byte fixtures for PNG, JPEG, and WebP. Assert format, dimensions, byte length, and SHA-256. Add corrupt/unsupported byte tests.

- [ ] **Step 2: Verify RED**

```bash
npm test -- tools/editor/imageMetadata.test.ts
```

Expected: module/function missing.

- [ ] **Step 3: Implement metadata-only analysis**

Use `image-size` on the original buffer and Node `createHash("sha256")`; never decode to canvas or re-encode.

Reject anything except detected PNG/JPEG/WebP and reject zero/unknown dimensions.

- [ ] **Step 4: Extend Node typecheck scope**

Update `tsconfig.node.json` include to cover:

```json
["vite.config.ts", "vite.editor.config.ts", "tools/**/*.ts"]
```

- [ ] **Step 5: Verify**

```bash
npm test -- tools/editor/imageMetadata.test.ts
npm run typecheck
```

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.node.json tools/editor
git commit -m "feat: analyze original artwork metadata"
```

---

### Task 3: Build the safe local manifest/asset store

**Files:**
- Create: `tools/editor/manifestStore.ts`
- Create: `tools/editor/manifestStore.test.ts`
- Modify: `.gitignore`

**Interfaces:**
- Produces:

```ts
export type StagedArtwork = {
  token: string;
  originalName: string;
  stagedPath: string;
  analysis: AnalyzedImage;
};

export function createManifestStore(repoRoot: string): {
  readManifest(): Promise<ArtbookContentManifest>;
  stageImage(originalName: string, bytes: Uint8Array): Promise<StagedArtwork>;
  saveImport(args: {
    staged: StagedArtwork;
    destinationRelativePath: string;
    nextManifest: ArtbookContentManifest;
  }): Promise<void>;
  writeManifest(nextManifest: ArtbookContentManifest): Promise<void>;
};
```

- [ ] **Step 1: Write RED filesystem tests using temporary repositories**

Cover:
- staging creates `.artbook-editor/staging/<token>`;
- final asset bytes hash exactly matches staged bytes;
- destination collision rejects without overwrite;
- manifest writes are atomic through a temporary sibling file + rename;
- forced manifest-write failure rolls back a just-created final asset;
- `.artbook-editor/` is gitignored.

- [ ] **Step 2: Verify RED**

```bash
npm test -- tools/editor/manifestStore.test.ts
```

- [ ] **Step 3: Implement store with Node `fs/promises`**

Use `mkdir`, `writeFile`, `readFile`, `rename`, `unlink`, `stat`, `access`; keep all resolved paths under `repoRoot`. Reject `..`, absolute destination paths, and destinations outside `public/artworks/`.

After final asset write, re-read and SHA-256 verify it equals `staged.analysis.sha256` before updating the manifest.

- [ ] **Step 4: Verify**

```bash
npm test -- tools/editor/manifestStore.test.ts
npm run typecheck
```

- [ ] **Step 5: Commit**

```bash
git add .gitignore tools/editor/manifestStore.ts tools/editor/manifestStore.test.ts
git commit -m "feat: persist artbook editor files safely"
```

---

### Task 4: Implement pure import/reorder/layout mutations with canonical-side verification

**Files:**
- Create: `tools/editor/mutations.ts`
- Create: `tools/editor/mutations.test.ts`

**Interfaces:**
- Produces:

```ts
export type LayoutMode = "full" | "single" | "spread-full" | "spread-margin" | "blank";
export type InsertIntent =
  | { kind: "before"; layoutId: string; sectionYear: number }
  | { kind: "after"; layoutId: string; sectionYear: number }
  | { kind: "section-end"; sectionYear: number }
  | { kind: "pair-right"; leftLayoutId: string; sectionYear: number };

export function applyArtworkImport(
  manifest: ArtbookContentManifest,
  input: {
    artwork: ManifestArtwork;
    sectionYear: number;
    layoutId: string;
    layout: LayoutMode;
    intent: InsertIntent;
  },
): ArtbookContentManifest;

export function reorderLayout(
  manifest: ArtbookContentManifest,
  input: {
    sectionYear: number;
    layoutId: string;
    targetIndex: number;
  },
): ArtbookContentManifest;
```

- [ ] **Step 1: Write RED mutation tests**

Cover:
- insert before/after;
- append to year section;
- `full`, `single`, `spread-full`, `spread-margin`, `blank` creation;
- pair a right-page full artwork with a selected left-page full artwork;
- if selected left layout is not actually left after compilation, reject rather than guessing;
- duplicate artwork/layout ids reject;
- complex `feature-pair`/`collage` reorder moves whole layout with placement objects deep-equal before/after;
- invalid mutation leaves original manifest object unchanged.

Use `materializeArtbookContent` + `compileCanonicalBook` inside validation helpers to verify the resulting canonical page side.

- [ ] **Step 2: Verify RED**

```bash
npm test -- tools/editor/mutations.test.ts
```

- [ ] **Step 3: Implement immutable mutations**

Clone only the affected manifest arrays/objects. Never mutate caller input. Run compiler validation on every proposed result before returning it.

For `pair-right`, verify after compilation that the left selected layout and new layout share one anchor/spread and that the new artwork resolves to the right page. Do not modify compiler parity logic to force a result.

- [ ] **Step 4: Verify**

```bash
npm test -- tools/editor/mutations.test.ts
npm run typecheck
```

- [ ] **Step 5: Commit**

```bash
git add tools/editor/mutations.ts tools/editor/mutations.test.ts
git commit -m "feat: add artbook authoring mutations"
```

---

### Task 5: Expose localhost-only editor APIs through an editor Vite config

**Files:**
- Create: `tools/editor/editorPlugin.ts`
- Create: `tools/editor/editorPlugin.test.ts`
- Create: `vite.editor.config.ts`
- Modify: `package.json`

**Interfaces:**
- Produces endpoints:
  - `GET /api/editor/state`
  - `POST /api/editor/analyze?filename=<encoded>` with raw image body
  - `POST /api/editor/save` with JSON mutation body referencing a staging token
  - `POST /api/editor/reorder` with JSON reorder body
- Produces command: `npm run editor`

- [ ] **Step 1: Write RED middleware tests**

Instantiate the middleware handlers with a temp repo root and mocked Node request/response objects or a temporary localhost HTTP server. Cover status codes and response bodies for state, analyze, save, reorder, malformed JSON, missing token, and collision.

Add a security test that non-loopback hosts or an unexpected Host header are rejected with 403.

- [ ] **Step 2: Verify RED**

```bash
npm test -- tools/editor/editorPlugin.test.ts
```

- [ ] **Step 3: Implement `createArtbookEditorPlugin(repoRoot)`**

Use Vite `configureServer` middleware. Enforce loopback-only server host and host-header validation. Set upload body size to a deliberate ceiling large enough for original artwork (e.g. 100 MiB) and reject over-limit requests with 413.

Do not register this plugin in `vite.config.ts`.

- [ ] **Step 4: Create editor Vite config and script**

`vite.editor.config.ts`:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createArtbookEditorPlugin } from "./tools/editor/editorPlugin";

export default defineConfig({
  plugins: [react(), createArtbookEditorPlugin(process.cwd())],
  server: { host: "127.0.0.1", port: 5173 },
});
```

`package.json`:

```json
"editor": "vite --config vite.editor.config.ts --open /editor.html"
```

This single server keeps the real artbook at `/` and opens the editor at `/editor.html`.

- [ ] **Step 5: Verify**

```bash
npm test -- tools/editor/editorPlugin.test.ts
npm run typecheck
npm run build
```

- [ ] **Step 6: Commit**

```bash
git add tools/editor/editorPlugin.ts tools/editor/editorPlugin.test.ts vite.editor.config.ts package.json package-lock.json
git commit -m "feat: expose local artbook editor API"
```

---

### Task 6: Build the browser editor UI for import and sequencing

**Files:**
- Create: `editor.html`
- Create: `src/editor/main.tsx`
- Create: `src/editor/EditorApp.tsx`
- Create: `src/editor/editorApi.ts`
- Create: `src/editor/editor.css`
- Create: `src/editor/editorUi.test.ts`

**Interfaces:**
- Browser API client:

```ts
export async function fetchEditorState(): Promise<EditorState>;
export async function analyzeArtwork(file: File): Promise<AnalyzedUpload>;
export async function saveArtwork(input: SaveArtworkRequest): Promise<EditorState>;
export async function reorderArtwork(input: ReorderRequest): Promise<EditorState>;
```

- [ ] **Step 1: Write RED jsdom tests**

Cover:
- drop/select file calls analyze endpoint with original `File` bytes;
- detected dimensions are rendered read-only;
- title/date/section/layout/insertion fields are editable;
- unsupported complex layout card has no destructive edit controls;
- successful save refreshes state and clears staged form;
- reorder sends a reorder request and refreshes sequence;
- “Open artbook preview” points to `/` in a new tab/window.

- [ ] **Step 2: Verify RED**

```bash
npm test -- src/editor/editorUi.test.ts
```

- [ ] **Step 3: Implement typed API client and editor state types**

Keep network handling in `editorApi.ts`; parse non-2xx JSON error `{ error: string }` and throw the exact message for UI display.

- [ ] **Step 4: Implement utilitarian Editor UI**

Use React and native browser drag/drop; no new drag library in V1.

Required UI regions:
- import drop zone;
- staged artwork preview via `URL.createObjectURL(file)` only;
- authoritative format/dimensions/byte-size/hash display from server response;
- title, true date, section year, stable id, destination filename;
- layout mode selector;
- insertion target selector;
- grouped section sequence with draggable supported layout cards;
- opaque read-only complex-layout cards;
- save/reorder errors shown without altering local UI state optimistically;
- preview button.

Do not add image editing controls.

- [ ] **Step 5: Verify UI tests/typecheck/build**

```bash
npm test -- src/editor/editorUi.test.ts
npm run typecheck
npm run build
```

- [ ] **Step 6: Commit**

```bash
git add editor.html src/editor
git commit -m "feat: add local artbook editor UI"
```

---

### Task 7: End-to-end authoring smoke test and frozen-file audit

**Files:**
- Modify only if a smoke-test defect is found in editor/content files listed above.
- Do not modify frozen physical files.

**Interfaces:**
- Final user workflow: `npm run editor` → `/editor.html` + real preview `/`.

- [ ] **Step 1: Start editor from a clean working tree**

```bash
npm run editor
```

Expected: browser opens `http://127.0.0.1:5173/editor.html`; `http://127.0.0.1:5173/` remains the real artbook.

- [ ] **Step 2: Import one real user-selected artwork through the UI**

Use an original local PNG/JPG/WebP that the user explicitly chooses for the smoke test. Confirm:
- server dimensions equal direct local-file metadata inspection;
- source and destination SHA-256 match;
- destination lives under `public/artworks/...`;
- manifest gets true date + chosen section year;
- no `detailSrc`.

Do not generate any test artwork image for this step.

- [ ] **Step 3: Verify the real book preview**

Open `/`, navigate to the imported page, and verify actual left/right/spread placement. This is implementation smoke verification only; final visual acceptance remains the user's decision.

- [ ] **Step 4: Verify reorder through UI**

Move one ordinary supported layout, save, and verify the real preview order changes accordingly. Restore it if the smoke test is not intended to become final content.

- [ ] **Step 5: Run full automated verification**

```bash
npm test
npm run typecheck
npm run build
```

Expected: all green.

- [ ] **Step 6: Audit frozen files against base**

```bash
git diff --name-only 65917c4d36c52ca80ca5eea1eb9d1b37a3dc55a4...HEAD
```

Explicitly confirm none of these are changed:

```text
src/book/pageFlipAdapter.ts
src/book/bookNavigation.ts
src/book/physicalTabFrameSync.ts
src/book/physicalLeafClip.ts
src/book/bookTabsView.ts
src/book/terminalBackCoverClip.ts
src/assembly.css
```

Also inspect diff for `drawShadow`, `maxShadowOpacity`, and `box-shadow`; no existing shadow values may change.

- [ ] **Step 7: Commit final smoke fixes only if needed**

```bash
git add <editor/content files only>
git commit -m "fix: complete local artbook editor smoke test"
```

If no fixes were necessary, do not create an empty commit.

---

## Plan Self-Review

- Spec coverage: manifest migration, truthful date/section separation, exact-byte import, metadata analysis, safe writes/rollback, supported layouts, left/right pairing, opaque complex layouts, localhost API, single-command launch, preview workflow, Git separation, testing, and frozen-file audit are all assigned to explicit tasks.
- No production editor API is added: only `vite.editor.config.ts` registers the filesystem plugin; ordinary `vite.config.ts` remains clean.
- No task requires image generation or transformation.
- Type/interface names used by later tasks are defined in earlier tasks.
- The only compiler change is section ownership validation; canonical page construction/navigation remains untouched.
