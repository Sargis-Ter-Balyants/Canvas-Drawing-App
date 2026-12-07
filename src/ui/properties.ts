import { clamp } from "../editor/geometry.ts";
import { hexRgba } from "../editor/fill.ts";
import type { Point } from "../editor/geometry.ts";
import { BRUSHES, brushGesture } from "../editor/tools.ts";
import type {
  Preset,
  ShapeMode,
  TextOptions,
  Tool,
  ToolOptions,
} from "../editor/tools.ts";
import { preference, setPreference } from "../services/storage.ts";
import {
  button,
  click,
  get,
  input,
  on,
  select,
  show,
  updateRange,
} from "./dom.ts";
import { icon } from "./icons.ts";
import { PALETTE, TOOLS } from "./layout.ts";

const descriptions: Record<Tool, string> = {
  brush: "Freehand drawing",
  pencil: "Fine, hard strokes",
  eraser: "Erase to transparency",
  fill: "Flood contiguous color",
  eyedropper: "Sample artwork color",
  line: "Straight strokes",
  rectangle: "Four-sided shapes",
  ellipse: "Circles and ellipses",
  text: "Place raster text",
  pan: "Move around the canvas",
  zoom: "Magnify the canvas",
};
const hints: Partial<Record<Tool, string>> = {
  eyedropper:
    "Click the canvas to sample a pixel. Its alpha sets the drawing opacity.",
  line: "Hold Shift to snap to 45° angles.",
  rectangle: "Hold Shift to draw a square.",
  ellipse: "Hold Shift to draw a circle.",
  pan: "Drag to move. Hold Space for temporary pan.",
  zoom: "Click to zoom in. Hold Shift or Alt to zoom out.",
};

type PropertyEvents = {
  select: (tool: Tool) => void;
  text: (point: Point, options: TextOptions) => void;
  cancelText: () => void;
  commitText: () => void;
};

export class Properties {
  tool: Tool = "brush";
  options: ToolOptions = {
    size: 24,
    opacity: 1,
    color: "#222723",
    fillColor: "#BED585",
    hardness: 1,
    pressure: true,
    smoothing: 0.18,
    glow: 0,
    tolerance: 0,
    preset: "solid",
    shapeMode: "stroke",
  };
  private savedSizes: Partial<Record<Tool, number>> = {
    pencil: 4,
    brush: 24,
    eraser: 26,
    line: 4,
    rectangle: 4,
    ellipse: 4,
  };
  private brushOpacity = 1;
  private currentText?: Point;
  private recent: string[] = [];
  private invalidHex = false;
  private previewFrame = 0;

