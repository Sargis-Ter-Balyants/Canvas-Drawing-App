import { SCHEMA_VERSION, validateSize } from "../editor/document.ts";
import type { DocumentSummary, SavedDocument } from "../editor/document.ts";
import { canvasBlob, decodeImage } from "./images.ts";
import { raster } from "../editor/document.ts";

const DATABASE = "canvas-studio";
const LEGACY_ID = "legacy-items-v1";
type StoredRecord = Omit<SavedDocument, "artwork"> & {
  artwork: Blob | ArrayBuffer;
};

function request<T>(action: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    action.onsuccess = () => resolve(action.result);
    action.onerror = () => reject(action.error);
  });
}

function settled(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ||
          new Error("The storage transaction was interrupted."),
      );
  });
}

export class Storage {
  private connection?: Promise<IDBDatabase>;
  private storeBytes = false;

  private database() {
    this.connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(DATABASE, 1);
      open.onupgradeneeded = () => {
        const store = open.result.createObjectStore("documents", {
          keyPath: "id",
        });
        store.createIndex("updated", "updated");
        open.result.createObjectStore("metadata");
      };
      open.onblocked = () =>
        reject(new Error("Close other tabs using this studio, then retry."));
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        open.result.onversionchange = () => {
          open.result.close();
          this.connection = undefined;
        };
        resolve(open.result);
      };
    }).catch((error) => {
      this.connection = undefined;
      throw error;
    });
    return this.connection;
  }

  async save(document: SavedDocument, migrating = false) {
    if (!this.storeBytes) {
      try {
        await this.write(document, migrating);
        return;
      } catch (error) {
        // WebKit can reject Blob storage while accepting binary structured clones.
        if (!(
          error instanceof DOMException &&
          ["DataCloneError", "UnknownError"].includes(error.name)
        ))
          throw error;
        this.storeBytes = true;
      }
    }
    await this.write(
      { ...document, artwork: await document.artwork.arrayBuffer() },
      migrating,
    );
  }

  private async write(document: StoredRecord, migrating: boolean) {
    const transaction = (await this.database()).transaction(
      ["documents", "metadata"],
      "readwrite",
    );
    const done = settled(transaction);
    if (migrating) {
      const marker = transaction.objectStore("metadata").get("legacyMigrated");
      marker.onsuccess = () => {
        if (!marker.result) {
          transaction.objectStore("documents").put(document);
          transaction.objectStore("metadata").put(true, "legacyMigrated");
          const last = transaction.objectStore("metadata").get("last");
          last.onsuccess = () => {
            if (!last.result)
              transaction.objectStore("metadata").put(document.id, "last");
          };
        }
      };
    } else {
      transaction.objectStore("documents").put(document);
      transaction.objectStore("metadata").put(document.id, "last");
    }
    await done;
  }

  async find(id: string): Promise<SavedDocument | undefined> {
    const database = await this.database();
    const record = await request<StoredRecord | undefined>(
      database.transaction("documents").objectStore("documents").get(id),
    );
    if (record) {
      if (
        record.version !== SCHEMA_VERSION ||
        !(
          record.artwork instanceof Blob ||
          record.artwork instanceof ArrayBuffer
        )
      ) {
        throw new Error("This saved document has an unsupported format.");
      }
      validateSize(record.width, record.height);
      const artwork =
        record.artwork instanceof Blob
          ? record.artwork
          : new Blob([record.artwork], { type: "image/png" });
      return { ...record, artwork };
    }
  }

  async last() {
    const database = await this.database();
    const id = await request<string | undefined>(
      database.transaction("metadata").objectStore("metadata").get("last"),
    );
    if (id) return await this.find(id);
  }

  async list(): Promise<DocumentSummary[]> {
    const database = await this.database();
    const documents = database
      .transaction("documents")
      .objectStore("documents")
      .index("updated");
    return new Promise((resolve, reject) => {
      const records: DocumentSummary[] = [];
      const cursor = documents.openCursor(null, "prev");
      cursor.onerror = () => reject(cursor.error);
      cursor.onsuccess = () => {
        const entry = cursor.result;
        if (!entry) {
          resolve(records);
          return;
        }
        const { id, title, width, height, background, updated } =
          entry.value as StoredRecord;
        records.push({ id, title, width, height, background, updated });
        entry.continue();
      };
    });
  }

  async select(id: string) {
    const transaction = (await this.database()).transaction(
      "metadata",
      "readwrite",
    );
    const done = settled(transaction);
    transaction.objectStore("metadata").put(id, "last");
    await done;
  }

  async delete(id: string) {
    const transaction = (await this.database()).transaction(
      ["documents", "metadata"],
      "readwrite",
    );
    const done = settled(transaction);
    const documents = transaction.objectStore("documents"),
      metadata = transaction.objectStore("metadata");
    documents.delete(id);
    const last = metadata.get("last");
    last.onsuccess = () => {
      if (last.result !== id) return;
      const next = documents.index("updated").openKeyCursor(null, "prev");
      next.onsuccess = () => {
        if (next.result) metadata.put(next.result.primaryKey, "last");
        else metadata.delete("last");
      };
    };
    await done;
  }

  async migrate() {
    const legacy = localStorage.getItem("items");
    if (!legacy) return;
    const database = await this.database();
    const migrated = await request(
      database
        .transaction("metadata")
        .objectStore("metadata")
        .get("legacyMigrated"),
    );
    if (migrated) return;
    if (
      !legacy.startsWith("data:image/png;base64,") ||
      legacy.length > 56_000_000
    )
      throw new Error(
        "The older draft could not be read. Its original data is still in this browser.",
      );
    const bytes = Uint8Array.from(atob(legacy.slice(22)), (character) =>
      character.charCodeAt(0),
    );
    const bitmap = await decodeImage(new Blob([bytes], { type: "image/png" }));
    const { width, height } = bitmap;
    const image = raster(width, height);
    try {
      image.context.drawImage(bitmap, 0, 0);
      const artwork = await canvasBlob(image.canvas);
      await this.save(
        {
          id: LEGACY_ID,
          title: "Recovered sketch",
          width,
          height,
          background: null,
          version: SCHEMA_VERSION,
          updated: Date.now(),
          artwork,
        },
        true,
      );
    } finally {
      bitmap.close();
      image.canvas.width = 1;
    }
  }
}

export function preference(key: string) {
  try {
    return localStorage.getItem(`canvas-studio:${key}`);
  } catch {
    return null;
  }
}

export function setPreference(key: string, value: string) {
  try {
    localStorage.setItem(`canvas-studio:${key}`, value);
  } catch {
    /* The current session can still use the preference. */
  }
}
