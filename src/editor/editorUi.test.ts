import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { analyzeArtwork, type AnalyzeResult, type EditorState } from "./editorApi";
import { EditorApp, type EditorApi, type ObjectUrlApi } from "./EditorApp";

const PNG_BYTES = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

function fixtureState(): EditorState {
  return {
    artbookPreviewUrl: "http://127.0.0.1:6001/",
    artworks: [
      {
        id: "existing",
        title: "Existing",
        pageSrc: "/artworks/2023/existing.png",
        width: 1200,
        height: 1600,
        date: { year: 2023, month: 6, day: 24 },
        hidden: false,
      },
      {
        id: "second",
        title: "Second",
        pageSrc: "/artworks/2023/second.png",
        width: 2400,
        height: 1400,
        date: { year: 2023, month: 8, day: 13 },
        hidden: false,
      },
      {
        id: "complex-main",
        title: "Existing",
        pageSrc: "/artworks/2023/complex-main.png",
        width: 1000,
        height: 1000,
        date: { year: 2023 },
        hidden: false,
      },
      {
        id: "complex-small",
        title: "Second",
        pageSrc: "/artworks/2023/complex-small.png",
        width: 800,
        height: 800,
        date: { year: 2023 },
        hidden: false,
      },
    ],
    years: [
      {
        year: 2023,
        layouts: [
          { id: "existing-layout", layout: "full", items: [{ artworkId: "existing" }] },
          {
            id: "complex-layout",
            layout: "feature-pair",
            items: [
              { artworkId: "complex-main", placement: { x: 0.1, y: 0.1, width: 0.5, height: 0.6, fit: "contain" } },
              { artworkId: "complex-small", placement: { x: 0.6, y: 0.5, width: 0.3, height: 0.3, fit: "contain" } },
            ],
          },
          { id: "blank-layout", layout: "blank", items: [] },
          { id: "right-layout", layout: "single", items: [{ artworkId: "second" }] },
        ],
      },
      {
        year: 2022,
        layouts: [
          { id: "2022-layout", layout: "blank", items: [] },
        ],
      },
    ],
    manifest: undefined as never,
  };
}

