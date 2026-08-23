# Task 7–9 UI Completion Design

## Goal

Complete the remaining V1 interface layer before real-content QA: Task 8 Audio/speaker, Task 7 Artwork Detail, then Task 9 whole-product visual closure. Task 3–6 remains the implementation base; Task 9 is allowed to refactor its visual layer where needed instead of preserving visibly broken styling.

## Non-negotiable boundaries

- Do not generate images. No image-generation tooling or generated visual assets.
- Real artwork, final sticker and final audio content remain external content assets; fixture/placeholder content must stay visibly non-final.
- Preserve Task 2 canonical compiler output and Task 1 physical motion/state-machine contracts unless a verified UI integration bug requires an isolated fix.
- The book stays one full two-page object on every viewport; only uniform `bookScale` changes.
- Speaker remains the only persistent control outside the artwork/book experience.
- Artwork single-click/tap does nothing. Detail opens only from an artwork-internal double-click / double-tap gesture.
- Physical tabs remain one-identity leaf-owned objects. UI cleanup may change their rendering implementation only if that identity and physical ownership remain true.

## Task 8 — Audio / speaker

- Speaker is a viewport/safe-area control, independent of `bookScale` and book navigation lock.
- Accessible button label must reflect sound state.
- Default intent is sound enabled at a very low volume; frozen soft volume token is `0.12`.
- Audio initialization/resume may happen only after a real user gesture; there must be no autoplay error path.
- Current UI completion does not fabricate a soundtrack. The controller exposes an asset slot for a later real audio source; with no source configured, the speaker still owns the correct enabled/muted state without producing fake audio.
- Visual is quiet line-icon UI: no card, pill, tooltip chrome, or decorative animation. Focus-visible remains explicit.

## Task 7 — Artwork Detail

- Every rendered artwork keeps its `artworkId` identity and exposes a focusable/accessible interaction surface without turning normal single-click into an action.
- Desktop: double-click artwork interior opens Detail.
- Touch/pointer: two taps on the same artwork within the detail gesture window open Detail; a first tap alone does nothing.
- Opening Detail freezes book navigation/drag gestures but does not destroy/reset the current canonical anchor.
- Detail uses `detailSrc`, never the page thumbnail/crop as its source of truth.
- Detail image is shown uncropped with `object-fit: contain` inside the safe viewport.
- Metadata is restrained and derives only from `Artwork`: normalized date and optional medium. Fixture IDs may be exposed only as non-final development identification, never as invented artwork titles.
- Close via explicit close button, Escape, or backdrop click. Closing returns to the exact same book state/anchor.
- Detail is a viewport layer; speaker remains available and visually coherent.

## Task 9 — Whole UI closure

Task 9 is the final visual pass over the complete UI after Tasks 7 and 8 exist. It must review and unify:

- stage/background and viewport safe-area behavior;
- cover/front/back shell, paper, paper-stack depth and global shadows;
- cover title/year/sticker placeholder;
- title page, Index, year dividers;
- seven artwork layouts and artwork hover/focus neutrality;
- Index/year/final physical tabs in every left/right/closed/open state;
- speaker;
- Artwork Detail;
- first-open hint;
- closed-back reset shell and state-to-state paint continuity;
- focus-visible/accessibility without adding persistent visual chrome.

### Frozen visual language

- Stage `#ECE9E3`, paper `#F7F4EC`, kraft `#B79A72`, kraft edge `#9D7F5C`, ink `#28241F`, muted ink `#756D63`.
- Inter only.
- Book shadow remains based on `0 28px 58px rgba(41,35,28,.18), 0 8px 18px rgba(41,35,28,.10)`.
- Paper texture stays extremely light and never overlays artwork pixels.
- Tabs keep frozen 54×30 visual size, `#E7DDCC`, normal 22px protrusion, active year 32px, first year slot 150px and 38px step. The visual pass should make them read as inserted paper tabs rather than floating controls.
- No visible ordinary page numbers.
- No new decorative furniture outside the book.

## Internal Gates

1. Audio/speaker model + accessible UI GREEN.
2. Detail gesture/model + viewport detail layer GREEN.
3. Full visual-contract regression GREEN.
4. `npm test`, `npm run typecheck`, `npm run build` all GREEN.
5. New isolated Preview deployed; PR remains Draft until user visual acceptance.
