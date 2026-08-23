import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { syncPhysicalTabFacesForFrame } from "./physicalTabFrameSync";

function owner(
  dom: JSDOM,
  tabId: string,
  face: "recto" | "verso",
  centerY = 120,
) {
  const page = dom.window.document.createElement("article") as unknown as HTMLElement;
  const tab = dom.window.document.createElement("span") as unknown as HTMLElement;
  tab.className = "physical-tab";
  tab.dataset.tabId = tabId;
  tab.dataset.tabFace = face;
  tab.style.setProperty("--tab-center-y", `${centerY}px`);
  page.append(tab);
  return { page, tab };
}

const PAGE_WIDTH = 720;

test("moving face stays hidden while the fold has not reached the tab anchor", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const staticRecto = owner(dom, "tab:year:2021", "recto", 120);
  const movingVerso = owner(dom, "tab:year:2021", "verso", 120);
  host.append(staticRecto.page, movingVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: movingVerso.page,
    bottom: null,
    pageWidth: PAGE_WIDTH,
    // The revealed/moved region reaches only the top 80px of the fore-edge.
    flippingRevealArea: [
      { x: 600, y: 0 },
      { x: PAGE_WIDTH, y: 0 },
      { x: PAGE_WIDTH, y: 80 },
      { x: 600, y: 0 },
    ],
  });

  assert.equal(staticRecto.tab.style.visibility, "visible");
  assert.equal(movingVerso.tab.style.visibility, "hidden");
  dom.window.close();
});

test("moving face wins only after the fold reaches the tab anchor", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const staticRecto = owner(dom, "tab:year:2021", "recto", 120);
  const movingVerso = owner(dom, "tab:year:2021", "verso", 120);
  host.append(staticRecto.page, movingVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: movingVerso.page,
    bottom: null,
    pageWidth: PAGE_WIDTH,
    // The fold has passed the tab anchor at y=120.
    flippingRevealArea: [
      { x: 540, y: 0 },
      { x: PAGE_WIDTH, y: 0 },
      { x: PAGE_WIDTH, y: 180 },
      { x: 540, y: 0 },
    ],
  });

  assert.equal(staticRecto.tab.style.visibility, "hidden");
  assert.equal(movingVerso.tab.style.visibility, "visible");
  dom.window.close();
});

test("a tab anchor exactly on the fold boundary transfers without a gap", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const staticRecto = owner(dom, "tab:year:2021", "recto", 120);
  const movingVerso = owner(dom, "tab:year:2021", "verso", 120);
  host.append(staticRecto.page, movingVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: movingVerso.page,
    bottom: null,
    pageWidth: PAGE_WIDTH,
    flippingRevealArea: [
      { x: 540, y: 0 },
      { x: PAGE_WIDTH, y: 0 },
      { x: PAGE_WIDTH, y: 120 },
      { x: 540, y: 0 },
    ],
  });

  assert.equal(staticRecto.tab.style.visibility, "hidden");
  assert.equal(movingVerso.tab.style.visibility, "visible");
  dom.window.close();
});

test("bottom face still wins over its parked opposite face while being revealed", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const parkedVerso = owner(dom, "tab:year:2020", "verso");
  const bottomRecto = owner(dom, "tab:year:2020", "recto");
  host.append(parkedVerso.page, bottomRecto.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: null,
    bottom: bottomRecto.page,
  });

  assert.equal(parkedVerso.tab.style.visibility, "hidden");
  assert.equal(bottomRecto.tab.style.visibility, "visible");
  dom.window.close();
});

test("frame visibility overrides are cleared when no dynamic page owns that tab", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const recto = owner(dom, "tab:index", "recto");
  const verso = owner(dom, "tab:index", "verso");
  host.append(recto.page, verso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: verso.page,
    bottom: null,
    pageWidth: PAGE_WIDTH,
    flippingRevealArea: [
      { x: 500, y: 0 },
      { x: PAGE_WIDTH, y: 0 },
      { x: PAGE_WIDTH, y: 300 },
      { x: 500, y: 0 },
    ],
  });
  syncPhysicalTabFacesForFrame(host, { flipping: null, bottom: null });

  assert.equal(recto.tab.style.visibility, "");
  assert.equal(verso.tab.style.visibility, "");
  dom.window.close();
});
