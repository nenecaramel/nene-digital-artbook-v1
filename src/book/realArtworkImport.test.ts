import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";
import { compileCanonicalBook } from "./bookCompiler";

test("2023-08-13 I AM ME is imported as the original full-spread artwork", () => {
  const artwork = BOOK_ASSEMBLY_FIXTURE.artworks.find((item) => item.id === "2023-08-13-i-am-me");
  assert.ok(artwork);

  assert.deepEqual(
    {
      id: artwork.id,
      title: (artwork as typeof artwork & { title?: string }).title,
      pageSrc: artwork.pageSrc,
      width: artwork.width,
      height: artwork.height,
      date: artwork.date,
      hidden: artwork.hidden,
    },
    {
      id: "2023-08-13-i-am-me",
      title: "I AM ME !",
      pageSrc: "/artworks/2023/2023-08-13-i-am-me.png",
      width: 5712,
      height: 3808,
      date: { year: 2023, month: 8, day: 13 },
      hidden: false,
    },
  );

  const year = BOOK_ASSEMBLY_FIXTURE.years.find((section) => section.year === 2023);
  assert.ok(year);
  assert.deepEqual(year.layouts[0], {
    id: "2023-08-13-i-am-me-spread",
    layout: "spread-full",
    items: [{ artworkId: "2023-08-13-i-am-me" }],
  });

  const assetUrl = new URL("../../public/artworks/2023/2023-08-13-i-am-me.png", import.meta.url);
  assert.equal(existsSync(assetUrl), true);
  assert.deepEqual([...readFileSync(assetUrl).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(
    existsSync(new URL("../../public/artworks/2023/2023-08-13-i-am-me.webp", import.meta.url)),
    false,
  );
});

test("2023-08-12 new Tomie is the original full-page artwork after I AM ME", () => {
  const artwork = BOOK_ASSEMBLY_FIXTURE.artworks.find((item) => item.id === "2023-08-12-new-tomie");
  assert.ok(artwork);

  assert.deepEqual(
    {
      id: artwork.id,
      title: (artwork as typeof artwork & { title?: string }).title,
      pageSrc: artwork.pageSrc,
      width: artwork.width,
      height: artwork.height,
      date: artwork.date,
      hidden: artwork.hidden,
    },
    {
      id: "2023-08-12-new-tomie",
      title: "新的富江诞生了",
      pageSrc: "/artworks/2023/2023-08-12-new-tomie.jpg",
      width: 3671,
      height: 4895,
      date: { year: 2023, month: 8, day: 12 },
      hidden: false,
    },
  );

  assert.equal("detailSrc" in artwork, false);

  const year = BOOK_ASSEMBLY_FIXTURE.years.find((section) => section.year === 2023);
  assert.ok(year);
  assert.deepEqual(year.layouts.slice(1, 4), [
    {
      id: "2024-05-21-me-full",
      layout: "full",
      items: [{ artworkId: "2024-05-21-me" }],
    },
    {
      id: "2023-08-12-new-tomie-full",
      layout: "full",
      items: [{ artworkId: "2023-08-12-new-tomie" }],
    },
    {
      id: "2023-06-24-daughter-spread",
      layout: "spread-full",
      items: [{ artworkId: "2023-06-24-daughter" }],
    },
  ]);

  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const spreadRightIndex = book.pages.findIndex(
    (page) => page.id === "layout:2023:2023-08-13-i-am-me-spread:right",
  );
  assert.ok(spreadRightIndex >= 0);

  const mePage = book.pages[spreadRightIndex + 1];
  const fullPage = book.pages[spreadRightIndex + 2];
  assert.equal(mePage?.side, "left");
  assert.deepEqual(mePage?.ref, {
    type: "layout",
    year: 2023,
    layoutId: "2024-05-21-me-full",
    segment: "single",
  });
  assert.equal(fullPage?.side, "right");
  assert.deepEqual(fullPage?.ref, {
    type: "layout",
    year: 2023,
    layoutId: "2023-08-12-new-tomie-full",
    segment: "single",
  });

  const assetUrl = new URL("../../public/artworks/2023/2023-08-12-new-tomie.jpg", import.meta.url);
  assert.equal(existsSync(assetUrl), true);
  assert.deepEqual([...readFileSync(assetUrl).subarray(0, 8)], [255, 216, 255, 225, 0, 236, 69, 120]);
});

test("2023-06-24 如出一辙的女儿 is the full-spread artwork after Tomie", () => {
  const artwork = BOOK_ASSEMBLY_FIXTURE.artworks.find((item) => item.id === "2023-06-24-daughter");
  assert.ok(artwork);

  assert.deepEqual(
    {
      id: artwork.id,
      title: (artwork as typeof artwork & { title?: string }).title,
      pageSrc: artwork.pageSrc,
      width: artwork.width,
      height: artwork.height,
      date: artwork.date,
      hidden: artwork.hidden,
    },
    {
      id: "2023-06-24-daughter",
      title: "如出一辙的女儿",
      pageSrc: "/artworks/2023/2023-06-24-daughter.png",
      width: 5666,
      height: 3807,
      date: { year: 2023, month: 6, day: 24 },
      hidden: false,
    },
  );

  const year = BOOK_ASSEMBLY_FIXTURE.years.find((section) => section.year === 2023);
  assert.ok(year);
  assert.deepEqual(year.layouts.find((layout) => layout.id === "2023-06-24-daughter-spread"), {
    id: "2023-06-24-daughter-spread",
    layout: "spread-full",
    items: [{ artworkId: "2023-06-24-daughter" }],
  });

  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  const tomieRightIndex = book.pages.findIndex(
    (page) =>
      page.side === "right" &&
      page.ref.type === "layout" &&
      page.ref.layoutId === "2023-08-12-new-tomie-full",
  );
  assert.ok(tomieRightIndex >= 0);

  const daughterPages = book.pages.slice(tomieRightIndex + 1, tomieRightIndex + 3);
  assert.deepEqual(daughterPages.map((page) => page.side), ["left", "right"]);
  assert.deepEqual(
    daughterPages.map((page) => page.ref),
    [
      {
        type: "layout",
        year: 2023,
        layoutId: "2023-06-24-daughter-spread",
        segment: "spread-left",
      },
      {
        type: "layout",
        year: 2023,
        layoutId: "2023-06-24-daughter-spread",
        segment: "spread-right",
      },
    ],
  );
  assert.notEqual(
    book.artworkToAnchorId["2023-06-24-daughter"],
    book.artworkToAnchorId["2023-08-12-new-tomie"],
  );

  const assetUrl = new URL("../../public/artworks/2023/2023-06-24-daughter.png", import.meta.url);
  assert.equal(existsSync(assetUrl), true);
  assert.deepEqual([...readFileSync(assetUrl).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
});

test("2024-05-21 ME keeps its truthful date while staying in the 2023 visual section", () => {
  const artwork = BOOK_ASSEMBLY_FIXTURE.artworks.find((item) => item.id === "2024-05-21-me");
  assert.ok(artwork);

  assert.deepEqual(
    {
      id: artwork.id,
      title: (artwork as typeof artwork & { title?: string }).title,
      pageSrc: artwork.pageSrc,
      width: artwork.width,
      height: artwork.height,
      date: artwork.date,
      sectionYear: artwork.sectionYear,
      hidden: artwork.hidden,
    },
    {
      id: "2024-05-21-me",
      title: "ME",
      pageSrc: "/artworks/2023/2024-05-21-me.png",
      width: 4057,
      height: 5409,
      date: { year: 2024, month: 5, day: 21 },
      sectionYear: 2023,
      hidden: false,
    },
  );

  assert.equal(BOOK_ASSEMBLY_FIXTURE.years.some((section) => section.year === 2024), true);

  const book = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
  assert.equal(
    book.artworkToAnchorId["2024-05-21-me"],
    book.artworkToAnchorId["2023-08-12-new-tomie"],
  );

  const assetUrl = new URL("../../public/artworks/2023/2024-05-21-me.png", import.meta.url);
  assert.equal(existsSync(assetUrl), true);
  assert.deepEqual([...readFileSync(assetUrl).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
});
