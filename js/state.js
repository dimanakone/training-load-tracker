// === state.js: Единый контейнер состояния приложения ===
// Все приложение использует AppState вместо неявных глобальных переменных.

const AppState = {
  // Профиль пользователя
  profile: {
    hrRest: 58,
    hrMax: 188,
    sex: 'male',
    level: 'amateur',
    age: 30,
    hrvPaused: false,
    lthr: null,
    zoneThresholds: [94, 113, 132, 150, 169],
    deletedIcuIds: [],
    deletedIcuWeightDates: [],
    deletedIcuHrvDates: [],
    workoutsClearedAt: null
  },

  // Тренировки
  workouts: [],
  workoutsSportFilter: 'all',
  loadSportFilter: 'all',
  workoutsVisibleLimit: 15,
  workoutsDateFrom: '',
  workoutsDateTo: '',
  workoutsSearchQuery: '',

  // Wellness-логи
  hrvLogs: [],
  hooperLogs: [],
  weightLogs: [],
  dayTagsMap: {},
  morningRhrMap: {},
  skippedHrvDates: [],

  // RPE модалка
  activeRpeWorkoutId: null,
  isNewRpeWorkout: false,
  rpeModalMode: 'segments',
  draftSegments: [],
  selectedRpeValue: null,
  selectedCheckinTags: [],
  selectedHooperTags: [],

  // Настройки отображения
  zoneSummaryDays: 7,
  calendarMetric: 'vol',
  weeklyChartMode: 'time',
  weeklyChartCount: 4,
  responseLoadMetric: 'dist',
  responseChartDays: 14,
  zonesViewMode: 'bar',
  weightLoadDays: 14,
  weightChartMode: 'weight',
  weightChartDays: 14,
  weightHistoryPeriod: '14',
  weightVisibleLimit: 14,

  // Периоды HRV/Хупера
  hrvPeriod: '14',
  hrvVisibleLimit: 14,
  hooperPeriod: '14',
  hooperVisibleLimit: 14,

  // Активная вкладка
  activeTab: 'home',

  // Аутентификация и облако
  currentUser: { name: 'Гость', email: '', role: 'athlete', loggedIn: false },
  coachesWithAccess: [],
  coachAthletes: [],
  syncIntegrations: { icu: false },

  // Chart.js инстансы (храним здесь, чтобы не держать в глобалах)
  chartWeight: null,
  chartLoadResponse: null,
  chartZonesDoughnut: null,
  chartWeightLoad: null,
  chartCompare: null,
  chartWeekly: null,
  chartHrv: null,
  chartHooper: null,

  // BLE (датчик ЧСС)
  bleDevice: null,
  bleRrBuffer: [],
  bleTimerInterval: null,
  blePhase: 'idle',
  bleSecondsLeft: 0,
  bleLastHr: null,

  // Константы (не меняются)
  AVAILABLE_DAY_TAGS: ['Недосып', 'Перелёт/Переезд', 'Стресс', 'Простуда', 'Тяжёлые ноги', 'Алкоголь'],
  RPE_SCALE: [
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
  ],
  SEGMENT_TYPES: {
    warmup: { label: 'Разминка', badge: 'bg-sky-100 text-sky-800' },
    interval: { label: 'Интервал', badge: 'bg-emerald-100 text-emerald-800' },
    interval_block: { label: 'Интервальный блок', badge: 'bg-violet-100 text-violet-800' },
    recovery: { label: 'Восстановление', badge: 'bg-amber-100 text-amber-800' },
    steady: { label: 'Основная часть', badge: 'bg-slate-100 text-slate-800' },
    cooldown: { label: 'Заминка', badge: 'bg-indigo-100 text-indigo-800' }
  },
  STORAGE_KEY_WORKOUTS: 'trimp_workouts_v2',
  STORAGE_KEY_PROFILE: 'trimp_profile_v1',
  STORAGE_KEY_HRV: 'trimp_hrv_v1',
  STORAGE_KEY_HOOPER: 'trimp_hooper_v1',
  STORAGE_KEY_TAGS: 'trimp_day_tags_v1',
  STORAGE_KEY_RHR: 'trimp_morning_rhr_v1',
  STORAGE_KEY_SKIP_HRV: 'trimp_skip_hrv_v1',
  STORAGE_KEY_WEIGHT: 'trimp_weight_v1',
  TOMBSTONE_TTL_MS: 180 * 24 * 60 * 60 * 1000,
  TOMBSTONE_MAX_ITEMS: 2000
};

// Экспортируем в глобальную область для совместимости с существующими модулями
window.AppState = AppState;
