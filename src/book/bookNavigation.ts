import type { CompiledBook, LogicalAnchor } from "./bookModel";
import type { BookState } from "./types";

export type YearJumpDirection = "next" | "previous";

export type NearYearJumpPlan = {
  mode: "near";
  direction: YearJumpDirection;
  distance: number;
  normalTurns: number;
  hintTurns: 0;
  turnMs: 800;
  targetAnchorId: string;
  targetEnginePageIndex: number;
};

export type FarYearJumpPlan = {
  mode: "far";
  direction: YearJumpDirection;
  distance: number;
  normalTurns: 0;
  hintTurns: 2;
  hintMs: 280;
  targetAnchorId: string;
  targetEnginePageIndex: number;
};

export type YearJumpPlan = NearYearJumpPlan | FarYearJumpPlan;

export type IndexRow = {
  year: number;
  pageNumber: number;
  pageLabel: string;
  anchorId: string;
};

export function activeYearForAnchor(
  anchor: LogicalAnchor | null | undefined,
  state: BookState,
): number | null {
  if (state !== "open-spread" || !anchor) return null;
  if (anchor.kind !== "year-divider" && anchor.kind !== "content") return null;
  return anchor.year;
}

export function planYearJump(
  currentAnchor: LogicalAnchor,
  targetAnchor: LogicalAnchor,
  anchors: readonly LogicalAnchor[],
): YearJumpPlan {
  const currentIndex = anchors.findIndex((anchor) => anchor.id === currentAnchor.id);
  const targetIndex = anchors.findIndex((anchor) => anchor.id === targetAnchor.id);
  if (currentIndex < 0 || targetIndex < 0) {
    throw new Error("Year jump anchors must belong to the same canonical anchor sequence");
  }

  const signedDistance = targetIndex - currentIndex;
  const distance = Math.abs(signedDistance);
  if (distance === 0) {
    throw new Error("Year jump target must differ from current anchor");
  }
  const direction: YearJumpDirection = signedDistance > 0 ? "next" : "previous";

  if (distance <= 2) {
    return {
      mode: "near",
      direction,
      distance,
      normalTurns: distance,
      hintTurns: 0,
      turnMs: 800,
      targetAnchorId: targetAnchor.id,
      targetEnginePageIndex: targetAnchor.enginePageIndex,
    };
  }

  return {
    mode: "far",
    direction,
    distance,
    normalTurns: 0,
    hintTurns: 2,
    hintMs: 280,
    targetAnchorId: targetAnchor.id,
    targetEnginePageIndex: targetAnchor.enginePageIndex,
  };
}

export function indexRows(book: CompiledBook): readonly IndexRow[] {
  return book.indexEntries.map((entry) => ({
    year: entry.year,
    pageNumber: entry.canonicalPageNumber,
    pageLabel: entry.canonicalPageNumber < 10
      ? `0${entry.canonicalPageNumber}`
      : String(entry.canonicalPageNumber),
    anchorId: entry.anchorId,
  }));
}
