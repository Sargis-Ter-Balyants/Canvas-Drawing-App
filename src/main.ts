import "./ui/styles.css";
import {
  docTitle,
  makeDocument,
  raster,
  validateSize,
} from "./editor/document.ts";
import type { DocumentInfo, SavedDocument } from "./editor/document.ts";
import { Editor } from "./editor/editor.ts";
import { EXAMPLE_TITLE, quietOrbit } from "./editor/example.ts";
import { inside } from "./editor/geometry.ts";
import type { Point } from "./editor/geometry.ts";
import { PointerInput } from "./editor/input.ts";
import { Renderer } from "./editor/renderer.ts";
import type { Tool } from "./editor/tools.ts";
import { Viewport } from "./editor/viewport.ts";
import {
  artworkBlob,
  canvasBlob,
  decodeImage,
  download,
  filename,
} from "./services/images.ts";
import type { ImageMime } from "./services/images.ts";
import { Session } from "./services/session.ts";
import { preference, setPreference, Storage } from "./services/storage.ts";
import {
  ask,
  button,
  click,
  dialog,
  get,
  input,
  on,
  select,
  show,
  showDialog,
  updateRange,
} from "./ui/dom.ts";
import { icon } from "./ui/icons.ts";
import { layout, TOOLS } from "./ui/layout.ts";
import { Properties } from "./ui/properties.ts";

get("app").innerHTML = layout();
for (const cancel of document.querySelectorAll("[data-dialog-cancel]")) {
  cancel.addEventListener("click", () =>
    cancel.closest("dialog")?.close("cancel"),
  );
}
const stage = get("stage");
const storage = new Storage();
const view = new Viewport();
let ready = false,
  transitioning = false;
let toastTimer = 0,
  cursorFrame = 0;
let fillJob: AbortController | undefined;
let fillTask: Promise<void> | undefined;
let leaving = false;
let cursorState: { point?: Point; pressure?: number; tool?: Tool } = {};
let panelOpen = false;
const compact = matchMedia("(max-width: 860px)");

const editor = new Editor({
  render: () => renderer.invalidate(),
  change: () => {
    session.update();
    updateHistory();
  },
});
const renderer = new Renderer(
  stage,
  get<HTMLCanvasElement>("surface"),
  get("paper"),
  view,
  editor,
  updateViewport,
);
const props = new Properties({
  select: chooseTool,
  text: (point, options) => editor.text(point, options),
  cancelText,
  commitText() {
    if (!props.hasText) return;
    editor.commitPreview();
    props.remember();
    props.finishText();
    stage.focus({ preventScroll: true });
    if (compact.matches) setPanel(false);
    toast("Text placed");
  },
});
const session = new Session(editor, storage, status);
const pointer = new PointerInput(stage, view, editor, {
  options: () => ({ tool: props.tool, settings: props.options }),
  canStart: () => ready && !transitioning && !fillJob,
  beforePaint: cancelText,
  point(tool, target, position, wide) {
    if (tool === "zoom") {
      view.zoomAt(view.zoom * (wide ? 1 / 1.3 : 1.3), position);
      renderer.changed();
    }
    if (!inside(target, editor.size)) return;
    if (tool === "fill") {
      fillTask = fillArtwork(target);
    } else if (tool === "eyedropper") {
      const sample = editor.sample(target);
      if (sample) {
        props.sample(sample.color, sample.alpha);
        toast(
          sample.alpha === 0
            ? "Sampled a transparent pixel"
            : `Sampled ${sample.color} · ${Math.round(sample.alpha * 100)}% opacity`,
        );
      }
    } else if (tool === "text") {
      setPanel(true);
      props.placeText(target);
    }
  },
  cursor: queueCursor,
  viewport: () => renderer.changed(),
});

function chooseTool(tool: Tool) {
  if (!ready || transitioning) return;
  fillJob?.abort();
  pointer.cancel();
  if (tool !== props.tool) cancelText();
  props.setTool(tool);
  updateCursor();
}

async function fillArtwork(point: Point) {
  const job = new AbortController();
  fillJob = job;
  stage.setAttribute("aria-busy", "true");
  show("working", true);
  try {
    await editor.fill(point, { ...props.options }, job.signal);
    if (!job.signal.aborted) props.remember();
  } catch (error) {
    report(error);
  } finally {
    if (fillJob === job) {
      fillJob = undefined;
      fillTask = undefined;
      stage.removeAttribute("aria-busy");
      show("working", false);
    }
  }
}

function cancelText() {
  if (!props.isPlacingText) return;
  editor.cancel();
  props.finishText();
}

