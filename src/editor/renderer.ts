import { bounds, clip } from "./geometry.ts";
import type { Editor } from "./editor.ts";
import { displayScale, Viewport } from "./viewport.ts";

export class Renderer {
  private frame = 0;
  private context: CanvasRenderingContext2D;
  private observer: ResizeObserver;

  constructor(
    private stage: HTMLElement,
    private surface: HTMLCanvasElement,
    private paper: HTMLElement,
    readonly view: Viewport,
    private editor: Editor,
    private onViewport: () => void,
  ) {
    const ctx = surface.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D could not be initialized.");
    this.context = ctx;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(stage);
    this.watchDensity();
  }

  private watchDensity() {
    const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    query.addEventListener(
      "change",
      () => {
        this.invalidate();
        this.watchDensity();
      },
      { once: true },
    );
  }

  reset() {
    this.view.artwork = this.editor.size;
    this.resize();
    this.view.fit();
    this.changed();
  }

  private resize() {
    this.view.resize({
      width: this.stage.clientWidth,
      height: this.stage.clientHeight,
    });
    this.changed();
  }

  changed() {
    this.onViewport();
    this.invalidate();
  }

  invalidate() {
    if (!this.frame) this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw() {
    this.frame = 0;
    if (!this.editor.info) return;
    const { view, editor, surface, context } = this;
    const { width, height } = view.size;
    if (!width || !height) return;
    const dpr = displayScale(view.size, devicePixelRatio);
    const pixelWidth = Math.max(1, Math.round(width * dpr)),
      pixelHeight = Math.max(1, Math.round(height * dpr));
    if (surface.width !== pixelWidth || surface.height !== pixelHeight) {
      surface.width = pixelWidth;
      surface.height = pixelHeight;
    }
    const scaleX = pixelWidth / width,
      scaleY = pixelHeight / height;
    const { x, y } = view.offset;
    const zoom = view.zoom;
    this.paper.style.transform = `translate(${x}px,${y}px)`;
    this.paper.style.width = `${editor.size.width * zoom}px`;
    this.paper.style.height = `${editor.size.height * zoom}px`;

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, pixelWidth, pixelHeight);
    context.setTransform(
      zoom * scaleX,
      0,
      0,
      zoom * scaleY,
      x * scaleX,
      y * scaleY,
    );
    context.imageSmoothingEnabled = zoom <= 2;
    const visible = clip(
      bounds(
        view.toDocument({ x: 0, y: 0 }),
        view.toDocument({ x: width, y: height }),
        2,
      ),
      editor.size,
    );
    editor.render(context, visible);
    editor.paintPreview(context);
  }
}
