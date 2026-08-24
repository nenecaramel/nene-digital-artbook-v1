import { compileCanonicalBook } from "../../src/book/bookCompiler";
import {
  materializeArtbookContent,
  type ArtbookContentManifest,
  type ManifestArtwork,
} from "../../src/content/artbookContent";
import type { BookLayoutEntry, CompiledBook } from "../../src/book/bookModel";

export type LayoutMode = "full" | "single" | "spread-full" | "spread-margin" | "blank";

export type InsertIntent =
  | { kind: "before"; layoutId: string; sectionYear: number }
  | { kind: "after"; layoutId: string; sectionYear: number }
  | { kind: "section-end"; sectionYear: number }
  | { kind: "pair-right"; leftLayoutId: string; sectionYear: number };

type ArtworkImportInput = {
  artwork: ManifestArtwork;
  sectionYear: number;
  layoutId: string;
  layout: LayoutMode;
  intent: InsertIntent;
};

const DEFAULT_BLANK_PLACEMENT = {
  x: 0.36,
  y: 0.36,
  width: 0.28,
  height: 0.28,
  fit: "contain" as const,
};

function cloneManifest(manifest: ArtbookContentManifest): ArtbookContentManifest {
  return structuredClone(manifest);
}

function assertIntentSection(input: ArtworkImportInput): void {
  if (input.intent.sectionYear !== input.sectionYear) {
    throw new Error("Import intent sectionYear must match the selected section");
  }
}

function assertSupportedLayout(layout: LayoutMode): void {
  if (!(["full", "single", "spread-full", "spread-margin", "blank"] as string[]).includes(layout)) {
    throw new Error(`Unsupported import layout: ${layout}`);
  }
}

function assertUniqueIds(manifest: ArtbookContentManifest, input: ArtworkImportInput): void {
  if (manifest.artworks.some((artwork) => artwork.id === input.artwork.id)) {
    throw new Error(`Duplicate artwork id: ${input.artwork.id}`);
  }

  if (manifest.years.some((section) => section.layouts.some((layout) => layout.id === input.layoutId))) {
    throw new Error(`Duplicate layout id: ${input.layoutId}`);
  }
}

function compileManifest(manifest: ArtbookContentManifest): CompiledBook {
  return compileCanonicalBook(materializeArtbookContent(manifest));
}

function layoutPages(book: CompiledBook, year: number, layoutId: string) {
  return book.pages.filter(
    (page) =>
      page.ref.type === "layout" && page.ref.year === year && page.ref.layoutId === layoutId,
  );
}

function assertCanonicalPairRight(
  book: CompiledBook,
  sectionYear: number,
  leftLayoutId: string,
  newLayoutId: string,
  artworkId: string,
): void {
  const leftPages = layoutPages(book, sectionYear, leftLayoutId);
  const newPages = layoutPages(book, sectionYear, newLayoutId);

  if (leftPages.length !== 1 || leftPages[0].side !== "left") {
    throw new Error("pair-right requires the selected layout to compile as a left page");
  }
  if (newPages.length !== 1 || newPages[0].side !== "right") {
    throw new Error("pair-right requires the imported layout to compile as a right page");
  }

  const sharedAnchor = book.anchors.find(
    (anchor) =>
      anchor.leftPageId === leftPages[0].id &&
      anchor.rightPageId === newPages[0].id &&
      anchor.layoutIds.includes(leftLayoutId) &&
      anchor.layoutIds.includes(newLayoutId),
  );
  if (!sharedAnchor || book.artworkToAnchorId[artworkId] !== sharedAnchor.id) {
    throw new Error("pair-right layouts must share one visible canonical spread");
  }
}

function makeImportedLayout(input: ArtworkImportInput): BookLayoutEntry {
  return {
    id: input.layoutId,
    layout: input.layout,
    items: [
      {
        artworkId: input.artwork.id,
        ...(input.layout === "blank" ? { placement: DEFAULT_BLANK_PLACEMENT } : {}),
      },
    ],
  };
}

export function applyArtworkImport(
  manifest: ArtbookContentManifest,
  input: ArtworkImportInput,
): ArtbookContentManifest {
  assertIntentSection(input);
  assertSupportedLayout(input.layout);
  assertUniqueIds(manifest, input);

  const section = manifest.years.find((candidate) => candidate.year === input.sectionYear);
  if (!section) {
    throw new Error(`YearSection ${input.sectionYear} does not exist`);
  }

  const proposed = cloneManifest(manifest);
  const proposedSection = proposed.years.find((candidate) => candidate.year === input.sectionYear)!;
  const proposedArtwork: ManifestArtwork = {
    ...structuredClone(input.artwork),
    sectionYear: input.sectionYear,
  };
  const importedLayout = makeImportedLayout(input);
  const intent = input.intent;

  let insertionIndex: number;
  switch (intent.kind) {
    case "section-end":
      insertionIndex = proposedSection.layouts.length;
      break;
    case "before":
    case "after": {
      const targetIndex = proposedSection.layouts.findIndex(
        (layout) => layout.id === intent.layoutId,
      );
      if (targetIndex === -1) {
        throw new Error(`Target layout ${intent.layoutId} does not exist in section ${input.sectionYear}`);
      }
      insertionIndex = intent.kind === "before" ? targetIndex : targetIndex + 1;
      break;
    }
    case "pair-right": {
      const leftIndex = proposedSection.layouts.findIndex(
        (layout) => layout.id === intent.leftLayoutId,
      );
      if (leftIndex === -1) {
        throw new Error(
          `Selected left layout ${intent.leftLayoutId} does not exist in section ${input.sectionYear}`,
        );
      }
      insertionIndex = leftIndex + 1;
      break;
    }
  }

  proposed.artworks.push(proposedArtwork);
  proposedSection.layouts.splice(insertionIndex, 0, importedLayout);
  const compiled = compileManifest(proposed);

  if (intent.kind === "pair-right") {
    assertCanonicalPairRight(
      compiled,
      input.sectionYear,
      intent.leftLayoutId,
      input.layoutId,
      input.artwork.id,
    );
  }

  return proposed;
}

export function reorderLayout(
  manifest: ArtbookContentManifest,
  input: { sectionYear: number; layoutId: string; targetIndex: number },
): ArtbookContentManifest {
  const section = manifest.years.find((candidate) => candidate.year === input.sectionYear);
  if (!section) {
    throw new Error(`YearSection ${input.sectionYear} does not exist`);
  }
  if (!Number.isInteger(input.targetIndex) || input.targetIndex < 0 || input.targetIndex >= section.layouts.length) {
    throw new Error(`Invalid target index ${input.targetIndex} for section ${input.sectionYear}`);
  }
  const currentIndex = section.layouts.findIndex((layout) => layout.id === input.layoutId);
  if (currentIndex === -1) {
    throw new Error(`Layout ${input.layoutId} does not exist in section ${input.sectionYear}`);
  }

  const proposed = cloneManifest(manifest);
  const proposedSection = proposed.years.find((candidate) => candidate.year === input.sectionYear)!;
  const [layout] = proposedSection.layouts.splice(currentIndex, 1);
  proposedSection.layouts.splice(input.targetIndex, 0, layout);
  compileManifest(proposed);
  return proposed;
}
