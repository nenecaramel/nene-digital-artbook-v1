import test from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { stripImageLocation } from "./stripLocation";

const LATITUDE = [31, 1, 14, 1, 2_400, 100];

/** A TIFF block with an orientation of 6 and, optionally, a GPS latitude. */
function tiff(little: boolean, withGps = true): Buffer {
  const bytes = Buffer.alloc(withGps ? 98 : 38);
  const u16 = (at: number, value: number) => little ? bytes.writeUInt16LE(value, at) : bytes.writeUInt16BE(value, at);
  const u32 = (at: number, value: number) => little ? bytes.writeUInt32LE(value, at) : bytes.writeUInt32BE(value, at);
  const entry = (at: number, tag: number, type: number, count: number) => { u16(at, tag); u16(at + 2, type); u32(at + 4, count); };
  bytes.write(little ? "II" : "MM", 0, "latin1"); u16(2, 42); u32(4, 8);
  u16(8, withGps ? 2 : 1);
  entry(10, 0x0112, 3, 1); u16(18, 6);
  if (!withGps) return bytes;
  entry(22, 0x8825, 4, 1); u32(30, 38);
  u16(38, 2);
  entry(40, 1, 2, 2); bytes.write("N\0", 48, "latin1");
  entry(52, 2, 5, 3); u32(60, 74);
  LATITUDE.forEach((value, index) => u32(74 + index * 4, value));
  return bytes;
}

const XMP = '<rdf:Description exif:GPSLatitude="31,14.4N" exif:PixelXDimension="10"><exif:GPSLongitude>121,28.2E</exif:GPSLongitude></rdf:Description>';

function app1(header: string, body: Buffer): Buffer {
  const head = Buffer.from(header, "latin1");
  const size = Buffer.alloc(2);
  size.writeUInt16BE(2 + head.length + body.length);
  return Buffer.concat([Buffer.from([0xff, 0xe1]), size, head, body]);
}

function jpeg(...blocks: Buffer[]): Buffer {
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...blocks, Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9])]);
}

function pngChunk(type: string, body: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const length = Buffer.alloc(4); length.writeUInt32BE(body.length);
  const check = Buffer.alloc(4); check.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, check]);
}

function assertNoLocation(bytes: Buffer, little: boolean): void {
  const values = Buffer.alloc(24);
  LATITUDE.forEach((value, index) => little ? values.writeUInt32LE(value, index * 4) : values.writeUInt32BE(value, index * 4));
  assert.equal(bytes.indexOf(values), -1);
}

test("a JPEG loses its coordinates and keeps orientation, picture data and size", () => {
  for (const little of [true, false]) {
    const source = jpeg(app1("Exif\0\0", tiff(little)), app1("http://ns.adobe.com/xap/1.0/\0", Buffer.from(XMP)));
    const snapshot = Buffer.from(source);
    const result = stripImageLocation(source);

    assert.deepEqual(source, snapshot);
    assert.equal(result.length, source.length);
    assertNoLocation(result, little);
    const block = 2 + 4 + 6;
    assert.equal(little ? result.readUInt16LE(block + 18) : result.readUInt16BE(block + 18), 6);
    assert.deepEqual(result.subarray(-9), source.subarray(-9));
    assert.ok(!/31,14|121,28/.test(result.toString("latin1")));
    assert.match(result.toString("latin1"), /PixelXDimension="10"/);
  }
});

test("a second picture appended by the phone loses its coordinates too", () => {
  const source = Buffer.concat([jpeg(app1("Exif\0\0", tiff(true))), jpeg(app1("Exif\0\0", tiff(false)))]);
  const result = stripImageLocation(source);
  assertNoLocation(result, true);
  assertNoLocation(result, false);
});

test("PNG and WebP lose their coordinates and stay valid", () => {
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("eXIf", tiff(false)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  const cleanPng = stripImageLocation(png);
  assertNoLocation(cleanPng, false);
  const length = cleanPng.readUInt32BE(8);
  assert.equal(cleanPng.readUInt32BE(16 + length), crc32(cleanPng.subarray(12, 16 + length)));

  const body = tiff(true);
  const head = Buffer.alloc(20);
  head.write("RIFF", 0, "latin1"); head.writeUInt32LE(12 + body.length, 4); head.write("WEBPEXIF", 8, "latin1"); head.writeUInt32LE(body.length, 16);
  assertNoLocation(stripImageLocation(Buffer.concat([head, body])), true);
});

test("images without a location, and damaged metadata, come back byte for byte", () => {
  const truncated = tiff(true);
  truncated.writeUInt32LE(9_999, 30);
  for (const source of [
    jpeg(app1("Exif\0\0", tiff(true, false))),
    jpeg(app1("Exif\0\0", truncated)),
    jpeg(),
    Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff]),
    Buffer.from("not an image"),
    Buffer.alloc(0),
  ]) {
    assert.deepEqual(stripImageLocation(source), source);
  }
});
