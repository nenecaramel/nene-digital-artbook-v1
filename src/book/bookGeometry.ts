import type { BookGeometry } from "./types";

export const DESIGN_PAGE_WIDTH = 720;
export const DESIGN_PAGE_HEIGHT = 960;
export const DESIGN_SPREAD_WIDTH = DESIGN_PAGE_WIDTH * 2;
export const HARD_COVER_WIDTH = DESIGN_PAGE_WIDTH + 8;
export const HARD_COVER_HEIGHT = DESIGN_PAGE_HEIGHT + 16;
export const BOOK_X_RIGHT_SLOT = 364;
export const BOOK_X_LEFT_SLOT = -364;
export const SAFE_AREA_INSET = 24;
export const SHADOW_SAFE_ZONE = 64;

// Task 1 deliberately reserves the maximum spread plus cover/shadow safety.
// Later page-local assets (tabs, paper stacks) must extend this bound instead
// of creating a second viewport model.
export const TASK1_BOOK_BOUNDS = {
  width: DESIGN_SPREAD_WIDTH + BOOK_X_RIGHT_SLOT * 2 + SHADOW_SAFE_ZONE * 2,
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
