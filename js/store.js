// === store.js: Хранилище (DataStore), SyncAdapter, константы и состояние приложения ===

// Unified Storage Adapter (ready to swap localStorage for Supabase API)
const DataStore = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  },
  setLocalOnly(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      console.warn('localStorage write failed:', e);
      if (!window._storageErrShown && typeof showToast === 'function') {
        window._storageErrShown = true;
        showToast('Не удалось сохранить данные в браузере (переполнено хранилище или приватный режим)', 'error');
      }
    }
  },
  set(key, val) {
    this.setLocalOnly(key, val);
    if (window.CloudSync && typeof window.CloudSync.schedulePush === 'function') {
      window.CloudSync.schedulePush(key, val);
    }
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
let weightLogs = [];
const chartWeight = null;
const weightChartMode = 'weight'; // 'weight' | 'bodyfat' | 'ratio'
const weightChartDays = 14;
const weightHistoryPeriod = '14';
const weightVisibleLimit = 14;
const zoneSummaryDays = 7;
const calendarMetric = 'vol'; // 'vol' | 'load'
const weeklyChartMode = 'time'; // 'time' | 'dist' | 'srpe'
const weeklyChartCount = 4; // 4 | 8
let morningRhrMap = {};
let skippedHrvDates = [];
const AVAILABLE_DAY_TAGS = ['Недосып', 'Перелёт/Переезд', 'Стресс', 'Простуда', 'Тяжёлые ноги', 'Алкоголь'];
let dayTagsMap = {};
const selectedCheckinTags = [];
const selectedHooperTags = [];
const responseLoadMetric = 'dist'; // 'dist' | 'time' | 'srpe' | 'trimp'
const responseChartDays = 14;
const chartLoadResponse = null;
const zonesViewMode = 'bar'; // 'bar' | 'chart'
const chartZonesDoughnut = null;
const weightLoadDays = 14;
const chartWeightLoad = null;

const SEGMENT_TYPES = {
  warmup: { label: 'Разминка', badge: 'bg-sky-100 text-sky-800' },
  interval: { label: 'Интервал', badge: 'bg-emerald-100 text-emerald-800' },
  interval_block: { label: 'Интервальный блок', badge: 'bg-violet-100 text-violet-800' },
  recovery: { label: 'Восстановление', badge: 'bg-amber-100 text-amber-800' },
  steady: { label: 'Основная часть', badge: 'bg-slate-100 text-slate-800' },
  cooldown: { label: 'Заминка', badge: 'bg-indigo-100 text-indigo-800' }
};

const RPE_SCALE = [
  { val: 1, label: '1', short: 'Очень легко', text: 'Очень легко — практически без усилий, спокойная прогулка', color: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  { val: 2, label: '2', short: 'Легко', text: 'Легко — комфортное дыхание, можно свободно разговаривать', color: 'bg-emerald-100 border-emerald-300 text-emerald-900' },
  { val: 3, label: '3', short: 'Умеренно', text: 'Умеренно — лёгкое потоотделение, ровный темп', color: 'bg-lime-100 border-lime-300 text-lime-900' },
  { val: 4, label: '4', short: 'Довольно тяжело', text: 'Довольно тяжело — дыхание учащённое, но контролируемое', color: 'bg-yellow-100 border-yellow-300 text-yellow-900' },
  { val: 5, label: '5', short: 'Тяжело', text: 'Тяжело — заметное усилие, говорить сложно', color: 'bg-amber-100 border-amber-300 text-amber-900' },
  { val: 6, label: '6', short: 'Тяжелее среднего', text: 'Тяжелее среднего — выраженная нагрузка, высокий темп', color: 'bg-orange-100 border-orange-300 text-orange-900' },
  { val: 7, label: '7', short: 'Очень тяжело', text: 'Очень тяжело — нужно заставлять себя держать темп', color: 'bg-orange-200 border-orange-400 text-orange-950' },
  { val: 8, label: '8', short: 'Крайне тяжело', text: 'Крайне тяжело — на грани переносимости, короткие фразы', color: 'bg-rose-100 border-rose-300 text-rose-900' },
  { val: 9, label: '9', short: 'Почти максимум', text: 'Почти максимум — предельный интервал или финишный спурт', color: 'bg-rose-200 border-rose-400 text-rose-950' },
  { val: 10, label: '10', short: 'Максимум', text: 'Максимум — абсолютный предел возможностей', color: 'bg-red-600 border-red-700 text-white' }
];

let profile = { hrRest: 58, hrMax: 188, sex: 'male', level: 'amateur', age: 30, hrvPaused: false, lthr: null, zoneThresholds: [94, 113, 132, 150, 169] };
let workouts = [];
const workoutsSportFilter = 'all';
const loadSportFilter = 'all';
const workoutsVisibleLimit = 15;
const workoutsDateFrom = '';
const workoutsDateTo = '';
const workoutsSearchQuery = '';
const hrvPeriod = '14';
const hrvVisibleLimit = 14;
const hooperPeriod = '14';
const hooperVisibleLimit = 14;

function filterByPeriod(items, periodVal) {
  if (periodVal === 'all') return items;
  const days = parseInt(periodVal, 10);
  if (isNaN(days)) return items;
  const cutoff = isoDaysAgo(days - 1);
  return items.filter(x => (x.date || '') >= cutoff);
}
const activeRpeWorkoutId = null;
const isNewRpeWorkout = false;
const rpeModalMode = 'segments'; // 'segments' | 'overall'
const draftSegments = [];
const selectedRpeValue = null;
const chartCompare = null;
const chartWeekly = null;
let hrvLogs = [];
const chartHrv = null;
const bleDevice = null;
const bleRrBuffer = [];
const bleTimerInterval = null;
const blePhase = 'idle'; // 'stabilize' | 'measure' | 'idle'
const bleSecondsLeft = 0;
const bleLastHr = null;
let hooperLogs = [];
const chartHooper = null;

function loadState() {
  const p = DataStore.get(STORAGE_KEY_PROFILE, null);
  if (p) profile = { ...profile, ...p };
  const w = DataStore.get(STORAGE_KEY_WORKOUTS, null);
  workouts = Array.isArray(w) ? w.map(item => ({ ...item, sport: normalizeSportType(item.sport) })) : [];
  const h = DataStore.get(STORAGE_KEY_HRV, null);
  hrvLogs = Array.isArray(h) ? h : [];
  const hp = DataStore.get(STORAGE_KEY_HOOPER, null);
  hooperLogs = Array.isArray(hp) ? hp : [];
  const wl = DataStore.get(STORAGE_KEY_WEIGHT, null);
  weightLogs = Array.isArray(wl) ? wl : [];
  const tg = DataStore.get(STORAGE_KEY_TAGS, null);
  dayTagsMap = (tg && typeof tg === 'object' && !Array.isArray(tg)) ? tg : {};
  const rhrRaw = DataStore.get(STORAGE_KEY_RHR, null);
  morningRhrMap = (rhrRaw && typeof rhrRaw === 'object' && !Array.isArray(rhrRaw)) ? rhrRaw : {};
  const skipRaw = DataStore.get(STORAGE_KEY_SKIP_HRV, null);
  skippedHrvDates = Array.isArray(skipRaw) ? skipRaw : [];
  sortWorkoutsChrono(workouts);
}


// Tombstones для удалённых из Intervals.icu записей: хранят время удаления и истекают по TTL,
// а не обрезаются по количеству (иначе старые удаления «воскресают» при следующей синхронизации).
const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const TOMBSTONE_MAX_ITEMS = 2000;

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

function saveState() {
  DataStore.set(STORAGE_KEY_PROFILE, profile);
  DataStore.set(STORAGE_KEY_WORKOUTS, workouts);
  DataStore.set(STORAGE_KEY_HRV, hrvLogs);
  DataStore.set(STORAGE_KEY_HOOPER, hooperLogs);
  DataStore.set(STORAGE_KEY_WEIGHT, weightLogs);
  DataStore.set(STORAGE_KEY_TAGS, dayTagsMap);
  DataStore.set(STORAGE_KEY_RHR, morningRhrMap);
  DataStore.set(STORAGE_KEY_SKIP_HRV, skippedHrvDates);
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
