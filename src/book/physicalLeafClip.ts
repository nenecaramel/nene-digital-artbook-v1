export type LeafClipRole = "flipping" | "bottom";

export type LeafTabGeometry = {
  side: "left" | "right";
  centerY: number;
  protrusion: number;
  visualWidth: number;
  visualHeight: number;
};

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
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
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

function rectPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  windingSign: number,
): Point[] {
  const positive: Point[] = [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ];
  if (windingSign >= 0) return positive;
  return [
    [x1, y1],
    [x1, y2],
    [x2, y2],
    [x2, y1],
  ];
}

export function buildPhysicalLeafClip(
  originalClip: string,
  role: LeafClipRole,
  tab: LeafTabGeometry,
  pageWidth = 720,
): string {
  const paperPoints = polygonPoints(originalClip);
  if (!paperPoints) return originalClip;

  const halfHeight = tab.visualHeight / 2;
  const y1 = tab.centerY - halfHeight;
  const y2 = tab.centerY + halfHeight;

  let x1: number;
  let x2: number;
  if (tab.side === "right") {
    x2 = pageWidth + tab.protrusion;
    x1 = role === "flipping" ? x2 - tab.visualWidth : pageWidth;
  } else {
    x1 = -tab.protrusion;
    x2 = role === "flipping" ? x1 + tab.visualWidth : 0;
  }

  const paperWinding = signedArea(paperPoints);
  const tabPoints = rectPoints(x1, y1, x2, y2, paperWinding);
  return `path("${closedPath(paperPoints)} ${closedPath(tabPoints)}")`;
}

export function buildPhysicalLeafFrameClip(
  originalClip: string,
  role: LeafClipRole,
  tab: LeafTabGeometry,
  flippingTabVisible: boolean,
  pageWidth = 720,
): string {
  if (role === "flipping" && !flippingTabVisible) return originalClip;
  return buildPhysicalLeafClip(originalClip, role, tab, pageWidth);
}
