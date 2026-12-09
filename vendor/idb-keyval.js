// idb-keyval — легковесная обертка над IndexedDB (key-value, асинхронно).
// API: get(key) → Promise, set(key, value) → Promise, del(key) → Promise, clear() → Promise
(function () {
  const DB_NAME = 'keyval-store';
  const STORE_NAME = 'keyval';
  let dbPromise = null;

  function getDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
      });
    }
    return dbPromise;
  }

  function idbGet(key) {
    return getDb().then(db =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
    );
  }

  function idbSet(key, value) {
    return getDb().then(db =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      })
    );
  }

  function idbDel(key) {
    return getDb().then(db =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      })
    );
  }

  function idbClear() {
    return getDb().then(db =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      })
    );
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { get: idbGet, set: idbSet, del: idbDel, clear: idbClear };
  } else {
    window.idbKeyval = { get: idbGet, set: idbSet, del: idbDel, clear: idbClear };
  }
})();
