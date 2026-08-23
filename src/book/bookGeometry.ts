import type { BookGeometry } from "./types";

export const DESIGN_PAGE_WIDTH = 720;
export const DESIGN_PAGE_HEIGHT = 960;
export const DESIGN_SPREAD_WIDTH = DESIGN_PAGE_WIDTH * 2;
export const HARD_COVER_OVERHANG = 8;
export const HARD_COVER_FORE_EDGE_OVERHANG = 28;
export const HARD_COVER_WIDTH = DESIGN_PAGE_WIDTH + HARD_COVER_FORE_EDGE_OVERHANG;
export const HARD_COVER_HEIGHT = DESIGN_PAGE_HEIGHT + HARD_COVER_OVERHANG * 2;
// Preserve the proven Task 1 page/spine motion geometry. The extra 20px exists
// only beyond the outer fore-edge and must not move the page-center slots.
export const COVER_SLOT_CENTER_OFFSET = (DESIGN_PAGE_WIDTH + HARD_COVER_OVERHANG) / 2;
export const CLOSED_FRONT_ENGINE_OFFSET = -COVER_SLOT_CENTER_OFFSET;
export const SAFE_AREA_INSET = 24;
export const SHADOW_SAFE_ZONE = 64;

export type RectLike = {
  left: number;
  top: number;
  width: number;
  height: number;
};

// The fixed open shell is the spatial source of truth. Closed-cover states are
// local transforms inside that shell, so fit bounds do not reserve a second
// pair of page-center slots outside the spread.
export const TASK1_BOOK_BOUNDS = {
  width: DESIGN_SPREAD_WIDTH + HARD_COVER_FORE_EDGE_OVERHANG * 2 + SHADOW_SAFE_ZONE * 2,
  height: HARD_COVER_HEIGHT + SHADOW_SAFE_ZONE * 2,
};

export function calculateBookGeometry(
  viewportWidth: number,
  viewportHeight: number,
  safeArea = {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
): BookGeometry {
  const availableWidth = Math.max(
    0,
    viewportWidth - safeArea.left - safeArea.right - SAFE_AREA_INSET * 2,
  );
  const availableHeight = Math.max(
    0,
    viewportHeight - safeArea.top - safeArea.bottom - SAFE_AREA_INSET * 2,
  );

  return {
    bookScale: Math.min(
      1,
      availableWidth / TASK1_BOOK_BOUNDS.width || 0,
      availableHeight / TASK1_BOOK_BOUNDS.height || 0,
    ),
    bookBoundsWidth: TASK1_BOOK_BOUNDS.width,
    bookBoundsHeight: TASK1_BOOK_BOUNDS.height,
    availableWidth,
    availableHeight,
  };
}

export function calculateTurnZoneWidthCss(bookScale: number): number {
  const scaledPageWidth = DESIGN_PAGE_WIDTH * bookScale;
  return Math.min(64, Math.max(44, scaledPageWidth * 0.08));
}

export function clientPointToBookPoint(
  rect: RectLike,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };

  return {
    x: ((clientX - rect.left) / rect.width) * DESIGN_SPREAD_WIDTH,
    y: ((clientY - rect.top) / rect.height) * DESIGN_PAGE_HEIGHT,
  };
}
