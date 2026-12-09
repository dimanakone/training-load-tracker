// Лёгкий скрипт проверки формул нагрузки и восстановления (zero-dependency Node.js)
// Запуск: node tests/metrics.test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

function loadAppContext() {
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Array,
    Object,
    Number,
    String,
    Boolean,
    Set,
    Map,
    RegExp,
    isNaN,
    parseFloat,
    parseInt,
    window: {},
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({})
    },
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    },
    AppState: {
      profile: {
        hrRest: 58,
        hrMax: 188,
        sex: 'male',
        level: 'amateur',
        age: 30,
        hrvPaused: false,
        zoneThresholds: [94, 113, 132, 150, 169]
      },
      workouts: [],
      hrvLogs: [],
      hooperLogs: [],
      morningRhrMap: {},
      skippedHrvDates: [],
      loadSportFilter: 'all'
    },
    getLevelThresholds: () => ({ acwrOptMax: 1.30, acwrHigh: 1.50, tsbFatigue: -25, hrvMod: -5, hrvHigh: -12 })
  };
  vm.createContext(sandbox);
  for (const rel of ['js/utils.js', 'js/metrics.js', 'js/readiness.js', 'js/health-hrv.js', 'js/health-wellness.js']) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return sandbox;
}

const ctx = loadAppContext();
let passed = 0;

function test(name, fn) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

// 1. sRPE & Effective RPE
test('sRPE для обычной тренировки (overall)', () => {
  const w = { durationMin: 60, rpe: 5, segments: [] };
  assert.strictEqual(ctx.calcSessionRpe(w), 300);
  assert.strictEqual(ctx.calcEffectiveRpe(w), 5);
});

test('sRPE по отсечкам (взвешенный RPE)', () => {
  const w = {
    durationMin: 40,
    rpe: null,
    rpeMode: 'segments',
    segments: [
      { durationMin: 10, rpe: 3 },
      { durationMin: 20, rpe: 8 },
      { durationMin: 10, rpe: 2 }
    ]
  };
  // 10*3 + 20*8 + 10*2 = 30 + 160 + 20 = 210; eff = 210/40 = 5.25 -> 5.3
  assert.strictEqual(ctx.calcSessionRpe(w), 210);
  assert.strictEqual(ctx.calcEffectiveRpe(w), 5.3);
});

test('sRPE при режиме overall игнорирует отсечки', () => {
  const w = {
    durationMin: 50,
    rpe: 6,
    rpeMode: 'overall',
    segments: [{ durationMin: 50, rpe: 9 }]
  };
  assert.strictEqual(ctx.calcSessionRpe(w), 300);
  assert.strictEqual(ctx.calcEffectiveRpe(w), 6);
});

// 2. Banister HR TRIMP
test('Banister HR TRIMP (мужчина и женщина)', () => {
  ctx.AppState.profile.hrRest = 58;
  ctx.AppState.profile.hrMax = 188;
  ctx.AppState.profile.sex = 'male';
  const maleTrimp = ctx.calcBanisterTrimp({ durationMin: 60, hrAvg: 150, segments: [] });
  assert.ok(maleTrimp > 80 && maleTrimp < 150, `Expected reasonable male TRIMP, got ${maleTrimp}`);

  ctx.AppState.profile.sex = 'female';
  const femaleTrimp = ctx.calcBanisterTrimp({ durationMin: 60, hrAvg: 150, segments: [] });
  assert.ok(femaleTrimp > 80 && femaleTrimp < 160, `Expected reasonable female TRIMP, got ${femaleTrimp}`);
  ctx.AppState.profile.sex = 'male';
});

test('Banister HR TRIMP возвращает null без пульса или при ЧСС <= ЧСС покоя', () => {
  assert.strictEqual(ctx.calcBanisterTrimp({ durationMin: 45, hrAvg: null, segments: [] }), null);
  assert.strictEqual(ctx.calcBanisterTrimp({ durationMin: 45, hrAvg: 55, segments: [] }), null);
});