function createApi(initialState = fixtureState()): {
  api: EditorApi;
  calls: {
    analyze: File[];
    saveArtwork: Record<string, unknown>[];
    editArtwork: Record<string, unknown>[];
    deleteArtwork: Record<string, unknown>[];
    saveBlank: Record<string, unknown>[];
    reorder: Record<string, unknown>[];
    fetchState: number;
  };
  getState: () => EditorState;
  setSaveArtworkError: (error: Error | undefined) => void;
  setReorderError: (error: Error | undefined) => void;
  setReorderPending: (pending: boolean) => void;
  resolveReorder: () => void;
} {
  let current = structuredClone(initialState);
  const calls: {
    analyze: File[];
    saveArtwork: Record<string, unknown>[];
    editArtwork: Record<string, unknown>[];
    deleteArtwork: Record<string, unknown>[];
    saveBlank: Record<string, unknown>[];
    reorder: Record<string, unknown>[];
    fetchState: number;
  } = { analyze: [], saveArtwork: [], editArtwork: [], deleteArtwork: [], saveBlank: [], reorder: [], fetchState: 0 };
  let saveArtworkError: Error | undefined;
  let reorderError: Error | undefined;
  let reorderPending = false;
  let resolveReorder: (() => void) | undefined;
  const api: EditorApi = {
    async fetchEditorState() {
      calls.fetchState += 1;
      return structuredClone(current);
    },
    async analyzeArtwork(file) {
      calls.analyze.push(file);
      return {
        token: "stage-token",
        originalName: file.name,
        format: "png",
        width: 1200,
        height: 1600,
        byteLength: file.size,
        sha256: "sha256-authoritative",
      };
    },
    async saveArtwork(input) {
      calls.saveArtwork.push(input as unknown as Record<string, unknown>);
      if (saveArtworkError) throw saveArtworkError;
      return structuredClone(current);
    },
    async editArtwork(input) {
      calls.editArtwork.push(input as unknown as Record<string, unknown>);
      const next = structuredClone(current);
      const artwork = next.artworks.find((item) => item.id === input.artworkId)!;
      artwork.title = input.title;
      artwork.date = structuredClone(input.date);
      artwork.sectionYear = input.sectionYear;
      for (const section of next.years) {
        for (const layout of section.layouts) {
          if (layout.items.some((item) => item.artworkId === input.artworkId)) {
            layout.layout = input.layout;
          }
        }
      }
      current = next;
      return structuredClone(current);
    },
    async deleteArtwork(input) {
      calls.deleteArtwork.push(input as unknown as Record<string, unknown>);
      const next = structuredClone(current);
      next.artworks = next.artworks.filter((artwork) => artwork.id !== input.artworkId);
      for (const section of next.years) {
        section.layouts = section.layouts.filter((layout) => !layout.items.some((item) => item.artworkId === input.artworkId));
      }
      current = next;
      return structuredClone(current);
    },
    async saveBlank(input) {
      calls.saveBlank.push(input as unknown as Record<string, unknown>);
      return structuredClone(current);
    },
    async reorderArtwork(input) {
      calls.reorder.push(input as unknown as Record<string, unknown>);
      if (reorderError) throw reorderError;
      if (reorderPending) {
        await new Promise<void>((resolve) => { resolveReorder = resolve; });
      }
      const next = structuredClone(current);
      const section = next.years.find((year) => year.year === input.sectionYear)!;
      const currentIndex = section.layouts.findIndex((layout) => layout.id === input.layoutId);
      const [layout] = section.layouts.splice(currentIndex, 1);
      section.layouts.splice(input.targetIndex, 0, layout);
      current = next;
      return structuredClone(current);
    },
  };
  return {
    api,
    calls,
    getState: () => structuredClone(current),
    setSaveArtworkError: (error) => { saveArtworkError = error; },
    setReorderError: (error) => { reorderError = error; },
    setReorderPending: (pending) => { reorderPending = pending; },
    resolveReorder: () => { resolveReorder?.(); resolveReorder = undefined; },
  };
}

function installDom(dom: JSDOM): () => void {
  const names = ["window", "document", "navigator", "Node", "Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Event", "File"] as const;
  const previous = new Map<string, unknown>();
  for (const name of names) {
    previous.set(name, (globalThis as Record<string, unknown>)[name]);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value: (dom.window as unknown as Record<string, unknown>)[name],
    });
  }
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  return () => {
    for (const name of names) {
      const value = previous.get(name);
      if (value === undefined) delete (globalThis as Record<string, unknown>)[name];
      else Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    }
    delete (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT;
  };
}

async function mountApp(
  api: EditorApi,
  objectUrlApi: ObjectUrlApi,
): Promise<{ dom: JSDOM; container: HTMLElement; root: Root; cleanup: () => void }> {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://127.0.0.1:5190/editor.html",
  });
  const restoreDom = installDom(dom);
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(EditorApp, { api, objectUrlApi }));
  });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  return {
    dom,
    container,
    root,
    cleanup: () => {
      act(() => { root.unmount(); });
      restoreDom();
      dom.window.close();
    },
  };
}

async function changeValue(element: HTMLInputElement | HTMLSelectElement, value: string): Promise<void> {
  const view = element.ownerDocument.defaultView!;
  await act(async () => {
    const prototype = element instanceof view.HTMLSelectElement
      ? view.HTMLSelectElement.prototype
      : view.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
    element.dispatchEvent(new view.Event("input", { bubbles: true }));
    element.dispatchEvent(new view.Event("change", { bubbles: true }));
    element.dispatchEvent(new view.Event("blur", { bubbles: true }));
  });
}

