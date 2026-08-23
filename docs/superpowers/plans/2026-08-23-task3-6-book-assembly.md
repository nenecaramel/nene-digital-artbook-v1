# Task 3–6 Book Assembly Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first complete canonical NENE book assembly from Task 2 output, including physical visuals, seven artwork renderers, Index/year/structural tabs, year navigation, and canonical PaperStack.

**Architecture:** Preserve Task 1 PageFlip mechanics and Task 2 compiler as stable boundaries. Add pure assembly helpers first (fixture, leaf ownership, tab model, stack math, renderer geometry, jump planning), then wire those tested outputs into a generic PageFlip page renderer and the interactive Book assembly.

**Tech Stack:** React 19, TypeScript, Vite, page-flip, Node test runner through `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-08-23-task3-6-book-assembly-design.md`

## Global Constraints

- Same full two-page physical book on every viewport; only uniform `bookScale` changes.
- Page 720×960; spread 1440×960; hard shell 728×976.
- Preserve current Task 1 opening/closing/reset state-machine behavior and 800ms normal PageFlip timing.
- `CompiledBook` is the canonical page-order source.
- Physical tabs have one identity per leaf; no duplicate fixed BookStage navigation.
- `final-soft-blank` remains even/left; the final structural tab belongs to the leaf whose recto is the immediately preceding odd/right page.
- PaperStack maximum thickness is 18 design px and consumes only `bookProgress`.
- Fixture artwork/sticker are non-final placeholders.

---

### Task 1: Assembly fixture, leaf tabs, and PaperStack math

**Files:**
- Create: `src/book/bookAssemblyFixture.ts`
- Create: `src/book/bookTabs.ts`
- Create: `src/book/paperStack.ts`
- Create: `src/book/bookAssemblyModel.test.ts`

**Interfaces:**
- Consumes: `compileCanonicalBook(input: CompileCanonicalBookInput): CompiledBook`.
- Produces: `BOOK_ASSEMBLY_FIXTURE`, `derivePhysicalTabs(book)`, `paperStackThickness(progress)`.

- [ ] **Step 1: Write failing model tests**

Tests must assert:

```ts
const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
assert.deepEqual(new Set(BOOK_ASSEMBLY_FIXTURE.years.flatMap(y => y.layouts.map(l => l.layout))), new Set([
  "single", "full", "spread-full", "spread-margin", "feature-pair", "collage", "blank",
]));

const tabs = derivePhysicalTabs(book);
assert.equal(tabs.find(t => t.kind === "index")?.rectoPageId, "index");
assert.equal(tabs.find(t => t.kind === "index")?.rectoCanonicalPageNumber, 3);
assert.equal(tabs.find(t => t.kind === "final")?.versoPageId, "final-soft-blank");
assert.equal(tabs.filter(t => t.kind === "year").length, BOOK_ASSEMBLY_FIXTURE.years.length);
assert.equal(new Set(tabs.map(t => t.id)).size, tabs.length);

assert.deepEqual(paperStackThickness(0), { left: 0, right: 18 });
assert.deepEqual(paperStackThickness(.5), { left: 9, right: 9 });
assert.deepEqual(paperStackThickness(1), { left: 18, right: 0 });
```

Also assert each tab’s recto is odd/right, verso is the following even/left page, and structural slots do not overlap year slots.

- [ ] **Step 2: Run `npm test` and confirm RED**

Expected failure: missing fixture/tab/stack modules.

- [ ] **Step 3: Implement minimal pure modules**

`paperStackThickness` clamps progress to `0..1` and returns exact linear values.

`derivePhysicalTabs` locates canonical recto/verso pairs by page number. It creates:

```ts
type PhysicalTab = {
  id: string;
  kind: "index" | "year" | "final";
  label: string;
  year: number | null;
  rectoPageId: string;
  versoPageId: string;
  rectoCanonicalPageNumber: number;
  versoCanonicalPageNumber: number;
  slot: number;
};
```

Initial structural copy: `INDEX`, `END`. Year labels are four-digit years.

- [ ] **Step 4: Run `npm test` and confirm GREEN**

- [ ] **Step 5: Commit**

`git commit -m "feat: add book assembly fixture and physical tab model"`

---

### Task 2: Frozen layout geometry and spread slicing

**Files:**
- Create: `src/book/layoutRenderer.ts`
- Create: `src/book/layoutRenderer.test.ts`

**Interfaces:**
- Consumes: `BookLayoutEntry`, `Artwork`, canonical page segment.
- Produces: `resolveLayoutArtworkRects(layout)` and `sliceSpreadRectForPage(rect, "left" | "right")`.

- [ ] **Step 1: Write failing geometry tests**

Assert exact defaults:

```ts
single       => { x:.08,  y:.08, width:.84, height:.84, fit:"contain" }
full         => { x:0,    y:0,   width:1,   height:1,   fit:"cover" }
spreadMargin => { x:.045, y:.06, width:.91, height:.88, fit:"contain" }
spreadFull   => { x:0,    y:0,   width:1,   height:1,   fit:"cover" }
```

Assert feature-pair/collage/filled-blank preserve explicit placements verbatim. Assert spread slicing maps one normalized spread rect into correct left/right page-local clipping without changing its shared spread origin.

- [ ] **Step 2: Run tests and confirm RED**

- [ ] **Step 3: Implement geometry resolver**

No component may invent placement. Return normalized render instructions only.

- [ ] **Step 4: Run tests and confirm GREEN**

- [ ] **Step 5: Commit**

`git commit -m "feat: add frozen artwork layout geometry"`

---

### Task 3: Generic canonical page rendering

