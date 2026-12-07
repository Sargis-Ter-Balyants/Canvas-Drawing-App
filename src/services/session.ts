import { SCHEMA_VERSION } from "../editor/document.ts";
import type { Editor } from "../editor/editor.ts";
import { canvasBlob } from "./images.ts";
import { preference, setPreference, Storage } from "./storage.ts";

export class Session {
  private revision = 0;
  private saved = 0;
  private timer = 0;
  private writing?: Promise<boolean>;
  private persisted = false;
  private autosaveSuspended = false;
  autosave = (preference("autosave") ?? preferenceFromLegacy()) !== "off";

  constructor(
    private editor: Editor,
    private storage: Storage,
    private status: (text: string, tone?: string) => void,
  ) {}

  get dirty() {
    return this.saved !== this.revision;
  }

  reset(persisted: boolean, dirty: boolean) {
    this.pause();
    this.revision = dirty ? 1 : 0;
    this.saved = 0;
    this.persisted = persisted;
    this.autosaveSuspended = false;
    this.status(
      persisted ? "Saved locally" : dirty ? "Unsaved" : "Ready to edit",
      dirty ? "pending" : undefined,
    );
    this.schedule();
  }

  update() {
    this.autosaveSuspended = false;
    this.revision++;
    this.status("Unsaved", "pending");
    this.schedule();
  }

  detachSavedCopy() {
    this.pause();
    this.persisted = false;
    this.autosaveSuspended = true;
    this.revision++;
    this.status("Saved copy removed", "pending");
  }

  setAutosave(enabled: boolean) {
    this.autosave = enabled;
    setPreference("autosave", enabled ? "on" : "off");
    if (enabled) this.schedule();
    else this.pause();
  }

  schedule() {
    this.pause();
    if (this.dirty && this.autosave && !this.autosaveSuspended)
      this.timer = window.setTimeout(() => void this.save(false), 800);
  }

  pause() {
    window.clearTimeout(this.timer);
  }

  async flush() {
    while (this.writing) await this.writing;
  }

  async save(force = true): Promise<boolean> {
    const id = this.editor.info.id;
    this.pause();
    while (this.writing) {
      if (!(await this.writing)) return false;
    }
    if (
      this.editor.info.id !== id ||
      (!force && (!this.autosave || this.autosaveSuspended)) ||
      (!this.dirty && (this.persisted || !force))
    )
      return true;
    const info = { ...this.editor.info },
      revision = this.revision;
    this.status("Saving…", "pending");
    const perform = async () => {
      try {
        const artwork = await canvasBlob(this.editor.canvas);
        await this.storage.save({
          ...info,
          artwork,
          version: SCHEMA_VERSION,
          updated: Date.now(),
        });
        this.persisted = true;
        this.autosaveSuspended = false;
        this.saved = revision;
        this.status(
          this.dirty ? "Unsaved" : "Saved locally",
          this.dirty ? "pending" : undefined,
        );
        return true;
      } catch {
        this.status("Save failed", "error");
        return false;
      }
    };
    this.writing = perform().finally(() => {
      this.writing = undefined;
    });
    return this.writing;
  }
}

function preferenceFromLegacy() {
  try {
    return localStorage.getItem("autoSaveEnabled") === "notChecked"
      ? "off"
      : "on";
  } catch {
    return "on";
  }
}
