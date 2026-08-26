import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  syncPhysicalTabFacesForFrame,
  terminalParkedFinalTabBand,
} from "./physicalTabFrameSync";

function owner(
  dom: JSDOM,
  tabId: string,
  face: "recto" | "verso",
  centerY = 120,
) {
  const page = dom.window.document.createElement("article") as unknown as HTMLElement;
  page.classList.add("book-page");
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

test("terminal fore-edge gap follows only the parked right END winner before handoff", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const staticRecto = owner(dom, "tab:final", "recto", 300);
  const movingVerso = owner(dom, "tab:final", "verso", 300);
  staticRecto.tab.dataset.tabKind = "final";
  staticRecto.tab.dataset.side = "right";
  movingVerso.tab.dataset.tabKind = "final";
  movingVerso.tab.dataset.side = "left";
  host.append(staticRecto.page, movingVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: movingVerso.page,
    bottom: null,
    pageWidth: PAGE_WIDTH,
    flippingRevealArea: [
      { x: 540, y: 0 },
      { x: PAGE_WIDTH, y: 0 },
      { x: PAGE_WIDTH, y: 240 },
      { x: 540, y: 0 },
    ],
  });

  assert.deepEqual(
    terminalParkedFinalTabBand(host, movingVerso.page, 30),
    { centerY: 300, height: 30 },
  );

  syncPhysicalTabFacesForFrame(host, {
    flipping: movingVerso.page,
    bottom: null,
    pageWidth: PAGE_WIDTH,
    flippingRevealArea: [
      { x: 540, y: 0 },
      { x: PAGE_WIDTH, y: 0 },
      { x: PAGE_WIDTH, y: 360 },
      { x: 540, y: 0 },
    ],
  });

  assert.equal(terminalParkedFinalTabBand(host, movingVerso.page, 30), null);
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

test("forward settle keeps the new left simple face as winner before React parked ownership catches up", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const oldRecto = owner(dom, "tab:year:2020", "recto");
  const settledVerso = owner(dom, "tab:year:2020", "verso");
  oldRecto.page.style.display = "none";
  settledVerso.page.classList.add("--left", "--simple");
  settledVerso.page.style.display = "block";
  host.append(oldRecto.page, settledVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: settledVerso.page,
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

  assert.equal(oldRecto.tab.style.visibility, "hidden");
  assert.equal(settledVerso.tab.style.visibility, "visible");
  dom.window.close();
});

test("reverse settle keeps the new right simple face as winner before React parked ownership catches up", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const settledRecto = owner(dom, "tab:year:2020", "recto");
  const oldVerso = owner(dom, "tab:year:2020", "verso");
  settledRecto.page.classList.add("--right", "--simple");
  settledRecto.page.style.display = "block";
  oldVerso.page.style.display = "none";
  host.append(settledRecto.page, oldVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: settledRecto.page,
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

  assert.equal(settledRecto.tab.style.visibility, "visible");
  assert.equal(oldVerso.tab.style.visibility, "hidden");
  dom.window.close();
});