async function chooseFile(dom: JSDOM, input: HTMLInputElement, file: File): Promise<void> {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => {
    input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

function objectUrlApi(log: string[]): ObjectUrlApi {
  let counter = 0;
  return {
    createObjectURL: () => {
      const url = `blob:test-${++counter}`;
      log.push(`create:${url}`);
      return url;
    },
    revokeObjectURL: (url) => log.push(`revoke:${url}`),
  };
}

async function clickIn(container: HTMLElement, layoutId: string, testId: string): Promise<void> {
  const button = container.querySelector<HTMLButtonElement>(`[data-layout-id='${layoutId}'] button[data-testid='${testId}']`);
  assert.ok(button, `${layoutId} has no ${testId}`);
  await act(async () => { button.click(); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

function layoutOrder(container: HTMLElement, sectionYear = 2023): string[] {
  const section = container.querySelector<HTMLElement>(`[aria-labelledby='year-${sectionYear}']`) ?? container;
  return [...section.querySelectorAll<HTMLElement>("[data-layout-id]")]
    .map((element) => element.dataset.layoutId!);
}

function dragEvent(dom: JSDOM, type: "dragstart" | "drop", dataTransfer: Record<string, unknown>): Event {
  const event = new dom.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
  return event;
}

test("initial load groups the current state and uses the resolved preview URL", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    assert.match(mounted.container.textContent ?? "", /NENE 作品集编辑器/);
    assert.match(mounted.container.textContent ?? "", /2023/);
    const preview = mounted.container.querySelector<HTMLAnchorElement>("a[data-testid='preview-link']")!;
    assert.equal(preview.href, "http://127.0.0.1:6001/");
    assert.equal(preview.target, "_blank");
    assert.equal(preview.rel, "noopener noreferrer");
  } finally {
    mounted.cleanup();
  }
});

test("analyzeArtwork sends the original File with the required headers", async () => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const file = new dom.window.File([PNG_BYTES], "original.png", { type: "image/png" });
  const originalFetch = globalThis.fetch;
  let request: { url: string; init: RequestInit } | undefined;
  globalThis.fetch = (async (url, init) => {
    request = { url: String(url), init: init ?? {} };
    return {
      ok: true,
      json: async () => ({ token: "token", originalName: "original.png", format: "png", width: 1, height: 1, byteLength: file.size, sha256: "sha" }),
    } as Response;
  }) as typeof fetch;
  try {
    await analyzeArtwork(file);
    assert.equal(request?.url, "/api/editor/analyze");
    assert.equal(request?.init.method, "POST");
    assert.equal(request?.init.body, file);
    assert.equal(new Headers(request?.init.headers).get("content-type"), "application/octet-stream");
    assert.equal(new Headers(request?.init.headers).get("x-artbook-original-name"), "original.png");
    assert.equal(new Headers(request?.init.headers).get("x-artbook-declared-media-type"), "image/png");
  } finally {
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});

test("file analysis displays server metadata and only uses an object URL for preview", async () => {
  const setup = createApi();
  const urls: string[] = [];
  const mounted = await mountApp(setup.api, objectUrlApi(urls));
  try {
    const file = new mounted.dom.window.File([PNG_BYTES], "portrait.png", { type: "image/png" });
    await chooseFile(mounted.dom, mounted.container.querySelector<HTMLInputElement>("input[type='file']")!, file);
    assert.equal(setup.calls.analyze[0], file);
    assert.match(mounted.container.textContent ?? "", /1200 × 1600/);
    assert.match(mounted.container.textContent ?? "", /sha256-authoritative/);
    assert.equal(mounted.container.querySelector("canvas"), null);
    assert.equal(mounted.container.querySelector<HTMLImageElement>("img[data-testid='upload-preview']")?.src, "blob:test-1");
    assert.equal(mounted.container.querySelector("[data-testid='authoritative-metadata']")?.getAttribute("aria-readonly"), "true");
  } finally {
    mounted.cleanup();
  }
});

test("destination suggestions preserve JPG and WebP source extensions", async () => {
  for (const fileName of ["source.jpg", "source.webp"]) {
    const setup = createApi();
    const mounted = await mountApp(setup.api, objectUrlApi([]));
    try {
      await chooseFile(
        mounted.dom,
        mounted.container.querySelector<HTMLInputElement>("input[type='file']")!,
        new mounted.dom.window.File([PNG_BYTES], fileName, { type: fileName.endsWith("jpg") ? "image/jpeg" : "image/webp" }),
      );
      assert.equal(
        mounted.container.querySelector<HTMLInputElement>("input[name='destinationRelativePath']")?.value,
        `2023/${fileName}`,
      );
    } finally {
      mounted.cleanup();
    }
  }
});

test("artwork layout controls show pairing only for single-page layouts", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const layout = mounted.container.querySelector<HTMLSelectElement>("select[name='layout']")!;
    const insertion = mounted.container.querySelector<HTMLSelectElement>("select[name='insertionKind']")!;
    assert.ok(insertion.querySelector("option[value='left-of']"));
    assert.ok(insertion.querySelector("option[value='right-of']"));
    await changeValue(layout, "spread-full");
    assert.equal(insertion.querySelector("option[value='left-of']"), null);
    assert.equal(insertion.querySelector("option[value='right-of']"), null);
  } finally {
    mounted.cleanup();
  }
});

test("artwork save sends only authoring fields and clears the staged form after refresh", async () => {
  const setup = createApi();
  const urls: string[] = [];
  const mounted = await mountApp(setup.api, objectUrlApi(urls));
  try {
    const fileInput = mounted.container.querySelector<HTMLInputElement>("input[type='file']")!;
    await chooseFile(mounted.dom, fileInput, new mounted.dom.window.File([PNG_BYTES], "source.png", { type: "image/png" }));
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='title']")!, "A new work");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='artworkId']")!, "new-work");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='destinationRelativePath']")!, "2023/new-work.png");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='dateYear']")!, "2024");
    await act(async () => {
      mounted.container.querySelector<HTMLButtonElement>("button[data-testid='save-artwork']")!.click();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const payload = setup.calls.saveArtwork[0];
    assert.equal(payload.token, "stage-token");
    assert.equal(payload.title, "A new work");
    assert.equal(payload.id, "new-work");
    assert.equal(payload.destinationRelativePath, "2023/new-work.png");
    assert.equal(payload.width, undefined);
    assert.equal(payload.height, undefined);
    assert.equal(payload.sha256, undefined);
    assert.equal(payload.stagedPath, undefined);
    assert.equal(payload.pageSrc, undefined);
    assert.equal(payload.analysis, undefined);
    assert.equal(mounted.container.querySelector<HTMLInputElement>("input[name='title']")?.value, "");
    assert.ok(urls.includes("revoke:blob:test-1"));
  } finally {
    mounted.cleanup();
  }
});

