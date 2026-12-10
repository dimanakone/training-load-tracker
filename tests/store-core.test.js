// Автономные тесты функций слияния и tombstones store.js (zero-dependency Node.js)
// Запуск: node tests/store-core.test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

function createStoreTestEnv() {
  const storage = new Map();
  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); },
    get length() { return storage.size; },
    key: (i) => Array.from(storage.keys())[i] ?? null
  };

  const pushed = [];
  const CloudSync = {
    schedulePush: (k, v) => pushed.push({ key: k, value: v })
  };

  const sandbox = {
    console, Date, Math, JSON, Array, Object, Number, String, Boolean,
    Set, Map, Promise, setTimeout, clearTimeout, isNaN, parseFloat, parseInt,
    localStorage,
    window: { CloudSync },
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({})
    },
    currentUser: { name: 'Гость', email: '', role: 'athlete', loggedIn: false },
    coachesWithAccess: [],
    coachAthletes: [],
    syncIntegrations: { icu: false },
    saveUserAuth: () => {},
    updateHeaderAuthUI: () => {},
    loadState: () => {},
    renderAll: () => {},
    renderCabinetPanel: () => {},
    showToast: () => {}
  };

  vm.createContext(sandbox);
  const utilsCode = fs.readFileSync(path.join(root, 'js/utils.js'), 'utf8');
  vm.runInContext(utilsCode, sandbox, { filename: 'js/utils.js' });
  const demoDataCode = fs.readFileSync(path.join(root, 'js/demo-data.js'), 'utf8');
  vm.runInContext(demoDataCode, sandbox, { filename: 'js/demo-data.js' });
  const stateCode = fs.readFileSync(path.join(root, 'js/state.js'), 'utf8');
  vm.runInContext(stateCode, sandbox, { filename: 'js/state.js' });
  sandbox.AppState = sandbox.window.AppState;
  const storeCode = fs.readFileSync(path.join(root, 'js/store.js'), 'utf8');
  vm.runInContext(storeCode, sandbox, { filename: 'js/store.js' });
  // В браузере window === globalThis; в vm sandbox.window — отдельный объект
  for (const fn of ['filterByPeriod', 'mergeCloudValue', 'isCloudMergeable', 'saveState', 'loadState', 'sortWorkoutsChrono']) {
    if (typeof sandbox[fn] === 'function') sandbox.window[fn] = sandbox[fn];
  }
  sandbox.DataStore = sandbox.window.DataStore;

  return { sandbox, storage, pushed };
}

