export type PageDensity = "hard" | "soft";

export type SpikePage = {
  id: string;
  label: string;
  density: PageDensity;
  role: "front-cover" | "title" | "soft" | "final-soft-blank" | "back-cover";
};

export type BookState =
  | "closed-front-centered"
  | "moving-to-right-slot"
  | "opening-front"
  | "open-spread"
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