test("editing a simple artwork exposes no id editor and suggests a same-extension path for a section move", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await clickIn(mounted.container, "existing-layout", "card-edit");
    assert.equal(mounted.container.querySelector<HTMLInputElement>("input[name='editArtworkId']"), null);
    assert.equal(mounted.container.querySelector<HTMLInputElement>("input[name='editTitle']")?.value, "Existing");
    assert.equal(mounted.container.querySelector<HTMLInputElement>("input[name='editDestinationRelativePath']")?.value, "2023/existing.png");

    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editSectionYear']")!, "2025");
    assert.equal(
      mounted.container.querySelector<HTMLElement>("[data-testid='edit-proposed-path']")?.textContent,
      "2025/existing.png",
    );
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editTitle']")!, "Edited Existing");
    await act(async () => {
      mounted.container.querySelector<HTMLButtonElement>("button[data-testid='edit-artwork']")!.click();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    assert.deepEqual(setup.calls.editArtwork[0], {
      artworkId: "existing",
      title: "Edited Existing",
      date: { year: 2023, month: 6, day: 24 },
      sectionYear: 2025,
      destinationRelativePath: "2025/existing.png",
      layout: "full",
    });
  } finally {
    mounted.cleanup();
  }
});

test("the edit form opens inside its own card, one at a time, and folds away again", async () => {
  const state = fixtureState();
  state.years[0].layouts[0].layout = "spread-full";
  const setup = createApi(state);
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  const forms = () => [...mounted.container.querySelectorAll<HTMLElement>("[data-testid='card-edit-form']")]
    .map((form) => form.closest<HTMLElement>("[data-layout-id]")!.dataset.layoutId);
  try {
    assert.deepEqual(forms(), []);
    await clickIn(mounted.container, "existing-layout", "card-edit");
    assert.deepEqual(forms(), ["existing-layout"]);
    assert.equal(
      mounted.container.querySelector<HTMLSelectElement>("select[name='editLayout']")?.value,
      "spread-full",
    );
    assert.equal(
      mounted.container.querySelector<HTMLElement>("[data-layout-id='existing-layout']")!.getAttribute("draggable"),
      "false",
    );

    await clickIn(mounted.container, "right-layout", "card-edit");
    assert.deepEqual(forms(), ["right-layout"]);
    await clickIn(mounted.container, "right-layout", "card-edit");
    assert.deepEqual(forms(), []);
    assert.equal(setup.calls.editArtwork.length, 0);
  } finally {
    mounted.cleanup();
  }
});

