// Автономные unit-тесты для бинарного .fit-парсера, CSV-парсера и склейки интервалов (zero-dependency Node.js)
// Запуск: node tests/parsers.test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

function loadParsersContext() {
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
    ArrayBuffer,
    DataView,
    Uint8Array,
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
      workouts: []
    }
  };
  vm.createContext(sandbox);
  for (const rel of ['js/utils.js', 'js/metrics.js', 'js/parsers.js', 'js/parsers-fit.js', 'js/parsers-tcx.js', 'js/parsers-gpx.js', 'js/parsers-csv.js']) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return sandbox;
}

// Хелпер генерации валидного бинарного .FIT-буфера (little-endian)
function buildSyntheticFit({ session, laps = [], records = [] }) {
  const chunks = [];
  const pushU8 = (v) => chunks.push(v & 0xFF);
  const pushU16 = (v) => { chunks.push(v & 0xFF, (v >> 8) & 0xFF); };
  const pushU32 = (v) => { chunks.push(v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF); };

  const writeDef = (localNum, globalNum, fields) => {
    pushU8(0x40 | (localNum & 0x0F)); // Definition header
    pushU8(0); // reserved
    pushU8(0); // little-endian
    pushU16(globalNum);
    pushU8(fields.length);
    for (const f of fields) {
      pushU8(f.num);
      pushU8(f.size);
      pushU8(f.baseType);
    }
  };

  const writeData = (localNum, fields, obj) => {
    pushU8(localNum & 0x0F);
    for (const f of fields) {
      const val = obj[f.num];
      if (f.size === 1) pushU8(val === undefined ? 0xFF : val);
      else if (f.size === 2) pushU16(val === undefined ? 0xFFFF : val);
      else if (f.size === 4) pushU32(val === undefined ? 0xFFFFFFFF : val);
    }
  };

  // Local 0: Session (global 18)
  const sessFields = [
    { num: 2, size: 4, baseType: 0x86 }, // start_time (uint32)
    { num: 5, size: 1, baseType: 0x00 }, // sport (enum)
    { num: 8, size: 4, baseType: 0x86 }, // total_timer_time (ms)
    { num: 9, size: 4, baseType: 0x86 }, // total_distance (cm)
    { num: 16, size: 1, baseType: 0x02 }, // avg_heart_rate
    { num: 17, size: 1, baseType: 0x02 }, // max_heart_rate
    { num: 193, size: 1, baseType: 0x02 } // workout_rpe (10..100)
  ];
  writeDef(0, 18, sessFields);
  writeData(0, sessFields, session);

  // Local 1: Lap (global 19)
  if (laps.length) {
    const lapFields = [
      { num: 2, size: 4, baseType: 0x86 }, // start_time
      { num: 8, size: 4, baseType: 0x86 }, // total_timer_time (ms)
      { num: 9, size: 4, baseType: 0x86 }, // total_distance (cm)
      { num: 15, size: 1, baseType: 0x02 }, // avg_heart_rate
      { num: 23, size: 1, baseType: 0x00 }, // intensity
      { num: 24, size: 1, baseType: 0x00 } // lap_trigger (0=manual, 2=distance)
    ];
    writeDef(1, 19, lapFields);
    for (const lap of laps) writeData(1, lapFields, lap);
  }

  // Local 2: Record (global 20)
  if (records.length) {
    const recFields = [
      { num: 253, size: 4, baseType: 0x86 }, // timestamp
      { num: 3, size: 1, baseType: 0x02 } // heart_rate
    ];
    writeDef(2, 20, recFields);
    for (const rec of records) writeData(2, recFields, rec);
  }

  const dataSize = chunks.length;
  const headerSize = 14;
  const totalBuf = new ArrayBuffer(headerSize + dataSize + 2);
  const view = new DataView(totalBuf);
  const u8 = new Uint8Array(totalBuf);

  u8[0] = headerSize;
  u8[1] = 0x20; // protocol version
  view.setUint16(2, 2100, true); // profile version
  view.setUint32(4, dataSize, true);
  u8[8] = '.'.charCodeAt(0);
  u8[9] = 'F'.charCodeAt(0);
  u8[10] = 'I'.charCodeAt(0);
  u8[11] = 'T'.charCodeAt(0);
  view.setUint16(12, 0, true); // header CRC placeholder

  u8.set(chunks, headerSize);
  return totalBuf;
}

