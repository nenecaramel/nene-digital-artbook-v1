import type { ArtworkPlacement, BookLayoutEntry } from "./bookModel";

export type LayoutCoordinateSpace = "page" | "spread";

export type ResolvedArtworkRect = {
  artworkId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fit: "contain" | "cover";
  rotationDeg: number;
  coordinateSpace: LayoutCoordinateSpace;
};

export type NormalizedRect = Pick<ResolvedArtworkRect, "x" | "y" | "width" | "height">;

const DEFAULT_PLACEMENTS: Partial<Record<BookLayoutEntry["layout"], ArtworkPlacement>> = {
  single: { x: 0.08, y: 0.08, width: 0.84, height: 0.84, fit: "contain" },
  full: { x: 0, y: 0, width: 1, height: 1, fit: "cover" },
  "spread-full": { x: 0, y: 0, width: 1, height: 1, fit: "cover" },
  "spread-margin": { x: 0.045, y: 0.06, width: 0.91, height: 0.88, fit: "contain" },
};

function coordinateSpace(layout: BookLayoutEntry["layout"]): LayoutCoordinateSpace {
  return layout === "spread-full" || layout === "spread-margin" ? "spread" : "page";
}

export function resolveLayoutArtworkRects(layout: BookLayoutEntry): readonly ResolvedArtworkRect[] {
  if (layout.layout === "blank" && layout.items.length === 0) return [];

  const space = coordinateSpace(layout.layout);
  return layout.items.map((item) => {
    const placement = item.placement ?? DEFAULT_PLACEMENTS[layout.layout];
    if (!placement) {
      throw new Error(`Layout ${layout.id} requires explicit placement for ${layout.layout}`);
    }

    return {
      artworkId: item.artworkId,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      fit: placement.fit,
      rotationDeg: placement.rotationDeg ?? 0,
      coordinateSpace: space,
    };
  });
}

export function sliceSpreadRectForPage(
  rect: NormalizedRect,
  side: "left" | "right",
): NormalizedRect {
  const pageStart = side === "left" ? 0 : 0.5;
  return {
    x: (rect.x - pageStart) * 2,
    y: rect.y,
    width: rect.width * 2,
    height: rect.height,
  };
}
