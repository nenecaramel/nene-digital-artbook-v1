#!/bin/zsh
set -euo pipefail

ROOT="${0:A:h:h}"
SOURCE_ROOT="$ROOT/public/artworks"
OUTPUT_ROOT="$ROOT/public/artworks-display"
MAX_DIMENSION="${1:-2400}"

if ! command -v sips >/dev/null 2>&1; then
  echo "Artwork display generation requires macOS sips." >&2
  exit 1
fi

if [[ ! "$MAX_DIMENSION" =~ '^[1-9][0-9]*$' ]]; then
  echo "Max dimension must be a positive integer." >&2
  exit 1
fi

rm -rf "$OUTPUT_ROOT"
mkdir -p "$OUTPUT_ROOT"

find "$SOURCE_ROOT" -type f \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.webp' \) -print0 |
while IFS= read -r -d '' source; do
  relative="${source#$SOURCE_ROOT/}"
  output="$OUTPUT_ROOT/$relative"
  mkdir -p "${output:h}"
  cp "$source" "$output"

  width=$(sips -g pixelWidth "$output" 2>/dev/null | awk '/pixelWidth:/ {print $2}')
  height=$(sips -g pixelHeight "$output" 2>/dev/null | awk '/pixelHeight:/ {print $2}')
  if [[ -z "$width" || -z "$height" ]]; then
    echo "Unable to read image dimensions: $relative" >&2
    exit 1
  fi

  if (( width > MAX_DIMENSION || height > MAX_DIMENSION )); then
    echo "resize: $relative (${width}x${height} -> max ${MAX_DIMENSION})"
    sips -Z "$MAX_DIMENSION" "$output" >/dev/null
  else
    echo "copy:   $relative (${width}x${height})"
  fi
done

echo
echo "Display artwork copies generated in public/artworks-display (max ${MAX_DIMENSION}px)."
