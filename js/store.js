// === store.js: Хранилище (DataStore), SyncAdapter, константы и состояние приложения ===
// Хранение перенесено с синхронного localStorage на асинхронный IndexedDB (idb-keyval в vendor/).

// Unified Storage Adapter (IndexedDB через idb-keyval, с фолбэком на localStorage приватного режима)

// Значения, записанные в localStorage до перехода на IndexedDB, могли писаться как JSON
// (массивы, объекты), так и сырой строкой (String(Date.now()), 'dark', id пользователя).
// JSON.parse на таких значениях бросает исключение, поэтому при разборе откатываемся на сырую строку.
function parseStoredValue(raw) {
  try {
    return JSON.parse(raw);
  } catch (e) {
    return raw;
  }
}

function readLocalStorageRaw(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function removeLocalStorageKey(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (e) {
    return false;
  }
}

// Ключи, которые намеренно остаются в синхронном localStorage: cloud-core.js читает их
// синхронно в момент колбэков Supabase, поэтому переносить их в асинхронное хранилище нельзя.
const LOCAL_ONLY_STORAGE_PREFIXES = ['trimp_cloud_dirty_keys_v1:'];

// Ключ-флаг успешного переноса и префикс всех ключей приложения.
const STORAGE_KEY_IDB_MIGRATED = 'trimp_idb_migrated_v1';
const APP_STORAGE_KEY_PREFIX = 'trimp_';

// Липкий флаг: если IndexedDB отказала хотя бы раз, до перезагрузки страницы работаем только
// с localStorage. Иначе каждая операция заново дожидается отказа (в приватном режиме Safari это
// задержка на каждое действие), а чтение может вернуть устаревшее значение из битой базы.
let idbUnavailable = false;

function getIdb() {
  if (idbUnavailable || !window.idbKeyval) return null;
  return window.idbKeyval;
}

function markIdbUnavailable(error) {
  if (idbUnavailable) return;
  idbUnavailable = true;
  console.warn('IndexedDB недоступна, локальные данные переведены на localStorage:', error);
}

function isLocalOnlyStorageKey(key) {
  return LOCAL_ONLY_STORAGE_PREFIXES.some(prefix => key.startsWith(prefix));
}

function collectLegacyStorageKeys() {
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || key === STORAGE_KEY_IDB_MIGRATED) continue;
      if (!key.startsWith(APP_STORAGE_KEY_PREFIX) || isLocalOnlyStorageKey(key)) continue;
      keys.push(key);
    }
  } catch (e) {
    console.warn('Не удалось перечислить ключи localStorage:', e);
  }
  return keys;
}

function isSameStoredValue(a, b) {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return String(a) === String(b);
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (e) {
    return false;
  }
}

let migrationPromise = null;

// Однократный перенос прежних записей из localStorage в IndexedDB.
// Значение из localStorage переносится, только если в IndexedDB по ключу пусто, — свежая запись
// нового хранилища не должна быть перезаписана старой копией. Старая копия удаляется лишь после
// успешной записи; при расхождении значений обе копии сохраняются (читается IndexedDB как более
// свежая). Флаг переноса ставится только при полном успехе, иначе попытка повторится в следующем запуске.
async function migrateFromLocalStorage() {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const idb = getIdb();
      if (!idb) return false;
      if (readLocalStorageRaw(STORAGE_KEY_IDB_MIGRATED) === '1') return true;
      let complete = true;
      for (const key of collectLegacyStorageKeys()) {
        const raw = readLocalStorageRaw(key);
        if (raw === null) continue;
        const value = parseStoredValue(raw);
        try {
          const stored = await idb.get(key);
          if (stored === undefined) {
            await idb.set(key, value);
            removeLocalStorageKey(key);
          } else if (!isSameStoredValue(stored, value)) {
            // Значения разошлись: локальную копию не удаляем, чтобы не потерять данные.
            complete = false;
          } else {
            removeLocalStorageKey(key);
          }
        } catch (e) {
          markIdbUnavailable(e);
          return false;
        }
      }
      if (complete) {
        try {
          localStorage.setItem(STORAGE_KEY_IDB_MIGRATED, '1');
        } catch (e) {}
      }
      return complete;
    })();
  }
  return migrationPromise;
}