async function run() {
  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  }

  await test('authMode позволяет переключать режим входа и регистрации', () => {
    const viewsCabinetCode = fs.readFileSync(path.join(root, 'js/views-cabinet.js'), 'utf8');
    assert.match(viewsCabinetCode, /let authMode\s*=\s*['"]login['"]/);
  });

  await test('DataStore переносит прежнее значение из localStorage в IndexedDB', async () => {
    const { sandbox, storage } = createStoreTestEnv();
    const idb = new Map();
    sandbox.localStorage.setItem('trimp_profile_v1', JSON.stringify({ hrRest: 52 }));
    sandbox.window.idbKeyval = {
      async get(key) { return idb.get(key); },
      async set(key, value) { idb.set(key, value); }
    };

    const value = await sandbox.DataStore.get('trimp_profile_v1', null);
    assert.strictEqual(value.hrRest, 52);
    assert.strictEqual(idb.get('trimp_profile_v1').hrRest, 52);
    assert.strictEqual(storage.has('trimp_profile_v1'), false);
  });

  await test('DataStore читает значение, записанное сырой строкой (тема, id владельца)', async () => {
    const { sandbox } = createStoreTestEnv();
    const idb = new Map();
    sandbox.localStorage.setItem('trimp_theme_v1', 'dark');
    sandbox.window.idbKeyval = {
      async get(key) { return idb.get(key); },
      async set(key, value) { idb.set(key, value); }
    };

    assert.strictEqual(await sandbox.DataStore.get('trimp_theme_v1', 'light'), 'dark');
    assert.strictEqual(idb.get('trimp_theme_v1'), 'dark');
  });

  await test('DataStore.migrateFromLocalStorage переносит все ключи и ставит флаг', async () => {
    const { sandbox, storage } = createStoreTestEnv();
    const idb = new Map();
    sandbox.localStorage.setItem('trimp_workouts_v2', JSON.stringify([{ id: 'w1' }]));
    sandbox.localStorage.setItem('trimp_theme_v1', 'dark');
    sandbox.localStorage.setItem('trimp_cloud_owner_id_v1', 'user-a');
    sandbox.localStorage.setItem('trimp_cloud_dirty_keys_v1:user-a', JSON.stringify(['trimp_hrv_v1']));
    sandbox.localStorage.setItem('legacy_other_key', 'x');
    sandbox.window.idbKeyval = {
      async get(key) { return idb.get(key); },
      async set(key, value) { idb.set(key, value); }
    };

    const complete = await sandbox.DataStore.migrateFromLocalStorage();
    assert.strictEqual(complete, true);
    assert.deepStrictEqual(idb.get('trimp_workouts_v2'), [{ id: 'w1' }]);
    assert.strictEqual(idb.get('trimp_theme_v1'), 'dark');
    assert.strictEqual(idb.get('trimp_cloud_owner_id_v1'), 'user-a');
    assert.strictEqual(storage.has('trimp_workouts_v2'), false);
    assert.strictEqual(storage.has('trimp_theme_v1'), false);
    // Ключи облачности и флаг переноса остаются в localStorage
    assert.strictEqual(storage.has('trimp_cloud_dirty_keys_v1:user-a'), true);
    assert.strictEqual(storage.has('legacy_other_key'), true);
    assert.strictEqual(storage.get('trimp_idb_migrated_v1'), '1');
  });

  await test('DataStore.migrateFromLocalStorage не перезаписывает более свежее значение IndexedDB', async () => {
    const { sandbox, storage } = createStoreTestEnv();
    const idb = new Map([['trimp_workouts_v2', [{ id: 'fresh' }]]]);
    sandbox.localStorage.setItem('trimp_workouts_v2', JSON.stringify([{ id: 'legacy' }]));
    sandbox.window.idbKeyval = {
      async get(key) { return idb.get(key); },
      async set(key, value) { idb.set(key, value); }
    };

    const complete = await sandbox.DataStore.migrateFromLocalStorage();
    assert.deepStrictEqual(idb.get('trimp_workouts_v2'), [{ id: 'fresh' }]);
    assert.strictEqual(complete, false);
    // Расхождение значений — локальную копию не удаляем
    assert.strictEqual(storage.has('trimp_workouts_v2'), true);
    assert.strictEqual(storage.has('trimp_idb_migrated_v1'), false);
  });

  await test('DataStore использует localStorage, если IndexedDB недоступна', async () => {
    const { sandbox, storage } = createStoreTestEnv();
    sandbox.localStorage.setItem('trimp_profile_v1', JSON.stringify({ hrRest: 53 }));
    sandbox.window.idbKeyval = {
      async get() { throw new Error('IndexedDB unavailable'); },
      async set() { throw new Error('IndexedDB unavailable'); }
    };

    const value = await sandbox.DataStore.get('trimp_profile_v1', null);
    assert.strictEqual(value.hrRest, 53);
    const saved = await sandbox.DataStore.setLocalOnly('trimp_profile_v1', { hrRest: 54 });
    assert.strictEqual(saved, true);
    assert.strictEqual(JSON.parse(storage.get('trimp_profile_v1')).hrRest, 54);
  });

  await test('DataStore после первого отказа IndexedDB не обращается к ней повторно', async () => {
    const { sandbox, storage } = createStoreTestEnv();
    let getCalls = 0;
    sandbox.localStorage.setItem('trimp_hrv_v1', JSON.stringify([{ date: '2026-12-01' }]));
    sandbox.window.idbKeyval = {
      async get() { getCalls++; throw new Error('IndexedDB unavailable'); },
      async set() { getCalls++; throw new Error('IndexedDB unavailable'); },
      async del() { getCalls++; throw new Error('IndexedDB unavailable'); }
    };

    await sandbox.DataStore.get('trimp_hrv_v1', []);
    const callsAfterFirst = getCalls;
    assert.strictEqual(callsAfterFirst, 1);
    const value = await sandbox.DataStore.get('trimp_hrv_v1', []);
    assert.strictEqual(getCalls, callsAfterFirst);
    assert.strictEqual(value[0].date, '2026-12-01');
    assert.strictEqual(await sandbox.DataStore.setLocalOnly('trimp_hrv_v1', []), true);
    assert.strictEqual(getCalls, callsAfterFirst);
    assert.strictEqual(storage.get('trimp_hrv_v1'), '[]');
    assert.strictEqual(sandbox.DataStore.isUsingLocalStorage, true);
  });

  // 1. mergeLogsByDate: локальные и удалённые по разным датам сохраняются оба, отсортированы
  await test('mergeLogsByDate объединяет записи по разным датам и сортирует', () => {
    const ctx = createStoreTestEnv().sandbox;
    const local = [{ id: 'l1', date: '2026-12-02', rmssd: 60 }];
    const remote = [{ id: 'r1', date: '2026-12-01', rmssd: 50 }];
    const merged = ctx.mergeLogsByDate(local, remote);
    assert.deepStrictEqual(merged.map(x => x.date), ['2026-12-01', '2026-12-02']);
    assert.deepStrictEqual(merged.map(x => x.id), ['r1', 'l1']);
  });

  // 2. mergeLogsByDate: конфликт одной даты — локальная побеждает
  await test('mergeLogsByDate при конфликте даты оставляет локальную запись', () => {
    const ctx = createStoreTestEnv().sandbox;
    const local = [{ id: 'l1', date: '2026-12-01', rmssd: 99 }];
    const remote = [{ id: 'r1', date: '2026-12-01', rmssd: 50 }];
    const merged = ctx.mergeLogsByDate(local, remote);
    assert.strictEqual(merged.length, 1);
    assert.strictEqual(merged[0].id, 'l1');
    assert.strictEqual(merged[0].rmssd, 99);
  });

  // 3. mergeLogsByDate: пустой локальный -> удалённый; пустой удалённый -> локальный
  await test('mergeLogsByDate возвращает непустую сторону при пустой другой', () => {
    const ctx = createStoreTestEnv().sandbox;
    assert.deepStrictEqual(ctx.mergeLogsByDate([], [{ id: 'r1', date: '2026-12-01' }]), [{ id: 'r1', date: '2026-12-01' }]);
    assert.deepStrictEqual(ctx.mergeLogsByDate([{ id: 'l1', date: '2026-12-01' }], []), [{ id: 'l1', date: '2026-12-01' }]);
    assert.deepStrictEqual(ctx.mergeLogsByDate([], []), []);
  });

  // 4. mergeDayTagsMap: объединение тегов по датам без дублей
  await test('mergeDayTagsMap объединяет теги по датам без дублей', () => {
    const ctx = createStoreTestEnv().sandbox;
    const local = { '2026-12-01': ['Недосып'], '2026-12-02': ['Стресс'] };
    const remote = { '2026-12-01': ['Перелёт/Переезд'], '2026-12-03': ['Алкоголь'] };
    const merged = ctx.mergeDayTagsMap(local, remote);
    assert.deepStrictEqual(merged['2026-12-01'].sort(), ['Недосып', 'Перелёт/Переезд']);
    assert.strictEqual(JSON.stringify(merged['2026-12-02']), JSON.stringify(['Стресс']));
    assert.strictEqual(JSON.stringify(merged['2026-12-03']), JSON.stringify(['Алкоголь']));
    assert.ok(!merged['2026-12-01'].includes('Недосып') || merged['2026-12-01'].filter(t => t === 'Недосып').length === 1);
  });

  // 5. mergeDayTagsMap: пустые/некорректные значения игнорируются
  await test('mergeDayTagsMap игнорирует пустые и некорректные значения', () => {
    const ctx = createStoreTestEnv().sandbox;
    const merged = ctx.mergeDayTagsMap({ '2026-12-01': [], 'bad': 'not-array' }, { '2026-12-01': ['Стресс'] });
    assert.deepStrictEqual(merged['2026-12-01'], ['Стресс']);
    assert.strictEqual(merged.bad, undefined);
  });

  // 6. mergeMorningRhrMap: локальное приоритетнее, пустые не перезаписывают
  await test('mergeMorningRhrMap приоритизирует локальное значение', () => {
    const ctx = createStoreTestEnv().sandbox;
    const local = { '2026-12-01': 52, '2026-12-02': null };
    const remote = { '2026-12-01': 50, '2026-12-03': 55 };
    const merged = ctx.mergeMorningRhrMap(local, remote);
    assert.strictEqual(merged['2026-12-01'], 52);
    assert.strictEqual(merged['2026-12-02'], undefined);
    assert.strictEqual(merged['2026-12-03'], 55);
  });

  // 7. mergeDateList: объединение списков дат, сортировка, без дублей
  await test('mergeDateList объединяет и сортирует даты без дублей', () => {
    const ctx = createStoreTestEnv().sandbox;
    const merged = ctx.mergeDateList(['2026-12-03', '2026-12-01'], ['2026-12-02', '2026-12-01']);
    assert.strictEqual(JSON.stringify(merged), JSON.stringify(['2026-12-01', '2026-12-02', '2026-12-03']));
  });

  // 8. mergeCloudValue: диспетчер по типам ключей
  await test('mergeCloudValue диспетчеризует по стратегии ключа', () => {
    const ctx = createStoreTestEnv().sandbox;
    assert.strictEqual(JSON.stringify(ctx.mergeCloudValue('trimp_hrv_v1', [{ date: '2026-12-02' }], [{ date: '2026-12-01' }]).map(x => x.date)), JSON.stringify(['2026-12-01', '2026-12-02']));
    assert.strictEqual(JSON.stringify(ctx.mergeCloudValue('trimp_day_tags_v1', {}, {})), JSON.stringify({}));
    assert.strictEqual(JSON.stringify(ctx.mergeCloudValue('trimp_morning_rhr_v1', { '2026-12-01': 52 }, { '2026-12-01': 50 })), JSON.stringify({ '2026-12-01': 52 }));
    assert.strictEqual(JSON.stringify(ctx.mergeCloudValue('trimp_skip_hrv_v1', ['2026-12-02'], ['2026-12-01'])), JSON.stringify(['2026-12-01', '2026-12-02']));
    assert.strictEqual(ctx.mergeCloudValue('unknown_key', 'local', 'remote'), 'remote');
  });

  // 9. isCloudMergeable: true для wellness ключей, false для прочих
  await test('isCloudMergeable правильно определяет mergeable ключи', () => {
    const ctx = createStoreTestEnv().sandbox;
    assert.strictEqual(ctx.isCloudMergeable('trimp_hrv_v1'), true);
    assert.strictEqual(ctx.isCloudMergeable('trimp_hooper_v1'), true);
    assert.strictEqual(ctx.isCloudMergeable('trimp_weight_v1'), true);
    assert.strictEqual(ctx.isCloudMergeable('trimp_day_tags_v1'), true);
    assert.strictEqual(ctx.isCloudMergeable('trimp_morning_rhr_v1'), true);
    assert.strictEqual(ctx.isCloudMergeable('trimp_skip_hrv_v1'), true);
    assert.strictEqual(ctx.isCloudMergeable('trimp_workouts_v2'), false);
    assert.strictEqual(ctx.isCloudMergeable('trimp_profile_v1'), false);
    assert.strictEqual(ctx.isCloudMergeable('nonexistent'), false);
  });

  // 10. normalizeTombstones: пропускает null/undefined/пустые, нормализует v и at
  await test('normalizeTombstones пропускает пустые и нормализует объекты', () => {
    const ctx = createStoreTestEnv().sandbox;
    const out = ctx.normalizeTombstones([null, undefined, '', { v: 'abc', at: 123 }, { v: 'def' }, 'str']);
    assert.strictEqual(JSON.stringify(out), JSON.stringify([{ v: 'abc', at: 123 }, { v: 'def', at: 0 }, { v: 'str', at: 0 }]));
  });

  // 11. pruneTombstones: удаляет записи старше TTL 180 дней
  await test('pruneTombstones удаляет записи старше TTL 180 дней', () => {
    const ctx = createStoreTestEnv().sandbox;
    const now = Date.now();
    const old = { v: 'old-id', at: now - 200 * 24 * 60 * 60 * 1000 };
    const fresh = { v: 'fresh-id', at: now - 10 * 24 * 60 * 60 * 1000 };
    const pruned = ctx.pruneTombstones([old, fresh], now);
    assert.strictEqual(JSON.stringify(pruned), JSON.stringify([fresh]));
  });

  // 12. pruneTombstones: лимитирует до 2000 самых свежих
  await test('pruneTombstones лимитирует до TOMBSTONE_MAX_ITEMS', () => {
    const ctx = createStoreTestEnv().sandbox;
    const now = Date.now();
    const many = Array.from({ length: 2500 }, (_, i) => ({ v: `id-${i}`, at: now - i * 1000 }));
    const pruned = ctx.pruneTombstones(many, now);
    assert.strictEqual(pruned.length, 2000);
    assert.strictEqual(pruned[0].v, 'id-500');
  });

  // 13. tombstoneSet: возвращает Set из значений v
  await test('tombstoneSet возвращает Set значений v', () => {
    const ctx = createStoreTestEnv().sandbox;
    const now = Date.now();
    const set = ctx.tombstoneSet([{ v: 'a', at: now - 1000 }, { v: 'b', at: now - 2000 }]);
    assert.ok(set instanceof Set);
    assert.strictEqual(set.size, 2);
    assert.ok(set.has('a'));
    assert.ok(set.has('b'));
  });

  // 14. addTombstone / removeTombstone работают с внутренним профилем store.js
  await test('addTombstone и removeTombstone управляют deletedIcuIds во внутреннем профиле', () => {
    const ctx = createStoreTestEnv().sandbox;
    const ids = vm.runInContext(`
      addTombstone('deletedIcuIds', 'icu_123');
      addTombstone('deletedIcuIds', 'icu_456');
      AppState.profile.deletedIcuIds.map(t => t.v);
    `, ctx);
    assert.strictEqual(JSON.stringify(ids), JSON.stringify(['icu_123', 'icu_456']));
    const afterRemove = vm.runInContext(`
      removeTombstone('deletedIcuIds', 'icu_123');
      AppState.profile.deletedIcuIds.map(t => t.v);
    `, ctx);
    assert.strictEqual(JSON.stringify(afterRemove), JSON.stringify(['icu_456']));
    const afterUnknown = vm.runInContext(`
      removeTombstone('deletedIcuIds', 'неизвестно');
      AppState.profile.deletedIcuIds.map(t => t.v);
    `, ctx);
    assert.strictEqual(JSON.stringify(afterUnknown), JSON.stringify(['icu_456']));
  });

  // 15. recordDeletedIcuWorkout / Weight / HrvDate добавляют записи с префиксом/дроблением
  await test('recordDeletedIcu* добавляют tombstones с корректными ключами', () => {
    const ctx = createStoreTestEnv().sandbox;
    const result = vm.runInContext(`
      recordDeletedIcuWorkout({ id: 'icu_777', source: 'Intervals.icu' });
      recordDeletedIcuWeightDate('2026-12-01');
      recordDeletedIcuHrvDate('2026-12-02');
      [
        AppState.profile.deletedIcuIds.some(t => t.v === 'icu_777'),
        AppState.profile.deletedIcuWeightDates.some(t => t.v === '2026-12-01'),
        AppState.profile.deletedIcuHrvDates.some(t => t.v === '2026-12-02')
      ];
    `, ctx);
    assert.strictEqual(JSON.stringify(result), JSON.stringify([true, true, true]));
  });

  // 16. filterByPeriod: 'all' возвращает всё; число отрезает по дате
  await test('filterByPeriod фильтрует по периоду', () => {
    const ctx = createStoreTestEnv().sandbox;
    const d1 = ctx.isoDaysAgo(30);
    const d2 = ctx.isoDaysAgo(10);
    const d3 = ctx.isoDaysAgo(1);
    const items = [{ date: d1 }, { date: d2 }, { date: d3 }];
    assert.strictEqual(JSON.stringify(ctx.filterByPeriod(items, 'all')), JSON.stringify(items));
    const recent = ctx.filterByPeriod(items, 15);
    assert.strictEqual(JSON.stringify(recent.map(x => x.date)), JSON.stringify([d2, d3]));
    assert.strictEqual(ctx.filterByPeriod(items, 'abc'), items);
  });

  // 17. demo-data.js: загрузка демо и очистка только демо-записей
  await test('loadSampleDemoData заполняет состояние, clearDemoRecordsKeepReal удаляет только демо', () => {
    const ctx = createStoreTestEnv().sandbox;
    ctx.loadSampleDemoData();
    assert.ok(ctx.AppState.workouts.length > 0, 'демо-тренировки загружены');
    assert.ok(ctx.AppState.hrvLogs.length > 0, 'демо-HRV загружен');
    assert.ok(ctx.AppState.hooperLogs.length > 0, 'демо-Хупер загружен');
    assert.ok(ctx.AppState.weightLogs.length > 0, 'демо-вес загружен');
    assert.strictEqual(ctx.hasDemoRecords(), true);

    ctx.AppState.workouts.push({ id: 'real-1', date: ctx.isoDaysAgo(0), sport: 'Бег', durationMin: 30, rpe: 5, segments: [] });
    ctx.clearDemoRecordsKeepReal();

    assert.strictEqual(ctx.hasDemoRecords(), false);
    assert.strictEqual(JSON.stringify(ctx.AppState.workouts.map(w => w.id)), JSON.stringify(['real-1']));
    assert.strictEqual(ctx.AppState.hrvLogs.length, 0);
    assert.strictEqual(ctx.AppState.hooperLogs.length, 0);
    assert.strictEqual(ctx.AppState.weightLogs.length, 0);
  });

  console.log(`\nВсе тесты store-core пройдены (${passed}/${passed}).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
