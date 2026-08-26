export type PhysicalTabFramePoint = {
  x: number;
  y: number;
};

export type PhysicalTabFrameRoles = {
  flipping: HTMLElement | null;
  bottom: HTMLElement | null;
  flippingRevealArea?: readonly PhysicalTabFramePoint[] | null;
  pageWidth?: number;
};

export type PhysicalTabBand = {
  centerY: number;
  height: number;
};

const FRAME_VISIBILITY_ATTR = "data-tab-frame-visibility";
const EPSILON = 0.001;

function frameTabs(host: HTMLElement): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>(`.physical-tab[${FRAME_VISIBILITY_ATTR}]`)];
}

function tabsIn(owner: HTMLElement | null): HTMLElement[] {
  if (!owner) return [];
  return [...owner.querySelectorAll<HTMLElement>(".physical-tab[data-tab-id]")];
}

function cssNumber(node: HTMLElement, property: string): number | null {
  const value = Number.parseFloat(node.style.getPropertyValue(property));
  return Number.isFinite(value) ? value : null;
}

function pointOnSegment(
  point: PhysicalTabFramePoint,
  start: PhysicalTabFramePoint,
  end: PhysicalTabFramePoint,
): boolean {
  const cross =
    (point.y - start.y) * (end.x - start.x) -
    (point.x - start.x) * (end.y - start.y);
  if (Math.abs(cross) > EPSILON) return false;

  const minX = Math.min(start.x, end.x) - EPSILON;
  const maxX = Math.max(start.x, end.x) + EPSILON;
  const minY = Math.min(start.y, end.y) - EPSILON;
  const maxY = Math.max(start.y, end.y) + EPSILON;
  return point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY;
}

function pointInPolygon(
  point: PhysicalTabFramePoint,
  polygon: readonly PhysicalTabFramePoint[],
): boolean {
  if (polygon.length < 3) return false;

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const current = polygon[i];
    const previous = polygon[j];
    if (pointOnSegment(point, previous, current)) return true;

    const crosses =
      current.y > point.y !== previous.y > point.y &&
      point.x <
        ((previous.x - current.x) * (point.y - current.y)) /
          (previous.y - current.y) +
          current.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function flippingFaceReachedAnchor(
  tab: HTMLElement,
  roles: PhysicalTabFrameRoles,
): boolean {
  const centerY = cssNumber(tab, "--tab-center-y");
  const pageWidth = roles.pageWidth;
  const revealArea = roles.flippingRevealArea;
  if (centerY === null || pageWidth === undefined || !revealArea) return false;

  return pointInPolygon({ x: pageWidth, y: centerY }, revealArea);
}

function setFrameWinner(
  tabs: readonly HTMLElement[],
  winner: HTMLElement,
): void {
  for (const tab of tabs) {
    const visible = tab === winner;
    tab.style.visibility = visible ? "visible" : "hidden";
    tab.setAttribute(FRAME_VISIBILITY_ATTR, visible ? "visible" : "hidden");
  }
}

function setStaticOppositeWinner(
  tabs: readonly HTMLElement[],
  moving: HTMLElement,
): void {
  const movingFace = moving.dataset.tabFace;
  const winner = tabs.find(
    (tab) => tab !== moving && tab.dataset.tabFace !== movingFace,
  );

  if (!winner) {
    moving.style.visibility = "hidden";
    moving.setAttribute(FRAME_VISIBILITY_ATTR, "hidden");
    return;
  }

  setFrameWinner(tabs, winner);
}

function settledSimpleWinner(tabs: readonly HTMLElement[]): HTMLElement | null {
  const settled = tabs.filter((tab) => {
    const owner = tab.closest<HTMLElement>(".book-page");
    return (
      owner !== null &&
      owner.classList.contains("--simple") &&
      owner.style.display === "block"
    );
  });
  return settled.length === 1 ? settled[0] : null;
}

export function terminalParkedFinalTabBand(
  host: HTMLElement,
  flippingOwner: HTMLElement | null,
  visualHeight: number,
): PhysicalTabBand | null {
  if (!Number.isFinite(visualHeight) || visualHeight <= 0) return null;

  const winner = host.querySelector<HTMLElement>(
    `.physical-tab[data-tab-kind="final"][data-side="right"][${FRAME_VISIBILITY_ATTR}="visible"]`,
  );
  if (!winner) return null;

  const owner = winner.closest<HTMLElement>(".book-page");
  if (!owner || owner === flippingOwner) return null;

  const centerY = cssNumber(winner, "--tab-center-y");
  if (centerY === null) return null;
  return { centerY, height: visualHeight };
}

export function syncPhysicalTabFacesForFrame(
  host: HTMLElement,
  roles: PhysicalTabFrameRoles,
): void {
  for (const tab of frameTabs(host)) {
    tab.style.removeProperty("visibility");
    tab.removeAttribute(FRAME_VISIBILITY_ATTR);
  }

  const tabsById = new Map<string, HTMLElement[]>();
  for (const tab of host.querySelectorAll<HTMLElement>(".physical-tab[data-tab-id]")) {
    const id = tab.dataset.tabId;
    if (!id) continue;
    const group = tabsById.get(id) ?? [];
    group.push(tab);
    tabsById.set(id, group);
  }

  const bottomById = new Map<string, HTMLElement>();
  for (const tab of tabsIn(roles.bottom)) {
    const id = tab.dataset.tabId;
    if (id) bottomById.set(id, tab);
  }

  const flippingById = new Map<string, HTMLElement>();
  for (const tab of tabsIn(roles.flipping)) {
    const id = tab.dataset.tabId;
    if (id) flippingById.set(id, tab);
  }

  const dynamicIds = new Set<string>();

  for (const [id, bottom] of bottomById) {
    dynamicIds.add(id);
    const group = tabsById.get(id);
    if (group) setFrameWinner(group, bottom);
  }

  for (const [id, moving] of flippingById) {
    dynamicIds.add(id);
    if (bottomById.has(id)) continue;
    const group = tabsById.get(id);
    if (!group) continue;

    if (flippingFaceReachedAnchor(moving, roles)) {
      setFrameWinner(group, moving);
    } else {
      setStaticOppositeWinner(group, moving);
    }
  }

  for (const [id, group] of tabsById) {
    if (dynamicIds.has(id)) continue;
    const winner = settledSimpleWinner(group);
    if (winner) setFrameWinner(group, winner);
  }
}