const DataStore = {
  async get(key, fallback) {
    const idb = getIdb();
    if (idb) {
      try {
        const value = await idb.get(key);
        if (value !== undefined) return value;
      } catch (e) {
        markIdbUnavailable(e);
      }
    }
    // В IndexedDB значения нет (или база недоступна) — читаем прежнюю копию из localStorage
    // и по возможности переносим её в IndexedDB, чтобы не читать два хранилища каждый раз.
    const raw = readLocalStorageRaw(key);
    if (raw === null) return fallback;
    const value = parseStoredValue(raw);
    const target = getIdb();
    if (target) {
      try {
        await target.set(key, value);
        removeLocalStorageKey(key);
      } catch (e) {
        markIdbUnavailable(e);
      }
    }
    return value;
  },
  async setLocalOnly(key, val) {
    const idb = getIdb();
    if (idb) {
      try {
        await idb.set(key, val);
        return true;
      } catch (e) {
        markIdbUnavailable(e);
      }
    }
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (storageError) {
      console.warn('Local storage write failed:', storageError);
      if (!window._storageErrShown && typeof showToast === 'function') {
        window._storageErrShown = true;
        showToast('Не удалось сохранить данные в браузере (переполнено хранилище или приватный режим)', 'error');
      }
      return false;
    }
  },
  async deleteLocalOnly(key) {
    let deleted = false;
    const idb = getIdb();
    if (idb) {
      try {
        await idb.del(key);
        deleted = true;
      } catch (e) {
        markIdbUnavailable(e);
      }
    }
    if (removeLocalStorageKey(key)) deleted = true;
    return deleted;
  },
  async set(key, val) {
    const saved = await this.setLocalOnly(key, val);
    if (saved && window.CloudSync && typeof window.CloudSync.schedulePush === 'function') {
      window.CloudSync.schedulePush(key, val);
    }
  },
  migrateFromLocalStorage() {
    return migrateFromLocalStorage();
  },
  get isUsingLocalStorage() {
    return idbUnavailable || !window.idbKeyval;
  }
};

// External API Sync Adapter (ready for Strava API v3 / Intervals.icu backend integration)
const SyncAdapter = {
  mergeWorkouts(incomingList) {
    if (!Array.isArray(incomingList) || !incomingList.length) return { added: 0, skipped: 0 };
    let added = 0, skipped = 0, updatedSegs = 0;
    for (const item of incomingList) {
      const existing = workouts.find(ex => {
        if (item.id && ex.id && item.id === ex.id) return true;
        if (item.externalId && ex.externalId && item.externalId === ex.externalId) return true;
        if (item.startedAt && ex.startedAt) {
          const t1 = Date.parse(item.startedAt), t2 = Date.parse(ex.startedAt);
          if (!isNaN(t1) && !isNaN(t2) && Math.abs(t1 - t2) <= 120000) return true;
        }
        return false;
      });
      if (existing) {
        const hasAnyRpe = existing.rpe !== null || (Array.isArray(existing.segments) && existing.segments.some(s => s.rpe !== null));
        if (!hasAnyRpe && existing.source === 'Intervals.icu' && Array.isArray(item.segments)) {
          existing.segments = item.segments;
          if (item.durationSec) existing.durationSec = item.durationSec;
          if (item.durationMin) existing.durationMin = item.durationMin;
          if (item.distanceKm !== undefined) existing.distanceKm = item.distanceKm;
          if (item.hrAvg !== undefined) existing.hrAvg = item.hrAvg;
          if (item.hrMax !== undefined) existing.hrMax = item.hrMax;
          if (Array.isArray(item.hrZones)) existing.hrZones = item.hrZones;
          updatedSegs++;
        }
        skipped++;
        continue;
      }
      workouts.unshift({
        ...item,
        sport: normalizeSportType(item.sport),
        durationSec: getWorkoutSec(item),
        durationMin: Math.max(1, Math.round(getWorkoutSec(item) / 60))
      });
      added++;
    }
    if (added > 0 || updatedSegs > 0) {
      sortWorkoutsChrono(workouts);
      saveState();
      renderAll();
    }
    return { added, skipped };
  }
};
window.TrainingTrackerSync = SyncAdapter;
const STORAGE_KEY_WORKOUTS = 'trimp_workouts_v2';
const STORAGE_KEY_PROFILE = 'trimp_profile_v1';
const STORAGE_KEY_HRV = 'trimp_hrv_v1';
const STORAGE_KEY_HOOPER = 'trimp_hooper_v1';
const STORAGE_KEY_TAGS = 'trimp_day_tags_v1';
const STORAGE_KEY_RHR = 'trimp_morning_rhr_v1';
const STORAGE_KEY_SKIP_HRV = 'trimp_skip_hrv_v1';
const STORAGE_KEY_WEIGHT = 'trimp_weight_v1';
const SEGMENT_TYPES = AppState.SEGMENT_TYPES;
const RPE_SCALE = AppState.RPE_SCALE;
const AVAILABLE_DAY_TAGS = AppState.AVAILABLE_DAY_TAGS;
const TOMBSTONE_TTL_MS = AppState.TOMBSTONE_TTL_MS;
const TOMBSTONE_MAX_ITEMS = AppState.TOMBSTONE_MAX_ITEMS;

