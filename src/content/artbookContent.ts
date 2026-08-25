import rawManifest from "./artbookContent.json";
import type { Artwork, CompileCanonicalBookInput, YearSection } from "../book/bookModel";

export type ManifestArtwork = Omit<Artwork, "pageSrc"> & {
  pageSrc?: string;
  fixturePlaceholder?: boolean;
};

export type ArtbookContentManifest = {
  artworks: ManifestArtwork[];
  years: YearSection[];
};

function fixturePlaceholderSrc(id: string, width: number, height: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" fill="#d8d2c7"/>
    <path d="M0 ${height * 0.72} L${width * 0.34} ${height * 0.38} L${width * 0.58} ${height * 0.61} L${width} ${height * 0.22} V${height} H0Z" fill="#b8afa2"/>
    <circle cx="${width * 0.72}" cy="${height * 0.32}" r="${Math.min(width, height) * 0.12}" fill="#f1ede5"/>
    <text x="${width * 0.06}" y="${height * 0.1}" font-family="Inter,Arial,sans-serif" font-size="${Math.max(24, Math.min(width, height) * 0.035)}" fill="#28241f">FIXTURE · ${id}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const ARTBOOK_CONTENT_MANIFEST = rawManifest as ArtbookContentManifest;

export function materializeArtbookContent(
  manifest: ArtbookContentManifest,
): CompileCanonicalBookInput {
  const artworks: Artwork[] = manifest.artworks.map((artwork) => {
    const { pageSrc, fixturePlaceholder, ...metadata } = artwork;
    if (pageSrc) {
      return { ...metadata, pageSrc };
    }
    if (fixturePlaceholder) {
      return {
        ...metadata,
        pageSrc: fixturePlaceholderSrc(artwork.id, artwork.width, artwork.height),
      };
    }
    throw new Error(`Artwork ${artwork.id} must provide pageSrc or fixturePlaceholder`);
  });

  return {
    artworks,
    years: manifest.years,
  };
}
