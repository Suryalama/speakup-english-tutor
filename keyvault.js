// A second, more durable copy of the Google key in IndexedDB, so the key
// survives even if the phone clears localStorage. Stays on this device only.
const DB = 'speakup-keys';
const STORE = 'kv';

function open() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveKeyCopy(key) {
  try {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(String(key || ''), 'apiKey');
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch { return false; }
}

export async function loadKeyCopy() {
  try {
    const db = await open();
    const v = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get('apiKey');
      req.onsuccess = () => resolve(req.result || '');
      req.onerror = () => reject(req.error);
    });
    db.close();
    return v;
  } catch { return ''; }
}

// True when running as the Home Screen app (not inside Safari or another app's browser).
export function isHomeScreenApp() {
  try {
    return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  } catch { return false; }
}

// Generic small values (the face photo for Sam and where its mouth and eyes are).
export async function saveValue(name, value) {
  try {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, name);
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch { return false; }
}
export async function loadValue(name) {
  try {
    const db = await open();
    const v = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(name);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return v;
  } catch { return undefined; }
}