test("saving closes the card and reopening it keeps the saved layout for a metadata-only save", async () => {
  const state = fixtureState();
  state.years[0].layouts[0].layout = "spread-full";
  const setup = createApi(state);
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await clickIn(mounted.container, "existing-layout", "card-edit");
    await changeValue(mounted.container.querySelector<HTMLSelectElement>("select[name='editLayout']")!, "spread-margin");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editTitle']")!, "First edit");
    await clickIn(mounted.container, "existing-layout", "edit-artwork");
    assert.equal(mounted.container.querySelector("[data-testid='card-edit-form']"), null);
    assert.match(mounted.container.querySelector("[data-testid='status']")?.textContent ?? "", /修改已保存/);

    await clickIn(mounted.container, "existing-layout", "card-edit");
    assert.equal(mounted.container.querySelector<HTMLSelectElement>("select[name='editLayout']")?.value, "spread-margin");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editTitle']")!, "Metadata only");
    await clickIn(mounted.container, "existing-layout", "edit-artwork");

    assert.deepEqual(setup.calls.editArtwork.map((call) => call.layout), ["spread-margin", "spread-margin"]);
  } finally {
    mounted.cleanup();
  }
});

test("a failed save keeps the card open with what was typed", async () => {
  const setup = createApi();
  setup.api.editArtwork = async () => { throw new Error("disk full"); };
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await clickIn(mounted.container, "existing-layout", "card-edit");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editTitle']")!, "Keep me");
    await clickIn(mounted.container, "existing-layout", "edit-artwork");
    assert.match(mounted.container.querySelector("[role='alert']")?.textContent ?? "", /disk full/);
    assert.equal(mounted.container.querySelector<HTMLInputElement>("input[name='editTitle']")?.value, "Keep me");
  } finally {
    mounted.cleanup();
  }
});

test("complex artwork offers neither editing nor deleting", async () => {
  const state = fixtureState();
  state.artworks.push({
    id: "complex-only",
    title: "Complex only",
    pageSrc: "/artworks/2023/complex-only.png",
    width: 900,
    height: 900,
    date: { year: 2023 },
    hidden: false,
  });
  state.years[0].layouts.push({
    id: "complex-only-layout",
    layout: "collage",
    items: [{
      artworkId: "complex-only",
      placement: { x: 0.1, y: 0.1, width: 0.4, height: 0.4, fit: "contain", rotationDeg: 0 },
    }],
  });
  const setup = createApi(state);
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const card = mounted.container.querySelector<HTMLElement>("[data-layout-id='complex-only-layout']")!;
    assert.match(card.textContent ?? "", /只读/);
    assert.equal(card.querySelector("[data-testid='card-edit']"), null);
    assert.equal(card.querySelector("[data-testid='card-delete']"), null);
  } finally {
    mounted.cleanup();
  }
});