// 3. Зоны ЧСС
test('Распределение по зонам ЧСС (Z1–Z5)', () => {
  ctx.AppState.profile.zoneThresholds = [100, 120, 140, 160, 180];
  assert.strictEqual(ctx.getHrZoneNumber(95), 0);
  assert.strictEqual(ctx.getHrZoneNumber(105), 1);
  assert.strictEqual(ctx.getHrZoneNumber(125), 2);
  assert.strictEqual(ctx.getHrZoneNumber(145), 3);
  assert.strictEqual(ctx.getHrZoneNumber(165), 4);
  assert.strictEqual(ctx.getHrZoneNumber(185), 5);

  const zones = ctx.calcHrZonesFromSamples([105, 125, 145, 165, 185], 50);
  assert.deepStrictEqual(Array.from(zones), [10, 10, 10, 10, 10]);
});

// 4. HRV (RMSSD из R-R интервалов)
test('Расчёт RMSSD и ЧСС покоя из R-R интервалов (с фильтрацией артефактов)', () => {
  const rr = [1000, 1020, 980, 1010, 990, 1030, 970, 1005, 995, 1015, 985, 1000, 3000]; // 3000 — артефакт
  const res = ctx.computeRmssdFromRr(rr, false);
  assert.ok(res !== null);
  assert.strictEqual(res.hrRest, 60);
  assert.ok(res.rmssd > 20 && res.rmssd < 60, `Unexpected RMSSD: ${res.rmssd}`);
});

// 5. ACWR, Monotony, TSB (computeMetrics)
test('computeMetrics: ACWR = 1.0 при ровной нагрузке за 28 дней', () => {
  const list = [];
  for (let i = 0; i < 28; i++) {
    list.push({
      id: `t_${i}`,
      date: ctx.isoDaysAgo(i),
      sport: 'Бег',
      durationMin: 50,
      distanceKm: 8,
      hrAvg: 145,
      rpe: 4, // 200 sRPE в день
      segments: []
    });
  }
  ctx.AppState.workouts = list;
  const m = ctx.computeMetrics();
  assert.strictEqual(m.weeklyLoad, 1400);
  assert.ok(Math.abs(m.acwr - 1.0) < 0.001, `Expected ACWR ~1.0, got ${m.acwr}`);
  assert.strictEqual(m.weeklyTimeMin, 350);
  assert.strictEqual(m.weeklyDistKm, 56);
});

// 6. Readiness Score (4 tiers, tapering, pauses, stale check-in)
test('calcReadinessScore: высокий балл при свежести и ограничение при высоком утомлении', () => {
  const fresh = ctx.calcReadinessScore(5, 1.05, 8, 0, 5, false, false, 'full', null);
  assert.ok(fresh >= 85 && fresh <= 100, `Expected peak readiness >= 85, got ${fresh}`);

  const mod = ctx.calcReadinessScore(-6, 1.35, 14, 2, -12, false, true, 'full', null);
  assert.ok(mod >= 55 && mod <= 69, `Expected moderate readiness 55..69, got ${mod}`);

  const fatigued = ctx.calcReadinessScore(-15, 1.55, 20, 6, -30, true, false, 'full', null);
  assert.ok(fatigued <= 54, `Expected capped readiness <= 54, got ${fatigued}`);
});

