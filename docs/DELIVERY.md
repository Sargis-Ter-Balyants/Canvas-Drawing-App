# Canvas Studio modernization report

## Product

**Name** — Canvas Studio

**Short description** — A private, browser-based drawing studio for sketches, painting, and raster edits.

**Detailed description** — Canvas Studio combines pressure-aware drawing tools, raster shapes and text, local image import, and original-resolution export in a responsive workspace. It supports mouse, touch, and Pointer Events-compatible pen input. Documents are saved locally in the user’s browser. The original **Quiet Orbit** print opens as editable artwork on a first visit, and a blank document is always a click away.

## Verified feature set

- Pencil, solid brush, soft brush, marker, calligraphy/feather, paint roller, transparent eraser, paint bucket, eyedropper, line, rectangle, ellipse, text, pan, and zoom.
- Brush size, opacity, hardness for round brushes, smoothing, pen pressure, and brush glow. Shapes support stroke color, fill color, stroke width, opacity, and glow. Line, square, and circle constraints use Shift.
- Non-destructive gesture previews, explicit text placement, Escape cancellation, cursor pressure and zoom feedback, left/right/middle mouse actions, and touch pinch zoom.
- Viewport zoom in/out, pointer-centered zoom, fit to screen, actual size, and pan. Window size and orientation changes preserve the artwork.
- Editable titles, dimension presets, portrait and landscape, custom dimensions, and white, colored, or transparent document backgrounds.
- Bounded undo and redo, including clear, fill, and text. Local autosave, manual save, a recent-document list, guarded document switches, deletion confirmation, and legacy-draft recovery.
- PNG, JPEG, and still WebP import. PNG, JPEG, and WebP export when encoders are available. JPEG flattening uses the selected background. JPEG and WebP expose quality controls.
- Dark/light theme, compact properties panel, touch toolbar, keyboard shortcuts, and original branding.

## Technical implementation

| Component     | Design                                                                                                                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stack         | Vite, strict TypeScript, native HTML/CSS, Canvas 2D, and IndexedDB. Playwright and Node’s test runner verify behavior. There are no runtime npm dependencies.                                                                                                                                                      |
| Application   | The entry point coordinates document lifecycle and controls. The editor owns the pixel model and does not import UI code.                                                                                                                                                                                          |
| Raster engine | A document-resolution backing canvas owns committed pixels. A second raster holds the active shape, stroke, or text preview. The visible surface composites the two buffers in rAF. `destination-out` removes alpha for the eraser. Export and save read the committed raster.                                     |
| Coordinates   | Workspace coordinates are based on the drawing element’s client rectangle. The inverse viewport transform maps to document pixels. Device-pixel scaling is applied only to the presentation surface, capped at 2× and about four megapixels.                                                                       |
| Input         | Pointer capture, cancellation, coalesced samples when available, segment interpolation, pen pressure, and separate single-touch and multi-touch states. A second finger cancels an uncommitted drawing gesture before pinching.                                                                                    |
| Fill          | Iterative scanline flood fill compares alpha and premultiplied color, tracks visited pixels with a typed array, and composites the requested ink. A cancellable worker handles documents above two million pixels.                                                                                                 |
| History       | One synchronous before/after patch per changed operation. No-op or canceled edits create no entry. New edits discard the redo branch. Limits are 48 entries and 72 MiB of patch data. A maximum-size, whole-document entry uses 64 MiB for two RGBA buffers.                                                       |
| Persistence   | A versioned IndexedDB record stores image data, title, dimensions, and timestamps. Artwork and last-opened selection save in one transaction. Autosave debounces writes by 800 ms. Browsers that reject Blob storage can use a binary fallback. LocalStorage contains preferences and the untouched legacy source. |
| Image I/O     | PNG, JPEG, and WebP signatures and sizes are checked before decoding. Imports use the original pixel bounds. Export uses Canvas `toBlob`, including a separate, flattened JPEG surface. WebP export is offered only if its encoder is detected.                                                                    |
| Design        | Theme tokens, self-hosted assets, original icons and mark, system typography, and a dotted workspace with optional transparency checkerboard. `Quiet Orbit` is an original deterministic Canvas illustration generated in the app.                                                                                 |

The project uses TypeScript with native DOM controls because the interface is compact and the drawing engine needs its own event and render loop. The single raster model keeps compositing and history predictable and fits the scope of a lightweight studio.

## Original defects addressed

| Original behavior                                                                            | Modern behavior                                                                                                |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Zoom assigned canvas width and height and cleared the drawing                                | Zoom and pan affect only the viewport                                                                          |
| Pointer coordinates subtracted a toolbar height from client coordinates                      | Input maps through the actual workspace element and inverse viewport                                           |
| Mouse-only drawing lost capture and skipped gaps                                             | Pointer Events handle mouse, touch, and pen, with capture and interpolation                                    |
| Fill and eyedropper branches were unfinished                                                 | Canvas pixels drive contiguous filling and color sampling                                                      |
| The eraser painted white, and shape previews could touch artwork                             | Erasing removes alpha. Gesture previews use an isolated buffer                                                 |
| Circle geometry could generate a negative radius                                             | Shapes normalize both axes, and Shift applies consistent constraints                                           |
| Blur key handlers assigned the key instead of comparing it                                   | Brush and shape glow use explicit controls                                                                     |
| Text placement and keyboard handling were fragile                                            | Text previews remain editable until placement. Browser and text-editing shortcuts retain their normal behavior |
| History and saving repeatedly serialized full images and used asynchronous image restoration | History restores pixel patches synchronously. Save and export encode committed artwork only when needed        |
| The Save button was unwired and a bare Delete key could remove local storage                 | Manual save works. Saved-document deletion requires confirmation                                               |
| jQuery and Font Awesome came from third-party CDNs                                           | The editor uses local assets and native browser APIs                                                           |

