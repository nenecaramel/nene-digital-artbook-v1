import { createHash } from "node:crypto";
import imageSize from "image-size";

export type AnalyzedImage = {
  format: "png" | "jpg" | "webp";
  width: number;
  height: number;
  byteLength: number;
  sha256: string;
};

const SUPPORTED_FORMATS = {
  png: "png",
  jpg: "jpg",
  jpeg: "jpg",
  webp: "webp",
} as const;

export function analyzeImageBytes(bytes: Uint8Array): AnalyzedImage {
  let detected: ReturnType<typeof imageSize>;
  try {
    detected = imageSize(bytes);
  } catch (error) {
    throw new Error("Unable to read image metadata", { cause: error });
  }

  const detectedFormat = detected.type?.toLowerCase();
  if (!detectedFormat || !(detectedFormat in SUPPORTED_FORMATS)) {
    throw new Error(`Unsupported image format: ${detected.type ?? "unknown"}`);
  }

  if (
    !Number.isInteger(detected.width) ||
    !Number.isInteger(detected.height) ||
    detected.width <= 0 ||
    detected.height <= 0
  ) {
    throw new Error("Image dimensions must be positive integers");
  }

  return {
    format: SUPPORTED_FORMATS[detectedFormat as keyof typeof SUPPORTED_FORMATS],
    width: detected.width,
    height: detected.height,
    byteLength: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
