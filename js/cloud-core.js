// === cloud-core.js: Основа облачной синхронизации (Supabase) ===

const SUPABASE_URL = 'https://xfjkddggepfgjtlceuvj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_MQ1LCTyZ3u0WnztfDwM0Kg_bnrLUvDH';

const SYNC_DATA_KEYS = [
  STORAGE_KEY_WORKOUTS,
  STORAGE_KEY_PROFILE,
  STORAGE_KEY_HRV,
  STORAGE_KEY_HOOPER,
  STORAGE_KEY_TAGS,
  STORAGE_KEY_RHR,
  STORAGE_KEY_SKIP_HRV,
  STORAGE_KEY_WEIGHT
];

const STORAGE_KEY_DIRTY_PREFIX = 'trimp_cloud_dirty_keys_v1:';

// Приватное состояние модуля
let client = null;
let activeUser = null;
const pushTimers = {};
const pendingValues = {};
let pullPromise = null;
let useWorkoutsTable = true;
let explicitSignOut = false;
const lastSyncedWorkoutsMap = new Map();
let lastSyncedWorkoutsUserId = null;

function getDirtyStorageKey(userId) {
  const uid = userId || (activeUser && activeUser.id) || null;
  return uid ? `${STORAGE_KEY_DIRTY_PREFIX}${uid}` : null;
}

function getDirtyKeys(userId) {
  const sk = getDirtyStorageKey(userId);
  if (!sk) return new Set();
  try {
    const raw = localStorage.getItem(sk);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter(k => SYNC_DATA_KEYS.includes(k)) : []);
  } catch (e) { return new Set(); }
}

function saveDirtyKeys(setObj, userId) {
  const sk = getDirtyStorageKey(userId);
  if (!sk) return;
  try {
    const arr = Array.from(setObj).filter(k => SYNC_DATA_KEYS.includes(k));
    if (arr.length) localStorage.setItem(sk, JSON.stringify(arr));
    else localStorage.removeItem(sk);
  } catch (e) {}
}

function markDirtyKey(key, userId) {
  if (!SYNC_DATA_KEYS.includes(key)) return;
  const sk = getDirtyStorageKey(userId);
  if (!sk) return;
  const s = getDirtyKeys(userId);
  if (!s.has(key)) {
    s.add(key);
    saveDirtyKeys(s, userId);
  }
}

function unmarkDirtyKey(key, userId) {
  const sk = getDirtyStorageKey(userId);
  if (!sk) return;
  const s = getDirtyKeys(userId);
  if (s.delete(key)) saveDirtyKeys(s, userId);
}

function clearDirtyKeys(userId) {
  const sk = getDirtyStorageKey(userId);
  if (!sk) return;
  try { localStorage.removeItem(sk); } catch (e) {}
}

function clearInMemoryPushQueue() {
  Object.keys(pushTimers).forEach(k => {
    clearTimeout(pushTimers[k]);
    delete pushTimers[k];
  });
  Object.keys(pendingValues).forEach(k => delete pendingValues[k]);
}

window.CloudSyncCore = {
  get client() { return client; },
  set client(v) { client = v; },
  get activeUser() { return activeUser; },
  set activeUser(v) { activeUser = v; },
  get useWorkoutsTable() { return useWorkoutsTable; },
  set useWorkoutsTable(v) { useWorkoutsTable = v; },
  get explicitSignOut() { return explicitSignOut; },
  set explicitSignOut(v) { explicitSignOut = v; },
  get lastSyncedWorkoutsMap() { return lastSyncedWorkoutsMap; },
  set lastSyncedWorkoutsMap(v) { lastSyncedWorkoutsMap = v; },
  get lastSyncedWorkoutsUserId() { return lastSyncedWorkoutsUserId; },
  set lastSyncedWorkoutsUserId(v) { lastSyncedWorkoutsUserId = v; },
  get pushTimers() { return pushTimers; },
  get pendingValues() { return pendingValues; },
  get pullPromise() { return pullPromise; },
  set pullPromise(v) { pullPromise = v; },
  getDirtyStorageKey,
  getDirtyKeys,
  saveDirtyKeys,
  markDirtyKey,
  unmarkDirtyKey,
  clearDirtyKeys,
  clearInMemoryPushQueue,
  SYNC_DATA_KEYS,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  STORAGE_KEY_DIRTY_PREFIX
};
