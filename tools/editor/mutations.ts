import { compileCanonicalBook } from "../../src/book/bookCompiler";
import {
  materializeArtbookContent,
  type ArtbookContentManifest,
  type ManifestArtwork,
} from "../../src/content/artbookContent";
import type { ArtworkDate, BookLayoutEntry, CompiledBook } from "../../src/book/bookModel";

export type LayoutMode = "full" | "single" | "spread-full" | "spread-margin" | "blank";

export type InsertIntent =
  | { kind: "before"; layoutId: string; sectionYear: number }
  | { kind: "after"; layoutId: string; sectionYear: number }
  | { kind: "section-end"; sectionYear: number }
  | { kind: "right-of"; siblingLayoutId: string; sectionYear: number }
  | { kind: "left-of"; siblingLayoutId: string; sectionYear: number };

export type BlankInsertIntent = Exclude<InsertIntent, { kind: "right-of" | "left-of" }>;

type ArtworkImportInput = {
  artwork: ManifestArtwork;
  sectionYear: number;
  layoutId: string;
  layout: LayoutMode;
  intent: InsertIntent;
};

type BlankInsertInput = {
  sectionYear: number;
  layoutId: string;
  intent: InsertIntent;
};

export type ArtworkEditInput = {
  artworkId: string;
  title?: string;
  date: ArtworkDate;
  sectionYear: number;
  pageSrc: string;
  layout: Exclude<LayoutMode, "blank">;
};

type PairIntent = Extract<InsertIntent, { kind: "right-of" | "left-of" }>;
type SequenceIntent = Exclude<InsertIntent, PairIntent>;

const SINGLE_PAGE_LAYOUTS = new Set<string>(["full", "single"]);

function cloneManifest(manifest: ArtbookContentManifest): ArtbookContentManifest {
  return structuredClone(manifest);
}

function compileManifest(manifest: ArtbookContentManifest): CompiledBook {
  return compileCanonicalBook(materializeArtbookContent(manifest));
}

function sectionFor(
  manifest: ArtbookContentManifest,
  sectionYear: number,
): ArtbookContentManifest["years"][number] {
  const section = manifest.years.find((candidate) => candidate.year === sectionYear);
  if (!section) {
    throw new Error(`YearSection ${sectionYear} does not exist`);
  }
  return section;
}

/** A mistyped year would otherwise become a real divider page and tab. */
const OLDEST_YEAR = 1900;
const NEWEST_YEAR = 2100;

/** Returns a manifest that has this year, adding it in order when it is new. */
function withYearSection(
  manifest: ArtbookContentManifest,
  sectionYear: number,
): ArtbookContentManifest {
  if (manifest.years.some((section) => section.year === sectionYear)) return manifest;
  if (!Number.isInteger(sectionYear) || sectionYear < OLDEST_YEAR || sectionYear > NEWEST_YEAR) {
    throw new Error(`年份 ${sectionYear} 不对，要填 ${OLDEST_YEAR} 到 ${NEWEST_YEAR} 之间的四位数`);
  }
  const extended = cloneManifest(manifest);
  extended.years.push({ year: sectionYear, layouts: [] });
  extended.years.sort((first, second) => first.year - second.year);
  return extended;
}

/** Years appear when artwork needs them, so one that has just been emptied goes
    away again. The last remaining year stays: a book needs at least one. */
function dropEmptiedYear(manifest: ArtbookContentManifest, sectionYear: number): void {
  const index = manifest.years.findIndex((section) => section.year === sectionYear);
  if (index !== -1 && manifest.years.length > 1 && manifest.years[index].layouts.length === 0) {
    manifest.years.splice(index, 1);
  }
}

function assertIntentSection(
  sectionYear: number,
  intent: { sectionYear: number },
): void {
  if (intent.sectionYear !== sectionYear) {
    throw new Error("Insertion intent sectionYear must match the selected section");
  }
}

