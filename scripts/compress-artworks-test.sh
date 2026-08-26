#!/bin/zsh
set -euo pipefail

ROOT="${0:A:h:h}"
cd "$ROOT"

if ! command -v sips >/dev/null 2>&1; then
  echo "This diagnostic requires macOS sips." >&2
  exit 1
fi

MAX_DIMENSION="${1:-2400}"

find public/artworks -type f \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' \) -print0 |
while IFS= read -r -d '' file; do
  width=$(sips -g pixelWidth "$file" 2>/dev/null | awk '/pixelWidth:/ {print $2}')
  height=$(sips -g pixelHeight "$file" 2>/dev/null | awk '/pixelHeight:/ {print $2}')
  if [[ -z "$width" || -z "$height" ]]; then
    echo "skip: $file"
    continue
  fi
  if (( width > MAX_DIMENSION || height > MAX_DIMENSION )); then
    echo "resize: $file (${width}x${height} -> max ${MAX_DIMENSION})"
    sips -Z "$MAX_DIMENSION" "$file" >/dev/null
  else
    echo "keep:   $file (${width}x${height})"
  fi
done

echo
echo "Done. These are diagnostic working-tree changes only."
echo "Run: git status --short public/artworks"
echo "Revert later with: git restore public/artworks"
