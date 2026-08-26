import {
  DESIGN_PAGE_HEIGHT,
  HARD_COVER_FORE_EDGE_OVERHANG,
} from "./bookGeometry";

type Point = readonly [number, number];

export type TerminalTabBand = {
  centerY: number;
  height: number;
};

const CSS_NUMBER = "-?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?";
const CSS_POINT = new RegExp(`(${CSS_NUMBER})px\\s+(${CSS_NUMBER})px`, "gi");

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
}

function polygonPoints(clip: string): Point[] | null {
  const match = clip.match(/^polygon\(\s*(.*?)\s*\)$/);
  if (!match) return null;
  const points = [...match[1].matchAll(CSS_POINT)].map(
    (entry) => [Number(entry[1]), Number(entry[2])] as const,
  );
  return points.length >= 3 ? points : null;
}

function signedArea(points: readonly Point[]): number {
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function closedPath(points: readonly Point[]): string {
  const [first, ...rest] = points;
  return `M ${formatNumber(first[0])} ${formatNumber(first[1])}${rest
    .map(([x, y]) => ` L ${formatNumber(x)} ${formatNumber(y)}`)
    .join("")} Z`;
}

function overhangRect(
  pageWidth: number,
  y1: number,
  y2: number,
  overhang: number,
  windingSign: number,
): Point[] {
  const x2 = pageWidth + overhang;
  const positive: Point[] = [
    [pageWidth, y1],
    [x2, y1],
    [x2, y2],
    [pageWidth, y2],
  ];
  if (windingSign >= 0) return positive;
  return [
    [pageWidth, y1],
    [pageWidth, y2],
    [x2, y2],
    [x2, y1],
  ];
}

function overhangPaths(
  pageWidth: number,
  pageHeight: number,
  overhang: number,
  windingSign: number,
  visibleTabBand: TerminalTabBand | null,
): string[] {
  if (
    !visibleTabBand ||
    !Number.isFinite(visibleTabBand.centerY) ||
    !Number.isFinite(visibleTabBand.height) ||
    visibleTabBand.height <= 0
  ) {
    return [closedPath(overhangRect(pageWidth, 0, pageHeight, overhang, windingSign))];
  }

  const halfHeight = visibleTabBand.height / 2;
  const gapStart = Math.max(0, visibleTabBand.centerY - halfHeight);
  const gapEnd = Math.min(pageHeight, visibleTabBand.centerY + halfHeight);
  if (gapStart >= gapEnd) {
    return [closedPath(overhangRect(pageWidth, 0, pageHeight, overhang, windingSign))];
  }

  const paths: string[] = [];
  if (gapStart > 0) {
    paths.push(closedPath(overhangRect(pageWidth, 0, gapStart, overhang, windingSign)));
  }
  if (gapEnd < pageHeight) {
    paths.push(closedPath(overhangRect(pageWidth, gapEnd, pageHeight, overhang, windingSign)));
  }
  return paths;
}

/**
 * Keep PageFlip's bottom-page reveal polygon intact and add only the physical
 * hard-cover fore-edge that exists outside the 720px paper width. While the
 * parked right END face is still the pre-handoff frame winner, leave its 30px
 * band clear in that added fore-edge; after handoff the full fore-edge returns.
 */
export function buildTerminalBackCoverBottomClip(
  originalClip: string,
  pageWidth: number,
  pageHeight = DESIGN_PAGE_HEIGHT,
  overhang = HARD_COVER_FORE_EDGE_OVERHANG,
  visibleTabBand: TerminalTabBand | null = null,
): string {
  const revealPoints = polygonPoints(originalClip);
  if (!revealPoints || overhang <= 0) return originalClip;

  const winding = signedArea(revealPoints);
  const edgePaths = overhangPaths(
    pageWidth,
    pageHeight,
    overhang,
    winding,
    visibleTabBand,
  );
  return `path("${closedPath(revealPoints)}${edgePaths.length ? ` ${edgePaths.join(" ")}` : ""}")`;
}