test("delete asks inside the card first and cancel leaves the artwork unchanged", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await clickIn(mounted.container, "existing-layout", "card-edit");
    await clickIn(mounted.container, "existing-layout", "card-delete");
    assert.equal(mounted.container.querySelector("[data-testid='card-edit-form']"), null);
    const confirmation = mounted.container.querySelector<HTMLElement>(
      "[data-layout-id='existing-layout'] [data-testid='delete-confirmation']",
    );
    assert.match(confirmation?.textContent ?? "", /Existing.*2023\/existing\.png/s);
    assert.equal(setup.calls.deleteArtwork.length, 0);

    await clickIn(mounted.container, "existing-layout", "cancel-delete-artwork");
    assert.equal(mounted.container.querySelector("[data-testid='delete-confirmation']"), null);
    assert.equal(setup.calls.deleteArtwork.length, 0);
    assert.ok(mounted.container.querySelector("[data-layout-id='existing-layout']"));
  } finally {
    mounted.cleanup();
  }
});

test("confirming delete removes only the artwork on that card", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const before = layoutOrder(mounted.container);
    await clickIn(mounted.container, "right-layout", "card-delete");
    await clickIn(mounted.container, "right-layout", "confirm-delete-artwork");
    assert.deepEqual(setup.calls.deleteArtwork, [{ artworkId: "second" }]);
    assert.deepEqual(layoutOrder(mounted.container), before.filter((id) => id !== "right-layout"));
    assert.equal(mounted.container.querySelector("[data-testid='delete-confirmation']"), null);
  } finally {
    mounted.cleanup();
  }
});

test("a manually edited destination is not silently replaced by section-year suggestion", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await clickIn(mounted.container, "existing-layout", "card-edit");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editDestinationRelativePath']")!, "custom/existing.png");
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='editSectionYear']")!, "2025");
    assert.equal(
      mounted.container.querySelector<HTMLInputElement>("input[name='editDestinationRelativePath']")?.value,
      "custom/existing.png",
    );
  } finally {
    mounted.cleanup();
  }
});

test("blank page save is standalone and does not require an upload", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='blankLayoutId']")!, "new-blank");
    await act(async () => {
      mounted.container.querySelector<HTMLButtonElement>("button[data-testid='save-blank']")!.click();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.deepEqual(setup.calls.saveBlank[0], {
      layout: "blank",
      layoutId: "new-blank",
      sectionYear: 2023,
      intent: { kind: "section-end", sectionYear: 2023 },
    });
    assert.equal(setup.calls.saveArtwork.length, 0);
  } finally {
    mounted.cleanup();
  }
});

test("blank targets follow the blank form section year", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await changeValue(mounted.container.querySelector<HTMLInputElement>("input[name='blankSectionYear']")!, "2022");
    await changeValue(mounted.container.querySelector<HTMLSelectElement>("select[name='blankInsertionKind']")!, "before");
    const target = mounted.container.querySelector<HTMLSelectElement>("select[name='blankInsertionTarget']")!;
    assert.deepEqual([...target.options].map((option) => option.value), ["2022-layout"]);
    await act(async () => {
      mounted.container.querySelector<HTMLButtonElement>("button[data-testid='save-blank']")!.click();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.deepEqual(setup.calls.saveBlank[0], {
      layout: "blank",
      layoutId: "blank-page",
      sectionYear: 2022,
      intent: { kind: "before", layoutId: "2022-layout", sectionYear: 2022 },
    });
  } finally {
    mounted.cleanup();
  }
});

test("complex layouts are opaque read-only cards but remain draggable as whole units", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const card = mounted.container.querySelector<HTMLElement>("[data-layout-id='complex-layout']")!;
    assert.equal(card.dataset.opaque, "true");
    assert.equal(card.draggable, true);
    assert.match(card.textContent ?? "", /只读/);
    assert.equal(card.querySelector("button"), null);
    assert.match(card.textContent ?? "", /Existing/);
  } finally {
    mounted.cleanup();
  }
});