function status(text: string, tone = "") {
  const state = get("save-state");
  state.dataset.tone = tone;
  state.querySelector("span")!.textContent = text;
  state.title = text;
  if (tone === "error")
    get("save").title = "Storage write failed. Select Save to retry.";
  else get("save").title = "Save";
}

function toast(message: string, tone = "") {
  clearTimeout(toastTimer);
  const notice = get("toast");
  notice.textContent = message;
  notice.dataset.tone = tone;
  notice.hidden = false;
  toastTimer = window.setTimeout(() => {
    notice.hidden = true;
  }, 4200);
}

function report(error: unknown) {
  toast(
    error instanceof Error
      ? error.message
      : "The browser could not complete the operation.",
    "error",
  );
}

function updateHistory() {
  button("undo").disabled = !editor.history.canUndo;
  button("redo").disabled = !editor.history.canRedo;
}

function updateViewport() {
  get("zoom-value").textContent = `${Math.round(view.zoom * 100)}%`;
  button("zoom-in").disabled = view.zoom >= 16;
  button("zoom-out").disabled = view.zoom <= 0.04;
  queueCursor();
}

function queueCursor(point?: Point, pressure?: number, tool?: Tool) {
  if (arguments.length) cursorState = { point, pressure, tool };
  if (!cursorFrame) cursorFrame = requestAnimationFrame(updateCursor);
}

function updateCursor() {
  cursorFrame = 0;
  const { point, pressure = 1, tool = props.tool } = cursorState;
  const cursor = get("cursor"),
    coords = get("coordinates");
  const target = point && view.toDocument(point);
  const visible = Boolean(ready && target && inside(target, editor.size));
  coords.textContent =
    visible && target ? `${Math.floor(target.x)}, ${Math.floor(target.y)}` : "";
  const nib =
    visible && !pointer.space && ["pencil", "brush", "eraser"].includes(tool);
  cursor.hidden = !nib;
  stage.classList.toggle("nib-visible", nib);
  if (!nib || !point) return;
  const size =
    props.options.size *
    view.zoom *
    (props.options.pressure ? 0.22 + 0.78 * pressure : 1);
  const preset = tool === "brush" ? props.options.preset : "solid";
  cursor.dataset.preset = preset;
  cursor.style.width = `${Math.max(3, size)}px`;
  cursor.style.height = `${Math.max(3, size * (preset === "calligraphy" ? 0.175 : ["marker", "roller"].includes(preset) ? 0.45 : 1))}px`;
  cursor.style.left = `${point.x}px`;
  cursor.style.top = `${point.y}px`;
}

function setTheme(light: boolean) {
  document.documentElement.dataset.theme = light ? "light" : "dark";
  input("light").checked = light;
  const theme = button("theme"),
    label = light ? "Dark theme" : "Light theme";
  theme.innerHTML = icon(light ? "moon" : "sun");
  theme.title = label;
  theme.setAttribute("aria-label", label);
  document
    .querySelector("meta[name=theme-color]")
    ?.setAttribute("content", light ? "#f6f6f1" : "#1b1d20");
  setPreference("theme", light ? "light" : "dark");
}

function checker(enabled: boolean) {
  input("checker").checked = enabled;
  get("paper").classList.toggle("checker", enabled);
  setPreference("checker", String(enabled));
}

function setPanel(value: boolean) {
  panelOpen = value;
  get("inspector").classList.toggle("is-open", value);
  button("panel-toggle").setAttribute(
    "aria-expanded",
    String(!compact.matches || value),
  );
}

function load(
  info: DocumentInfo,
  image?: CanvasImageSource,
  saved = false,
  dirty = false,
  example = false,
) {
  fillJob?.abort();
  pointer.cancel();
  cancelText();
  editor.load(info, image, example ? quietOrbit : undefined);
  input("title").value = info.title;
  const dimensions = `${info.width} × ${info.height}`;
  get("dimensions").textContent = `${dimensions} px`;
  get("inspector-dimensions").textContent = `${dimensions} pixels`;
  session.reset(saved, dirty);
  updateHistory();
  renderer.reset();
}

async function restore(record: SavedDocument) {
  const bitmap = await decodeImage(record.artwork);
  try {
    if (bitmap.width !== record.width || bitmap.height !== record.height)
      throw new Error("The saved artwork dimensions are invalid.");
    const { id, title, width, height, background } = record;
    load({ id, title, width, height, background }, bitmap, true);
  } finally {
    bitmap.close();
  }
}

