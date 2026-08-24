import type { Artwork, CompileCanonicalBookInput } from "./bookModel";

function fixturePlaceholderSrc(id: string, width: number, height: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" fill="#d8d2c7"/>
    <path d="M0 ${height * 0.72} L${width * 0.34} ${height * 0.38} L${width * 0.58} ${height * 0.61} L${width} ${height * 0.22} V${height} H0Z" fill="#b8afa2"/>
    <circle cx="${width * 0.72}" cy="${height * 0.32}" r="${Math.min(width, height) * 0.12}" fill="#f1ede5"/>
    <text x="${width * 0.06}" y="${height * 0.1}" font-family="Inter,Arial,sans-serif" font-size="${Math.max(24, Math.min(width, height) * 0.035)}" fill="#28241f">FIXTURE · ${id}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function fixtureArtwork(id: string, year: number, width = 1600, height = 1200): Artwork {
  const placeholder = fixturePlaceholderSrc(id, width, height);
  return {
    id,
    pageSrc: placeholder,
    width,
    height,
    date: { year },
    hidden: false,
  };
}

export const BOOK_ASSEMBLY_FIXTURE: CompileCanonicalBookInput = {
  artworks: [
    fixtureArtwork("2020-single", 2020, 1200, 1600),
    fixtureArtwork("2020-spread-full", 2020, 2400, 1400),
    fixtureArtwork("2020-full", 2020, 1400, 1800),
    fixtureArtwork("2020-feature-main", 2020, 1600, 2000),
    fixtureArtwork("2020-feature-small", 2020, 1200, 1200),
    fixtureArtwork("2020-collage-a", 2020, 1400, 1600),
    fixtureArtwork("2020-collage-b", 2020, 1600, 1200),
    fixtureArtwork("2020-collage-c", 2020, 1200, 1600),
    fixtureArtwork("2022-spread-margin", 2022, 2200, 1400),
    {
      id: "2023-08-13-i-am-me",
      title: "I AM ME !",
      pageSrc: "/artworks/2023/2023-08-13-i-am-me.png",
      width: 5712,
      height: 3808,
      date: { year: 2023, month: 8, day: 13 },
      hidden: false,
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
    {
      id: "2023-06-24-daughter",
      title: "如出一辙的女儿",
      pageSrc: "/artworks/2023/2023-06-24-daughter.png",
      width: 5666,
      height: 3807,
      date: { year: 2023, month: 6, day: 24 },
      hidden: false,
    },
    {
      id: "2024-05-21-me",
      title: "ME",
      pageSrc: "/artworks/2023/2024-05-21-me.png",
      width: 4057,
      height: 5409,
      date: { year: 2023 },
      hidden: false,
    },
  ],
  years: [
    {
      year: 2020,
      layouts: [
        {
          id: "single",
          layout: "single",
          items: [{ artworkId: "2020-single" }],
        },
        {
          id: "spread-full",
          layout: "spread-full",
          items: [{ artworkId: "2020-spread-full" }],
        },
        {
          id: "full",
          layout: "full",
          items: [{ artworkId: "2020-full" }],
        },
        {
          id: "feature-pair",
          layout: "feature-pair",
          items: [
            {
              artworkId: "2020-feature-main",
              placement: { x: 0.08, y: 0.1, width: 0.58, height: 0.72, fit: "contain" },
            },
            {
              artworkId: "2020-feature-small",
              placement: { x: 0.7, y: 0.54, width: 0.22, height: 0.24, fit: "contain" },
            },
          ],
        },
        {
          id: "collage",
          layout: "collage",
          items: [
            {
              artworkId: "2020-collage-a",
              placement: { x: 0.08, y: 0.1, width: 0.42, height: 0.48, rotationDeg: -1.2, fit: "contain" },
            },
            {
              artworkId: "2020-collage-b",
              placement: { x: 0.5, y: 0.2, width: 0.38, height: 0.34, rotationDeg: 1.1, fit: "contain" },
            },
            {
              artworkId: "2020-collage-c",
              placement: { x: 0.3, y: 0.58, width: 0.34, height: 0.3, rotationDeg: -0.6, fit: "contain" },
            },
          ],
        },
      ],
    },
    {
      year: 2021,
      layouts: [
        {
          id: "blank",
          layout: "blank",
          items: [],
        },
      ],
    },
    {
      year: 2022,
      layouts: [
        {
          id: "spread-margin",
          layout: "spread-margin",
          items: [{ artworkId: "2022-spread-margin" }],
        },
        {
          id: "end-leaf-guard",
          layout: "blank",
          items: [],
        },
      ],
    },
    {
      year: 2023,
      layouts: [
        {
          id: "2023-08-13-i-am-me-spread",
          layout: "spread-full",
          items: [{ artworkId: "2023-08-13-i-am-me" }],
        },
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
      ],
    },
  ],
};
