import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createPageFlipAdapter } from "./pageFlipAdapter";
import { TASK1_PAGES } from "./task1Pages";

test("PageFlip adapter mounts one fixed physical book with role and surface identity", () => {
  const dom = new JSDOM("<!doctype html><body></body>", {
    pretendToBeVisual: true,
    url: "http://localhost/",
  });
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousRaf = globalThis.requestAnimationFrame;
  const previousCancelRaf = globalThis.cancelAnimationFrame;
  let nextRafId = 1;
  const pendingRafs = new Set<number>();

  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      const id = nextRafId++;
      pendingRafs.add(id);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      pendingRafs.delete(id);
    },
  });

  try {
    const host = document.createElement("div");
    document.body.append(host);
    const adapter = createPageFlipAdapter(host);

    adapter.mount(TASK1_PAGES);

    assert.equal(host.querySelectorAll(".page-flip-engine-root").length, 1);
    assert.equal(host.querySelectorAll("[data-page-id]").length, TASK1_PAGES.length);
    assert.equal(
      host.querySelector<HTMLElement>("[data-page-id='title-recto']")?.dataset.surface,
      "paper",
    );
    assert.ok(
      host.querySelector("[data-page-id='front-cover-outer']")?.classList.contains(
        "book-page--front-cover-outer",
      ),
    );
    assert.equal(typeof adapter.startPointer, "function");
    assert.equal(typeof adapter.movePointer, "function");
    assert.equal(typeof adapter.endPointer, "function");
    assert.equal(typeof adapter.cancelPointer, "function");
    assert.equal(adapter.getFlippingTime(), 800);
    adapter.setFlippingTime(280);
    assert.equal(adapter.getFlippingTime(), 280);
    adapter.setFlippingTime(800);
    assert.equal(adapter.getFlippingTime(), 800);
    assert.ok(pendingRafs.size > 0);

    adapter.destroy();
    assert.equal(host.childElementCount, 0);
    assert.equal(pendingRafs.size, 0);

    adapter.mount(TASK1_PAGES);
    assert.equal(host.querySelectorAll(".page-flip-engine-root").length, 1);
    assert.equal(adapter.getFlippingTime(), 800);
    adapter.destroy();
    assert.equal(host.querySelectorAll(".page-flip-engine-root").length, 0);
    assert.equal(pendingRafs.size, 0);
  } finally {
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      requestAnimationFrame: previousRaf,
      cancelAnimationFrame: previousCancelRaf,
    });
    dom.window.close();
  }
});