function loadExample(dirty = false) {
  load(
    makeDocument(EXAMPLE_TITLE, 1200, 900, null),
    undefined,
    false,
    dirty,
    true,
  );
}

async function boot() {
  get("studio").inert = true;
  setTheme(preference("theme") === "light");
  checker(preference("checker") !== "false");
  input("autosave").checked = session.autosave;
  setPanel(false);
  let startupError: unknown;
  try {
    await storage.migrate();
  } catch (error) {
    startupError = error;
  }
  try {
    const saved = await storage.last();
    if (saved) await restore(saved);
    else loadExample();
  } catch (error) {
    startupError ??= error;
    loadExample();
  }
  if (startupError) report(startupError);
  get("studio").inert = false;
  ready = true;
  canvasBlob(raster(1, 1).canvas, "image/webp").catch(() => {
    select("export-type").querySelector('option[value="image/webp"]')?.remove();
  });
}

async function save() {
  if (!ready || transitioning) return;
  normalizeTitle();
  if (await session.save()) toast("Saved on this device");
  else
    toast("The local save failed. You can still export your artwork.", "error");
}

function updateTitle() {
  const title = docTitle(input("title").value);
  if (editor.info.title !== title) {
    editor.info.title = title;
    session.update();
  }
}

function normalizeTitle() {
  updateTitle();
  input("title").value = editor.info.title;
}

async function replace(
  action: () => void | Promise<void>,
  leavingPage = false,
) {
  if (!ready || transitioning) return;
  transitioning = true;
  session.pause();
  if (!leavingPage) fillJob?.abort();
  pointer.cancel();
  try {
    if (leavingPage) await fillTask;
    await session.flush();
    normalizeTitle();
    session.pause();
    if (session.dirty || props.hasText) {
      get("unsaved-message").textContent = props.hasText
        ? "This document has unplaced text. Save to place the text and keep a local copy."
        : `“${editor.info.title}” has unsaved changes.`;
      get("unsaved-hint").textContent = leavingPage
        ? "Save a local copy before returning to AllMighties."
        : "Save a local copy before switching documents.";
      const answer = await ask("unsaved-dialog");
      if (answer === "cancel") return;
      if (answer === "confirm") {
        if (props.hasText) {
          editor.commitPreview();
          props.finishText();
        }
        if (!(await session.save()))
          throw new Error(
            "The local save failed. Your current document is still open.",
          );
      }
    }
    await action();
  } catch (error) {
    if (dialog("open-dialog").open)
      formError(
        "open-error",
        error instanceof Error ? error.message : "Opening failed.",
      );
    else report(error);
  } finally {
    transitioning = false;
    if (!leaving) session.schedule();
  }
}

function onForm(id: string, action: () => void | Promise<void>) {
  dialog(id)
    .querySelector("form")!
    .addEventListener("submit", (event) => {
      if ((event.submitter as HTMLButtonElement | null)?.value === "cancel")
        return;
      event.preventDefault();
      void action();
    });
}

function formError(id: string, message = "") {
  get(id).textContent = message;
  show(id, Boolean(message));
}

function newDialog() {
  if (transitioning) return;
  formError("new-error");
  showDialog("new-dialog");
}

function setOrientation() {
  if (Number(input("new-width").value) !== Number(input("new-height").value)) {
    select("orientation").value =
      Number(input("new-width").value) > Number(input("new-height").value)
        ? "landscape"
        : "portrait";
  }
}

on("new-preset", "change", () => {
  const preset = select("new-preset").value;
  if (preset === "custom") return;
  const [width, height] = preset.split("x");
  input("new-width").value = width;
  input("new-height").value = height;
  setOrientation();
});
on("orientation", "change", () => {
  const width = input("new-width"),
    height = input("new-height");
  const shouldSwap =
    (select("orientation").value === "landscape" &&
      Number(width.value) < Number(height.value)) ||
    (select("orientation").value === "portrait" &&
      Number(width.value) > Number(height.value));
  if (shouldSwap) [width.value, height.value] = [height.value, width.value];
});
for (const id of ["new-width", "new-height"])
  on(id, "input", () => {
    select("new-preset").value = "custom";
    setOrientation();
  });
on("new-background", "change", () =>
  show("background-color-field", select("new-background").value === "custom"),
);
onForm("new-dialog", async () => {
  try {
    const { width, height } = validateSize(
      Number(input("new-width").value),
      Number(input("new-height").value),
    );
    const selection = select("new-background").value;
    const background =
      selection === "transparent"
        ? null
        : selection === "custom"
          ? input("background-color").value
          : "#ffffff";
    const info = makeDocument(
      input("new-title").value,
      width,
      height,
      background,
    );
    await replace(() => {
      dialog("new-dialog").close();
      load(info, undefined, false, true);
      toast("New document created");
    });
  } catch (error) {
    formError("new-error", (error as Error).message);
  }
});

