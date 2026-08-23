export const PAPER_STACK_MAX_THICKNESS = 18;

export type PaperStackThickness = {
  left: number;
  right: number;
};

export function paperStackThickness(bookProgress: number): PaperStackThickness {
  if (!Number.isFinite(bookProgress)) {
    throw new Error("bookProgress must be finite");
  }

  const progress = Math.min(1, Math.max(0, bookProgress));
  return {
    left: PAPER_STACK_MAX_THICKNESS * progress,
    right: PAPER_STACK_MAX_THICKNESS * (1 - progress),
  };
}
