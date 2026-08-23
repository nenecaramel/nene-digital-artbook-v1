import test from "node:test";
import assert from "node:assert/strict";
import { compileCanonicalBook } from "./bookCompiler";
import type { Artwork, YearSection } from "./bookModel";

function artwork(id: string, year: number): Artwork {
  return {
    id,
    pageSrc: `/art/${id}-page.webp`,
    detailSrc: `/art/${id}-detail.webp`,
    width: 1200,
    height: 1600,
    date: { year },
    hidden: false,
  };
}

test("non-hidden artworks cannot remain dangling outside YearSection layouts", () => {
  const placed = artwork("placed", 2020);
  const dangling = artwork("dangling", 2020);
  const years: YearSection[] = [
    {
      year: 2020,
      layouts: [
        {
          id: "placed",
          layout: "single",
          items: [{ artworkId: "placed" }],
        },
      ],
    },
  ];

  assert.throws(
    () => compileCanonicalBook({ artworks: [placed, dangling], years }),
    /dangling artwork/i,
  );
});

test("hidden artworks may stay outside the compiled book", () => {
  const placed = artwork("placed", 2020);
  const hidden = { ...artwork("hidden", 2020), hidden: true };
  const years: YearSection[] = [
    {
      year: 2020,
      layouts: [
        {
          id: "placed",
          layout: "single",
          items: [{ artworkId: "placed" }],
        },
      ],
    },
  ];

  assert.doesNotThrow(() => compileCanonicalBook({ artworks: [placed, hidden], years }));
});

test("collage rotation must be finite as well as inside -2..2deg", () => {
  const a = artwork("a", 2020);
  const b = artwork("b", 2020);
  const years: YearSection[] = [
    {
      year: 2020,
      layouts: [
        {
          id: "collage",
          layout: "collage",
          items: [
            {
              artworkId: "a",
              placement: {
                x: 0.1,
                y: 0.1,
                width: 0.3,
                height: 0.3,
                rotationDeg: Number.NaN,
                fit: "contain",
              },
            },
            {
              artworkId: "b",
              placement: {
                x: 0.5,
                y: 0.5,
                width: 0.3,
                height: 0.3,
                fit: "contain",
              },
            },
          ],
        },
      ],
    },
  ];

  assert.throws(
    () => compileCanonicalBook({ artworks: [a, b], years }),
    /rotation/i,
  );
});
