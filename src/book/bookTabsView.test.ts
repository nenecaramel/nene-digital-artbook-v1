import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import { compileCanonicalBook } from "./bookCompiler";
import { derivePhysicalTabs } from "./bookTabs";
import { createPhysicalTabsView } from "./bookTabsView";

test("physical tabs keep one DOM identity while moving between recto, verso, and closed portal", () => {
  const dom = new JSDOM("<!doctype html><body><div id='host'></div></body>");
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
  const view = createPhysicalTabsView(host, book, tabs, (tab) => activated.push(tab.id));
  assert.equal(host.querySelectorAll(".physical-tab").length, tabs.length);

  const indexTab = host.querySelector<HTMLElement>("[data-tab-id='tab:index']")!;
  const indexRectoIndex = book.pageIndexById.index;
  view.sync({ state: "open-spread", currentPageIndex: indexRectoIndex - 1, activeYear: null, bookScale: 1 });
  assert.equal(indexTab.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, "index");
  assert.equal(indexTab.dataset.side, "right");

  const indexModel = tabs.find((tab) => tab.id === "tab:index")!;
  const indexVersoIndex = book.pageIndexById[indexModel.versoPageId];
  view.sync({ state: "open-spread", currentPageIndex: indexVersoIndex, activeYear: 2020, bookScale: 1 });
  assert.equal(indexTab.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, indexModel.versoPageId);
  assert.equal(indexTab.dataset.side, "left");
  assert.equal(host.querySelectorAll("[data-tab-id='tab:index']").length, 1);

  view.sync({ state: "closed-front-centered", currentPageIndex: 0, activeYear: null, bookScale: 0.5 });
  assert.equal(indexTab.parentElement?.classList.contains("physical-tabs-portal"), true);
  assert.equal(indexTab.dataset.side, "right");
  assert.equal(indexTab.style.getPropertyValue("--book-scale"), "0.5");

  indexTab.click();
  assert.deepEqual(activated, ["tab:index"]);

  view.destroy();
  assert.equal(host.querySelectorAll(".physical-tab").length, 0);
  dom.window.close();
});