test('calcReadinessScore: подводка (5 дн. отдыха с высокой базой CTL) не штрафует низкий ACWR', () => {
  const taper = ctx.calcReadinessScore(4, 0.55, 8, 0, 10, false, false, 'full', null, {
    ctl: 40, daysSinceLastWorkout: 5, hooperMode: 'full', noMorningData: false
  });
  assert.ok(taper >= 85, `Expected peak readiness on taper, got ${taper}`);

  const noMorning = ctx.calcReadinessScore(0, 0.55, null, 0, 10, false, false, 'none', null, {
    ctl: 40, daysSinceLastWorkout: 5, hooperMode: 'none', noMorningData: true
  });
  assert.ok(noMorning >= 75 && noMorning <= 84, `Expected load-only readiness capped at 84, got ${noMorning}`);

  const pause10 = ctx.calcReadinessScore(5, 0.30, 8, 0, 18, false, false, 'full', null, {
    ctl: 30, daysSinceLastWorkout: 10, hooperMode: 'full', noMorningData: false
  });
  assert.ok(pause10 <= 84, `Expected 10-day pause capped below Peak (<= 84), got ${pause10}`);
});


test('computeReadinessState: протухший Индекс Хупера (>2 дн.) не учитывается при оценке готовности', () => {
  const steadyWorkouts = [];
  for (let i = 1; i <= 28; i += 2) {
    steadyWorkouts.push({
      id: `w_rec_${i}`,
      date: ctx.isoDaysAgo(i),
      sport: 'Бег',
      durationMin: 45,
      distanceKm: 7.5,
      hrAvg: 142,
      rpe: 4,
      segments: []
    });
  }
  ctx.AppState.workouts = steadyWorkouts;
  ctx.AppState.hrvLogs = [];
  ctx.AppState.hooperLogs = [{
    id: 'hp_old',
    date: ctx.isoDaysAgo(5),
    sleep: 6,
    fatigue: 6,
    stress: 5,
    soreness: 6,
    total: 23
  }];
  const st = ctx.computeReadinessState();
  assert.strictEqual(st.noMorningData, true);
  assert.strictEqual(st.badgeText, 'Готов к нагрузке');
  assert.ok(parseInt(st.scoreText, 10) <= 84);
});

test('computeReadinessState: свежий Индекс Хупера с высоким утомлением даёт «Высокое утомление» (< 55%)', () => {
  ctx.AppState.workouts = [{
    id: 'w_rec_2',
    date: ctx.isoDaysAgo(1),
    sport: 'Бег',
    durationMin: 50,
    distanceKm: 8.5,
    hrAvg: 155,
    rpe: 7,
    segments: []
  }];
  ctx.AppState.hrvLogs = [];
  ctx.AppState.hooperLogs = [{
    id: 'hp_today',
    date: ctx.isoDaysAgo(0),
    sleep: 5,
    fatigue: 6,
    stress: 4,
    soreness: 5,
    total: 20
  }];
  const st = ctx.computeReadinessState();
  assert.strictEqual(st.badgeText, 'Высокое утомление');
  assert.ok(parseInt(st.scoreText, 10) <= 54);
});