function filterByPeriod(items, periodVal) {
  if (periodVal === 'all') return items;
  const days = parseInt(periodVal, 10);
  if (isNaN(days)) return items;
  const cutoff = isoDaysAgo(days - 1);
  return items.filter(x => (x.date || '') >= cutoff);
}

async function loadState() {
  const p = await DataStore.get(STORAGE_KEY_PROFILE, null);
  if (p) profile = { ...profile, ...p };
  const w = await DataStore.get(STORAGE_KEY_WORKOUTS, null);
  workouts = Array.isArray(w) ? w.map(item => ({ ...item, sport: normalizeSportType(item.sport) })) : [];
  const h = await DataStore.get(STORAGE_KEY_HRV, null);
  hrvLogs = Array.isArray(h) ? h : [];
  const hp = await DataStore.get(STORAGE_KEY_HOOPER, null);
  hooperLogs = Array.isArray(hp) ? hp : [];
  const wl = await DataStore.get(STORAGE_KEY_WEIGHT, null);
  weightLogs = Array.isArray(wl) ? wl : [];
  const tg = await DataStore.get(STORAGE_KEY_TAGS, null);
  dayTagsMap = (tg && typeof tg === 'object' && !Array.isArray(tg)) ? tg : {};
  const rhrRaw = await DataStore.get(STORAGE_KEY_RHR, null);
  morningRhrMap = (rhrRaw && typeof rhrRaw === 'object' && !Array.isArray(rhrRaw)) ? rhrRaw : {};
  const skipRaw = await DataStore.get(STORAGE_KEY_SKIP_HRV, null);
  skippedHrvDates = Array.isArray(skipRaw) ? skipRaw : [];
  sortWorkoutsChrono(workouts);
}

// Tombstones для удалённых из Intervals.icu записей: хранят время удаления и истекают по TTL,
// а не обрезаются по количеству (иначе старые удаления «воскресают» при следующей синхронизации).

function normalizeTombstones(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    if (item === null || item === undefined || item === '') continue;
    if (typeof item === 'object') {
      if (item.v === null || item.v === undefined) continue;
      out.push({ v: String(item.v), at: Number(item.at) || 0 });
    } else {
      out.push({ v: String(item), at: 0 });
    }
  }
  return out;
}