function assertAvailableLayoutId(
  manifest: ArtbookContentManifest,
  layoutId: string,
): void {
  if (manifest.years.some((section) => section.layouts.some((layout) => layout.id === layoutId))) {
    throw new Error(`Duplicate layout id: ${layoutId}`);
  }
}

function assertAvailableArtworkId(
  manifest: ArtbookContentManifest,
  artworkId: string,
): void {
  if (manifest.artworks.some((artwork) => artwork.id === artworkId)) {
    throw new Error(`Duplicate artwork id: ${artworkId}`);
  }
}

function sequenceInsertionIndex(
  layouts: readonly BookLayoutEntry[],
  intent: SequenceIntent,
): number {
  switch (intent.kind) {
    case "section-end":
      return layouts.length;
    case "before":
    case "after": {
      const targetIndex = layouts.findIndex((layout) => layout.id === intent.layoutId);
      if (targetIndex === -1) {
        throw new Error(`Target layout ${intent.layoutId} does not exist in this section`);
      }
      return intent.kind === "before" ? targetIndex : targetIndex + 1;
    }
  }
}

function layoutPages(book: CompiledBook, sectionYear: number, layoutId: string) {
  return book.pages.filter(
    (page) =>
      page.ref.type === "layout" &&
      page.ref.year === sectionYear &&
      page.ref.layoutId === layoutId,
  );
}

function assertArtworkImportLayout(layout: LayoutMode): void {
  if (layout === "blank") {
    throw new Error("Artwork imports cannot use blank; use insertBlankLayout for an empty page");
  }
  if (!["full", "single", "spread-full", "spread-margin"].includes(layout)) {
    throw new Error(`Unsupported artwork import layout: ${layout}`);
  }
}

function makeArtworkLayout(
  layoutId: string,
  layout: Exclude<LayoutMode, "blank">,
  artworkId: string,
): BookLayoutEntry {
  return {
    id: layoutId,
    layout,
    items: [{ artworkId }],
  };
}

function proposedArtworkManifest(
  manifest: ArtbookContentManifest,
  input: ArtworkImportInput,
  insertionIndex: number,
  alignmentBlankId?: string,
): ArtbookContentManifest {
  const proposed = cloneManifest(manifest);
  const section = sectionFor(proposed, input.sectionYear);
  const artwork: ManifestArtwork = {
    ...structuredClone(input.artwork),
    sectionYear: input.sectionYear,
  };
  const importedLayout = makeArtworkLayout(
    input.layoutId,
    input.layout as Exclude<LayoutMode, "blank">,
    input.artwork.id,
  );

  proposed.artworks.push(artwork);
  if (alignmentBlankId) {
    section.layouts.splice(
      insertionIndex,
      0,
      { id: alignmentBlankId, layout: "blank", items: [] },
      importedLayout,
    );
  } else {
    section.layouts.splice(insertionIndex, 0, importedLayout);
  }
  return proposed;
}