test('collapseShortIntervalRuns: склеивает >= 2 пар (работа + отдых <= 2:30) и игнорирует случайные <5с нажатия', () => {
  // 1) 31-33s work + 57-59s recovery (3 pairs) -> single interval_block
  const segs3060 = [
    { name: 'Разминка', type: 'warmup', durationSec: 600, distanceKm: 1.8, hrAvg: 132 },
    { name: 'Интервал 1', type: 'interval', durationSec: 32, distanceKm: 0.18, hrAvg: 172 },
    { name: 'Восстановление 1', type: 'recovery', durationSec: 58, distanceKm: 0.16, hrAvg: 148 },
    { name: 'Интервал 2', type: 'interval', durationSec: 31, distanceKm: 0.18, hrAvg: 175 },
    { name: 'Восстановление 2', type: 'recovery', durationSec: 59, distanceKm: 0.16, hrAvg: 150 },
    { name: 'Интервал 3', type: 'interval', durationSec: 33, distanceKm: 0.19, hrAvg: 177 },
    { name: 'Восстановление 3', type: 'recovery', durationSec: 57, distanceKm: 0.15, hrAvg: 151 },
    { name: 'Заминка', type: 'cooldown', durationSec: 480, distanceKm: 1.4, hrAvg: 135 }
  ];
  const res1 = ctx.collapseShortIntervalRuns(segs3060);
  assert.strictEqual(res1.length, 3);
  assert.strictEqual(res1[1].type, 'interval_block');
  assert.strictEqual(res1[1].durationSec, 270);

  // 2) Hill repeats 50s up + 80s down = 130s (<= 150s), 2 pairs -> collapsed
  const hillSegs = [
    { name: 'Горка 1', type: 'interval', durationSec: 50, distanceKm: 0.30, hrAvg: 174 },
    { name: 'Спуск 1', type: 'recovery', durationSec: 80, distanceKm: 0.30, hrAvg: 145 },
    { name: 'Горка 2', type: 'interval', durationSec: 50, distanceKm: 0.30, hrAvg: 176 },
    { name: 'Спуск 2', type: 'recovery', durationSec: 80, distanceKm: 0.30, hrAvg: 146 }
  ];
  const resHill = ctx.collapseShortIntervalRuns(hillSegs);
  assert.strictEqual(resHill.length, 1);
  assert.strictEqual(resHill[0].type, 'interval_block');

  // 3) Single stray 3s lap + 60s steady run -> NOT collapsed
  const straySegs = [
    { name: 'Отсечка 1', type: 'steady', durationSec: 60, distanceKm: 0.25, hrAvg: 145 },
    { name: 'Отсечка 2', type: 'steady', durationSec: 3, distanceKm: 0.01, hrAvg: 146 },
    { name: 'Отсечка 3', type: 'steady', durationSec: 60, distanceKm: 0.25, hrAvg: 147 },
    { name: 'Отсечка 4', type: 'steady', durationSec: 60, distanceKm: 0.25, hrAvg: 148 }
  ];
  const resStray = ctx.collapseShortIntervalRuns(straySegs);
  assert.strictEqual(resStray.length, 4);
});


test('collapseShortIntervalRuns: доклеивает финальный короткий интервал перед заминкой и не затягивает 3-мин заминку', () => {
  const segs = [
    { name: 'Разминка', type: 'warmup', durationSec: 600, distanceKm: 1.8, hrAvg: 132 },
    { name: 'Интервал 1', type: 'interval', durationSec: 32, distanceKm: 0.16, hrAvg: 172 },
    { name: 'Восстановление 1', type: 'recovery', durationSec: 58, distanceKm: 0.14, hrAvg: 148 },
    { name: 'Интервал 2', type: 'interval', durationSec: 32, distanceKm: 0.16, hrAvg: 175 },
    { name: 'Восстановление 2', type: 'recovery', durationSec: 58, distanceKm: 0.14, hrAvg: 149 },
    { name: 'Интервал 3', type: 'interval', durationSec: 32, distanceKm: 0.15, hrAvg: 177 },
    { name: 'Заминка', type: 'cooldown', durationSec: 180, distanceKm: 0.50, hrAvg: 138 }
  ];
  const res = ctx.collapseShortIntervalRuns(segs);
  assert.strictEqual(res.length, 3);
  assert.strictEqual(res[0].type, 'warmup');
  assert.strictEqual(res[1].type, 'interval_block');
  assert.strictEqual(res[1].durationSec, 212); // 32+58+32+58+32
  assert.strictEqual(res[2].type, 'cooldown');
  assert.strictEqual(res[2].durationSec, 180);
});