**Files:**
- Create: `src/book/bookPageRenderer.ts`
- Create: `src/book/bookPageRenderer.test.ts`
- Modify: `src/book/pageFlipAdapter.ts`
- Modify: `src/book/types.ts`

**Interfaces:**
- Produces an engine page descriptor accepted by `PageFlipAdapter.mount()` with page identity, density, surface, canonical kind, and a renderer callback for the surface DOM.

- [ ] **Step 1: Write failing renderer tests**

Build the fixture book and verify generated engine descriptors preserve the exact compiler page order, hard/soft density, paper/kraft surface, canonical ids, Index content, year divider content, and layout segment identity.

Assert artwork nodes use only image-local crop/object-fit styles and do not receive paper texture/filter classes.

- [ ] **Step 2: Run tests and confirm RED**

- [ ] **Step 3: Generalize adapter mount without changing Task 1 behavior**

Keep existing Task 1 descriptors valid. Replace hard-coded `pageMarkup()` as the only rendering path with descriptor-owned surface rendering, while keeping the same PageFlip options and page DOM class contract.

- [ ] **Step 4: Implement canonical page renderer**

Render cover/title/index/year/layout/blank/back faces from compiler output plus fixture lookup data. Spread artwork is rendered from the same spread-space instruction on both physical page faces.

- [ ] **Step 5: Run `npm test`, `npm run typecheck`, and `npm run build`**

All Task 1/2 regressions must remain green.

- [ ] **Step 6: Commit**

`git commit -m "feat: render canonical compiled book pages"`

---

### Task 4: Index, physical tabs, active year, and jump planning

**Files:**
- Create: `src/book/bookNavigation.ts`
- Create: `src/book/bookNavigation.test.ts`
- Create: `src/book/bookTabsView.ts`
- Modify: `src/book/bookPageRenderer.ts`
- Modify: `src/book/pageFlipAdapter.ts`

**Interfaces:**
- Produces: `activeYearForAnchor(anchor)`, `planYearJump(currentAnchor, targetAnchor, anchors)`, physical tab DOM attachment/synchronization.

- [ ] **Step 1: Write failing navigation tests**

Assert:

```ts
1 or 2 turns => { mode:"near", normalTurns: distance, hintTurns:0, turnMs:800 }
>2 turns     => { mode:"far", normalTurns:0, hintTurns:2, hintMs:280 }
```

Assert no active year before first year, at tail, or while closed; divider/content anchors report their year. Assert Index rows exactly mirror compiler `indexEntries` and zero-pad only values below 10.

- [ ] **Step 2: Run tests and confirm RED**

- [ ] **Step 3: Implement pure navigation planning**

Use anchor positions/canonical turn distance, never viewport-specific page rebuilding.

- [ ] **Step 4: Implement one-identity tab rendering**

Attach each tab to its owning physical leaf. At settled states, render on the visible recto/verso page edge. During PageFlip transforms, keep a single tab entity synchronized to the owning leaf; only use one page-local portal if engine clipping forces it.

Tab hit testing must precede cover/body hit testing and use outward-only minimum 36×36 CSS hit rectangles.

- [ ] **Step 5: Run tests/typecheck/build**

- [ ] **Step 6: Commit**

`git commit -m "feat: add physical tabs and year navigation"`

---

### Task 5: PaperStack and physical visual assembly

**Files:**
- Create: `src/BookAssembly.tsx`
- Modify: `src/styles.css`
- Modify: `src/main.tsx`
- Create: `src/BookAssembly.test.ts`

**Interfaces:**
- Consumes fixture `CompiledBook`, physical tabs, current logical anchor, and `paperStackThickness()`.

- [ ] **Step 1: Write failing integration tests**

Assert the app mounts the fixture compiled book, exposes current canonical anchor/progress, renders left/right stack thickness from progress, keeps Index non-interactive, and retains Task 1 cover/back state transitions.

- [ ] **Step 2: Run tests and confirm RED**

- [ ] **Step 3: Implement `BookAssembly` by extracting/reusing Task 1 mechanics**

Do not duplicate a second opening/closing state machine. Reuse existing geometry, adapter and state machine while replacing `TASK1_PAGES` with compiled fixture descriptors.

Implement closed-front tab open-to-target and closed-back tab reopen-to-target as explicit locked sequences.

- [ ] **Step 4: Apply frozen Task 3 visuals**

Implement stage/paper/kraft colors, Inter typography, cover year range, title page, Index layout, year page alignment, paper fiber layer, hard shell depth, PaperStack, tabs, placeholder sticker slot, and back mark. Artwork remains unfiltered.

- [ ] **Step 5: Run `npm test`, `npm run typecheck`, `npm run build`**

- [ ] **Step 6: Commit**

`git commit -m "feat: assemble Task 3-6 canonical book"`

---

### Task 6: Review, visual gate, and PR

**Files:**
- Modify only files required by review findings.
- Update: Notion project checkpoint after verification.

- [ ] **Step 1: Review the full diff against the design spec**

Check specifically: no duplicate tab identity, no engine-index PaperStack dependency, no viewport recompile, no invented placement, no artwork paper filter, no Task 1 motion drift.

- [ ] **Step 2: Add regression tests for every review finding before fixing it**

- [ ] **Step 3: Run full verification**

Commands:

```bash
npm test
npm run typecheck
npm run build
```

Expected: all exit 0.

- [ ] **Step 4: Open one Draft PR for `feat/task3-6-book-assembly`**

PR remains Draft until integrated visual playback is accepted.

- [ ] **Step 5: Record exact head SHA and verification state in Notion**
