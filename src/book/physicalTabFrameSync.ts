export type PhysicalTabFrameRoles = {
  flipping: HTMLElement | null;
  bottom: HTMLElement | null;
};

const FRAME_VISIBILITY_ATTR = "data-tab-frame-visibility";

function frameTabs(host: HTMLElement): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>(`.physical-tab[${FRAME_VISIBILITY_ATTR}]`)];
}

function tabsIn(owner: HTMLElement | null): HTMLElement[] {
  if (!owner) return [];
  return [...owner.querySelectorAll<HTMLElement>(".physical-tab[data-tab-id]")];
}

export function syncPhysicalTabFacesForFrame(
  host: HTMLElement,
  roles: PhysicalTabFrameRoles,
): void {
  for (const tab of frameTabs(host)) {
    tab.style.removeProperty("visibility");
    tab.removeAttribute(FRAME_VISIBILITY_ATTR);
  }

  const dynamicById = new Map<string, HTMLElement>();
  for (const owner of [roles.flipping, roles.bottom]) {
    for (const tab of tabsIn(owner)) {
      const id = tab.dataset.tabId;
      if (id) dynamicById.set(id, tab);
    }
  }

  if (dynamicById.size === 0) return;

  for (const tab of host.querySelectorAll<HTMLElement>(".physical-tab[data-tab-id]")) {
    const id = tab.dataset.tabId;
    if (!id) continue;
    const winner = dynamicById.get(id);
    if (!winner) continue;

    tab.style.visibility = tab === winner ? "visible" : "hidden";
    tab.setAttribute(FRAME_VISIBILITY_ATTR, tab === winner ? "visible" : "hidden");
  }
}