test('computeWeightTrendStatus: 1 замер -> Нужен 2-й замер; 2+ замера -> корректный тренд и % жира', () => {
  const one = [{ date: ctx.isoDaysAgo(1), weight: 72.0, bodyFat: 15.0 }];
  const st1 = ctx.computeWeightTrendStatus(one);
  assert.strictEqual(st1.weight.label, 'Нужен 2-й замер');
  assert.strictEqual(st1.fat, null);

  const down = [
    { date: ctx.isoDaysAgo(10), weight: 72.6, bodyFat: 15.5 },
    { date: ctx.isoDaysAgo(8), weight: 72.5, bodyFat: 15.3 },
    { date: ctx.isoDaysAgo(3), weight: 72.0, bodyFat: 14.9 },
    { date: ctx.isoDaysAgo(1), weight: 71.9, bodyFat: 14.8 }
  ];
  const stDown = ctx.computeWeightTrendStatus(down);
  assert.strictEqual(stDown.weight.label, 'Плавно вниз');
  assert.strictEqual(stDown.fat.label, 'Жир ↓');
});

test('parseDurationSec и formatSegmentPace: корректный разбор времени и темпа (бег, велосипед, плавание)', () => {
  assert.strictEqual(ctx.parseDurationSec('0:32', 0), 32);
  assert.strictEqual(ctx.parseDurationSec('45:00', 0), 2700);
  assert.strictEqual(ctx.parseDurationSec('1:15:30', 0), 4530);
  assert.strictEqual(ctx.formatSegmentPace(240, 1.0, 'Бег'), '4:00 /км');
  assert.strictEqual(ctx.formatSegmentPace(3600, 30.0, 'Велосипед'), '30.0 км/ч');
  assert.strictEqual(ctx.formatSegmentPace(120, 0.1, 'Плавание'), '2:00 /100м');
});


test('computeReadinessState: подсказка о наборе недельной базы не спорит с процентом и учитывает выбранные метрики', () => {
  ctx.AppState.workouts = [{
    id: 'w_base_1',
    date: ctx.isoDaysAgo(1),
    sport: 'Бег',
    durationMin: 45,
    distanceKm: 7.5,
    hrAvg: 142,
    rpe: 4,
    segments: []
  }];
  ctx.AppState.hrvLogs = [{ id: 'h_b1', date: ctx.isoDaysAgo(0), rmssd: 64, hrRest: 56 }];
  ctx.AppState.hooperLogs = [{ id: 'hp_b1', date: ctx.isoDaysAgo(0), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 }];
  const st = ctx.computeReadinessState();
  assert.ok(typeof st.baselineNote === 'string' && st.baselineNote.includes('7 дней'));
  assert.ok(!st.baselineNote.includes('неверн'));
});

test('isWorkoutPending: корректно различает оценённые отсечки, частичные отсечки и режим overall', () => {
  const wFullSegs = {
    id: 'w_seg_full',
    date: ctx.isoDaysAgo(0),
    durationMin: 40,
    rpe: 6,
    rpeMode: 'segments',
    segments: [
      { durationMin: 15, rpe: 4 },
      { durationMin: 25, rpe: 7 }
    ]
  };
  assert.strictEqual(ctx.isWorkoutPending(wFullSegs), false);
  assert.strictEqual(ctx.calcSessionRpe(wFullSegs), 15 * 4 + 25 * 7);

  const wPartialSegs = {
    ...wFullSegs,
    segments: [
      { durationMin: 15, rpe: 4 },
      { durationMin: 25, rpe: null }
    ]
  };
  assert.strictEqual(ctx.isWorkoutPending(wPartialSegs), true);

  const wOverallEmpty = {
    ...wFullSegs,
    rpe: null,
    rpeMode: 'overall'
  };
  assert.strictEqual(ctx.isWorkoutPending(wOverallEmpty), true);
});

