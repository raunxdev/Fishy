// Persistent IndexedDB cache for completed Stockfish game reviews
const DB_NAME = 'fishy_review_cache_v1';
const STORE_NAME = 'reviews';
const MAX_CACHED_REVIEWS = 120;

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

// Fast 53-bit hash (cyrb53) so pasted PGNs with identical headers never collide
function hashString(str) {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function makeKey(game, depth) {
  if (game?.id) return `${depth}:${game.id}`;
  const pgn = (game?.pgn || '').trim();
  return `${depth}:pgn_${hashString(pgn)}`;
}

async function pruneOldReviews(db) {
  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const countReq = store.count();
      countReq.onsuccess = () => {
        if ((countReq.result || 0) <= MAX_CACHED_REVIEWS) return;
        const allReq = store.getAll();
        allReq.onsuccess = () => {
          const items = (allReq.result || []).sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
          const removeCount = items.length - MAX_CACHED_REVIEWS;
          for (let i = 0; i < removeCount; i++) {
            store.delete(items[i].key);
          }
        };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup errors
  }
}

export async function getCachedReview(game, depth) {
  if (!game) return null;
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(makeKey(game, depth));
      req.onsuccess = () => resolve(req.result?.review || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCachedReview(game, depth, review) {
  if (!game || !review) return;
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        key: makeKey(game, depth),
        savedAt: Date.now(),
        review,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    pruneOldReviews(db);
  } catch {
    // ignore quota / private mode errors
  }
}

export async function getCachedReviewCount() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

export async function clearCachedReviews() {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore errors
  }
}
