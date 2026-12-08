import { distance, inside } from "./geometry.ts";
import type { Point } from "./geometry.ts";
import type { Editor } from "./editor.ts";
import type { Sample, Tool, ToolOptions } from "./tools.ts";
import { clientToView } from "./viewport.ts";
import type { Viewport } from "./viewport.ts";

type PointerAction = "paint" | "pan" | "point";
type Active = {
  id: number;
  action: PointerAction;
  tool: Tool;
  start: Point;
  last: Point;
  pointerType: string;
  pressure: number;
};
type Touch = { id: number; point: Point };
type InputEvents = {
  options: () => { tool: Tool; settings: ToolOptions };
  canStart: () => boolean;
  beforePaint: () => void;
  point: (
    tool: Tool,
    documentPoint: Point,
    viewPoint: Point,
    shift: boolean,
  ) => void;
  cursor: (point?: Point, pressure?: number, tool?: Tool) => void;
  viewport: () => void;
};

export class PointerInput {
  space = false;
  private active?: Active;
  private touches = new Map<number, Touch>();
  private pinch?: {
    ids: [number, number];
    document: Point;
    distance: number;
    zoom: number;
  };
  private blockTouch = false;

  constructor(
    private stage: HTMLElement,
    private view: Viewport,
    private editor: Editor,
    private events: InputEvents,
  ) {
    stage.addEventListener("pointerdown", this.down);
    stage.addEventListener("pointermove", this.move);
    stage.addEventListener("pointerup", this.up);
    stage.addEventListener("pointercancel", this.interrupt);
    stage.addEventListener("lostpointercapture", this.interrupt);
    stage.addEventListener("pointerleave", () => this.events.cursor());
    stage.addEventListener("contextmenu", (event) => event.preventDefault());
    stage.addEventListener("wheel", this.wheel, { passive: false });
    window.addEventListener("blur", () => {
      this.space = false;
      this.touches.clear();
      this.stop(true);
    });
  }

  get busy() {
    return Boolean(this.active || this.touches.size);
  }

  cancel() {
    this.stop(false);
  }

  private stop(preserveMouseStroke: boolean) {
    const active = this.active;
    this.active = undefined;
    this.pinch = undefined;
    this.blockTouch = this.touches.size > 0;
    this.stage.classList.remove("dragging");
    if (active?.action === "paint") {
      if (
        preserveMouseStroke &&
        active.pointerType === "mouse" &&
        (active.tool === "pencil" ||
          active.tool === "brush" ||
          active.tool === "eraser")
      ) {
        // An interrupted mouse drag may never deliver a usable release point.
        this.editor.commitPreview();
      } else {
        this.editor.cancel();
      }
    }
    this.events.cursor();
  }

  private down = (event: PointerEvent) => {
    if (!this.events.canStart() || ![0, 1, 2, 5].includes(event.button)) return;
    const point = this.point(event);
    if (event.pointerType === "touch") {
      // Keep captured palms from starting a gesture while a pen is down.
      if (this.active?.pointerType === "pen") return;
      this.capture(event);
      this.touches.set(event.pointerId, { id: event.pointerId, point });
      if (this.touches.size === 2 && !this.blockTouch) {
        this.cancel();
        const [a, b] = [...this.touches.values()];
        this.pinch = {
          ids: [a.id, b.id],
          document: this.view.toDocument(midpoint(a.point, b.point)),
          distance: Math.max(1, distance(a.point, b.point)),
          zoom: this.view.zoom,
        };
        return;
      }
      if (this.touches.size > 1 || this.blockTouch) return;
    }
    if (this.active || (event.pointerType !== "touch" && this.touches.size))
      return;
    if (event.button !== 0) event.preventDefault();
    const selected = this.events.options();
    const tool =
      event.button === 2 || event.button === 5 ? "eraser" : selected.tool;
    const documentPoint = this.view.toDocument(point);
    const pan = event.button === 1 || this.space || tool === "pan";
    if (!pan && tool !== "zoom" && !inside(documentPoint, this.editor.size))
      return;
    const action = pan
      ? "pan"
      : ["fill", "eyedropper", "text", "zoom"].includes(tool)
        ? "point"
        : "paint";
    const pressure = event.pointerType === "pen" ? event.pressure || 0.1 : 1;
    this.active = {
      id: event.pointerId,
      action,
      tool,
      start: point,
      last: point,
      pointerType: event.pointerType,
      pressure,
    };
    this.capture(event);
    this.stage.focus({ preventScroll: true });
    if (action === "pan") this.stage.classList.add("dragging");
    if (action === "paint") {
      this.events.beforePaint();
      this.editor.begin(
        tool,
        { ...documentPoint, pressure },
        { ...selected.settings },
      );
    }
    if (event.pointerType !== "touch")
      this.events.cursor(point, pressure, tool);
  };

