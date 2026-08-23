# Task 3–6 Book Assembly Design

## Goal

Turn the Task 2 canonical compiler output into the first complete readable NENE book assembly: physical book visuals, all seven artwork layout renderers, Index/year navigation and physical tabs, and canonical PaperStack thickness.

This stage uses fixture artwork only. Fixture assets are visibly non-final and must not be treated as real NENE content, final sticker art, or final audio.

## Scope and invariants

- Keep the current Task 1 PageFlip physical motion baseline. Do not rewrite opening, closing, terminal reset, fixed 720×960 page geometry, 1440×960 spread geometry, pointer normalization, or timing unless a Task 3–6 requirement proves a narrowly scoped adapter change necessary.
- `CompiledBook` remains the only canonical page-order source.
- Desktop, iPad, and mobile consume the same complete two-page book and only scale the entire book.
- Task 3–6 is one feature branch and one PR, but implementation is gated by independent internal checkpoints.

## Structural fixture book

Use a three-year fixture book. It must cover every frozen layout kind at least once:

- `single`
- `full`
- `spread-full`
- `spread-margin`
- `feature-pair`
- `collage`
- `blank`

The fixture must also create both near year jumps (1–2 physical turns) and far year jumps (>2 turns), and exercise compiler alignment blanks. Artwork paths are local placeholder assets or generated local placeholder surfaces whose purpose is testing layout geometry only.

## Physical tab model

Tabs are physical leaf-owned objects, not independent floating navigation UI.

A canonical soft leaf is the pair `odd/right recto + following even/left verso`. A tab is owned by that leaf and therefore has exactly one identity while its visible side changes as the leaf turns.

Three structural tab categories exist in this stage:

1. `index` — owned by the leaf whose recto is canonical Index page `#3`; when that leaf turns, the same tab moves to the left book edge with its verso.
2. `year` — one per year; owned by the leaf whose recto is that year divider right page; it moves to the left edge after the divider leaf turns.
3. `final` — owned by the final soft leaf; its verso is `final-soft-blank` (even/left), and its recto is the immediately preceding odd/right canonical face. The same tab is visible on the right before the final leaf turns and on the left after it turns.

Structural tabs do not alter canonical page numbering, compiler parity, or page order.

Index and final tab copy is centralized and reversible; the initial fixture copy is `INDEX` and `END`. This copy is not treated as a locked final visual asset.

For settled pages, a tab must be attached to its real leaf/page transform. If PageFlip clipping prevents the protruding edge from rendering during a turn, the adapter may use exactly one page-local portal for that tab synchronized 1:1 with the owning leaf transform. Fixed BookStage overlays and duplicate navigation copies remain forbidden.

## Tab geometry and hit testing

Year tabs keep the frozen geometry: 54×30 design px, 22px normal protrusion, 32px active protrusion, first year slot center at page-top 150px with 38px step, `#E7DDCC`, no border/outline, 1px radius, `0 2px 5px rgba(41,35,28,.10)` shadow.

Index and final tabs use the same paper-tab visual language and the same 54×30 design box. They occupy dedicated structural slots outside the year-slot sequence so they never collide with a year tab. Their exact slot positions are deterministic constants in the tab-layout module and are tested for non-overlap.

Visible tabs may use a transparent viewport-space hit rectangle of at least 36×36 CSS px. Expansion is only outward/up/down from the book fore-edge and never inward over cover/page body. Hit conflicts resolve by nearest visible tab center, then deterministic slot order.

## Task 4 renderers

Rendering is data-driven. Components never invent placement.

- `single`: one artwork, default normalized box `.08/.08/.84/.84`, contain.
- `full`: one artwork, `0/0/1/1`, cover; crop metadata controls focal crop.
- `spread-full`: one artwork across full spread, cover.
- `spread-margin`: one artwork across `.045/.06/.91/.88`, contain.
- `feature-pair`: two explicit placements.
- `collage`: 2–5 explicit placements with rotation already validated by compiler.
- `blank`: zero artworks, or one explicit placement no larger than `.28×.28`.

Single-page renderers use page-local normalized coordinates. Spread renderers use one spread coordinate system and are split into left/right physical page render surfaces without changing the artwork’s spread geometry.

Artwork pixels receive no paper texture, tint, or global filter.

## Index and year navigation

Index is visual paper content only and is not clickable. Its rows come only from `CompiledBook.indexEntries`; page numbers are at least two digits.

Year tabs are the only fast year navigation. Active year comes from the current canonical logical anchor. No active year exists before the first year, after the final year, or while the book is closed.

Near jump: canonical distance 1–2 turns; play each normal 800ms turn.

Far jump: canonical distance >2 turns; play exactly two 280ms fast hint turns, then land once on the target divider anchor.

Closed-front tab flow: `closed-front-centered → right slot → open front → target divider`.

Closed-back tab flow: stay in the left slot, reopen the back cover rightward, then reverse-jump to the target divider. Tab hit testing wins over cover/back body hit testing.

All book navigation is locked from the beginning of a sequence until the final stable target anchor.

## PaperStack

PaperStack consumes only canonical `bookProgress`.

With maximum visual thickness 18 design px:

- `leftThickness = 18 * bookProgress`
- `rightThickness = 18 * (1 - bookProgress)`

No easing, minimum thickness, engine page index, or engine page count is used. The stack is a visual layer only and must not affect canonical page geometry or hit zones.

## Task 3 visual assembly

Use the frozen stage/paper/kraft/ink colors, Inter Variable, 728×976 hard shell, 720×960 pages, fixed book shadows, paper fiber, cover typography, blank spine, back-cover mark, and sticker slot. Paper texture belongs only to paper surfaces and never overlays artwork.

The placeholder sticker is explicitly marked as placeholder in source and must remain replaceable as a single asset.

## Tests and gates

Checkpoint A — assembly model:
- fixture compiles and covers seven layouts;
- physical leaf pairing is deterministic;
- Index/year/final tabs each have one identity and correct recto/verso owners;
- structural tab slots never collide with year slots;
- PaperStack endpoints and midpoint are exact.

Checkpoint B — renderers:
- each layout produces frozen geometry;
- spread layout clipping into left/right pages preserves one spread coordinate system;
- artwork layer has no paper texture/filter.

Checkpoint C — navigation:
- Index rows use compiler entries;
- active year follows anchors;
- near/far jump plans are exact;
- closed-front and closed-back tab flows preserve Task 1 shell motion constraints;
- navigation lock prevents concurrent targets.

Checkpoint D — integrated visual build:
- complete fixture book renders through PageFlip;
- tabs stay with leaves on both book edges;
- PaperStack tracks canonical progress;
- all existing Task 1 and Task 2 tests remain green;
- `npm test`, `npm run typecheck`, and `npm run build` pass.