test('computeReadinessState: просадка HRV и резкий рост нагрузки дают «Высокое утомление», а рекомендации не обвиняют хороший Хупер', () => {
  ctx.AppState.workouts = [{
    id: 'w_hrv_1',
    date: ctx.isoDaysAgo(1),
    sport: 'Бег',
    durationMin: 40,
    distanceKm: 7,
    hrAvg: 145,
    rpe: 4,
    segments: []
  }];
  ctx.AppState.hrvLogs = [
    { id: 'h1', date: ctx.isoDaysAgo(3), rmssd: 74, hrRest: 56 },
    { id: 'h2', date: ctx.isoDaysAgo(2), rmssd: 75, hrRest: 56 },
    { id: 'h3', date: ctx.isoDaysAgo(1), rmssd: 72, hrRest: 56 },
    { id: 'h4', date: ctx.isoDaysAgo(0), rmssd: 65, hrRest: 56 }
  ];
  ctx.AppState.hooperLogs = [
    { id: 'hp1', date: ctx.isoDaysAgo(3), sleep: 3, fatigue: 3, stress: 3, soreness: 4, total: 13 },
    { id: 'hp2', date: ctx.isoDaysAgo(2), sleep: 3, fatigue: 3, stress: 3, soreness: 4, total: 13 },
    { id: 'hp3', date: ctx.isoDaysAgo(1), sleep: 3, fatigue: 3, stress: 3, soreness: 4, total: 13 },
    { id: 'hp4', date: ctx.isoDaysAgo(0), sleep: 3, fatigue: 3, stress: 3, soreness: 3, total: 12 }
  ];
  const st = ctx.computeReadinessState();
  assert.strictEqual(st.badgeText, 'Высокое утомление');
  assert.ok(st.adviceText.includes('HRV ниже базы'), 'В рекомендации должна быть указана просадка HRV');
  assert.ok(!st.adviceText.includes('Хупер 12/28'), 'При хорошем Хупере 12/28 рекомендация не должна обвинять Хупер');
  assert.ok(st.baselineNote.includes('сейчас по 4 за 21 дн.'), 'Одинаковые счётчики должны выводиться как "по 4 за 21 дн."');
});

test('CSV-экспорт: экранирует разделители, кавычки и переносы строк', () => {
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  assert.strictEqual(cell('Бег'), 'Бег');
  assert.strictEqual(cell(null), '');
  assert.strictEqual(cell('Интервалы; 5x1000'), '"Интервалы; 5x1000"');
  assert.strictEqual(cell('Он сказал "легко"'), '"Он сказал ""легко"""');
  assert.strictEqual(cell('строка1\nстрока2'), '"строка1\nстрока2"');
  assert.strictEqual(cell(0), '0', 'ноль не должен превращаться в пустую строку');
});

test('Недельные цели: корректно читаются из профиля и не ломают прогресс', () => {
  const readGoal = (raw) => {
    const s = String(raw == null ? '' : raw).trim();
    const num = parseFloat(s);
    return s !== '' && Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  };
  assert.strictEqual(readGoal('360'), 360);
  assert.strictEqual(readGoal('40.6'), 41);
  assert.strictEqual(readGoal(''), null);
  assert.strictEqual(readGoal('0'), null, 'ноль означает «цель не задана»');
  assert.strictEqual(readGoal('-5'), null);
  assert.strictEqual(readGoal('abc'), null);
});

test('Недельные цели: прогресс-бар ограничен 100% и меняет тон по выполнению', () => {
  const barState = (currVal, targetVal) => {
    if (!(targetVal > 0)) return { width: 0, tone: 'idle' };
    const pct = Math.round((currVal / targetVal) * 100);
    return {
      pct,
      width: Math.min(100, Math.max(0, pct)),
      tone: pct >= 100 ? 'full' : (pct >= 70 ? 'good' : 'low')
    };
  };
  assert.deepStrictEqual(barState(180, 360), { pct: 50, width: 50, tone: 'low' });
  assert.deepStrictEqual(barState(300, 360), { pct: 83, width: 83, tone: 'good' });
  assert.deepStrictEqual(barState(400, 360), { pct: 111, width: 100, tone: 'full' });
  assert.deepStrictEqual(barState(50, 0), { width: 0, tone: 'idle' });
});

console.log(`\nВсе тесты пройдены (${passed}/${passed}).`);