function pruneTombstones(list, now = Date.now()) {
  const fresh = normalizeTombstones(list).filter(t => !t.at || (now - t.at) < TOMBSTONE_TTL_MS);
  return fresh.length > TOMBSTONE_MAX_ITEMS ? fresh.slice(-TOMBSTONE_MAX_ITEMS) : fresh;
}

function tombstoneSet(list, now = Date.now()) {
  return new Set(pruneTombstones(list, now).map(t => t.v));
}

function addTombstone(key, value) {
  if (!value) return;
  const now = Date.now();
  const list = pruneTombstones(profile[key], now).filter(t => t.v !== value);
  list.push({ v: value, at: now });
  profile[key] = list;
}

function removeTombstone(key, value) {
  if (!value) return;
  profile[key] = pruneTombstones(profile[key]).filter(t => t.v !== value);
}

function recordDeletedIcuWorkout(w) {
  if (!w || !w.id) return;
  const idStr = String(w.id);
  if (w.source !== 'Intervals.icu' && !idStr.startsWith('icu_')) return;
  addTombstone('deletedIcuIds', idStr);
}

function recordDeletedIcuWeightDate(dateStr) {
  if (!dateStr) return;
  addTombstone('deletedIcuWeightDates', String(dateStr).slice(0, 10));
}

function unmarkDeletedIcuWeightDate(dateStr) {
  if (!dateStr) return;
  removeTombstone('deletedIcuWeightDates', String(dateStr).slice(0, 10));
}

function recordDeletedIcuHrvDate(dateStr) {
  if (!dateStr) return;
  addTombstone('deletedIcuHrvDates', String(dateStr).slice(0, 10));
}

function unmarkDeletedIcuHrvDate(dateStr) {
  if (!dateStr) return;
  removeTombstone('deletedIcuHrvDates', String(dateStr).slice(0, 10));
}

// === Слияние личных данных между устройствами ===
// Wellness-логи (HRV, Хупер, вес) и карты по датам объединяются, а не перезаписываются целиком:
// запись, сделанная на телефоне, не должна исчезать после синхронизации на компьютере и наоборот.

const CLOUD_MERGE_STRATEGIES = {
  [STORAGE_KEY_HRV]: 'logs',
  [STORAGE_KEY_HOOPER]: 'logs',
  [STORAGE_KEY_WEIGHT]: 'logs',
  [STORAGE_KEY_TAGS]: 'tags',
  [STORAGE_KEY_RHR]: 'rhr',
  [STORAGE_KEY_SKIP_HRV]: 'dates'
};

function isCloudMergeable(key) {
  return Object.prototype.hasOwnProperty.call(CLOUD_MERGE_STRATEGIES, key);
}

function mergeLogsByDate(localList, remoteList) {
  const local = Array.isArray(localList) ? localList.filter(Boolean) : [];
  const remote = Array.isArray(remoteList) ? remoteList.filter(Boolean) : [];
  if (!local.length) return remote.slice();
  if (!remote.length) return local.slice();
  const dateOf = (x) => (x && x.date ? String(x.date).slice(0, 10) : '');
  const byDate = new Map();
  const orphans = [];
  for (const item of remote) {
    const d = dateOf(item);
    if (d) byDate.set(d, item);
    else orphans.push(item);
  }
  for (const item of local) {
    const d = dateOf(item);
    if (d) byDate.set(d, item);
    else orphans.push(item);
  }
  const merged = Array.from(byDate.values()).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  return merged.concat(orphans);
}

