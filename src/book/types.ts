export type PageDensity = "hard" | "soft";
export type PageSurface = "paper" | "kraft";

export type EnginePageDescriptor = {
  id: string;
  label: string;
  density: PageDensity;
  surface: PageSurface;
  role: string;
  canonicalKind?: string;
  canonicalPageNumber?: number | null;
  layoutSegment?: "single" | "spread-left" | "spread-right";
  renderSurface?: (surface: HTMLElement) => void;
};

export type SpikePageRole =
  | "front-cover-outer"
  | "front-cover-inner"
  | "title-recto"
  | "title-verso"
  | "soft"
  | "final-soft-blank"
  | "back-cover-inner"
  | "back-cover-outer";

export type SpikePage = EnginePageDescriptor & {
  role: SpikePageRole;
};

export type BookState =
  | "closed-front-centered"
  | "moving-to-right-slot"
  | "opening-front"
  | "opening-back"
  | "open-spread"
  | "closing-front"
  | "moving-front-to-center"
  | "closing-back"
  | "closed-back-left"
  | "rotating-to-right"
  | "recentering";

export type BookGeometry = {
  bookScale: number;
  bookBoundsWidth: number;
  bookBoundsHeight: number;
  availableWidth: number;
  availableHeight: number;
};

export type AdapterFlipEvent = {
  pageIndex: number;
};

export type AdapterStateEvent = {
  state: string;
};