function assertCanonicalPair(
  book: CompiledBook,
  manifest: ArtbookContentManifest,
  sectionYear: number,
  siblingLayoutId: string,
  newLayoutId: string,
  newArtworkId: string,
  siblingSide: "left" | "right",
): void {
  const siblingLayout = sectionFor(manifest, sectionYear).layouts.find(
    (layout) => layout.id === siblingLayoutId,
  );
  if (!siblingLayout || !SINGLE_PAGE_LAYOUTS.has(siblingLayout.layout)) {
    throw new Error("Pairing requires a full or single single-page sibling layout");
  }

  const siblingPages = layoutPages(book, sectionYear, siblingLayoutId);
  const newPages = layoutPages(book, sectionYear, newLayoutId);
  if (siblingPages.length !== 1 || siblingPages[0].side !== siblingSide) {
    throw new Error(`Pairing requires the selected sibling to compile as a ${siblingSide} page`);
  }
  const newSide = siblingSide === "left" ? "right" : "left";
  if (newPages.length !== 1 || newPages[0].side !== newSide) {
    throw new Error(`Pairing requires the imported layout to compile as a ${newSide} page`);
  }

  const siblingArtworkId = siblingLayout.items[0]?.artworkId;
  const sharedAnchor = book.anchors.find(
    (anchor) =>
      anchor.leftPageId === (siblingSide === "left" ? siblingPages[0].id : newPages[0].id) &&
      anchor.rightPageId === (siblingSide === "left" ? newPages[0].id : siblingPages[0].id) &&
      anchor.layoutIds.includes(siblingLayoutId) &&
      anchor.layoutIds.includes(newLayoutId),
  );
  if (
    !sharedAnchor ||
    !siblingArtworkId ||
    book.artworkToAnchorId[siblingArtworkId] !== sharedAnchor.id ||
    book.artworkToAnchorId[newArtworkId] !== sharedAnchor.id
  ) {
    throw new Error("Pairing layouts must share one visible canonical spread");
  }
}

function assertPairSiblingBaseline(
  manifest: ArtbookContentManifest,
  sectionYear: number,
  intent: PairIntent,
  baseline: CompiledBook,
  importedLayout: LayoutMode,
): void {
  if (!SINGLE_PAGE_LAYOUTS.has(importedLayout)) {
    throw new Error("Pairing imports require full or single artwork layout");
  }

  const sibling = sectionFor(manifest, sectionYear).layouts.find(
    (layout) => layout.id === intent.siblingLayoutId,
  );
  if (!sibling) {
    throw new Error(`Sibling layout ${intent.siblingLayoutId} does not exist in this section`);
  }
  if (!SINGLE_PAGE_LAYOUTS.has(sibling.layout)) {
    throw new Error("Pairing requires a full or single single-page sibling layout");
  }

  const expectedSide = intent.kind === "right-of" ? "left" : "right";
  const pages = layoutPages(baseline, sectionYear, intent.siblingLayoutId);
  if (pages.length !== 1 || pages[0].side !== expectedSide) {
    throw new Error(`Pairing requires the selected sibling to compile as a ${expectedSide} page`);
  }
}

function applyPairImport(
  manifest: ArtbookContentManifest,
  input: ArtworkImportInput,
  section: ArtbookContentManifest["years"][number],
): ArtbookContentManifest {
  const intent = input.intent as PairIntent;
  const baseline = compileManifest(manifest);
  assertPairSiblingBaseline(manifest, input.sectionYear, intent, baseline, input.layout);

  const siblingIndex = section.layouts.findIndex(
    (layout) => layout.id === intent.siblingLayoutId,
  );
  const insertionIndex = intent.kind === "right-of" ? siblingIndex + 1 : siblingIndex;
  const siblingSide = intent.kind === "right-of" ? "left" : "right";

  const noBlank = proposedArtworkManifest(manifest, input, insertionIndex);
  try {
    const compiled = compileManifest(noBlank);
    assertCanonicalPair(
      compiled,
      noBlank,
      input.sectionYear,
      intent.siblingLayoutId,
      input.layoutId,
      input.artwork.id,
      siblingSide,
    );
    return noBlank;
  } catch (error) {
    if (intent.kind === "right-of") {
      throw error;
    }
  }

  const alignmentBlankId = `${input.layoutId}-pair-align`;
  assertAvailableLayoutId(manifest, alignmentBlankId);
  const withBlank = proposedArtworkManifest(
    manifest,
    input,
    insertionIndex,
    alignmentBlankId,
  );
  try {
    const compiled = compileManifest(withBlank);
    assertCanonicalPair(
      compiled,
      withBlank,
      input.sectionYear,
      intent.siblingLayoutId,
      input.layoutId,
      input.artwork.id,
      siblingSide,
    );
    return withBlank;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`left-of could not form a visible canonical spread: ${message}`);
  }
}

