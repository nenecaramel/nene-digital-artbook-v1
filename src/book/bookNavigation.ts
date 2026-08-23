import type { CompiledBook, LogicalAnchor } from "./bookModel";
import type { PhysicalTab } from "./bookTabs";
import type { BookState } from "./types";

export type AnchorJumpDirection = "next" | "previous";

export type AnchorJumpPlan = {
  mode: "near" | "far";
  direction: AnchorJumpDirection;
  distance: number;
  turns: number;
  turnMs: 800 | 280;
  targetAnchorId: string;
  targetEnginePageIndex: number;
};

/** @deprecated Task #12 generalized all physical-tab navigation to canonical anchors. */
export type YearJumpDirection = AnchorJumpDirection;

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

export function targetAnchorForTab(book: CompiledBook, tab: PhysicalTab): LogicalAnchor {
  let target: LogicalAnchor | undefined;

  if (tab.kind === "index") {
    target = book.anchors.find((anchor) => anchor.kind === "index");
  } else if (tab.kind === "year" && tab.year !== null) {
    const anchorId = book.yearToAnchorId[String(tab.year)];
    target = anchorId ? book.anchorById[anchorId] : undefined;
  } else if (tab.kind === "final") {
    // The END recto can share a spread with the last content page. In that
    // fixture shape the canonical spread is a content anchor, not anchor:end,
    // so physical ownership is the stable target identity.
    target = book.anchors.find((anchor) => anchor.rightPageId === tab.rectoPageId);
  }

  if (!target) {
    throw new Error(`Physical tab ${tab.id} cannot resolve a canonical target anchor`);
  }
  return target;
}

export function planAnchorJump(
  currentAnchor: LogicalAnchor,
  targetAnchor: LogicalAnchor,
  anchors: readonly LogicalAnchor[],
): AnchorJumpPlan {
  const currentIndex = anchors.findIndex((anchor) => anchor.id === currentAnchor.id);
  const targetIndex = anchors.findIndex((anchor) => anchor.id === targetAnchor.id);
  if (currentIndex < 0 || targetIndex < 0) {
    throw new Error("Anchor jump endpoints must belong to the same canonical anchor sequence");
  }

  const signedDistance = targetIndex - currentIndex;
  const distance = Math.abs(signedDistance);
  if (distance === 0) {
    throw new Error("Anchor jump target must differ from current anchor");
  }

  const direction: AnchorJumpDirection = signedDistance > 0 ? "next" : "previous";
  const mode = distance <= 2 ? "near" : "far";

  return {
    mode,
    direction,
    distance,
    turns: distance,
    turnMs: mode === "near" ? 800 : 280,
    targetAnchorId: targetAnchor.id,
    targetEnginePageIndex: targetAnchor.enginePageIndex,
  };
}

/** @deprecated Use planAnchorJump so INDEX / YYYY / END share one planner. */
export function planYearJump(
  currentAnchor: LogicalAnchor,
  targetAnchor: LogicalAnchor,
  anchors: readonly LogicalAnchor[],
): AnchorJumpPlan {
  return planAnchorJump(currentAnchor, targetAnchor, anchors);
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
