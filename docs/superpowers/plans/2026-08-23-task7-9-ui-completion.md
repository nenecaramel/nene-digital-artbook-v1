# Task 7–9 UI Completion Implementation Plan

> **Execution:** use test-first checkpoints. The branch is stacked on `feat/task3-6-book-assembly`; do not merge either PR during implementation.

**Goal:** Add Audio/speaker, Artwork Detail, then perform one complete V1 UI closure pass across the assembled book.

**Spec:** `docs/superpowers/specs/2026-08-23-task7-9-ui-completion-design.md`

## Global constraints

- No generated images/assets.
- Preserve canonical compiler and existing physical motion contracts.
- Keep Task 3–6 current implementation as the behavioral base, but Task 9 may replace/restructure CSS and UI-only helpers when that is required for coherent visual output.
- PR remains Draft through visual acceptance.

---

## Checkpoint 1 — Task 8 Audio / speaker

**Create:**
- `src/ui/audioModel.ts`
- `src/ui/audioModel.test.ts`
- `src/ui/SpeakerControl.tsx`

**Modify:**
- `src/BookAssembly.tsx`
- `src/uiCompletion.css` (create on first visual integration)
- `src/main.tsx`

- [ ] RED: assert default desired sound state, `SOFT_VOLUME === 0.12`, first-user-gesture initialization semantics, mute/unmute transitions, and no implicit autoplay.
- [ ] GREEN: implement a small audio state/controller boundary with optional `src`; no fake soundtrack when `src` is absent.
- [ ] Add one accessible speaker button at viewport safe-area top-right, independent of book lock/scale.
- [ ] Verify tests/typecheck/build.

---

## Checkpoint 2 — Task 7 Artwork Detail

**Create:**
- `src/ui/artworkDetailModel.ts`
- `src/ui/artworkDetailModel.test.ts`
- `src/ui/ArtworkDetail.tsx`

**Modify:**
- `src/book/bookPageRenderer.ts`
- `src/book/types.ts` only if the descriptor boundary needs a stable artwork activation callback.
- `src/BookAssembly.tsx`
- `src/uiCompletion.css`

- [ ] RED: assert one tap does nothing; desktop double-click opens; two taps on same artwork within window open; different artwork / expired taps do not open; normalized date formatting.
- [ ] GREEN: preserve artwork identity and add one interaction surface per artwork without altering geometry/crop.
- [ ] Detail uses `detailSrc`, uncropped contain rendering, date + optional medium.
- [ ] Open Detail locks book pointer/keyboard navigation; close by explicit button, Escape, backdrop; exact book anchor/state remains intact.
- [ ] Verify tests/typecheck/build.

---

## Checkpoint 3 — Task 9 UI system closure

**Create/modify:**
- `src/uiCompletion.css`
- `src/uiCompletionVisual.test.ts`
- `src/bookTabsVisual.test.ts` as needed for physical-tab visual regressions.
- `src/styles.css`, `src/assembly.css`, `src/assemblyCorrections.css` only where ownership must be consolidated.
- `src/BookAssembly.tsx` only for structural UI ownership/state classes, not speculative motion rewrites.

- [ ] RED: encode the frozen UI tokens/geometry and critical layer contracts: stage/paper/kraft colors, book shadow, paper texture isolation, tab visual/protrusion contract, viewport speaker, detail layer, no generic page numbers, no duplicate global tab portal.
- [ ] Replace layered ad-hoc overrides with one final UI-completion layer where possible.
- [ ] Re-tune cover, paper stack, Index, year pages, tabs, first hint, shell reset, speaker and Detail as one visual system.
- [ ] Ensure active/focus states are subtle and no persistent extra chrome is added.
- [ ] Run full diff review specifically for z-index, overflow, state transitions, mobile scaling and artwork pixel integrity.
- [ ] Verify `npm test`, `npm run typecheck`, `npm run build`.

---

## Checkpoint 4 — Preview / visual gate

- [ ] Open stacked Draft PR against `feat/task3-6-book-assembly`.
- [ ] Deploy an isolated Vercel Preview only; production remains untouched.
- [ ] Record exact head / CI / Preview in Notion.
- [ ] User visually checks the complete UI rather than separate unfinished fragments.
