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
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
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
    let added = 0, skipped = 0;
    for (const item of incomingList) {
      const isDup = workouts.some(ex => {
        if (item.externalId && ex.externalId && item.externalId === ex.externalId) return true;
        if (item.startedAt && ex.startedAt) {
          const t1 = Date.parse(item.startedAt), t2 = Date.parse(ex.startedAt);
          if (!isNaN(t1) && !isNaN(t2) && Math.abs(t1 - t2) <= 120000) return true;
        }
        return false;
      });
      if (isDup) { skipped++; continue; }
      workouts.unshift({
        ...item,
        sport: normalizeSportType(item.sport),
        durationSec: getWorkoutSec(item),
        durationMin: Math.max(1, Math.round(getWorkoutSec(item) / 60))
      });
      added++;
    }
    if (added > 0) {
      sortWorkoutsChrono(workouts);
      saveState();
      renderAll();
    }
    return { added, skipped };
  },
  mergeWellness({ hrv = [], weight = [] } = {}) {
    let updated = 0;
    hrv.forEach(entry => {
      if (entry && entry.date && (entry.rmssd || entry.hrRest)) {
        hrvLogs = hrvLogs.filter(h => h.date !== entry.date);
        hrvLogs.push(entry);
        updated++;
      }
    });
    weight.forEach(entry => {
      if (entry && entry.date && entry.weight) {
        weightLogs = weightLogs.filter(w => w.date !== entry.date);
        weightLogs.push(entry);
        updated++;
      }
    });
    if (updated > 0) {
      hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
      weightLogs.sort((a, b) => a.date.localeCompare(b.date));
      saveState();
      renderAll();
    }
    return { updated };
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
let chartWeight = null;
let weightChartMode = 'weight'; // 'weight' | 'bodyfat' | 'ratio'
let weightChartDays = 14;
let weightHistoryPeriod = '14';
let weightVisibleLimit = 14;
let zoneSummaryDays = 7;
let calendarMetric = 'vol'; // 'vol' | 'load'
let weeklyChartMode = 'time'; // 'time' | 'dist' | 'srpe'
let weeklyChartCount = 4; // 4 | 8
let morningRhrMap = {};
let skippedHrvDates = [];
const AVAILABLE_DAY_TAGS = ['Недосып', 'Перелёт/Переезд', 'Стресс', 'Простуда', 'Тяжёлые ноги', 'Алкоголь'];
let dayTagsMap = {};
let selectedCheckinTags = [];
let selectedHooperTags = [];
let responseLoadMetric = 'dist'; // 'dist' | 'time' | 'srpe' | 'trimp'
let responseChartDays = 14;
let chartLoadResponse = null;
let zonesViewMode = 'bar'; // 'bar' | 'chart'
let chartZonesDoughnut = null;
let weightLoadDays = 14;
let chartWeightLoad = null;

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

let profile = { hrRest: 58, hrMax: 188, sex: 'male', level: 'amateur', age: 30, hrvPaused: false, lthr: null, zoneThresholds: [94, 113, 132, 150, 169], weeklyGoalsEnabled: true, weeklyGoalHours: 5, weeklyGoalDist: 35 };
let workouts = [];
let workoutsSportFilter = 'all';
let loadSportFilter = 'all';
let workoutsVisibleLimit = 15;
let workoutsDateFrom = '';
let workoutsDateTo = '';
let workoutsSearchQuery = '';
let hrvPeriod = '14';
let hrvVisibleLimit = 14;
let hooperPeriod = '14';
let hooperVisibleLimit = 14;

function filterByPeriod(items, periodVal) {
  if (periodVal === 'all') return items;
  const days = parseInt(periodVal, 10);
  if (isNaN(days)) return items;
  const cutoff = isoDaysAgo(days - 1);
  return items.filter(x => (x.date || '') >= cutoff);
}
let activeRpeWorkoutId = null;
let isNewRpeWorkout = false;
let rpeModalMode = 'segments'; // 'segments' | 'overall'
let draftSegments = [];
let selectedRpeValue = null;
let chartCompare = null;
let chartWeekly = null;
let hrvLogs = [];
let chartHrv = null;
let bleDevice = null;
let bleRrBuffer = [];
let bleTimerInterval = null;
let blePhase = 'idle'; // 'stabilize' | 'measure' | 'idle'
let bleSecondsLeft = 0;
let bleLastHr = null;
let hooperLogs = [];
let chartHooper = null;

function loadState() {
  const p = DataStore.get(STORAGE_KEY_PROFILE, null);
  if (p) profile = { ...profile, ...p };
  const w = DataStore.get(STORAGE_KEY_WORKOUTS, null);
  if (w) workouts = w.map(item => ({ ...item, sport: normalizeSportType(item.sport) }));
  const h = DataStore.get(STORAGE_KEY_HRV, null);
  if (h) hrvLogs = h;
  const hp = DataStore.get(STORAGE_KEY_HOOPER, null);
  if (hp) hooperLogs = hp;
  const wl = DataStore.get(STORAGE_KEY_WEIGHT, null);
  if (wl) weightLogs = wl;
  const tg = DataStore.get(STORAGE_KEY_TAGS, null);
  if (tg) dayTagsMap = tg;
  const rhrRaw = DataStore.get(STORAGE_KEY_RHR, null);
  if (rhrRaw) morningRhrMap = rhrRaw;
  const skipRaw = DataStore.get(STORAGE_KEY_SKIP_HRV, null);
  if (skipRaw) skippedHrvDates = skipRaw;
  let cleanStarted = false;
  try { cleanStarted = localStorage.getItem('trimp_clean_started_v1') === '1'; } catch (e) {}
  if (!cleanStarted) {
    if (!Array.isArray(workouts) || workouts.length === 0) {
      workouts = getInitialSampleWorkouts();
    } else if (workouts.every(x => /^w\d+$/.test(String(x.id || ''))) && !workouts.some(x => x.id === 'w030')) {
      const existingIds = new Set(workouts.map(x => x.id));
      workouts = [...getInitialSampleWorkouts().filter(x => !existingIds.has(x.id)), ...workouts];
    }
    if (!Array.isArray(hrvLogs) || hrvLogs.length === 0) {
      hrvLogs = getInitialSampleHrv();
    } else if (hrvLogs.every(x => /^h\d+$/.test(String(x.id || ''))) && !hrvLogs.some(x => x.id === 'h001')) {
      const existingDates = new Set(hrvLogs.map(x => x.date));
      hrvLogs = [...getInitialSampleHrv().filter(x => !existingDates.has(x.date)), ...hrvLogs].sort((a, b) => a.date.localeCompare(b.date));
    }
    if (!Array.isArray(hooperLogs) || hooperLogs.length === 0) {
      hooperLogs = getInitialSampleHooper();
    } else if (hooperLogs.every(x => /^hp\d+$/.test(String(x.id || ''))) && !hooperLogs.some(x => x.id === 'hp001')) {
      const existingDates = new Set(hooperLogs.map(x => x.date));
      hooperLogs = [...getInitialSampleHooper().filter(x => !existingDates.has(x.date)), ...hooperLogs].sort((a, b) => a.date.localeCompare(b.date));
    }
    if (!Array.isArray(weightLogs) || weightLogs.length === 0) {
      weightLogs = getInitialSampleWeight();
    } else if (weightLogs.every(x => String(x.id || '').startsWith('wlog_demo_')) && weightLogs.length < 22) {
      weightLogs = getInitialSampleWeight();
    }
    if (!dayTagsMap || Object.keys(dayTagsMap).length === 0) {
      dayTagsMap = {
        [isoDaysAgo(12)]: ['Стресс'],
        [isoDaysAgo(4)]: ['Недосып', 'Тяжёлые ноги'],
        [isoDaysAgo(3)]: ['Недосып'],
        [isoDaysAgo(1)]: []
      };
    }
  } else {
    if (!Array.isArray(workouts)) workouts = [];
    if (!Array.isArray(hrvLogs)) hrvLogs = [];
    if (!Array.isArray(hooperLogs)) hooperLogs = [];
    if (!Array.isArray(weightLogs)) weightLogs = [];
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
