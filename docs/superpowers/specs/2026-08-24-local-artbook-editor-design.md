# Local Artbook Editor Design

Date: 2026-08-24
Base: `main@65917c4d36c52ca80ca5eea1eb9d1b37a3dc55a4`

## Purpose

Build a private, local-only browser editor for NENE Digital Artbook so ordinary artwork import and sequencing no longer require Codex to edit source files one image at a time.

The target workflow is:

`npm run editor` → browser editor opens → drag original artwork in → editor reads the real local file dimensions → enter title/date/section/layout → place it in book order → save → repository files are updated directly → artbook preview reflects the change.

The editor is an authoring tool, not a public admin panel. It has no login, database, cloud storage, production write path, or automatic Git operations.

## Non-negotiable constraints

- Never generate, redraw, repair, expand, crop, compress, resize, re-encode, or otherwise transform imported artwork bytes.
- Imported image bytes must be preserved exactly. The editor may rename the destination file but must not change file contents.
- Supported V1 input formats: PNG, JPG/JPEG, and WebP.
- Original pixel dimensions are read from the uploaded local file bytes. Chat attachment/preview dimensions are never treated as source metadata.
- Do not recreate Artwork Detail or `detailSrc`.
- Do not modify PageFlip mechanics, physical tabs, `bookNavigation.ts`, terminal/back-cover clip behavior, physical-tab frame sync, hard-cover geometry, `drawShadow`, `maxShadowOpacity`, or any existing `box-shadow`.
- The editor writes only to the local working tree. It does not commit, push, merge, or deploy.
- Existing complex layouts must remain readable and round-trip safely even when V1 of the editor cannot visually edit them.

## Current code constraint

The running book currently imports `BOOK_ASSEMBLY_FIXTURE` directly and compiles it with `compileCanonicalBook`. The same TypeScript file contains both legacy fixture/demo content and real artwork records. This is safe for hand editing but is a poor write target for a browser tool because reliable source-to-source editing would require AST manipulation and would make ordinary content changes unnecessarily fragile.

Therefore the editor will introduce a machine-editable content manifest while preserving the existing compiler and physical book contracts.

## Architecture

### 1. Editable content manifest

The editable manifest path is fixed as:

`src/content/artbookContent.json`

It becomes the single machine-editable source for artwork metadata and year/layout ordering.

The initial manifest is migrated from the exact semantics of the current `BOOK_ASSEMBLY_FIXTURE`, including the existing 2020–2023 structure, so the compiled book before and after migration is equivalent.

Legacy placeholder/demo artwork is represented declaratively in the manifest and materialized by a small loader rather than storing generated data-URI text in JSON. Real artwork continues to use ordinary `/artworks/...` paths.

`bookAssemblyFixture.ts` becomes a thin compatibility/loader layer that converts the manifest into `CompileCanonicalBookInput` and keeps the existing exported name so current consumers/tests do not need broad rewrites.

The editor writes the JSON manifest only; it never rewrites TypeScript source to add an artwork.

### 2. Real date versus book section

Do not fake an artwork's real date merely to place it under a different visual year section.

Keep `Artwork.date` as the true artwork date and add an optional authoring field:

`sectionYear?: number`

Meaning:

- `date` = real artwork date.
- `sectionYear` = the YearSection used for book placement/navigation.
- if `sectionYear` is omitted, it defaults to `date.year`.

Compiler validation changes only at the content-model boundary: it validates the artwork against `sectionYear ?? date.year` instead of forcing `date.year === section.year`.

Year dividers/tabs/anchors continue to derive from `YearSection`. No physical navigation behavior changes.

The existing `ME` record is migrated from its temporary fake `date: { year: 2023 }` to its real `2024-05-21` date plus `sectionYear: 2023`, without changing its current page placement.

### 3. Local editor runtime

Use the existing Vite/React/TypeScript stack instead of adding a desktop shell or full web backend.