## Performance evidence

The reproduction script measures five 20-stroke pencil batches with the same 1,437 × 835 document, 30 samples per stroke, and autosave disabled. The measurements below use Chromium 159.0.8154.6 on arm64 macOS. The timing covers dispatched input processing and history commits. The animation-frame compositor and hardware input-to-display latency are outside that timing.

| Measurement                                       |          Original |                    Modern |
| ------------------------------------------------- | ----------------: | ------------------------: |
| Median time per 20-stroke batch                   |          181.8 ms |                   11.1 ms |
| Median 95th-percentile stroke time across batches |            9.7 ms |                    0.7 ms |
| Full-canvas encodes per 20 strokes                |                40 |                         0 |
| Characters produced by those encodes per batch    |         1,604,820 |                         0 |
| Bytes read for the 20 history patch pairs         | No patch readback |                 1,593,600 |
| Artwork after zooming                             |           Cleared | Retained in browser tests |

The 1,200 × 900 fill took 27.1 ms in the final build. At 4,096 × 2,048, dispatch took 4.1 ms and the commit completed after 193.1 ms with the worker. Before moving that operation to the worker, its synchronous event dispatch took 175.2 ms. Pixel readback and the final Canvas 2D commit occur on the main thread. The initial JS and CSS bundle totalled 28.6 kB gzip. [Benchmark script](../scripts/benchmark.mjs)

## Verification

- The lockfile installed with `npm ci`. Formatting, ESLint, strict type checking, and the production build passed.
- All six unit tests passed. They cover geometry, coordinate transforms, interpolation, dimensions, fill alpha and tolerance, deterministic history, and no-op handling.
- All 16 Playwright tests passed. Chromium ran the full interaction suite. Firefox and WebKit ran the shared draw, zoom, undo, persistence, and PNG export scenario. Assertions checked decoded file dimensions and pixels, pointer capture and cancellation, simulated pen pressure, mobile touch and pinch, reflow at 360, 390, 768, 1,024, 1,440, and 1,920 CSS pixels, and recovery after storage errors.
- The app targets modern Chromium browsers such as Chrome and Edge, Firefox, and Safari on desktop and mobile. The verification run used macOS headless browsers and Chromium mobile emulation. Hardware pen input and screen-reader behavior remain physical-device checks.
- Desktop, light theme, mobile, properties, social preview, and baseline images were captured in an actual browser. The static build was checked with an example subpath URL to verify absolute social metadata and packaged assets.

Accessibility changes include named semantic controls, visible focus, toggle and selected-state semantics, status announcements, native modal focus management, a keyboard reference, reduced-motion support, and a description of canvas interaction. Freehand input and text placement on the canvas require a mouse, touch, or pen.

## Build and integration

- **Repository** — `Sargis-Ter-Balyants/Canvas-Drawing-App`. Implementation is on local `main`, based on original commit `43e5616` from the repository’s `master`.
- **Build** — Node.js 22.13+ on the 22.x line or Node.js 24+, `npm ci`, `npm run build`. Static output is `dist/`. Use the Vite preset for Vercel and serve over HTTPS.
- **Brand files** — `public/brand/mark.svg` is both the logo and favicon. `public/brand/social-preview.jpg` is a 1,200 × 630 browser screenshot. The build accepts `VITE_PUBLIC_URL` for absolute Open Graph metadata.
- **Portfolio assets** — [Desktop](screenshots/desktop.png), [light theme](screenshots/light.png), [mobile](screenshots/mobile.png), [mobile properties](screenshots/mobile-properties.png), and [original baseline](screenshots/baseline.png).
- **AllMighties listing** — Use the product name and short description above, the SVG mark, and the desktop or mobile screenshot. Link to the eventual standalone HTTPS app URL. The public URL still needs to be chosen before publishing. Artwork does not use AllMighties accounts, APIs, databases, or site storage.
- **Privacy** — Editing, import, and export are local. There are no artwork uploads, analytics, or CDN runtime assets. The site origin owns IndexedDB data. The external Pixel Sketching App link opens a separate site, verified as reachable, and its editor was untouched.

## Limits and remaining release checks

Canvas Studio has a single raster surface. Layers, selections, crop or rescale commands, editable text objects, custom saved palettes, and cloud synchronization were outside this release. The project caps documents at 4,096 px per side, 8,388,608 pixels total, and 40 MB per source file. Session history is memory-only and can evict older entries. Physical-device pressure, palm rejection, browser eviction behavior over time, and the hosted deployment remain unverified. Simultaneous edits to the same saved document in multiple tabs can overwrite each other. Browser storage and deployments are origin-specific. Preserve valuable documents as exported files and keep the production app on a stable origin. For release, verify the chosen hostname’s Open Graph metadata and perform a short real-device pen and mobile Safari pass.