async function listDocuments() {
  const list = get("saved-list");
  list.textContent = "Loading saved documents…";
  try {
    const entries = await storage.list();
    if (!entries.length) {
      list.textContent = "No saved documents yet.";
      return;
    }
    const rows = entries.map((entry) => {
      const row = document.createElement("div");
      row.className = "saved-row";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "button saved-document";
      open.innerHTML = icon("file");
      const detail = document.createElement("span"),
        name = document.createElement("strong"),
        info = document.createElement("small");
      name.textContent = entry.title;
      info.textContent = `${entry.width} × ${entry.height} · ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(entry.updated)}`;
      detail.append(name, info);
      open.append(detail);
      open.addEventListener("click", () => {
        if (entry.id === editor.info.id) {
          dialog("open-dialog").close();
          return;
        }
        void replace(async () => {
          const record = await storage.find(entry.id);
          if (!record)
            throw new Error("That saved document is no longer available.");
          await restore(record);
          dialog("open-dialog").close();
          try {
            await storage.select(record.id);
          } catch (error) {
            report(error);
          }
        });
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button square";
      remove.innerHTML = icon("trash", 16);
      remove.title = `Delete saved copy of ${entry.title}`;
      remove.setAttribute("aria-label", remove.title);
      remove.addEventListener(
        "click",
        () => void deleteSaved(entry.id, entry.title),
      );
      row.append(open, remove);
      return row;
    });
    list.replaceChildren(...rows);
  } catch {
    list.textContent =
      "Saved documents are unavailable in this browser. You can still import an image.";
  }
}

async function deleteSaved(id: string, title: string) {
  if (transitioning) return;
  transitioning = true;
  session.pause();
  try {
    get("delete-message").textContent =
      `Remove “${title}” from this browser’s saved documents?${id === editor.info.id ? " Your open artwork will stay in the editor." : ""}`;
    if ((await ask("delete-dialog")) !== "confirm") {
      session.schedule();
      return;
    }
    await session.flush();
    await storage.delete(id);
    if (id === editor.info.id) session.detachSavedCopy();
    else session.schedule();
    toast("Saved copy deleted");
    await listDocuments();
  } catch (error) {
    report(error);
    session.schedule();
  } finally {
    transitioning = false;
  }
}

async function importFile(file: File) {
  formError("open-error");
  await replace(async () => {
    const bitmap = await decodeImage(file);
    try {
      const title = file.name.replace(/\.[^.]*$/, "");
      load(
        makeDocument(title, bitmap.width, bitmap.height, null),
        bitmap,
        false,
        true,
      );
      dialog("open-dialog").close();
      toast("Image imported");
    } finally {
      bitmap.close();
    }
  });
}

function exportFields() {
  const type = select("export-type").value;
  show("export-quality-field", type !== "image/png");
  show("export-background-field", type === "image/jpeg");
}
on("export-type", "change", exportFields);
on("quality", "input", () => updateRange("quality"));
updateRange("quality");
onForm("export-dialog", async () => {
  const submit = dialog("export-dialog").querySelector<HTMLButtonElement>(
    "button[value=confirm]",
  )!;
  if (submit.disabled) return;
  submit.disabled = true;
  formError("export-error");
  try {
    const type = select("export-type").value as ImageMime;
    const blob = await artworkBlob(
      editor.canvas,
      type,
      Number(input("quality").value) / 100,
      input("export-background").value,
    );
    download(blob, filename(input("export-name").value, type));
    dialog("export-dialog").close();
    toast("Artwork exported");
  } catch (error) {
    formError("export-error", (error as Error).message);
  } finally {
    submit.disabled = false;
  }
});

function step(direction: "undo" | "redo") {
  fillJob?.abort();
  pointer.cancel();
  cancelText();
  editor.step(direction);
}
function zoomBy(factor: number) {
  if (pointer.busy) return;
  view.zoomAt(view.zoom * factor);
  renderer.changed();
}
function actual() {
  if (!pointer.busy) {
    view.zoomAt(1);
    renderer.changed();
  }
}
function fit() {
  if (!pointer.busy) {
    view.fit();
    renderer.changed();
  }
}

click("new", newDialog);
click("open", () => {
  if (!transitioning) {
    formError("open-error");
    showDialog("open-dialog");
    void listDocuments();
  }
});
click("open-file", () => input("file").click());
on("file", "change", () => {
  const file = input("file").files?.[0];
  input("file").value = "";
  if (file) void importFile(file);
});
click("example", () =>
  replace(() => {
    dialog("open-dialog").close();
    loadExample(true);
  }),
);
const backLink = get<HTMLAnchorElement>("allmighties-back");
backLink.addEventListener("click", (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  void replace(() => {
    leaving = true;
    window.location.assign(backLink.href);
  }, true);
});
click("save", save);
click("undo", () => step("undo"));
click("redo", () => step("redo"));
click("clear", () => {
  fillJob?.abort();
  pointer.cancel();
  cancelText();
  editor.clear();
  toast("Canvas cleared. Undo to restore.");
});
click("export", () => {
  normalizeTitle();
  input("export-name").value = editor.info.title;
  get("export-dimensions").textContent =
    `Original resolution · ${editor.size.width} × ${editor.size.height} px`;
  formError("export-error");
  exportFields();
  showDialog("export-dialog");
});
click("settings", () => showDialog("settings-dialog"));
click("shortcuts", () => showDialog("shortcuts-dialog"));
click("settings-shortcuts", () => showDialog("shortcuts-dialog"));
click("theme", () =>
  setTheme(document.documentElement.dataset.theme !== "light"),
);
click("zoom-in", () => zoomBy(1.25));
click("zoom-out", () => zoomBy(0.8));
click("actual", actual);
click("fit", fit);
if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
  const fullscreen = button("fullscreen");
  fullscreen.hidden = false;
  click("fullscreen", async () => {
    if (pointer.busy) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast("Fullscreen is unavailable right now.", "error");
    }
  });
  document.addEventListener("fullscreenchange", () => {
    const active = Boolean(document.fullscreenElement);
    const label = active ? "Exit fullscreen" : "Fullscreen";
    fullscreen.innerHTML = `${icon(active ? "collapse" : "expand", 16)}<span>${label}</span>`;
  });
}
click("panel-toggle", () => setPanel(!panelOpen));
click("panel-close", () => {
  setPanel(false);
  button("panel-toggle").focus();
});
button("panel-toggle").setAttribute("aria-controls", "inspector");
on("checker", "input", () => checker(input("checker").checked));
on("autosave", "input", () => session.setAutosave(input("autosave").checked));
on("light", "input", () => setTheme(input("light").checked));
on("title", "input", updateTitle);
on("title", "change", normalizeTitle);
on("title", "keydown", (event) => {
  if ((event as KeyboardEvent).key === "Enter") input("title").blur();
});
compact.addEventListener("change", () => setPanel(false));