const ctx = loadParsersContext();
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.message}`);
    failed++;
  }
}

console.log('Запуск тестов парсеров (.fit, .csv, отсечки)...\n');

test('parseFIT: возвращает [] на пустом или битом буфере', () => {
  const emptyRes = ctx.window.parseFIT(new ArrayBuffer(0), 'empty.fit');
  const badRes = ctx.window.parseFIT(new ArrayBuffer(16), 'bad.fit');
  assert.ok(Array.isArray(emptyRes) && emptyRes.length === 0);
  assert.ok(Array.isArray(badRes) && badRes.length === 0);
});

test('parseFIT: читает сессию, RPE из поля 193, зоны ЧСС и склеивает автокруги (lap_trigger=2)', () => {
  const FIT_EPOCH_SEC = Math.floor(Date.UTC(1989, 11, 31, 0, 0, 0) / 1000);
  const startFitTs = Math.floor(Date.UTC(2026, 4, 10, 7, 30, 0) / 1000) - FIT_EPOCH_SEC;

  // 2 автокруга по 1 км (trigger=2) + ручной финиш разминки (trigger=0) => склеиваются в 1 блок;
  // затем 2 ручных отрезка (trigger=0): быстрый темповый и заминка.
  const buf = buildSyntheticFit({
    session: {
      2: startFitTs,
      5: 1, // running -> Бег
      8: 1800 * 1000, // 30:00 (total_timer_time)
      9: 6000 * 100, // 6.00 км
      16: 152, // avg HR
      17: 176, // max HR
      193: 70 // RPE 70 -> 7
    },
    laps: [
      { 2: startFitTs, 8: 300 * 1000, 9: 1000 * 100, 15: 135, 23: 0, 24: 2 }, // автокруг 1 км
      { 2: startFitTs + 300, 8: 300 * 1000, 9: 1000 * 100, 15: 139, 23: 0, 24: 0 }, // конец разминки (ручной)
      { 2: startFitTs + 600, 8: 600 * 1000, 9: 2500 * 100, 15: 168, 23: 5, 24: 0 }, // интервал 2.5 км
      { 2: startFitTs + 1200, 8: 600 * 1000, 9: 1500 * 100, 15: 136, 23: 3, 24: 0 } // заминка 1.5 км
    ],
    records: [
      { 253: startFitTs + 10, 3: 135 }, // Z3
      { 253: startFitTs + 20, 3: 155 }, // Z4
      { 253: startFitTs + 30, 3: 174 } // Z5
    ]
  });

  const workouts = ctx.window.parseFIT(buf, 'tempo_test.fit');
  assert.strictEqual(workouts.length, 1);
  const w = workouts[0];
  assert.strictEqual(w.sport, 'Бег');
  assert.strictEqual(w.durationSec, 1800);
  assert.strictEqual(w.durationMin, 30);
  assert.strictEqual(w.distanceKm, 6);
  assert.strictEqual(w.hrAvg, 152);
  assert.strictEqual(w.hrMax, 176);
  assert.strictEqual(w.rpe, 7);
  assert.strictEqual(w.rpeMode, 'overall');
  assert.strictEqual(w.segments.length, 3, '2 автокруга должны склеиться в 1 сегмент + 2 ручных = 3');
  assert.strictEqual(w.segments[0].durationSec, 600);
  assert.strictEqual(w.segments[0].distanceKm, 2);
  assert.strictEqual(w.segments[1].type, 'interval');
  assert.strictEqual(w.segments[2].type, 'cooldown');

  assert.ok(Array.isArray(w.hrZones) && w.hrZones.length === 5, 'hrZones должны быть массивом из 5 зон');
  const zoneSum = w.hrZones.reduce((a, b) => a + b, 0);
  assert.strictEqual(zoneSum, 30, 'Сумма минут по зонам ЧСС должна равняться длительности тренировки');
});

test('collapseShortIntervalRuns: склеивает повторяющиеся короткие интервалы (<= 2:30) в один блок', () => {
  const segs = [
    { id: '1', name: 'Разминка', type: 'warmup', durationSec: 600, durationMin: 10, distanceKm: 2, hrAvg: 135, rpe: null },
    { id: '2', name: 'Интервал 1', type: 'interval', durationSec: 60, durationMin: 1, distanceKm: 0.3, hrAvg: 172, rpe: null },
    { id: '3', name: 'Восстановление 1', type: 'recovery', durationSec: 60, durationMin: 1, distanceKm: 0.15, hrAvg: 145, rpe: null },
    { id: '4', name: 'Интервал 2', type: 'interval', durationSec: 60, durationMin: 1, distanceKm: 0.3, hrAvg: 175, rpe: null },
    { id: '5', name: 'Восстановление 2', type: 'recovery', durationSec: 60, durationMin: 1, distanceKm: 0.15, hrAvg: 148, rpe: null },
    { id: '6', name: 'Заминка', type: 'cooldown', durationSec: 480, durationMin: 8, distanceKm: 1.5, hrAvg: 132, rpe: null }
  ];
  const res = ctx.collapseShortIntervalRuns(segs);
  assert.strictEqual(res.length, 3, 'Разминка + склеенная серия интервалов + Заминка');
  assert.strictEqual(res[0].type, 'warmup');
  assert.strictEqual(res[1].type, 'interval_block');
  assert.strictEqual(res[1].durationSec, 240);
  assert.strictEqual(res[2].type, 'cooldown');
});

test('parseWorkoutCSV: корректно парсит CSV с точкой с запятой, секундами и метрами', () => {
  const csv = [
    'Date;Sport;Duration;Distance;AvgHR',
    '2026-05-12 08:15;Running;2700;9500;148',
    '2026-05-13 18:00;Cycling;60;28.4;136'
  ].join('\n');

  const list = ctx.window.parseWorkoutCSV(csv, 'export.csv');
  assert.strictEqual(list.length, 2);
  assert.strictEqual(list[0].date, '2026-05-12');
  assert.strictEqual(list[0].startTime, '08:15');
  assert.strictEqual(list[0].sport, 'Бег');
  assert.strictEqual(list[0].durationMin, 45);
  assert.strictEqual(list[0].distanceKm, 9.5);
  assert.strictEqual(list[0].hrAvg, 148);

  assert.strictEqual(list[1].sport, 'Велосипед');
  assert.strictEqual(list[1].durationMin, 60);
  assert.strictEqual(list[1].distanceKm, 28.4);
  assert.strictEqual(list[1].hrAvg, 136);
});

console.log(`\nИтого: ${passed} пройдено, ${failed} провалено.`);
if (failed > 0) process.exit(1);
