# Canvas Studio

Canvas Studio is a browser-based raster drawing app for sketches, illustrations, and quick image edits. It grew out of the Canvas Drawing App and keeps its pencil, brush, paint roller, feather, eraser, bucket, eyedropper, shapes, text, and zoom workflows. The first visit opens **Quiet Orbit**, an original editable sample. Choose **New** for a blank document or **Open** to import an image.

![Canvas Studio desktop workspace showing the Quiet Orbit illustration, drawing tools, and brush properties](docs/screenshots/desktop.png)

[Mobile](docs/screenshots/mobile.png) · [Mobile properties](docs/screenshots/mobile-properties.png) · [Light theme](docs/screenshots/light.png) · [Original app](docs/screenshots/baseline.png) · [Delivery report](docs/DELIVERY.md)

## Drawing

| Tool                  | Controls                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| Pencil                | Hard round strokes with adjustable size, opacity, and pen pressure                                            |
| Brush                 | Solid, soft, marker, calligraphy, and paint roller presets, with size, opacity, smoothing, pressure, and glow |
| Eraser                | Transparent erasing, including temporary right-click erasing                                                  |
| Paint bucket          | Four-connected fill with tolerance for alpha and color                                                        |
| Eyedropper            | Samples pixel color and alpha and adds the color to Recent                                                    |
| Line                  | Adjustable width, opacity, and glow. Hold Shift for 45° increments                                            |
| Rectangle and ellipse | Fill, outline, or both. Hold Shift for squares and circles                                                    |
| Text                  | Multiline preview with font family, size, weight, alignment, color, and opacity. Place text to rasterize it   |
| Pan and zoom          | Drag to pan, pinch or scroll to zoom, click to zoom with the Zoom tool, or use Fit and Actual size            |

On small screens, swipe the bottom tool rail to reach more tools. Open **Properties** to adjust the selected tool. The dark and light themes affect the workspace controls. The transparency checkerboard is a viewing aid. A white or colored document background is part of the raster.

## Documents and files

- Choose a preset or enter dimensions up to 4,096 px per side and 8.39 megapixels total. Choose a white, colored, or transparent background.
- Import a local PNG, JPEG, or still WebP up to 40 MB. Import preserves the browser-decoded dimensions and respects JPEG orientation. The first image becomes the baseline for that document’s history.
- Save manually or leave autosave on. **Open** lists saved documents for this browser and site. Deleting a saved copy requires confirmation and keeps any open artwork available in the editor.
- Export PNG with alpha, JPEG with the selected background and quality, or WebP with quality when the browser can encode it. Each export uses the original document dimensions.
- Use Undo to recover a clear, fill, text placement, or stroke. Opening a document starts a new undo history.

Artwork and preferences stay in the browser. IndexedDB stores the encoded artwork. LocalStorage stores settings and may still contain the original app’s draft under `items`. Canvas Studio validates and recovers that draft on the same origin when possible, and preserves the source data. Browser data clearing, private mode, storage eviction, and origin changes can affect saved copies. Export files you want to retain outside the browser.

## Keyboard shortcuts

| Key                                  | Action                                                 |
| ------------------------------------ | ------------------------------------------------------ |
| P / B / E                            | Pencil / Brush / Eraser                                |
| G / I                                | Paint bucket / Eyedropper                              |
| L / R / O / T                        | Line / Rectangle / Ellipse / Text                      |
| H / Z                                | Pan / Zoom                                             |
| Space or middle drag                 | Temporary pan                                          |
| Right mouse button                   | Temporary eraser                                       |
| Ctrl or Cmd + Z                      | Undo                                                   |
| Ctrl or Cmd + Shift + Z, or Ctrl + Y | Redo                                                   |
| Ctrl or Cmd + S                      | Save                                                   |
| + / −                                | Zoom in / out                                          |
| 0 / 1                                | Fit / actual size                                      |
| Shift                                | Constrain shapes or angle                              |
| Escape                               | Cancel a gesture, a fill in progress, or unplaced text |

The Keyboard shortcuts dialog is also available from the toolbar and Settings. The surrounding controls support keyboard navigation. Freehand drawing and canvas placement require a pointing device. Placed text can be undone and becomes raster pixels.

## Development

Use Node.js 22.13+ on the 22.x line or Node.js 24+ and npm.

```sh
npm ci
npm run dev
npm run lint
npm run format:check
npm test
npx playwright install chromium firefox webkit
npm run test:browser
npm run build
npm run preview
```

Use `npm run format` to format the source and documentation. The browser suite runs the full interaction matrix in Chromium and a shared smoke scenario in Firefox and WebKit. Playwright’s browser binaries are installed separately. On macOS 27, use a fresh temporary test directory if the Playwright Firefox build fails to find its profile. This sets the location only for Firefox’s automated process. [Playwright issue 42768](https://github.com/microsoft/playwright/issues/42768)

```sh
CANVAS_FIREFOX_PROFILE_ROOT="$(mktemp -d)" npm run test:browser
```

Run `npm run build` before `npm run screenshots` or `npm run benchmark`. The benchmark compares this build against the original commit and needs network access for the original app’s CDN scripts.

## Architecture

| Area                  | Implementation                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application and UI    | `src/main.ts` coordinates the editor and document lifecycle. `src/ui` contains the interface, interaction controls, icons, and CSS tokens                                                                                  |
| Drawing engine        | `src/editor` owns the committed Canvas 2D raster, temporary previews, gesture implementations, alpha compositing, fill, and synchronous history                                                                            |
| Input and viewport    | Pointer Events, capture, and coalesced samples feed independent document coordinates. A single viewport maps client to workspace and document positions. A rAF renderer applies zoom, pan, and capped device pixel density |
| History               | Dirty-rectangle before/after pixel patches. The stack keeps up to 48 entries and 72 MiB of payload, with synchronous undo/redo and branch invalidation after new edits                                                     |
| Persistence and files | `src/services` validates image headers, exports encoded images, coordinates autosave, and stores versioned records and the last-opened document in IndexedDB                                                               |

## Static hosting

Build with `npm ci` and `npm run build` and serve `dist/` over HTTPS. For Git-connected Netlify builds, [netlify.toml](netlify.toml) runs the build and publishes `dist/`. For a manual Netlify upload, build locally and upload the `dist/` folder. For Vercel, select the Vite preset and output directory `dist`.

Set `VITE_PUBLIC_URL` to the public URL at build time to emit absolute Open Graph artwork URLs. Use a stable origin for browser-saved documents. No backend, authentication, build secrets, or runtime environment variables are required.

## Boundaries

Canvas Studio uses a single raster surface. It supports creating or importing a different document size. It has no in-place crop or scale, independent text objects, layers, selection tools, or synced storage. Saving an image stores its pixels and document metadata. Undo history lasts for the current editing session. Concurrent edits to the same saved document across tabs can overwrite one another. A loaded editor can draw offline, while loading the app itself requires the site assets to be available.

The original [Pixel Sketching App](https://pixel-sketching-app.netlify.app/) is a separate external editor linked in **Settings**. It uses its own origin and storage.
