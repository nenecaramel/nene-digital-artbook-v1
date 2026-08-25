import test from "node:test";
import assert from "node:assert/strict";
import { analyzeImageBytes } from "./imageMetadata";

function decodeBase64(value: string): Uint8Array {
  return Uint8Array.from(Buffer.from(value, "base64"));
}

const PNG_1X1 = decodeBase64(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
);
const JPEG_1X1 = decodeBase64(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AYf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AYf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Aqf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IV//2gAMAwEAAgADAAAAEP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8QX//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QX//EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEAAT8QX//Z",
);
const WEBP_1X1 = decodeBase64(
  "UklGRiIAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==",
);
const GIF_1X1 = decodeBase64("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==");

test("analyzes original PNG bytes without changing them", () => {
  const original = PNG_1X1.slice();

  assert.deepEqual(analyzeImageBytes(PNG_1X1), {
    format: "png",
    width: 1,
    height: 1,
    byteLength: 68,
    sha256: "431ced6916a2a21a156e38701afe55bbd7f88969fbbfc56d7fe099d47f265460",
  });
  assert.deepEqual(PNG_1X1, original);
});

test("analyzes original JPEG bytes without changing them", () => {
  const original = JPEG_1X1.slice();

  assert.deepEqual(analyzeImageBytes(JPEG_1X1), {
    format: "jpg",
    width: 1,
    height: 1,
    byteLength: 516,
    sha256: "5a2ef967f5005b4069929d9963b565275947c2602c5fe56b382a5b7eda7fcff1",
  });
  assert.deepEqual(JPEG_1X1, original);
});

test("analyzes original WebP bytes without changing them", () => {
  const original = WEBP_1X1.slice();

  assert.deepEqual(analyzeImageBytes(WEBP_1X1), {
    format: "webp",
    width: 1,
    height: 1,
    byteLength: 46,
    sha256: "790b488dd1e870727d5a870c06d2846273361bd3a0fbd53cdf0f5edc533286e5",
  });
  assert.deepEqual(WEBP_1X1, original);
});

test("rejects corrupt image bytes", () => {
  assert.throws(
    () => analyzeImageBytes(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])),
    /image|dimension|header|invalid/i,
  );
});

test("rejects unsupported image formats", () => {
  assert.throws(
    () => analyzeImageBytes(GIF_1X1),
    /Unsupported image format: gif/i,
  );
});