function mergeDayTagsMap(localMap, remoteMap) {
  const safe = (m) => (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
  const local = safe(localMap);
  const remote = safe(remoteMap);
  const out = {};
  for (const d of Object.keys(remote)) {
    if (Array.isArray(remote[d]) && remote[d].length) out[d] = remote[d].slice();
  }
  for (const d of Object.keys(local)) {
    if (!Array.isArray(local[d]) || !local[d].length) continue;
    const union = Array.isArray(out[d]) ? out[d].slice() : [];
    for (const tag of local[d]) {
      if (!union.includes(tag)) union.push(tag);
    }
    out[d] = union;
  }
  return out;
}

function mergeMorningRhrMap(localMap, remoteMap) {
  const safe = (m) => (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
  const local = safe(localMap);
  const remote = safe(remoteMap);
  const out = { ...remote };
  for (const d of Object.keys(local)) {
    const v = local[d];
    if (v !== null && v !== undefined && v !== '') out[d] = v;
  }
  return out;
}

function mergeDateList(localList, remoteList) {
  const local = Array.isArray(localList) ? localList : [];
  const remote = Array.isArray(remoteList) ? remoteList : [];
  const out = [];
  for (const d of [...remote, ...local]) {
    if (d && !out.includes(d)) out.push(d);
  }
  return out.sort();
}

function mergeCloudValue(key, localVal, remoteVal) {
  switch (CLOUD_MERGE_STRATEGIES[key]) {
  case 'logs': return mergeLogsByDate(localVal, remoteVal);
  case 'tags': return mergeDayTagsMap(localVal, remoteVal);
  case 'rhr': return mergeMorningRhrMap(localVal, remoteVal);
  case 'dates': return mergeDateList(localVal, remoteVal);
  default: return remoteVal;
  }
}

async function saveState() {
  await DataStore.set(STORAGE_KEY_PROFILE, profile);
  await DataStore.set(STORAGE_KEY_WORKOUTS, workouts);
  await DataStore.set(STORAGE_KEY_HRV, hrvLogs);
  await DataStore.set(STORAGE_KEY_HOOPER, hooperLogs);
  await DataStore.set(STORAGE_KEY_WEIGHT, weightLogs);
  await DataStore.set(STORAGE_KEY_TAGS, dayTagsMap);
  await DataStore.set(STORAGE_KEY_RHR, morningRhrMap);
  await DataStore.set(STORAGE_KEY_SKIP_HRV, skippedHrvDates);
}

function hasDemoRecords() {
  const demoWIds = new Set(getInitialSampleWorkouts().map(x => x.id));
  const demoHIds = new Set(getInitialSampleHrv().map(x => x.id));
  const demoHpIds = new Set(getInitialSampleHooper().map(x => x.id));
  const demoWtIds = new Set(getInitialSampleWeight().map(x => x.id));
  return workouts.some(w => demoWIds.has(w.id))
    || hrvLogs.some(h => demoHIds.has(h.id))
    || hooperLogs.some(hp => demoHpIds.has(hp.id))
    || weightLogs.some(wt => demoWtIds.has(wt.id));
}

function clearDemoRecordsKeepReal() {
  const demoWIds = new Set(getInitialSampleWorkouts().map(x => x.id));
  const demoHIds = new Set(getInitialSampleHrv().map(x => x.id));
  const demoHpIds = new Set(getInitialSampleHooper().map(x => x.id));
  const demoWtIds = new Set(getInitialSampleWeight().map(x => x.id));
  workouts = workouts.filter(w => !demoWIds.has(w.id));
  hrvLogs = hrvLogs.filter(h => !demoHIds.has(h.id));
  hooperLogs = hooperLogs.filter(h => !demoHpIds.has(h.id));
  weightLogs = weightLogs.filter(wt => !demoWtIds.has(wt.id));
  const realHrvDates = new Set(hrvLogs.map(h => h.date));
  const realHpDates = new Set(hooperLogs.map(h => h.date));
  Object.keys(dayTagsMap).forEach(d => {
    if (!realHrvDates.has(d) && !realHpDates.has(d)) delete dayTagsMap[d];
  });
  Object.keys(morningRhrMap).forEach(d => {
    if (!realHrvDates.has(d)) delete morningRhrMap[d];
  });
  saveState();
}

function loadSampleDemoData() {
  workouts = getInitialSampleWorkouts();
  sortWorkoutsChrono(workouts);
  hrvLogs = getInitialSampleHrv();
  hooperLogs = getInitialSampleHooper();
  weightLogs = getInitialSampleWeight();
  dayTagsMap = {
    [isoDaysAgo(23)]: ['Тяжёлые ноги'],
    [isoDaysAgo(19)]: ['Недосып'],
    [isoDaysAgo(12)]: ['Стресс'],
    [isoDaysAgo(6)]: ['Тяжёлые ноги']
  };
  morningRhrMap = {};
  skippedHrvDates = [];
  saveState();
  renderAll();
}

// Живые привязки к AppState для обратной совместимости с модулями,
// которые ещё используют неявные глобальные переменные.
const stateAliases = [
  'weightLogs', 'chartWeight', 'weightChartMode', 'weightChartDays',
  'weightHistoryPeriod', 'weightVisibleLimit', 'zoneSummaryDays',
  'calendarMetric', 'weeklyChartMode', 'weeklyChartCount',
  'morningRhrMap', 'skippedHrvDates', 'dayTagsMap',
  'selectedCheckinTags', 'selectedHooperTags', 'responseLoadMetric',
  'responseChartDays', 'chartLoadResponse', 'zonesViewMode',
  'chartZonesDoughnut', 'weightLoadDays', 'chartWeightLoad',
  'profile', 'workouts', 'workoutsSportFilter', 'loadSportFilter',
  'workoutsVisibleLimit', 'workoutsDateFrom', 'workoutsDateTo',
  'workoutsSearchQuery', 'hrvPeriod', 'hrvVisibleLimit', 'hooperPeriod',
  'hooperVisibleLimit', 'activeRpeWorkoutId', 'isNewRpeWorkout',
  'rpeModalMode', 'draftSegments', 'selectedRpeValue', 'chartCompare',
  'chartWeekly', 'hrvLogs', 'chartHrv', 'bleDevice', 'bleRrBuffer',
  'bleTimerInterval', 'blePhase', 'bleSecondsLeft', 'bleLastHr',
  'hooperLogs', 'chartHooper'
];
const globalObj = typeof globalThis !== 'undefined' ? globalThis : window;
for (const key of stateAliases) {
  const descriptor = {
    get() { return AppState[key]; },
    set(v) { AppState[key] = v; },
    configurable: true
  };
  Object.defineProperty(globalObj, key, descriptor);
  if (globalObj !== window) {
    Object.defineProperty(window, key, descriptor);
  }
}
// filterByPeriod — функция, не свойство AppState
Object.defineProperty(globalObj, 'filterByPeriod', {
  value: filterByPeriod,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'filterByPeriod', {
    value: filterByPeriod,
    configurable: true,
    writable: true
  });
}
// Функции из store.js, нужные другим модулям
Object.defineProperty(globalObj, 'mergeCloudValue', {
  value: mergeCloudValue,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'mergeCloudValue', {
    value: mergeCloudValue,
    configurable: true,
    writable: true
  });
}
Object.defineProperty(globalObj, 'isCloudMergeable', {
  value: isCloudMergeable,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'isCloudMergeable', {
    value: isCloudMergeable,
    configurable: true,
    writable: true
  });
}
Object.defineProperty(globalObj, 'saveState', {
  value: saveState,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'saveState', {
    value: saveState,
    configurable: true,
    writable: true
  });
}
Object.defineProperty(globalObj, 'loadState', {
  value: loadState,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'loadState', {
    value: loadState,
    configurable: true,
    writable: true
  });
}
Object.defineProperty(globalObj, 'sortWorkoutsChrono', {
  value: sortWorkoutsChrono,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'sortWorkoutsChrono', {
    value: sortWorkoutsChrono,
    configurable: true,
    writable: true
  });
}
// DataStore — объект с методами get/set
Object.defineProperty(globalObj, 'DataStore', {
  value: DataStore,
  configurable: true,
  writable: true
});
if (globalObj !== window) {
  Object.defineProperty(window, 'DataStore', {
    value: DataStore,
    configurable: true,
    writable: true
  });
}
