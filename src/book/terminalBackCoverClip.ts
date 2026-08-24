import {
  DESIGN_PAGE_HEIGHT,
  HARD_COVER_FORE_EDGE_OVERHANG,
} from "./bookGeometry";

type Point = readonly [number, number];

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
  pageHeight: number,
  overhang: number,
  windingSign: number,
): Point[] {
  const x2 = pageWidth + overhang;
  const positive: Point[] = [
    [pageWidth, 0],
    [x2, 0],
    [x2, pageHeight],
    [pageWidth, pageHeight],
  ];
  if (windingSign >= 0) return positive;
  return [
    [pageWidth, 0],
    [pageWidth, pageHeight],
    [x2, pageHeight],
    [x2, 0],
  ];
}

/**
 * Keep PageFlip's bottom-page reveal polygon intact and add only the physical
 * hard-cover fore-edge that exists outside the 720px paper width.
 */
export function buildTerminalBackCoverBottomClip(
  originalClip: string,
  pageWidth: number,
  pageHeight = DESIGN_PAGE_HEIGHT,
  overhang = HARD_COVER_FORE_EDGE_OVERHANG,
): string {
  const revealPoints = polygonPoints(originalClip);
  if (!revealPoints || overhang <= 0) return originalClip;

  const winding = signedArea(revealPoints);
  const edgePoints = overhangRect(pageWidth, pageHeight, overhang, winding);
  return `path("${closedPath(revealPoints)} ${closedPath(edgePoints)}")`;
}