export function applyArtworkImport(
  source: ArtbookContentManifest,
  input: ArtworkImportInput,
): ArtbookContentManifest {
  assertIntentSection(input.sectionYear, input.intent);
  const manifest = withYearSection(source, input.sectionYear);
  assertArtworkImportLayout(input.layout);
  assertAvailableArtworkId(manifest, input.artwork.id);
  assertAvailableLayoutId(manifest, input.layoutId);
  const section = sectionFor(manifest, input.sectionYear);

  if (input.intent.kind === "right-of" || input.intent.kind === "left-of") {
    return applyPairImport(manifest, input, section);
  }

  const insertionIndex = sequenceInsertionIndex(section.layouts, input.intent);
  const proposed = proposedArtworkManifest(manifest, input, insertionIndex);
  compileManifest(proposed);
  return proposed;
}

export function insertBlankLayout(
  manifest: ArtbookContentManifest,
  input: BlankInsertInput,
): ArtbookContentManifest {
  assertIntentSection(input.sectionYear, input.intent);
  if (input.intent.kind === "right-of" || input.intent.kind === "left-of") {
    throw new Error("Blank insertion does not support pairing intent");
  }
  assertAvailableLayoutId(manifest, input.layoutId);
  const section = sectionFor(manifest, input.sectionYear);
  const insertionIndex = sequenceInsertionIndex(section.layouts, input.intent);
  const proposed = cloneManifest(manifest);
  const proposedSection = sectionFor(proposed, input.sectionYear);
  proposedSection.layouts.splice(insertionIndex, 0, {
    id: input.layoutId,
    layout: "blank",
    items: [],
  });
  compileManifest(proposed);
  return proposed;
}

function assertEditableArtworkLayout(layout: BookLayoutEntry): void {
  if (layout.layout === "feature-pair" || layout.layout === "collage") {
    throw new Error(`Artwork in complex layout ${layout.id} is read-only`);
  }
  if (
    layout.layout === "blank" ||
    !["full", "single", "spread-full", "spread-margin"].includes(layout.layout) ||
    layout.items.length !== 1
  ) {
    throw new Error(`Artwork layout ${layout.id} is not a simple editable layout`);
  }
}

function assertEditableLayout(layout: LayoutMode): asserts layout is Exclude<LayoutMode, "blank"> {
  if (!["full", "single", "spread-full", "spread-margin"].includes(layout)) {
    throw new Error(`Unsupported editable artwork layout: ${layout}`);
  }
}

export function applyArtworkEdit(
  manifest: ArtbookContentManifest,
  input: ArtworkEditInput,
): ArtbookContentManifest {
  assertEditableLayout(input.layout);
  if (!input.pageSrc.startsWith("/artworks/") || input.pageSrc.includes("\0")) {
    throw new Error("Edited artwork pageSrc must remain under /artworks");
  }

  const artworkIndex = manifest.artworks.findIndex((artwork) => artwork.id === input.artworkId);
  if (artworkIndex === -1) {
    throw new Error(`Artwork ${input.artworkId} does not exist`);
  }

  const owners = manifest.years.flatMap((section, sectionIndex) =>
    section.layouts.flatMap((layout, layoutIndex) =>
      layout.items.some((item) => item.artworkId === input.artworkId)
        ? [{ sectionIndex, layoutIndex, layout }]
        : [],
    ),
  );
  if (owners.length === 0) {
    throw new Error(`Artwork ${input.artworkId} has no owning layout`);
  }
  if (owners.length !== 1) {
    throw new Error(`Artwork ${input.artworkId} must have exactly one owning layout`);
  }
  const owner = owners[0];
  assertEditableArtworkLayout(owner.layout);
  const ownerYear = manifest.years[owner.sectionIndex].year;

  const proposed = cloneManifest(withYearSection(manifest, input.sectionYear));
  const proposedArtwork = proposed.artworks[artworkIndex];
  proposedArtwork.title = input.title;
  proposedArtwork.date = structuredClone(input.date);
  proposedArtwork.sectionYear = input.sectionYear;
  proposedArtwork.pageSrc = input.pageSrc;

  const proposedOwnerSection = sectionFor(proposed, ownerYear);
  const proposedOwnerLayout = proposedOwnerSection.layouts[owner.layoutIndex];
  proposedOwnerLayout.layout = input.layout;

  if (proposedOwnerSection.year !== input.sectionYear) {
    const destinationSection = sectionFor(proposed, input.sectionYear);
    const [movedLayout] = proposedOwnerSection.layouts.splice(owner.layoutIndex, 1);
    destinationSection.layouts.push(movedLayout);
    dropEmptiedYear(proposed, ownerYear);
  }

  compileManifest(proposed);
  return proposed;
}