Add a Node launcher at `scripts/editor.ts` using Vite's programmatic server API. `npm run editor` runs that launcher.

One command starts two local development servers:

- the normal artbook Vite dev server, preferring port `5173` and allowing Vite to select the next free port if necessary;
- the editor Vite server on port `5190` with `strictPort: true`.

The launcher reads the actual resolved artbook URL from Vite and passes it to the editor UI, so the editor's “Open artbook preview” action always opens the server started in the same authoring session. The browser automatically opens the editor URL.

The editor server binds to loopback only and exposes local-only authoring endpoints. It never ships as part of the production artbook runtime.

The endpoint contract is fixed as:

- `GET /api/editor/state` — read the current manifest and return a normalized editor view.
- `POST /api/editor/analyze` — accept raw image bytes, preserve them in a local staging area, read true dimensions/format/byte size/SHA-256, and return a temporary upload token.
- `POST /api/editor/save` — validate an import mutation, write the original staged bytes to `public/artworks/...`, and atomically update the manifest.
- `POST /api/editor/reorder` — validate and persist an ordering/layout-only mutation without touching artwork bytes.

Raw image upload uses `application/octet-stream`; filename and declared media type are sent in explicit request headers. This avoids a multipart parser dependency.

Staging path is fixed as `.artbook-editor/staging/`, and `.artbook-editor/` is gitignored.

### 4. Image analysis and byte preservation

Image analysis must be metadata-only.

For every import the server records:

- detected format,
- width,
- height,
- byte length,
- SHA-256.

The file written into `public/artworks/...` must have the same SHA-256 as the uploaded bytes.

No canvas export, browser recompression, Sharp transform, thumbnail rewrite, EXIF rewrite, color conversion, or format conversion is allowed.

The browser may use `URL.createObjectURL(file)` for a temporary visual preview; that preview is not the source of metadata truth.

### 5. Save safety

Before changing the working tree, the server builds the proposed manifest in memory and runs the existing compiler validation against it.

Only a valid compiled result may be written.

Writes use temporary files plus rename. For an import save, the server writes a pending asset and pending manifest, validates both, then moves them into place. Any failure triggers best-effort rollback to the prior manifest and removal of the pending/final new asset when it did not exist before the save.

Filename collisions are never silently overwritten. The editor surfaces the collision and requires a different destination/id. V1 does not include artwork replacement UI.

### 6. Editor UI

The first version is intentionally utilitarian and fast rather than a full CMS.

Main screen:

- current book sequence grouped by year section,
- artwork cards with thumbnail, title, real date, section year, dimensions, and layout type,
- read-only representation for unsupported complex layouts,
- drag-and-drop ordering for supported entries,
- an import/drop zone.

Import form:

- source filename,
- detected real dimensions (read-only),
- title,
- true date,
- section year,
- generated/suggested stable id and destination filename,
- layout choice,
- insertion position.

Supported authoring layouts in V1:

- single-page full (`full`),
- single-page margin (`single`),
- two-page full (`spread-full`),
- two-page margin (`spread-margin`),
- blank page (`blank`),
- two adjacent single-page artworks forming one visible spread by sequence (left artwork + right artwork).

`feature-pair` and `collage` are displayed but not freely edited in V1. Reordering an opaque complex layout moves the layout as one unit and preserves all of its placements verbatim.

### 7. Page-side behavior

The editor describes the resulting physical page side instead of asking the user to manually reason about canonical page numbers.

For ordinary single-page imports it offers these placement intents:

- `after` — insert after a selected layout and accept the naturally compiled side;
- `before` — insert before a selected layout and accept the naturally compiled side;
- `left-of` — place the new single-page artwork on the left page of the same visible spread as a selected single-page right artwork;
- `right-of` — place the new single-page artwork on the right page of the same visible spread as a selected single-page left artwork.

`left-of` and `right-of` are validated against the compiled output. The save is rejected if the requested pairing does not compile to the requested sides. The mutation layer may insert an explicit `blank` layout only when necessary to satisfy the requested pair and only inside the same YearSection; that blank is visible in the editor sequence.