test("same-section drag and drop calls reorder and updates only after server success", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const source = mounted.container.querySelector<HTMLElement>("[data-layout-id='existing-layout']")!;
    const target = mounted.container.querySelector<HTMLElement>("[data-layout-id='right-layout']")!;
    const dataTransfer = { data: "", setData(_type: string, value: string) { this.data = value; }, getData() { return this.data; } };
    await act(async () => source.dispatchEvent(dragEvent(mounted.dom, "dragstart", dataTransfer)));
    await act(async () => target.dispatchEvent(dragEvent(mounted.dom, "drop", dataTransfer)));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.deepEqual(setup.calls.reorder[0], { sectionYear: 2023, layoutId: "existing-layout", targetIndex: 3 });
    assert.deepEqual(layoutOrder(mounted.container), ["complex-layout", "blank-layout", "right-layout", "existing-layout"]);
  } finally {
    mounted.cleanup();
  }
});

test("failed reorder refetches server state and does not keep an optimistic order", async () => {
  const setup = createApi();
  setup.setReorderError(new Error("reorder rejected"));
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const source = mounted.container.querySelector<HTMLElement>("[data-layout-id='existing-layout']")!;
    const target = mounted.container.querySelector<HTMLElement>("[data-layout-id='right-layout']")!;
    const dataTransfer = { data: "", setData(_type: string, value: string) { this.data = value; }, getData() { return this.data; } };
    await act(async () => source.dispatchEvent(dragEvent(mounted.dom, "dragstart", dataTransfer)));
    await act(async () => target.dispatchEvent(dragEvent(mounted.dom, "drop", dataTransfer)));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.deepEqual(layoutOrder(mounted.container), ["existing-layout", "complex-layout", "blank-layout", "right-layout"]);
    assert.ok(setup.calls.fetchState >= 2);
    assert.match(mounted.container.textContent ?? "", /reorder rejected/);
  } finally {
    mounted.cleanup();
  }
});

test("busy reorder blocks a second reorder and file analysis", async () => {
  const setup = createApi();
  setup.setReorderPending(true);
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const source = mounted.container.querySelector<HTMLElement>("[data-layout-id='existing-layout']")!;
    const target = mounted.container.querySelector<HTMLElement>("[data-layout-id='right-layout']")!;
    const dataTransfer = { data: "", setData(_type: string, value: string) { this.data = value; }, getData() { return this.data; } };
    await act(async () => {
      source.dispatchEvent(dragEvent(mounted.dom, "dragstart", dataTransfer));
      target.dispatchEvent(dragEvent(mounted.dom, "drop", dataTransfer));
      await Promise.resolve();
    });
    assert.equal(mounted.container.querySelector<HTMLInputElement>("input[type='file']")?.disabled, true);
    assert.equal(source.draggable, false);
    await act(async () => source.dispatchEvent(dragEvent(mounted.dom, "dragstart", dataTransfer)));
    await act(async () => target.dispatchEvent(dragEvent(mounted.dom, "drop", dataTransfer)));
    await chooseFile(
      mounted.dom,
      mounted.container.querySelector<HTMLInputElement>("input[type='file']")!,
      new mounted.dom.window.File([PNG_BYTES], "second.png", { type: "image/png" }),
    );
    assert.equal(setup.calls.reorder.length, 1);
    assert.equal(setup.calls.analyze.length, 0);
    setup.resolveReorder();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  } finally {
    mounted.cleanup();
  }
});