  private move = (event: PointerEvent) => {
    const rect = this.stage.getBoundingClientRect();
    const point = this.point(event, rect);
    const touch = this.touches.get(event.pointerId);
    if (touch) touch.point = point;
    if (this.pinch) {
      const [first, second] = this.pinch.ids.map(
        (id) => this.touches.get(id)?.point,
      );
      if (first && second) {
        this.view.place(
          this.pinch.document,
          midpoint(first, second),
          (this.pinch.zoom * distance(first, second)) / this.pinch.distance,
        );
        this.events.viewport();
      }
      return;
    }
    const active = this.active;
    if (!active || active.id !== event.pointerId) {
      if (!active && event.pointerType !== "touch")
        this.events.cursor(point, event.buttons ? event.pressure : 1);
      return;
    }
    if (event.pointerType === "mouse" && event.buttons === 0) {
      this.stop(true);
      this.events.cursor(point, 1);
      return;
    }
    if (active.action === "pan") {
      this.view.pan(point.x - active.last.x, point.y - active.last.y);
      this.events.viewport();
    } else if (active.action === "paint") {
      const coalesced = event.getCoalescedEvents?.() || [];
      const points: Sample[] = (coalesced.length ? coalesced : [event]).map(
        (sample) => ({
          ...this.view.toDocument(this.point(sample, rect)),
          pressure: event.pointerType === "pen" ? sample.pressure || 0.1 : 1,
        }),
      );
      active.pressure = points[points.length - 1].pressure;
      this.editor.move(points, event.shiftKey);
    }
    active.last = point;
    if (event.pointerType !== "touch")
      this.events.cursor(point, active.pressure, active.tool);
  };

  private up = (event: PointerEvent) => {
    const active = this.active;
    if (active?.id === event.pointerId) {
      this.active = undefined;
      this.stage.classList.remove("dragging");
      const point = this.point(event),
        target = this.view.toDocument(point);
      if (active.action === "paint")
        this.editor.finish(
          { ...target, pressure: active.pressure },
          event.shiftKey,
        );
      if (
        active.action === "point" &&
        distance(point, active.start) < (event.pointerType === "touch" ? 14 : 8)
      ) {
        this.events.point(
          active.tool,
          target,
          point,
          event.shiftKey || event.altKey,
        );
      }
      if (event.pointerType !== "touch") this.events.cursor(point, 1);
    }
    this.releaseTouch(event.pointerId);
  };

  private interrupt = (event: PointerEvent) => {
    if (this.active?.id === event.pointerId) this.stop(true);
    this.releaseTouch(event.pointerId);
  };

  private releaseTouch(id: number) {
    this.touches.delete(id);
    if (this.pinch?.ids.includes(id)) this.pinch = undefined;
    if (!this.touches.size) this.blockTouch = false;
  }

  private wheel = (event: WheelEvent) => {
    if (!this.events.canStart()) return;
    event.preventDefault();
    if (this.busy) return;
    const pixels =
      event.deltaY *
      (event.deltaMode === 1
        ? 16
        : event.deltaMode === 2
          ? this.view.size.height
          : 1);
    this.view.zoomAt(
      this.view.zoom * Math.exp(-pixels * 0.0018),
      this.point(event),
    );
    this.events.viewport();
    this.events.cursor(this.point(event));
  };

  private point(event: MouseEvent, rect = this.stage.getBoundingClientRect()) {
    return clientToView(
      { x: event.clientX, y: event.clientY },
      rect,
      this.view.size,
    );
  }

  private capture(event: PointerEvent) {
    try {
      this.stage.setPointerCapture(event.pointerId);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotFoundError"))
        throw error;
    }
  }
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
