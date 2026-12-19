import type { BiodataFormData, FormFieldRow } from "@/lib/types";

/**
 * The biodata that was paid for, kept on this device while the free-edit window is open so that
 * "Edit" can bring it back (even in a new tab). It is deleted when the window ends.
 * Stored in IndexedDB (photos are too big for localStorage).
 */
const DB_NAME = "fbm-biodata";
const STORE = "kv";
const KEY = "paid-biodata";

export interface PaidSnapshot {
  data: BiodataFormData;
  personalFields: FormFieldRow[];
  educationFields: FormFieldRow[];
  familyFields: FormFieldRow[];
  contactFields: FormFieldRow[];
  /** end of the free-edit window, ms since epoch */
  exp: number;
  at: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no idb"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePaidSnapshot(s: PaidSnapshot): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(s, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* private mode etc. */
  }
}

/** Returns null when there is none or the window has ended (and removes it then). */
export async function loadPaidSnapshot(): Promise<PaidSnapshot | null> {
  try {
    const db = await openDb();
    const val = await new Promise<PaidSnapshot | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!val) return null;
    if (val.exp < Date.now()) {
      await clearPaidSnapshot();
      return null;
    }
    return val;
  } catch {
    return null;
  }
}

export async function clearPaidSnapshot(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* ignore */
  }
}