window.addEventListener("keydown", (event) => {
  if (!ready || document.querySelector("dialog[open]")) return;
  const target = event.target as HTMLElement | null;
  const typing =
    target?.matches("input,textarea,select,[contenteditable]") ||
    target?.isContentEditable;
  if (event.key === "Escape") {
    if (typing && target?.id !== "text-value") return;
    fillJob?.abort();
    pointer.cancel();
    cancelText();
    return;
  }
  if (typing || transitioning || event.isComposing) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key === "z" || key === "y") {
      event.preventDefault();
      step(key === "y" || event.shiftKey ? "redo" : "undo");
    }
    if (key === "s") {
      event.preventDefault();
      void save();
    }
    return;
  }
  if (event.altKey) return;
  if (key === " " && !target?.closest("button,a,summary")) {
    event.preventDefault();
    pointer.space = true;
    stage.classList.add("space-pan");
    queueCursor();
  }
  if (key === "+" || key === "=") zoomBy(1.25);
  if (key === "-" || key === "−") zoomBy(0.8);
  if (key === "0") fit();
  if (key === "1") actual();
  const selected = TOOLS.find((tool) => tool.key?.toLowerCase() === key);
  if (selected) chooseTool(selected.id);
});

window.addEventListener("keyup", (event) => {
  if (event.key === " ") {
    pointer.space = false;
    stage.classList.remove("space-pan");
    queueCursor();
  }
});
window.addEventListener("blur", () => stage.classList.remove("space-pan"));
window.addEventListener("pageshow", () => {
  if (leaving) {
    leaving = false;
    session.schedule();
  }
});
window.addEventListener("beforeunload", (event) => {
  if (!leaving && (session.dirty || props.hasText)) {
    event.preventDefault();
    event.returnValue = "";
  }
});

void boot();
