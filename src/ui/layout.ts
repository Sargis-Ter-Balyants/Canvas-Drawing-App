import { icon } from "./icons.ts";
import type { Icon } from "./icons.ts";
import type { Tool } from "../editor/tools.ts";

export const TOOL_GROUPS: { id: Tool; label: string; key?: string }[][] = [
  [
    { id: "pencil", label: "Pencil", key: "P" },
    { id: "brush", label: "Brush", key: "B" },
    { id: "eraser", label: "Eraser", key: "E" },
  ],
  [
    { id: "fill", label: "Paint bucket", key: "G" },
    { id: "eyedropper", label: "Eyedropper", key: "I" },
  ],
  [
    { id: "line", label: "Line", key: "L" },
    { id: "rectangle", label: "Rectangle", key: "R" },
    { id: "ellipse", label: "Ellipse", key: "O" },
    { id: "text", label: "Text", key: "T" },
  ],
  [
    { id: "pan", label: "Pan", key: "H" },
    { id: "zoom", label: "Zoom", key: "Z" },
  ],
];

export const TOOLS = TOOL_GROUPS.flat();
export const PALETTE = [
  "#222723",
  "#F2EFE4",
  "#BED585",
  "#E6AB71",
  "#E78B80",
  "#B9A6E8",
  "#567A9E",
  "#80B3AA",
  "#49574C",
  "#ABA38D",
  "#E5D275",
  "#CC7750",
  "#AF5D73",
  "#7563AB",
  "#344864",
  "#487C69",
];

function button(
  id: string,
  image: Icon,
  label: string,
  css = "",
  visible = false,
) {
  return `<button type="button" class="button ${css}" id="${id}" title="${label}" aria-label="${label}">${icon(image)}${visible ? `<span>${label}</span>` : ""}</button>`;
}

function toggle(id: string, label: string, checked = false) {
  return `<label class="toggle"><span>${label}</span><input type="checkbox" id="${id}" ${checked ? "checked" : ""}><span class="switch" aria-hidden="true"></span></label>`;
}

function range(
  id: string,
  label: string,
  min: number,
  max: number,
  value: number,
  unit = "%",
) {
  return `<label class="range-field" for="${id}"><span>${label}</span><output id="${id}-value" for="${id}">${value}${unit}</output><input id="${id}" type="range" min="${min}" max="${max}" value="${value}"></label>`;
}

function dialog(id: string, title: string, content: string, footer = "") {
  return `<dialog id="${id}" aria-labelledby="${id}-title"><form method="dialog">
    <header class="dialog-header"><h2 id="${id}-title">${title}</h2><button class="button square" type="button" data-dialog-cancel aria-label="Close ${title}">${icon("close")}</button></header>
    <div class="dialog-body">${content}</div>${footer ? `<footer class="dialog-footer">${footer}</footer>` : ""}
  </form></dialog>`;
}

const cancel =
  '<button class="button secondary" type="button" data-dialog-cancel>Cancel</button>';
const confirm = (label: string) =>
  `<button class="button primary" value="confirm">${label}</button>`;

