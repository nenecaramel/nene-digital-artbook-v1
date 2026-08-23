import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import { compileCanonicalBook } from "./bookCompiler";
import { derivePhysicalTabs } from "./bookTabs";
import { createPhysicalTabsView } from "./bookTabsView";

test("physical tab faces stay permanently owned by their recto and verso pages", () => {
  const dom = new JSDOM("<!doctype html><body><div id='frame'><div id='host'></div></div></body>");
  const frame = dom.window.document.getElementById("frame") as unknown as HTMLElement;
  const host = dom.window.document.getElementById("host") as unknown as HTMLElement;
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const tabs = derivePhysicalTabs(book);

  for (const page of book.pages) {
    const node = dom.window.document.createElement("article");
    node.dataset.pageId = page.id;
    const surface = dom.window.document.createElement("div");
    surface.className = "page-surface";
    node.append(surface);
    host.append(node);
  }

  const activated: string[] = [];
  const view = createPhysicalTabsView(host, book, tabs, (tab) => activated.push(tab.id), frame);

  assert.equal(frame.querySelectorAll(".physical-tab-stack").length, 0);
  assert.equal(frame.querySelectorAll(".physical-tab").length, tabs.length * 2);

  const year2020Model = tabs.find((tab) => tab.id === "tab:year:2020")!;
  const recto = frame.querySelector<HTMLElement>(
    "[data-tab-id='tab:year:2020'][data-tab-face='recto']",
  )!;
  const verso = frame.querySelector<HTMLElement>(
    "[data-tab-id='tab:year:2020'][data-tab-face='verso']",
  )!;

  assert.equal(recto.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, year2020Model.rectoPageId);
  assert.equal(verso.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, year2020Model.versoPageId);
  assert.equal(recto.dataset.side, "right");
  assert.equal(verso.dataset.side, "left");

  const rectoOwner = recto.parentElement!;
  const versoOwner = verso.parentElement!;

  view.sync({ state: "closed-front-centered", currentPageIndex: 0, activeYear: null, bookScale: 0.5 });
  assert.equal(rectoOwner.dataset.tabParkedSide, "right");
  assert.equal(versoOwner.dataset.tabParkedSide, undefined);

  view.sync({
    state: "open-spread",
    currentPageIndex: book.pageIndexById[year2020Model.rectoPageId] - 1,
    activeYear: 2020,
    bookScale: 1,
  });
  assert.equal(rectoOwner.dataset.tabParkedSide, "right");
  assert.equal(versoOwner.dataset.tabParkedSide, undefined);
  assert.equal(recto.style.getPropertyValue("--tab-protrusion"), "61px");
  assert.equal(verso.style.getPropertyValue("--tab-protrusion"), "61px");

  const widthByTab = tabs.map((tab) => {
    const tabRecto = frame.querySelector<HTMLElement>(
      `[data-tab-id='${tab.id}'][data-tab-face='recto']`,
    )!;
    const tabVerso = frame.querySelector<HTMLElement>(
      `[data-tab-id='${tab.id}'][data-tab-face='verso']`,
    )!;
    const rectoWidth = Number.parseFloat(tabRecto.style.getPropertyValue("--tab-visual-width"));
    const versoWidth = Number.parseFloat(tabVerso.style.getPropertyValue("--tab-visual-width"));
    assert.equal(rectoWidth, versoWidth);
    assert.ok(rectoWidth >= 79 && rectoWidth <= 83);
    return rectoWidth;
  });
  assert.ok(new Set(widthByTab).size > 1);
  assert.ok(Math.max(...widthByTab) - Math.min(...widthByTab) <= 4);

  view.sync({
    state: "open-spread",
    currentPageIndex: book.pageIndexById[year2020Model.versoPageId],
    activeYear: 2020,
    bookScale: 1,
  });
  assert.equal(rectoOwner.dataset.tabParkedSide, undefined);
  assert.equal(versoOwner.dataset.tabParkedSide, "left");
  assert.equal(recto.style.getPropertyValue("--tab-protrusion"), "61px");
  assert.equal(verso.style.getPropertyValue("--tab-protrusion"), "61px");

  view.sync({
    state: "closed-back-left",
    currentPageIndex: book.pages.length - 1,
    activeYear: null,
    bookScale: 1,
  });
  assert.equal(rectoOwner.dataset.tabParkedSide, undefined);
  assert.equal(versoOwner.dataset.tabParkedSide, "left");

  assert.equal(recto.parentElement, rectoOwner);
  assert.equal(verso.parentElement, versoOwner);
  assert.equal(recto.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, year2020Model.rectoPageId);
  assert.equal(verso.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, year2020Model.versoPageId);
  assert.equal(recto.dataset.active, "false");
  assert.equal(verso.dataset.active, "false");

  for (const tab of tabs) {
    const tabRecto = frame.querySelector<HTMLElement>(
      `[data-tab-id='${tab.id}'][data-tab-face='recto']`,
    )!;
    const tabVerso = frame.querySelector<HTMLElement>(
      `[data-tab-id='${tab.id}'][data-tab-face='verso']`,
    )!;
    assert.equal(tabRecto.tagName, "BUTTON");
    assert.equal(tabVerso.tagName, "BUTTON");
    assert.equal(tabRecto.getAttribute("aria-label"), `Jump to ${tab.label}`);
    assert.equal(tabVerso.getAttribute("aria-label"), `Jump to ${tab.label}`);
  }

  frame.querySelector<HTMLElement>("[data-tab-id='tab:index'][data-tab-face='recto']")!.click();
  recto.click();
  frame.querySelector<HTMLElement>("[data-tab-id='tab:final'][data-tab-face='verso']")!.click();
  assert.deepEqual(activated, ["tab:index", "tab:year:2020", "tab:final"]);

  view.destroy();
  assert.equal(frame.querySelectorAll(".physical-tab").length, 0);
  assert.equal(frame.querySelectorAll("[data-tab-parked-side]").length, 0);
  dom.window.close();
});
