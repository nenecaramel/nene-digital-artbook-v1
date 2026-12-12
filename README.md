# NENE Digital Artbook V1

Local-first digital artbook with a dedicated artwork editor.

## Run

```bash
npm install
npm run dev
```

The artbook dev server runs on Vite's local development port.

To open the local artwork editor:

```bash
npm run editor
```

## Artwork workflow

Use the Editor for normal artwork changes. Adding, moving, editing, or deleting artwork through the Editor keeps the original file under `public/artworks` and its display-sized derivative under `public/artworks-display` synchronized automatically.

Display derivatives are always JPEG (quality 90) and capped at a 2400 px longest edge. JPEG originals keep their file name; PNG and WebP originals get the same name with a `.jpg` extension (for example `2023/i-am-me.png` becomes `2023/i-am-me.jpg`). The artbook loads `/artworks-display/...` at runtime.

Production builds (`npm run build`) do not include the full-size originals under `/artworks/`, and the build fails if any artwork is missing its display derivative.

If an original artwork is changed manually outside the Editor, rebuild all display derivatives before committing:

```bash
npm run artworks:display
```

## Verify

```bash
npm test
npm run typecheck
npm run build
```

## Commit normal changes

```bash
git add -A
git commit -m "update"
git push origin main
```
