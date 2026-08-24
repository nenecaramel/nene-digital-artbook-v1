export type ArtworkDate = {
  year: number;
  month?: number;
  day?: number;
};

export type NormalizedCrop = {
  x: number;
  y: number;
  width: number;
  height: number;
};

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

export type ArtworkPlacement = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg?: number;
  fit: "contain" | "cover";
};

export type BookLayoutItem = {
  artworkId: string;
  placement?: ArtworkPlacement;
};

export type BookLayoutEntry = {
  id: string;
  layout:
    | "single"
    | "full"
    | "spread-full"
    | "spread-margin"
    | "feature-pair"
    | "collage"
    | "blank";
  items: BookLayoutItem[];
};

export type YearSection = {
  year: number;
  layouts: BookLayoutEntry[];
};

export type CanonicalSide = "left" | "right";

export type BookPageKind =
  | "front-cover-outer"
  | "front-cover-inner"
  | "title-recto"
  | "title-verso-blank"
  | "index"
  | "compiler-blank"
  | "year-divider-blank"
  | "year-divider"
  | "layout"
  | "final-soft-recto"
  | "final-soft-blank"
  | "back-cover-inner"
  | "back-cover-outer";

export type BookPageRef =
  | { type: "structural" }
  | { type: "compiler-blank"; reason: "spread-align" | "year-align" | "tail-align" }
  | { type: "year-divider"; year: number; role: "blank" | "year" }
  | {
      type: "layout";
      year: number;
      layoutId: string;
      segment: "single" | "spread-left" | "spread-right";
    };

export type BookPage = {
  id: string;
  kind: BookPageKind;
  density: "hard" | "soft";
  surface: "paper" | "kraft";
  canonicalPageNumber: number | null;
  side: CanonicalSide | null;
  ref: BookPageRef;
};

export type LogicalAnchorKind = "title" | "index" | "year-divider" | "content" | "end" | "tail";

export type LogicalAnchor = {
  id: string;
  kind: LogicalAnchorKind;
  leftPageId: string;
  rightPageId: string;
  enginePageIndex: number;
  year: number | null;
  layoutIds: readonly string[];
  artworkIds: readonly string[];
  bookProgress: number;
};

export type IndexEntry = {
  year: number;
  canonicalPageNumber: number;
  anchorId: string;
};

export type CompiledBook = {
  pages: readonly BookPage[];
  anchors: readonly LogicalAnchor[];
  indexEntries: readonly IndexEntry[];
  yearRange: { start: number; end: number };
  pageIndexById: Readonly<Record<string, number>>;
  anchorById: Readonly<Record<string, LogicalAnchor>>;
  yearToAnchorId: Readonly<Record<string, string>>;
  artworkToAnchorId: Readonly<Record<string, string>>;
};

export type CompileCanonicalBookInput = {
  artworks: readonly Artwork[];
  years: readonly YearSection[];
};