  constructor(private events: PropertyEvents) {
    select("preset").innerHTML = Object.entries(BRUSHES)
      .map(([key, config]) => `<option value="${key}">${config.label}</option>`)
      .join("");
    for (const node of document.querySelectorAll<HTMLButtonElement>(
      "[data-tool]",
    )) {
      node.addEventListener("click", () =>
        events.select(node.dataset.tool as Tool),
      );
    }
    for (const [id, unit] of [
      ["size", " px"],
      ["opacity", "%"],
      ["tolerance", "%"],
      ["hardness", "%"],
      ["smoothing", "%"],
      ["glow", " px"],
      ["brush-glow", " px"],
    ]) {
      on(id, "input", () => {
        updateRange(id, unit);
        this.read();
      });
      updateRange(id, unit);
    }
    for (const id of [
      "shape-mode",
      "fill-color",
      "pressure",
      "font",
      "font-size",
      "font-weight",
      "text-align",
      "text-value",
    ]) {
      on(id, "input", () => this.read());
    }
    on("preset", "change", () => this.preset(select("preset").value as Preset));
    on("shape-mode", "change", () => this.visibility());
    on("color", "input", () => this.color(input("color").value, false));
    on("color", "change", () => this.color(input("color").value, true));
    on("hex", "change", () => this.applyHex());
    on("hex", "keydown", (event) => {
      if ((event as KeyboardEvent).key === "Enter") input("hex").blur();
    });
    click("color-pick", () => events.select("eyedropper"));
    click("text-cancel", events.cancelText);
    click("text-commit", events.commitText);
    this.recent = (preference("recent") || "#222723,#BED585,#F2EFE4,#80B3AA")
      .split(",")
      .filter((value) => /^#[0-9A-F]{6}$/i.test(value))
      .slice(0, 8);
    this.swatches("palette", PALETTE);
    this.swatches("recent", this.recent);
    this.setTool("brush");
    this.color(this.options.color, false);
  }

  get hasText() {
    return (
      this.currentText !== undefined &&
      get<HTMLTextAreaElement>("text-value").value.trim() !== ""
    );
  }
  get isPlacingText() {
    return this.currentText !== undefined;
  }

  private read() {
    const size = Number(input("size").value);
    this.savedSizes[this.tool] = size;
    const opacity = Number(input("opacity").value) / 100;
    if (this.tool === "brush") this.brushOpacity = opacity;
    this.options = {
      ...this.options,
      size,
      opacity,
      fillColor: input("fill-color").value.toUpperCase(),
      hardness: Number(input("hardness").value) / 100,
      pressure: input("pressure").checked,
      smoothing: Number(input("smoothing").value) / 100,
      glow: Number(input(this.tool === "brush" ? "brush-glow" : "glow").value),
      tolerance: Math.round(Number(input("tolerance").value) * 2.55),
      shapeMode: select("shape-mode").value as ShapeMode,
    };
    this.drawPreview();
    this.previewText();
  }

  setTool(tool: Tool) {
    const wasBrush = this.tool === "brush";
    this.tool = tool;
    input("size").value = String(
      this.savedSizes[tool] ?? this.savedSizes.brush ?? 24,
    );
    if (tool === "brush" && !wasBrush)
      input("opacity").value = String(Math.round(this.brushOpacity * 100));
    updateRange("size", " px");
    updateRange("opacity");
    const item = TOOLS.find((candidate) => candidate.id === tool)!;
    for (const node of document.querySelectorAll<HTMLButtonElement>(
      "[data-tool]",
    )) {
      node.setAttribute("aria-pressed", String(node.dataset.tool === tool));
    }
    get("active-tool").textContent = item.label;
    get("tool-description").textContent = descriptions[tool];
    get("tool-symbol").innerHTML = icon(tool, 23);
    get("tool-key").textContent = item.key || "";
    get("status-tool-icon").innerHTML = icon(tool, 14);
    get("status-tool").textContent = item.label;
    get("stage").dataset.tool = tool;
    this.visibility();
    this.read();
  }

  private visibility() {
    const brush = this.tool === "brush",
      drawing = brush || this.tool === "pencil" || this.tool === "eraser";
    const shape = ["line", "rectangle", "ellipse"].includes(this.tool);
    const filled =
      shape && this.tool !== "line" && select("shape-mode").value === "fill";
    show("preset-field", brush);
    show("brush-preview", drawing);
    show("brush-options", drawing);
    show(
      "hardness-field",
      brush && ["solid", "soft"].includes(this.options.preset),
    );
    show("brush-glow-field", brush);
    show("size-field", drawing || (shape && !filled));
    show(
      "opacity-field",
      drawing || shape || this.tool === "text" || this.tool === "fill",
    );
    show("shape-options", shape && this.tool !== "line");
    show("fill-color-field", select("shape-mode").value !== "stroke");
    show("glow-field", shape);
    show("text-options", this.tool === "text");
    show("fill-options", this.tool === "fill");
    const hint = hints[this.tool];
    get("tool-hint").textContent = hint || "";
    show("tool-hint", Boolean(hint));
  }

  private preset(preset: Preset) {
    const config = BRUSHES[preset];
    this.options.preset = preset;
    input("size").value = String(config.size);
    input("opacity").value = String(config.opacity * 100);
    input("hardness").value = String(config.hardness * 100);
    updateRange("size", " px");
    updateRange("opacity");
    updateRange("hardness");
    this.visibility();
    this.read();
  }

  color(value: string, remember: boolean) {
    this.invalidHex = false;
    input("hex").removeAttribute("aria-invalid");
    this.options.color = value.toUpperCase();
    input("color").value = value;
    input("hex").value = this.options.color;
    if (remember) this.remember();
    this.highlightSwatches();
    this.drawPreview();
    this.previewText();
  }

  sample(color: string, alpha: number) {
    this.color(color, true);
    input("opacity").value = String(Math.round(alpha * 100));
    updateRange("opacity");
    this.read();
    this.brushOpacity = alpha;
  }

  remember() {
    const color = this.options.color;
    if (this.recent[0] === color) return;
    this.recent = [
      color,
      ...this.recent.filter((entry) => entry !== color),
    ].slice(0, 8);
    setPreference("recent", this.recent.join(","));
    this.swatches("recent", this.recent);
    this.highlightSwatches();
  }

  private applyHex() {
    let hex = input("hex").value.trim().replace(/^#/, "");
    if (/^[a-fA-F0-9]{3}$/.test(hex))
      hex = [...hex].map((char) => char + char).join("");
    if (/^[a-fA-F0-9]{6}$/.test(hex)) this.color("#" + hex, true);
    else if (!this.invalidHex) {
      this.invalidHex = true;
      input("hex").setAttribute("aria-invalid", "true");
      input("hex").title = "Enter a 3- or 6-digit hexadecimal color.";
    }
  }

  private swatches(id: string, colors: string[]) {
    get(id).innerHTML = colors
      .map(
        (
          color,
        ) => `<button type="button" aria-label="Use ${color}" aria-pressed="false"
      data-color="${color}" title="${color}" class="palette-color" style="--swatch:${color}"></button>`,
      )
      .join("");
    for (const node of get(id).querySelectorAll<HTMLButtonElement>("button")) {
      node.addEventListener("click", () =>
        this.color(node.dataset.color!, true),
      );
    }
  }

  private highlightSwatches() {
    for (const node of document.querySelectorAll<HTMLButtonElement>(
      "[data-color]",
    )) {
      node.setAttribute(
        "aria-pressed",
        String(node.dataset.color === this.options.color),
      );
    }
  }

  placeText(point: Point) {
    this.currentText = point;
    show("text-placement", false);
    show("text-editor", true);
    get("text-value").focus({ preventScroll: true });
    this.previewText();
  }

  finishText() {
    this.currentText = undefined;
    get<HTMLTextAreaElement>("text-value").value = "";
    show("text-editor", false);
    show("text-placement", true);
  }

  private previewText() {
    if (!this.currentText) return;
    const value = get<HTMLTextAreaElement>("text-value").value;
    button("text-commit").disabled = !value.trim();
    this.events.text(this.currentText, {
      value,
      family: select("font").value,
      size: clamp(Number(input("font-size").value) || 64, 6, 480),
      weight: select("font-weight").value,
      align: select("text-align").value as CanvasTextAlign,
      color: this.options.color,
      opacity: this.options.opacity,
    });
  }

  private drawPreview() {
    if (this.previewFrame) return;
    this.previewFrame = requestAnimationFrame(() => {
      this.previewFrame = 0;
      const canvas = get<HTMLCanvasElement>("stroke-preview"),
        context = canvas.getContext("2d");
      const preview = get("brush-preview");
      if (!context || preview.hidden) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      const eraser = this.tool === "eraser";
      const [r, g, b] = hexRgba(this.options.color);
      preview.dataset.preview = eraser
        ? "erase"
        : r * 0.21 + g * 0.72 + b * 0.07 < 129
          ? "light"
          : "dark";
      if (eraser) {
        context.fillStyle = "#626e58";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      const options = {
        ...this.options,
        size: Math.min(66, this.options.size * 1.4),
        pressure: false,
      };
      const scratch = previewScratch;
      scratch.clearRect(0, 0, 480, 120);
      const gesture = brushGesture(
        scratch,
        { width: 480, height: 120 },
        { x: 55, y: 77, pressure: 1 },
        options,
        this.tool,
      );
      for (let i = 1; i <= 64; i++) {
        const t = i / 64;
        gesture.update(
          {
            x: 55 + t * 370,
            y: 68 + Math.sin(t * 3.4 * Math.PI + 0.4) * (17 + t * 7),
            pressure: 1,
          },
          false,
        );
      }
      context.save();
      context.globalAlpha = this.options.opacity;
      context.globalCompositeOperation = eraser
        ? "destination-out"
        : "source-over";
      context.drawImage(scratch.canvas, 0, 0);
      context.restore();
    });
  }
}

const previewCanvas = document.createElement("canvas");
previewCanvas.width = 480;
previewCanvas.height = 120;
const previewScratch = previewCanvas.getContext("2d")!;
