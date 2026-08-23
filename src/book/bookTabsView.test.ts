import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import { compileCanonicalBook } from "./bookCompiler";
import { derivePhysicalTabs } from "./bookTabs";
import { createPhysicalTabsView } from "./bookTabsView";

test("physical tabs keep one DOM identity and use physical page/stack owners instead of a global portal", () => {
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

  assert.equal(frame.querySelectorAll(".physical-tabs-portal").length, 0);
  const leftStack = frame.querySelector<HTMLElement>(".physical-tab-stack--left")!;
  const rightStack = frame.querySelector<HTMLElement>(".physical-tab-stack--right")!;
  assert.ok(leftStack);
  assert.ok(rightStack);
  assert.equal(frame.querySelectorAll(".physical-tab").length, tabs.length);

  const indexTab = frame.querySelector<HTMLElement>("[data-tab-id='tab:index']")!;
  const finalTab = frame.querySelector<HTMLElement>("[data-tab-id='tab:final']")!;
  const year2020 = frame.querySelector<HTMLElement>("[data-tab-id='tab:year:2020']")!;
  const year2021 = frame.querySelector<HTMLElement>("[data-tab-id='tab:year:2021']")!;

  // Structural tabs are physical markers, not dead buttons. Only year tabs navigate.
  assert.equal(indexTab.tagName, "SPAN");
  assert.equal(finalTab.tagName, "SPAN");
  assert.equal(year2020.tagName, "BUTTON");
  assert.equal(year2021.tagName, "BUTTON");

  // Closed front: every buried leaf is in the right physical stack.
  view.sync({ state: "closed-front-centered", currentPageIndex: 0, activeYear: null, bookScale: 0.5 });
  for (const tab of tabs) {
    const node = frame.querySelector<HTMLElement>(`[data-tab-id='${tab.id}']`)!;
    assert.equal(node.parentElement, rightStack);
    assert.equal(node.dataset.side, "right");
    assert.equal(node.style.getPropertyValue("--book-scale"), "0.5");
  }

  // The Index recto owns the same DOM node while that physical leaf is visible on the right.
  const indexRectoIndex = book.pageIndexById.index;
  view.sync({ state: "open-spread", currentPageIndex: indexRectoIndex - 1, activeYear: null, bookScale: 1 });
  assert.equal(indexTab.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, "index");
  assert.equal(indexTab.dataset.side, "right");
  assert.equal(frame.querySelectorAll("[data-tab-id='tab:index']").length, 1);

  // After the same leaf turns, the same node moves to its verso and the left fore-edge.
  const indexModel = tabs.find((tab) => tab.id === "tab:index")!;
  const indexVersoIndex = book.pageIndexById[indexModel.versoPageId];
  view.sync({ state: "open-spread", currentPageIndex: indexVersoIndex, activeYear: 2020, bookScale: 1 });
  assert.equal(indexTab.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, indexModel.versoPageId);
  assert.equal(indexTab.dataset.side, "left");
  assert.equal(frame.querySelectorAll("[data-tab-id='tab:index']").length, 1);

  // The adjacent 2020 divider is now the visible right recto; later years remain buried right.
  const year2020Model = tabs.find((tab) => tab.id === "tab:year:2020")!;
  assert.equal(year2020.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, year2020Model.rectoPageId);
  assert.equal(year2020.dataset.side, "right");
  assert.equal(year2021.parentElement, rightStack);
  assert.equal(year2021.dataset.side, "right");

  // Active year changes only protrusion, not identity or ownership.
  const year2020RectoIndex = book.pageIndexById[year2020Model.rectoPageId];
  view.sync({ state: "open-spread", currentPageIndex: year2020RectoIndex - 1, activeYear: 2020, bookScale: 1 });
  assert.equal(year2020.closest<HTMLElement>("[data-page-id]")?.dataset.pageId, year2020Model.rectoPageId);
  assert.equal(year2020.dataset.side, "right");
  assert.equal(year2020.dataset.active, "true");
  assert.equal(year2020.style.getPropertyValue("--tab-protrusion"), "32px");
  assert.equal(year2021.parentElement, rightStack);
  assert.equal(year2021.style.getPropertyValue("--tab-protrusion"), "22px");

  // Closed back: every leaf is now in the left physical stack.
  view.sync({
    state: "closed-back-left",
    currentPageIndex: book.pages.length - 1,
    activeYear: null,
    bookScale: 1,
  });
  for (const tab of tabs) {
    const node = frame.querySelector<HTMLElement>(`[data-tab-id='${tab.id}']`)!;
    assert.equal(node.parentElement, leftStack);
    assert.equal(node.dataset.side, "left");
  }

  indexTab.click();
  finalTab.click();
  assert.deepEqual(activated, []);
  year2021.click();
  assert.deepEqual(activated, ["tab:year:2021"]);

  view.destroy();
  assert.equal(frame.querySelectorAll(".physical-tab").length, 0);
  assert.equal(frame.querySelectorAll(".physical-tab-stack").length, 0);
  dom.window.close();
});
