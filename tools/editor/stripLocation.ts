import { crc32 } from "node:zlib";

/** Phone photos carry the coordinates they were taken at, and this repository and
    site are public. Location is blanked in place: no byte moves, so the picture,
    its color profile and its orientation stay exactly as they were. */

const GPS_IFD_TAG = 0x8825;
/** Bytes per value for each TIFF field type. */
const TIFF_TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];

function blankTiffLocation(bytes: Buffer, start: number, end: number): boolean {
  if (end - start < 8) return false;
  const order = bytes.toString("latin1", start, start + 2);
  if (order !== "II" && order !== "MM") return false;
  const little = order === "II";
  const u16 = (at: number) => little ? bytes.readUInt16LE(at) : bytes.readUInt16BE(at);
  const u32 = (at: number) => little ? bytes.readUInt32LE(at) : bytes.readUInt32BE(at);
  if (u16(start + 2) !== 42) return false;

  /** Entry offsets of the directory at this position, or none if it is malformed. */
  const entriesAt = (offset: number): number[] => {
    const at = start + offset;
    if (offset < 8 || at + 2 > end) return [];
    const count = u16(at);
    if (at + 2 + count * 12 > end) return [];
    return Array.from({ length: count }, (_, index) => at + 2 + index * 12);
  };

  let found = false;
  for (const entry of entriesAt(u32(start + 4))) {
    if (u16(entry) !== GPS_IFD_TAG) continue;
    const gpsEntries = entriesAt(u32(entry + 8));
    for (const gpsEntry of gpsEntries) {
      const size = (TIFF_TYPE_SIZE[u16(gpsEntry + 2)] ?? 0) * u32(gpsEntry + 4);
      const valueAt = start + u32(gpsEntry + 8);
      if (size > 4 && valueAt >= start && valueAt + size <= end) bytes.fill(0, valueAt, valueAt + size);
    }
    if (gpsEntries.length > 0) {
      // An empty directory is valid TIFF: readers find a GPS block with nothing in it.
      const directory = gpsEntries[0] - 2;
      bytes.fill(0, directory, directory + 2 + gpsEntries.length * 12);
      found = true;
    }
  }
  return found;
}

/** XMP is text: overwrite the values with spaces of the same length. */
function blankXmpLocation(bytes: Buffer, start: number, end: number): boolean {
  const text = bytes.toString("latin1", start, end);
  let found = false;
  const blank = (offset: number, length: number) => {
    if (length === 0) return;
    bytes.fill(0x20, start + offset, start + offset + length);
    found = true;
  };
  for (const match of text.matchAll(/(exif:GPS\w+\s*=\s*)(["'])(.*?)\2/gs)) {
    blank(match.index + match[1].length + 1, match[3].length);
  }
  for (const match of text.matchAll(/(<exif:(GPS\w+)[^>]*>)([^<]*)(?=<\/exif:\2>)/g)) {
    blank(match.index + match[1].length, match[3].length);
  }
  return found;
}

const EXIF_HEADER = Buffer.from("Exif\0\0", "latin1");
const XMP_HEADER = Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1");

function stripJpeg(bytes: Buffer): void {
  // Phones append further JPEGs (depth, HDR) with metadata of their own, so look
  // for every APP1 block in the file, not only those of the first picture.
  let at = bytes.indexOf(Buffer.from([0xff, 0xe1]));
  while (at !== -1 && at + 4 <= bytes.length) {
    const body = at + 4;
    const end = at + 2 + bytes.readUInt16BE(at + 2);
    let next = at + 2;
    if (end <= bytes.length) {
      if (bytes.subarray(body, body + EXIF_HEADER.length).equals(EXIF_HEADER)) {
        blankTiffLocation(bytes, body + EXIF_HEADER.length, end);
        next = end;
      } else if (bytes.subarray(body, body + XMP_HEADER.length).equals(XMP_HEADER)) {
        blankXmpLocation(bytes, body + XMP_HEADER.length, end);
        next = end;
      }
    }
    at = bytes.indexOf(Buffer.from([0xff, 0xe1]), next);
  }
}

function stripPng(bytes: Buffer): void {
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    const body = at + 8;
    const end = body + length;
    if (end + 4 > bytes.length) return;
    const changed = type === "eXIf"
      ? blankTiffLocation(bytes, body, end)
      : type === "iTXt" && blankXmpLocation(bytes, body, end);
    if (changed) bytes.writeUInt32BE(crc32(bytes.subarray(at + 4, end)), end);
    at = end + 4;
  }
}

function stripWebp(bytes: Buffer): void {
  let at = 12;
  while (at + 8 <= bytes.length) {
    const type = bytes.toString("latin1", at, at + 4);
    const body = at + 8;
    const length = bytes.readUInt32LE(at + 4);
    const end = body + length;
    if (end > bytes.length) return;
    if (type === "EXIF") {
      const prefixed = bytes.subarray(body, body + EXIF_HEADER.length).equals(EXIF_HEADER);
      blankTiffLocation(bytes, prefixed ? body + EXIF_HEADER.length : body, end);
    } else if (type === "XMP ") {
      blankXmpLocation(bytes, body, end);
    }
    at = end + (length % 2);
  }
}

/** Returns a copy of the image without its shooting location. */
export function stripImageLocation(source: Uint8Array): Buffer {
  const bytes = Buffer.from(source);
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) stripJpeg(bytes);
  else if (bytes.length > 8 && bytes.readUInt32BE(0) === 0x89504e47) stripPng(bytes);
  else if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") stripWebp(bytes);
  return bytes;
}