test("save errors remain visible and preserve the staged form", async () => {
  const setup = createApi();
  setup.setSaveArtworkError(new Error("destination already exists"));
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    await chooseFile(mounted.dom, mounted.container.querySelector<HTMLInputElement>("input[type='file']")!, new mounted.dom.window.File([PNG_BYTES], "source.png", { type: "image/png" }));
    await act(async () => {
      mounted.container.querySelector<HTMLButtonElement>("button[data-testid='save-artwork']")!.click();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.match(mounted.container.textContent ?? "", /destination already exists/);
    assert.match(mounted.container.textContent ?? "", /source.png/);
    assert.match(mounted.container.textContent ?? "", /sha256-authoritative/);
  } finally {
    mounted.cleanup();
  }
});

test("object URLs are revoked when replacing a file, after save, and on unmount", async () => {
  const setup = createApi();
  const urls: string[] = [];
  const mounted = await mountApp(setup.api, objectUrlApi(urls));
  const fileInput = mounted.container.querySelector<HTMLInputElement>("input[type='file']")!;
  await chooseFile(mounted.dom, fileInput, new mounted.dom.window.File([PNG_BYTES], "first.png", { type: "image/png" }));
  await chooseFile(mounted.dom, fileInput, new mounted.dom.window.File([PNG_BYTES], "second.png", { type: "image/png" }));
  assert.ok(urls.includes("revoke:blob:test-1"));
  await act(async () => {
    mounted.container.querySelector<HTMLButtonElement>("button[data-testid='save-artwork']")!.click();
  });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  assert.ok(urls.includes("revoke:blob:test-2"));
  mounted.cleanup();
});

test("new artwork id and path follow the title and date until edited by hand", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const field = (name: string) => mounted.container.querySelector<HTMLInputElement>(`input[name='${name}']`)!;
    await chooseFile(mounted.dom, mounted.container.querySelector<HTMLInputElement>("input[type='file']")!, new mounted.dom.window.File([PNG_BYTES], "IMG 0042.png", { type: "image/png" }));
    assert.equal(field("artworkId").value, "img-0042");
    assert.equal(field("destinationRelativePath").value, "2023/img-0042.png");

    await changeValue(field("title"), "Blue Hour");
    await changeValue(field("dateMonth"), "8");
    await changeValue(field("dateDay"), "3");
    assert.equal(field("artworkId").value, "2023-08-03-blue-hour");
    assert.equal(field("destinationRelativePath").value, "2023/2023-08-03-blue-hour.png");

    await changeValue(field("title"), "蓝色时刻");
    assert.equal(field("artworkId").value, "2023-08-03-img-0042");

    await changeValue(field("artworkId"), "my-id");
    await changeValue(field("title"), "Other");
    assert.equal(field("artworkId").value, "my-id");
    assert.equal(field("destinationRelativePath").value, "2023/my-id.png");
  } finally {
    mounted.cleanup();
  }
});

test("layout cards set the insert position and open an artwork for editing", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const card = mounted.container.querySelector<HTMLElement>("[data-layout-id='blank-layout']")!;
    await act(async () => {
      card.querySelector<HTMLButtonElement>("button[data-testid='card-insert-after']")!.click();
    });
    assert.equal(mounted.container.querySelector<HTMLSelectElement>("select[name='insertionKind']")?.value, "after");
    assert.equal(mounted.container.querySelector<HTMLSelectElement>("select[name='insertionTarget']")?.value, "blank-layout");
    assert.match(card.className, /is-insert-target/);

    await clickIn(mounted.container, "right-layout", "card-edit");
    assert.ok(mounted.container.querySelector("[data-layout-id='right-layout'] [data-testid='card-edit-form']"));
  } finally {
    mounted.cleanup();
  }
});

test("thumbnails load the display JPEG and fall back to the original if it is missing", async () => {
  const setup = createApi();
  const mounted = await mountApp(setup.api, objectUrlApi([]));
  try {
    const card = mounted.container.querySelector<HTMLElement>("[data-layout-id='existing-layout']")!;
    const thumbnail = card.querySelector<HTMLImageElement>("img.editor-thumbnail")!;
    assert.equal(thumbnail.getAttribute("src"), "/artworks-display/2023/existing.jpg");
    await act(async () => {
      thumbnail.dispatchEvent(new mounted.dom.window.Event("error"));
    });
    assert.equal(
      card.querySelector<HTMLImageElement>("img.editor-thumbnail")!.getAttribute("src"),
      "/artworks/2023/existing.png",
    );
    await clickIn(mounted.container, "existing-layout", "card-edit");
    const preview = mounted.container.querySelector<HTMLImageElement>("img.editor-edit-preview");
    assert.match(preview?.getAttribute("src") ?? "", /^\/artworks-display\//);
  } finally {
    mounted.cleanup();
  }
});
