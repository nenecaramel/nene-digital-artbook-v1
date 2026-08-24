import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { BOOK_ASSEMBLY_FIXTURE } from "./bookAssemblyFixture";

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
      pageSrc: "/artworks/2023/2023-08-13-i-am-me.webp",
      width: 2048,
      height: 1365,
      date: { year: 2023, month: 8, day: 13 },
      hidden: false,
    },
  );

  const year = BOOK_ASSEMBLY_FIXTURE.years.find((section) => section.year === 2023);
  assert.ok(year);
  assert.deepEqual(year.layouts, [
    {
      id: "2023-08-13-i-am-me-spread",
      layout: "spread-full",
      items: [{ artworkId: "2023-08-13-i-am-me" }],
    },
  ]);

  assert.equal(
    existsSync(new URL("../../public/artworks/2023/2023-08-13-i-am-me.webp", import.meta.url)),
    true,
  );
});