export function deleteExistingArtwork(
  manifest: ArtbookContentManifest,
  input: { artworkId: string },
): ArtbookContentManifest {
  const artworkIndex = manifest.artworks.findIndex((artwork) => artwork.id === input.artworkId);
  if (artworkIndex === -1) {
    throw new Error(`Artwork ${input.artworkId} does not exist`);
  }

  const artwork = manifest.artworks[artworkIndex];
  const relativePageSrc = typeof artwork.pageSrc === "string" && artwork.pageSrc.startsWith("/artworks/")
    ? artwork.pageSrc.slice("/artworks/".length)
    : "";
  if (
    !relativePageSrc ||
    relativePageSrc.includes("\\") ||
    relativePageSrc.includes("\0") ||
    relativePageSrc.split("/").some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`Artwork ${input.artworkId} has an invalid asset path`);
  }
  if (manifest.artworks.some((candidate, index) => index !== artworkIndex && candidate.pageSrc === artwork.pageSrc)) {
    throw new Error("Artwork asset is shared by another artwork and cannot be deleted safely");
  }

  const owners = manifest.years.flatMap((section, sectionIndex) =>
    section.layouts.flatMap((layout, layoutIndex) =>
      layout.items.some((item) => item.artworkId === input.artworkId)
        ? [{ sectionIndex, layoutIndex, layout }]
        : [],
    ),
  );
  if (owners.length === 0) {
    throw new Error(`Artwork ${input.artworkId} has no owning layout`);
  }
  if (owners.length !== 1) {
    throw new Error(`Artwork ${input.artworkId} must have exactly one owning layout`);
  }

  const owner = owners[0];
  assertEditableArtworkLayout(owner.layout);

  const proposed = cloneManifest(manifest);
  proposed.artworks.splice(artworkIndex, 1);
  const ownerSection = proposed.years[owner.sectionIndex];
  ownerSection.layouts.splice(owner.layoutIndex, 1);
  dropEmptiedYear(proposed, ownerSection.year);
  compileManifest(proposed);
  return proposed;
}

export function reorderLayout(
  manifest: ArtbookContentManifest,
  input: { sectionYear: number; layoutId: string; targetIndex: number },
): ArtbookContentManifest {
  const section = sectionFor(manifest, input.sectionYear);
  if (
    !Number.isInteger(input.targetIndex) ||
    input.targetIndex < 0 ||
    input.targetIndex >= section.layouts.length
  ) {
    throw new Error(`Invalid target index ${input.targetIndex} for section ${input.sectionYear}`);
  }
  const currentIndex = section.layouts.findIndex((layout) => layout.id === input.layoutId);
  if (currentIndex === -1) {
    throw new Error(`Layout ${input.layoutId} does not exist in section ${input.sectionYear}`);
  }

  const proposed = cloneManifest(manifest);
  const proposedSection = sectionFor(proposed, input.sectionYear);
  const [layout] = proposedSection.layouts.splice(currentIndex, 1);
  proposedSection.layouts.splice(input.targetIndex, 0, layout);
  compileManifest(proposed);
  return proposed;
}
