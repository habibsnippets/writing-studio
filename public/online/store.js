/* ============================================================
   Browser storage for the online studio.

   Notes, drawings and imported page bitmaps live in IndexedDB,
   so closing the tab and coming back shows the same workspace
   and only deleting something removes it. When a browser
   refuses IndexedDB (some private modes), the studio falls back
   to a session-only store so it still works while the tab is
   open instead of failing outright.
   ============================================================ */

const DB_NAME = "writing-studio-online";
const DB_VERSION = 1;
const DB_STORE = "kv";
const BLOB_PREFIX = "blob:";

const sessionFallback = new Map();
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error("IndexedDB is not available"));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(DB_STORE)) {
          req.result.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Could not open browser storage"));
      req.onblocked = () => reject(new Error("Browser storage is blocked"));
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

async function task(mode, run) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, mode);
    const request = run(tx.objectStore(DB_STORE));
    let value;
    request.onsuccess = () => { value = request.result; };
    request.onerror = () => reject(request.error || new Error("Browser storage failed"));
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error || new Error("Browser storage failed"));
    tx.onabort = () => reject(tx.error || new Error("Browser storage was aborted"));
  });
}

async function read(key) {
  try {
    return await task("readonly", (store) => store.get(key));
  } catch {
    return sessionFallback.has(key) ? sessionFallback.get(key) : null;
  }
}

async function write(key, value) {
  /* The session copy is what a read falls back to, and it also keeps the
     value around when a transaction is cut short by a closing tab. */
  sessionFallback.set(key, value);
  try {
    await task("readwrite", (store) => store.put(value, key));
  } catch {
    /* IndexedDB unavailable: the session copy above is all there is. */
  }
}

async function drop(key) {
  sessionFallback.delete(key);
  try {
    await task("readwrite", (store) => store.delete(key));
  } catch {
    /* nothing to clean up when the store never opened */
  }
}

export const kvGet = (key) => read(key);
export const kvSet = (key, value) => write(key, value);
export const kvRemove = (key) => drop(key);

/* Page-sized bitmaps (imported PDF pages) go in the same store as blobs;
   the scene itself only keeps a short "idb:" token for them. */
export const putImageBlob = (id, blob) => write(BLOB_PREFIX + id, blob);

export async function getImageBlob(id) {
  const value = await read(BLOB_PREFIX + id);
  return value instanceof Blob ? value : null;
}
