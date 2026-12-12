#!/bin/zsh
set -euo pipefail

ROOT="${0:A:h:h}"
SOURCE_ROOT="$ROOT/public/artworks"
OUTPUT_ROOT="$ROOT/public/artworks-display"
MAX_DIMENSION="${1:-2400}"
JPEG_QUALITY="${JPEG_QUALITY:-90}"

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

# Display derivatives are always JPEG: JPEG originals keep their name,
# PNG/WebP originals become <name>.jpg (see src/content/displayArtworkPath.ts).
find "$SOURCE_ROOT" -type f \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.webp' \) -print0 |
while IFS= read -r -d '' source; do
  relative="${source#$SOURCE_ROOT/}"
  case "${relative:l}" in
    *.jpg|*.jpeg) output_relative="$relative" ;;
    *) output_relative="${relative:r}.jpg" ;;
  esac
  output="$OUTPUT_ROOT/$output_relative"
  mkdir -p "${output:h}"

  width=$(sips -g pixelWidth "$source" 2>/dev/null | awk '/pixelWidth:/ {print $2}')
  height=$(sips -g pixelHeight "$source" 2>/dev/null | awk '/pixelHeight:/ {print $2}')
  if [[ -z "$width" || -z "$height" ]]; then
    echo "Unable to read image dimensions: $relative" >&2
    exit 1
  fi

  resize_args=()
  if (( width > MAX_DIMENSION || height > MAX_DIMENSION )); then
    resize_args=(-Z "$MAX_DIMENSION")
  fi

  case "${relative:l}" in
    *.jpg|*.jpeg)
      if (( ${#resize_args} == 0 )); then
        echo "copy:    $relative (${width}x${height})"
        cp "$source" "$output"
        continue
      fi
      ;;
  esac

  echo "jpeg:    $relative -> $output_relative (${width}x${height}, max ${MAX_DIMENSION}, q${JPEG_QUALITY})"
  sips -s format jpeg -s formatOptions "$JPEG_QUALITY" "${resize_args[@]}" "$source" --out "$output" >/dev/null
done

echo
echo "Display artwork JPEGs generated in public/artworks-display (max ${MAX_DIMENSION}px)."
