import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import { compileCanonicalBook } from "./bookCompiler";
import { buildCanonicalPageDescriptors } from "./bookPageRenderer";

function renderDescriptorSurface(descriptor: ReturnType<typeof buildCanonicalPageDescriptors>[number]) {
  const dom = new JSDOM("<!doctype html><body></body>");
  const surface = dom.window.document.createElement("div") as unknown as HTMLElement;
  descriptor.renderSurface?.(surface);
  return { dom, surface };
}

test("canonical renderer preserves compiler page order and physical identity", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const descriptors = buildCanonicalPageDescriptors(book, BOOK_ASSEMBLY_FIXTURE);

  assert.deepEqual(descriptors.map((page) => page.id), book.pages.map((page) => page.id));
  assert.deepEqual(descriptors.map((page) => page.density), book.pages.map((page) => page.density));
  assert.deepEqual(descriptors.map((page) => page.surface), book.pages.map((page) => page.surface));
  assert.deepEqual(
    descriptors.map((page) => page.canonicalKind),
    book.pages.map((page) => page.kind),
  );
  assert.deepEqual(
    descriptors.map((page) => page.canonicalPageNumber),
    book.pages.map((page) => page.canonicalPageNumber),
  );
});

test("Index and year divider renderer content comes only from compiled canonical data", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const descriptors = buildCanonicalPageDescriptors(book, BOOK_ASSEMBLY_FIXTURE);

  const indexDescriptor = descriptors.find((page) => page.id === "index");
  assert.ok(indexDescriptor);
  const indexRendered = renderDescriptorSurface(indexDescriptor);
  assert.equal(indexRendered.surface.querySelector(".page-index-title")?.textContent, "Index");
  const rows = [...indexRendered.surface.querySelectorAll<HTMLElement>(".page-index-row")].map((row) => ({
    year: row.querySelector(".page-index-year")?.textContent,
    page: row.querySelector(".page-index-number")?.textContent,
  }));
  assert.deepEqual(
    rows,
    book.indexEntries.map((entry) => ({
      year: String(entry.year),
      page: entry.canonicalPageNumber < 10
        ? `0${entry.canonicalPageNumber}`
        : String(entry.canonicalPageNumber),
    })),
  );
  indexRendered.dom.window.close();

  const yearDescriptor = descriptors.find((page) => page.id === "year:2020");
  assert.ok(yearDescriptor);
  const yearRendered = renderDescriptorSurface(yearDescriptor);
  assert.equal(yearRendered.surface.querySelector(".page-year-number")?.textContent, "2020");
  yearRendered.dom.window.close();
});

test("personalized structural pages render the chosen cover, current title year, and final note", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const descriptors = buildCanonicalPageDescriptors(book, BOOK_ASSEMBLY_FIXTURE);

  const coverDescriptor = descriptors.find((page) => page.id === "front-cover-outer");
  assert.ok(coverDescriptor);
  const coverRendered = renderDescriptorSurface(coverDescriptor);
  assert.equal(coverRendered.surface.querySelector(".page-cover-title")?.textContent, "NENE ARTBOOK");
  assert.equal(coverRendered.surface.querySelector(".page-cover-years"), null);
  const sticker = coverRendered.surface.querySelector<HTMLImageElement>("img.page-cover-sticker");
  assert.ok(sticker);
  assert.equal(sticker.getAttribute("src"), "/nene-cover-sticker.png");
  coverRendered.dom.window.close();

  const titleDescriptor = descriptors.find((page) => page.id === "title-recto");
  assert.ok(titleDescriptor);
  const titleRendered = renderDescriptorSurface(titleDescriptor);
  assert.equal(titleRendered.surface.querySelector(".page-title-mark")?.textContent, "NENE");
  assert.equal(titleRendered.surface.querySelector(".page-title-year")?.textContent, "2026");
  titleRendered.dom.window.close();

  const finalDescriptor = descriptors.find((page) => page.id === "final-soft-recto");
  assert.ok(finalDescriptor);
  const finalRendered = renderDescriptorSurface(finalDescriptor);
  assert.equal(finalRendered.surface.querySelector(".page-final-note")?.textContent, "still drawing.");
  finalRendered.dom.window.close();
});

test("layout descriptors preserve segment identity and artwork remains image-local/unfiltered", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const descriptors = buildCanonicalPageDescriptors(book, BOOK_ASSEMBLY_FIXTURE);

  const leftSpread = descriptors.find((page) => page.id === "layout:2023:2023-08-13-i-am-me-spread:left");
  const rightSpread = descriptors.find((page) => page.id === "layout:2023:2023-08-13-i-am-me-spread:right");
  assert.equal(leftSpread?.layoutSegment, "spread-left");
  assert.equal(rightSpread?.layoutSegment, "spread-right");

  assert.ok(leftSpread);
  const rendered = renderDescriptorSurface(leftSpread);
  const image = rendered.surface.querySelector<HTMLImageElement>("img.artwork-image");
  assert.ok(image);
  assert.equal(image.style.objectFit, "cover");
  assert.equal(image.style.filter, "");
  assert.equal([...image.classList].some((name) => name.includes("paper")), false);
  assert.equal(image.closest(".artwork-placement")?.getAttribute("data-coordinate-space"), "spread");
  rendered.dom.window.close();
});

test("layout artwork prefers a display derivative and falls back to its original source", () => {
  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const descriptors = buildCanonicalPageDescriptors(book, BOOK_ASSEMBLY_FIXTURE);
  const descriptor = descriptors.find((page) => page.id === "layout:2023:2023-08-13-i-am-me-spread:left");
  assert.ok(descriptor);

  const rendered = renderDescriptorSurface(descriptor);
  const image = rendered.surface.querySelector<HTMLImageElement>("img.artwork-image");
  assert.ok(image);
  assert.equal(image.getAttribute("src"), "/artworks-display/2023/2023-08-13-i-am-me.png");
  assert.equal(image.dataset.originalSrc, "/artworks/2023/2023-08-13-i-am-me.png");

  image.dispatchEvent(new rendered.dom.window.Event("error"));
  assert.equal(image.getAttribute("src"), "/artworks/2023/2023-08-13-i-am-me.png");
  rendered.dom.window.close();
});