export function layout() {
  return `
  <div class="studio" id="studio">
    <header class="app-bar">
      <div class="brand" aria-label="Canvas Studio"><img src="${import.meta.env.BASE_URL}brand/mark.svg" width="36" height="36" alt=""><span>Canvas <strong>Studio</strong></span></div>
      <div class="document-title">
        ${icon("file", 16)}<label class="sr-only" for="title">Document title</label><input id="title" value="Untitled sketch" maxlength="80" autocomplete="off" spellcheck="false">
      </div>
      <div class="head-actions" role="group" aria-label="Document actions">
        ${button("new", "new", "New", "head-action", true)}${button("open", "open", "Open", "head-action", true)}${button("save", "save", "Save", "head-action", true)}
      </div>
      <div class="history-actions" role="group" aria-label="History">
        ${button("undo", "undo", "Undo", "square")}${button("redo", "redo", "Redo", "square")}
      </div>
      <span id="save-state" class="save-state" role="status"><i></i><span>Opening…</span></span>
      <div class="utility-actions">
        ${button("theme", "sun", "Light theme", "square theme-button")}${button("settings", "settings", "Settings", "square")}
        ${button("export", "export", "Export", "primary export-button", true)}
      </div>
      <a
        class="allmighties-back"
        href="https://www.allmighties.com/"
        aria-label="Back to AllMighties"
        title="Back to AllMighties"
        id="allmighties-back"
      ></a>
    </header>
    <nav class="tool-rail" aria-label="Drawing tools">
      <div class="rail-tools">${TOOL_GROUPS.map(
        (group) =>
          `<div class="tool-group">${group
            .map(
              ({ id, label, key }) => `
        <button type="button" class="tool" data-tool="${id}" aria-pressed="false" aria-label="${label}" title="${label}${key ? ` (${key})` : ""}" ${key ? `aria-keyshortcuts="${key}"` : ""}>${icon(id, 20)}</button>`,
            )
            .join("")}</div>`,
      ).join("")}</div>
      <div class="rail-bottom">${button("shortcuts", "keyboard", "Keyboard shortcuts", "square")}</div>
    </nav>
    <main class="workspace" aria-label="Drawing workspace">
      <button id="fullscreen" class="button workspace-fullscreen" type="button" hidden>${icon("expand", 16)}<span>Fullscreen</span></button>
      <div id="stage" class="stage" tabindex="0" aria-label="Drawing canvas" aria-describedby="canvas-help">
        <span class="sr-only" id="canvas-help">Draw with a mouse, touch, or pen. Freehand drawing requires a pointing device. Use the surrounding controls to change tools, open and export artwork.</span>
        <div id="paper" class="paper" aria-hidden="true"></div>
        <canvas id="surface" aria-hidden="true"></canvas>
        <div id="cursor" class="cursor" hidden aria-hidden="true"></div>
      </div>
      <div class="workspace-controls" role="group" aria-label="Canvas zoom">
        ${button("zoom-out", "minus", "Zoom out", "square")}
        <button id="actual" class="button zoom-value" title="Actual size (100%)" aria-label="Actual size (100%)"><span id="zoom-value">100%</span>${icon("chevron", 12)}</button>
        ${button("zoom-in", "plus", "Zoom in", "square")}
        <span class="control-divider"></span>
        ${button("fit", "fit", "Fit to screen", "square")}
      </div>
      ${button("panel-toggle", "settings", "Properties", "square panel-toggle")}
    </main>
    <aside class="inspector" id="inspector" aria-label="Properties">
      <header class="inspector-header"><h1>Properties</h1>${button("panel-close", "close", "Close properties", "square panel-close")}</header>
      <section class="inspector-section tool-section">
        <div class="tool-card"><span class="tool-symbol" id="tool-symbol"></span><div><h2 id="active-tool">Brush</h2><span id="tool-description">Freehand drawing</span></div><kbd id="tool-key">B</kbd></div>
        <div id="brush-preview" class="brush-preview"><canvas id="stroke-preview" aria-label="Brush stroke preview" role="img" width="480" height="120"></canvas></div>
        <label id="preset-field" class="field inline-field"><span>Preset</span><select id="preset"></select></label>
        <div id="size-field">${range("size", "Size", 1, 160, 24, " px")}</div>
        <div id="opacity-field">${range("opacity", "Opacity", 0, 100, 100)}</div>
        <div id="fill-options" hidden>${range("tolerance", "Color tolerance", 0, 100, 0)}</div>
        <div id="shape-options" hidden>
          <label id="shape-mode-field" class="field inline-field"><span>Shape</span><select id="shape-mode"><option value="stroke">Outline</option><option value="fill">Fill</option><option value="both">Fill and outline</option></select></label>
          <label id="fill-color-field" class="field inline-field"><span>Fill color</span><input type="color" id="fill-color" value="#BED585"></label>
        </div>
        <details id="brush-options"><summary>Brush settings</summary>
          <div class="details-body">
            <div id="hardness-field">${range("hardness", "Hardness", 0, 100, 100)}</div>
            ${range("smoothing", "Smoothing", 0, 100, 18)}
            ${toggle("pressure", "Pen pressure", true)}
            <div id="brush-glow-field">${range("brush-glow", "Glow", 0, 24, 0, " px")}</div>
          </div>
        </details>
        <div id="glow-field" hidden>${range("glow", "Glow", 0, 40, 0, " px")}</div>
        <div id="text-options" hidden>
          <p id="text-placement" class="hint">Tap or click the canvas to place text.</p>
          <div id="text-editor" hidden>
            <label class="field"><span>Content</span><textarea id="text-value" rows="3" maxlength="1200" placeholder="Type your text"></textarea></label>
            <div class="field-pair">
              <label class="field"><span>Font</span><select id="font"><option value="system-ui">Sans serif</option><option value="Georgia">Serif</option><option value="monospace">Mono</option></select></label>
              <label class="field"><span>Size (px)</span><input type="number" id="font-size" value="64" min="6" max="480"></label>
            </div>
            <div class="field-pair">
              <label class="field"><span>Weight</span><select id="font-weight"><option value="400">Regular</option><option value="700">Bold</option></select></label>
              <label class="field"><span>Alignment</span><select id="text-align"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
            </div>
            <div class="form-actions"><button id="text-cancel" type="button" class="button secondary">Cancel</button><button id="text-commit" type="button" class="button primary" disabled>Place text</button></div>
            <p class="hint">Placed text becomes part of the raster artwork.</p>
          </div>
        </div>
        <p id="tool-hint" class="hint" hidden></p>
      </section>
      <section class="inspector-section color-section" aria-label="Color">
        <div class="section-heading"><h2>Color</h2>${icon("palette", 16)}</div>
        <div class="color-field">
          <label class="color-swatch"><span class="sr-only">Drawing color</span><input type="color" id="color" value="#222723"></label>
          <label class="hex-control"><span>HEX</span><input id="hex" aria-label="Hex color" value="#222723" maxlength="7" spellcheck="false" autocomplete="off"></label>
          ${button("color-pick", "eyedropper", "Pick color from canvas", "square")}
        </div>
        <h3>Palette</h3><div class="palette" id="palette"></div>
        <h3>Recent</h3><div class="palette recent" id="recent"></div>
      </section>
      <section class="inspector-section document-section">
        <details><summary>Document</summary><div class="details-body">
          <div id="inspector-dimensions" class="document-dimensions"></div>
          ${toggle("checker", "Transparency checkerboard", true)}
          ${button("clear", "trash", "Clear artwork", "secondary clear-button", true)}
        </div></details>
      </section>
    </aside>
    <footer class="status-bar">
      <span class="status-tool"><span id="status-tool-icon">${icon("brush", 14)}</span><span id="status-tool">Brush</span></span>
      <span id="dimensions"></span>
      <span id="coordinates" aria-hidden="true"></span>
      <span id="working" role="status" hidden>Filling…</span>
      <span class="status-spacer"></span>
      <span class="local-note"><i></i> Local workspace</span>
    </footer>
  </div>
  <div id="toast" role="status" class="toast" hidden></div>
  ${dialog(
    "new-dialog",
    "New document",
    `
    <label class="field"><span>Title</span><input id="new-title" maxlength="80" value="Untitled sketch" autofocus required></label>
    <label class="field"><span>Preset</span><select id="new-preset">
      <option value="1200x900">Sketch · 1200 × 900</option><option value="1080x1080">Square · 1080 × 1080</option>
      <option value="1920x1080">HD · 1920 × 1080</option><option value="2000x2828">A-series portrait · 2000 × 2828</option>
      <option value="2048x1536">Large sketch · 2048 × 1536</option><option value="custom">Custom</option></select></label>
    <div class="field-pair"><label class="field"><span>Width (px)</span><input type="number" id="new-width" min="1" max="4096" value="1200" required></label>
    <label class="field"><span>Height (px)</span><input type="number" id="new-height" min="1" max="4096" value="900" required></label></div>
    <label class="field"><span>Orientation</span><select id="orientation"><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
    <label class="field"><span>Background</span><select id="new-background"><option value="white">White</option><option value="transparent">Transparent</option><option value="custom">Color</option></select></label>
    <label class="field inline-field" id="background-color-field" hidden><span>Background color</span><input type="color" id="background-color" value="#F2EFE4"></label>
    <p class="form-error" id="new-error" role="alert" hidden></p>
  `,
    cancel + confirm("Create document"),
  )}
  ${dialog(
    "open-dialog",
    "Open document",
    `
    <button type="button" class="button secondary open-file" id="open-file">${icon("image")} Import image<span>PNG, JPEG, WebP</span></button>
    <input type="file" id="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" hidden>
    <p class="form-error" id="open-error" role="alert" hidden></p>
    <h3 class="gallery-heading">Saved on this device</h3><div id="saved-list" class="saved-list"></div>
    <button type="button" class="button secondary open-file" id="example">${icon("file")} Open Quiet Orbit<span>Example</span></button>
  `,
  )}
  ${dialog(
    "export-dialog",
    "Export artwork",
    `
    <label class="field"><span>Filename</span><input id="export-name" maxlength="80" autofocus required></label>
    <label class="field"><span>Format</span><select id="export-type"><option value="image/png">PNG · transparency</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>
    <div id="export-quality-field" hidden>${range("quality", "Quality", 1, 100, 92)}</div>
    <label id="export-background-field" class="field inline-field" hidden><span>JPEG background</span><input type="color" id="export-background" value="#ffffff"></label>
    <p id="export-dimensions" class="hint"></p>
    <p class="form-error" id="export-error" role="alert" hidden></p>
  `,
    cancel + confirm("Download"),
  )}
  ${dialog(
    "settings-dialog",
    "Settings",
    `
    ${toggle("autosave", "Autosave to this browser", true)}${toggle("light", "Light interface")}
    <button id="settings-shortcuts" type="button" class="button secondary settings-link">${icon("keyboard")} Keyboard shortcuts</button>
    <a class="button secondary settings-link" href="https://pixel-sketching-app.netlify.app/" target="_blank" rel="noopener noreferrer">${icon("external")} Pixel Sketching App</a>
  `,
  )}
  ${dialog(
    "shortcuts-dialog",
    "Keyboard shortcuts",
    `
    <dl class="shortcuts-list">
      ${TOOLS.map((tool) => `<div><dt>${tool.label}</dt><dd><kbd>${tool.key}</kbd></dd></div>`).join("")}
      <div><dt>Temporary pan</dt><dd><kbd>Space</kbd></dd></div>
      <div><dt>Temporary eraser</dt><dd><kbd>Right click</kbd></dd></div>
      <div><dt>Undo</dt><dd><kbd>Ctrl / ⌘ + Z</kbd></dd></div>
      <div><dt>Redo</dt><dd><kbd>Ctrl / ⌘ + Shift + Z</kbd></dd></div>
      <div><dt>Save</dt><dd><kbd>Ctrl / ⌘ + S</kbd></dd></div>
      <div><dt>Constrain shape / angle</dt><dd><kbd>Shift</kbd></dd></div>
      <div><dt>Zoom</dt><dd><kbd>+ / −</kbd></dd></div>
      <div><dt>Fit to screen / actual size</dt><dd><kbd>0 / 1</kbd></dd></div>
      <div><dt>Cancel</dt><dd><kbd>Esc</kbd></dd></div>
    </dl><p class="hint">Freehand drawing requires a mouse, touch, or pen. The surrounding controls support keyboard navigation.</p>
  `,
  )}
  ${dialog("unsaved-dialog", "Save changes?", `<p id="unsaved-message"></p><p id="unsaved-hint" class="hint"></p>`, cancel + '<button value="discard" class="button secondary">Discard changes</button>' + confirm("Save & continue"))}
  ${dialog("delete-dialog", "Delete saved document?", `<p id="delete-message"></p>`, cancel + '<button class="button danger" value="confirm">Delete saved copy</button>')}
  `;
}
