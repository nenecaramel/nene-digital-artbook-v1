import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createPageFlipAdapter } from "./pageFlipAdapter";
import { TASK1_PAGES } from "./task1Pages";

test("PageFlip adapter mounts one fixed physical book with role and surface identity", async () => {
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
    assert.ok(pendingRafs.size > 0);

    const engineHardShadow = host.querySelector<HTMLElement>(".stf__hardShadow");
    const projectedShadow = host.querySelector<HTMLElement>(".nene-hard-cast-shadow");
    assert.ok(engineHardShadow);
    assert.ok(projectedShadow);

    engineHardShadow.style.cssText = [
      "display: block",
      "z-index: 4",
      "width: 360px",
      "height: 960px",
      "left: 720px",
      "transform: translate3d(0, 0, 0)",
    ].join(";");
    await new Promise<void>((resolve) => dom.window.queueMicrotask(resolve));
    assert.equal(projectedShadow.style.display, "block");
    assert.equal(projectedShadow.style.left, "720px");
    assert.equal(projectedShadow.style.width, "360px");

    engineHardShadow.style.transform = "translate3d(0, 0, 0) rotateY(180deg)";
    await new Promise<void>((resolve) => dom.window.queueMicrotask(resolve));
    assert.equal(projectedShadow.style.left, "360px");
    assert.equal(projectedShadow.style.width, "360px");

    engineHardShadow.style.cssText = "display: none";
    await new Promise<void>((resolve) => dom.window.queueMicrotask(resolve));
    assert.equal(projectedShadow.style.display, "none");

    adapter.destroy();
    assert.equal(host.childElementCount, 0);
    assert.equal(pendingRafs.size, 0);

    adapter.mount(TASK1_PAGES);
    assert.equal(host.querySelectorAll(".page-flip-engine-root").length, 1);
    assert.equal(host.querySelectorAll(".nene-hard-cast-shadow").length, 1);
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