The editor never solves parity by changing PageFlip or navigation code.

### 8. Preview workflow

`npm run editor` is the only command required for authoring.

The launcher starts both the artbook and editor Vite servers and opens the editor. The editor shows the exact resolved artbook preview URL and provides an “Open artbook preview” button.

Saving `src/content/artbookContent.json` relies on ordinary Vite file watching/HMR or full module reload. No custom mutation is applied to the running PageFlip instance.

The editor never claims a visual layout is accepted. Visual acceptance remains the user's decision in the actual artbook preview.

## Data flow

1. User drops a local PNG/JPG/WebP.
2. Browser sends original bytes unchanged to `/api/editor/analyze`.
3. Server stores staged bytes and returns authoritative metadata + upload token.
4. User fills title/date/section/layout/insertion position.
5. UI sends an authoring mutation referencing the upload token.
6. Server constructs proposed manifest in memory.
7. Server validates IDs, paths, dates, layout counts, page-side intent, and runs `compileCanonicalBook`.
8. Server writes the original bytes to the final artwork path and persists the manifest safely.
9. Editor reloads normalized state.
10. User opens/refreshes the real artbook preview and visually accepts or edits again.

## Error handling

Errors are explicit and non-destructive:

- unsupported image format → reject before save;
- corrupt/unreadable image header → reject and keep manifest unchanged;
- duplicate artwork id/path → reject;
- invalid real date/section year → reject;
- compiler validation failure → reject with the compiler error;
- requested left/right placement compiles to the wrong side → reject rather than silently accept an unexpected spread;
- filesystem write failure → report exact path/operation and restore the prior manifest when possible;
- unsupported complex-layout edit → disable the edit action rather than approximating it.

## Testing strategy

### Migration/equivalence

Before switching runtime input, compile both the pre-migration fixture and the new manifest-backed input and assert equivalent canonical page ids, page kinds/sides, anchors, year tabs/index targets, and current four real artwork placements.

This is the anti-regression gate for the data-source refactor.

### Content model

Tests cover:

- `sectionYear` defaults to true `date.year`;
- a real 2024 artwork may be assigned to section 2023 without falsifying `date`;
- section validation still rejects artwork assigned to the wrong YearSection;
- existing layouts retain their exact placement objects;
- `ME` keeps its current compiled left-page placement after restoring its real 2024 date.

### Image import service

Tests cover:

- PNG/JPEG/WebP dimension detection;
- exact byte preservation via SHA-256 before/after import;
- unsupported/corrupt file rejection;
- collision rejection;
- no implicit format conversion.

### Mutation/reorder service

Tests run against temporary directories/manifests and cover:

- insert before/after;
- left/right paired spread behavior;
- explicit/required blank insertion;
- full/single/spread layout creation;
- opaque complex-layout round trip;
- invalid mutation leaves files unchanged.

### Full verification

Before the editor PR can be considered complete:

- `npm test`
- `npm run typecheck`
- `npm run build`
- editor-specific type/build tests
- manual local authoring smoke test with at least one real artwork
- visual verification in the existing artbook preview
- diff audit confirming frozen physical-book/shadow files were not modified

## Git and deployment behavior

The editor only changes the user's local working tree.

It deliberately does not expose Commit, Push, Merge, Deploy, or Production controls.

After a batch is visually accepted, Git remains a separate explicit step. Production remains untouched unless separately authorized.

## V1 success criteria

V1 is successful when the user can perform a normal real-artwork import without Codex:

1. run one command;
2. drag the original file into a browser;
3. see authoritative true dimensions;
4. enter title/date/section/layout/order;
5. save directly to the repository;
6. inspect the result in the real book preview;
7. reorder ordinary pages without editing source code;
8. retain exact original artwork bytes and all frozen book mechanics.

The editor should optimize for this repeated workflow, not for becoming a general-purpose CMS.