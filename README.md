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

Display derivatives are capped at a 2400 px longest edge when resizing is needed. The artbook prefers `/artworks-display/...` at runtime and falls back to the original `/artworks/...` only if a derivative is unavailable.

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
