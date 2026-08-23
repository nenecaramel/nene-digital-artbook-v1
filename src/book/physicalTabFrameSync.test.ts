import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { syncPhysicalTabFacesForFrame } from "./physicalTabFrameSync";

function owner(dom: JSDOM, tabId: string, face: "recto" | "verso") {
  const page = dom.window.document.createElement("article") as unknown as HTMLElement;
  const tab = dom.window.document.createElement("span") as unknown as HTMLElement;
  tab.className = "physical-tab";
  tab.dataset.tabId = tabId;
  tab.dataset.tabFace = face;
  page.append(tab);
  return { page, tab };
}

test("moving face wins over the static opposite face in the same render frame", () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.body as unknown as HTMLElement;
  const staticRecto = owner(dom, "tab:index", "recto");
  const movingVerso = owner(dom, "tab:index", "verso");
  host.append(staticRecto.page, movingVerso.page);

  syncPhysicalTabFacesForFrame(host, {
    flipping: movingVerso.page,
    bottom: null,
  });

  assert.equal(staticRecto.tab.style.visibility, "hidden");
  assert.equal(movingVerso.tab.style.visibility, "visible");
  dom.window.close();
});

test("bottom face also wins over its parked opposite face while being revealed", () => {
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

  syncPhysicalTabFacesForFrame(host, { flipping: verso.page, bottom: null });
  syncPhysicalTabFacesForFrame(host, { flipping: null, bottom: null });

  assert.equal(recto.tab.style.visibility, "");
  assert.equal(verso.tab.style.visibility, "");
  dom.window.close();
});
