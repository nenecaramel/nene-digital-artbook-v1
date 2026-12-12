const ORIGINAL_PREFIX = "/artworks/";
const DISPLAY_PREFIX = "/artworks-display/";
const JPEG_EXTENSION = /\.jpe?g$/i;
const ANY_EXTENSION = /\.[^./]+$/;

/**
 * Display derivatives are always JPEG. JPEG originals keep their file name;
 * PNG and WebP originals get the same name with a `.jpg` extension.
 * Example: `2023/i-am-me.png` -> `2023/i-am-me.jpg`.
 */
export function toDisplayRelativePath(originalRelativePath: string): string {
  if (JPEG_EXTENSION.test(originalRelativePath)) return originalRelativePath;
  if (ANY_EXTENSION.test(originalRelativePath)) {
    return originalRelativePath.replace(ANY_EXTENSION, ".jpg");
  }
  return `${originalRelativePath}.jpg`;
}

/** Maps a manifest `pageSrc` under /artworks/ to its display derivative URL. */
export function displayArtworkSrc(pageSrc: string): string {
  if (!pageSrc.startsWith(ORIGINAL_PREFIX)) return pageSrc;
  return `${DISPLAY_PREFIX}${toDisplayRelativePath(pageSrc.slice(ORIGINAL_PREFIX.length))}`;
}
