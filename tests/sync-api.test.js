// Автономные тесты SyncAdapter и серверных функций Intervals.icu (zero-dependency Node.js)
// Запуск: node tests/sync-api.test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

function loadStoreContext() {
  const storage = new Map();
  const sandbox = {
    console, Date, Math, JSON, Array, Object, Number, String, Boolean, Set, Map,
    window: {},
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    renderAll: () => {},
    showToast: () => {}
  };
  vm.createContext(sandbox);
  for (const rel of [
    'js/utils.js', 'js/state.js', 'js/store.js',
    'js/cloud-core.js', 'js/cloud-push.js', 'js/cloud-pull.js',
    'js/cloud-auth.js', 'js/cloud-coach.js', 'js/cloud-intervals.js', 'js/cloud.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), sandbox, { filename: rel });
  }
  sandbox.AppState = sandbox.window.AppState;
  // В браузере window === globalThis; в vm пробрасываем глобальные функции store.js на window
  for (const fn of ['filterByPeriod', 'mergeCloudValue', 'isCloudMergeable', 'saveState', 'loadState', 'sortWorkoutsChrono']) {
    if (typeof sandbox[fn] === 'function') sandbox.window[fn] = sandbox[fn];
  }
  sandbox.DataStore = sandbox.window.DataStore;
  vm.runInContext(`
    if (typeof SyncAdapter !== "undefined") this.SyncAdapter = SyncAdapter;
    this.setTestWorkouts = function(arr) { AppState.workouts = arr; };
    this.getTestWorkouts = function() { return AppState.workouts; };
  `, sandbox);
  return sandbox;
}

async function run() {
  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  }

  // 1. SyncAdapter.mergeWorkouts
  await test('SyncAdapter.mergeWorkouts: не затирает ручной RPE и дедуплицирует по id / startedAt (±2 мин)', async () => {
    const ctx = loadStoreContext();
    ctx.setTestWorkouts([{
      id: 'icu_101',
      date: '2026-12-01',
      startTime: '08:00',
      startedAt: '2026-12-01T08:00:00.000Z',
      sport: 'Бег',
      durationSec: 2700,
      durationMin: 45,
      rpe: 7,
      source: 'Intervals.icu',
      segments: []
    }]);

    const adapter = ctx.SyncAdapter || ctx.window.SyncAdapter;
    const res = adapter.mergeWorkouts([
      // Duplicate by id with null RPE -> must NOT overwrite rpe: 7
      { id: 'icu_101', date: '2026-12-01', startTime: '08:00', sport: 'Бег', durationSec: 2700, durationMin: 45, rpe: null, source: 'Intervals.icu', segments: [{ name: 'A', durationSec: 600, rpe: null }] },
      // Duplicate by startedAt within 2 min
      { id: 'icu_101_dup', date: '2026-12-01', startTime: '08:01', startedAt: '2026-12-01T08:01:00.000Z', sport: 'Бег', durationSec: 2700, durationMin: 45, rpe: null, source: 'Intervals.icu', segments: [] },
      // Brand new workout
      { id: 'icu_102', date: '2026-12-02', startTime: '09:00', startedAt: '2026-12-02T09:00:00.000Z', sport: 'Бег', durationSec: 1800, durationMin: 30, rpe: null, source: 'Intervals.icu', segments: [] }
    ]);

    const mergedList = ctx.getTestWorkouts();
    assert.strictEqual(res.added, 1);
    assert.strictEqual(res.skipped, 2);
    assert.strictEqual(mergedList.length, 2);
    const w101 = mergedList.find(w => w.id === 'icu_101');
    assert.strictEqual(w101.rpe, 7);
    assert.strictEqual(w101.segments.length, 0);
  });

  // 1b. Пустые сегменты от API (enrich пропущен по таймауту) не затирают существующие
  await test('SyncAdapter.mergeWorkouts: пустой segments в ответе API не стирает сегменты тренировки', async () => {
    const ctx = loadStoreContext();
    ctx.setTestWorkouts([{
      id: 'icu_201',
      date: '2026-12-01',
      startTime: '08:00',
      sport: 'Бег',
      durationSec: 2700,
      durationMin: 45,
      rpe: null,
      source: 'Intervals.icu',
      segments: [{ name: 'Основная часть', durationSec: 2700, rpe: null }]
    }]);

    const adapter = ctx.SyncAdapter || ctx.window.SyncAdapter;
    adapter.mergeWorkouts([
      { id: 'icu_201', date: '2026-12-01', startTime: '08:00', sport: 'Бег', durationSec: 2700, durationMin: 45, rpe: null, source: 'Intervals.icu', segments: [] }
    ]);

    const w201 = ctx.getTestWorkouts().find(w => w.id === 'icu_201');
    assert.strictEqual(w201.segments.length, 1);
    assert.strictEqual(w201.segments[0].name, 'Основная часть');
  });

  // 1c. Локальная версия с более свежим updatedAt не затирается устаревшей облачной копией
  await test('SyncAdapter.mergeWorkouts: локальная правка с новым updatedAt побеждает входящую копию без RPE', async () => {
    const ctx = loadStoreContext();
    ctx.setTestWorkouts([{
      id: 'icu_301',
      date: '2026-12-01',
      startTime: '08:00',
      sport: 'Бег',
      durationSec: 2700,
      durationMin: 45,
      rpe: 8,
      rpeMode: 'overall',
      source: 'Intervals.icu',
      segments: [{ name: 'Основная часть', durationSec: 2700, rpe: 8 }],
      updatedAt: 2000
    }]);

    const adapter = ctx.SyncAdapter || ctx.window.SyncAdapter;
    adapter.mergeWorkouts([
      { id: 'icu_301', date: '2026-12-01', startTime: '08:00', sport: 'Бег', durationSec: 2700, durationMin: 45, rpe: null, source: 'Intervals.icu', segments: [], updatedAt: 1000 }
    ]);

    const w301 = ctx.getTestWorkouts().find(w => w.id === 'icu_301');
    assert.strictEqual(w301.rpe, 8);
    assert.strictEqual(w301.rpeMode, 'overall');
    assert.strictEqual(w301.segments[0].rpe, 8);
  });

  // 2. api/intervals-sync.js: 400 on invalid oldest date & 502 on upstream failure
  await test('api/intervals-sync.js: возвращает 400 на некорректную дату oldest и 502 при сбое upstream', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
    const handler = require(path.join(root, 'api/intervals-sync.js'));
    const origFetch = global.fetch;

    const makeRes = () => {
      const out = { statusCode: 200, body: null };
      return {
        status(code) { out.statusCode = code; return this; },
        json(obj) { out.body = obj; return out; },
        get result() { return out; }
      };
    };

    try {
      // Mock Supabase user + integration
      global.fetch = async (url) => {
        if (String(url).includes('/auth/v1/user')) {
          return { ok: true, status: 200, json: async () => ({ id: 'u1' }) };
        }
        if (String(url).includes('/rest/v1/user_integrations')) {
          return { ok: true, status: 200, json: async () => ([{ athlete_id: '0', access_token: 'apikey:secret' }]) };
        }
        // Upstream Intervals.icu returns 503
        return { ok: false, status: 503, json: async () => ({}) };
      };

      const res400 = makeRes();
      await handler({ headers: { authorization: 'Bearer tok' }, query: { oldest: 'not-a-date' } }, res400);
      assert.strictEqual(res400.result.statusCode, 400);

      const res502 = makeRes();
      await handler({ headers: { authorization: 'Bearer tok' }, query: { oldest: '2026-11-01' } }, res502);
      assert.strictEqual(res502.result.statusCode, 502);
    } finally {
      global.fetch = origFetch;
    }
  });

  // 3. api/intervals-auth.js: 400 on invalid JSON body in save_key
  await test('api/intervals-auth.js: возвращает 400 на битый JSON в save_key', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
    const handler = require(path.join(root, 'api/intervals-auth.js'));
    const origFetch = global.fetch;
    const out = { statusCode: 200, body: null };
    const res = {
      status(code) { out.statusCode = code; return this; },
      json(obj) { out.body = obj; return out; }
    };
    try {
      global.fetch = async (url) => {
        if (String(url).includes('/auth/v1/user')) {
          return { ok: true, status: 200, json: async () => ({ id: 'u1' }) };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      };
      await handler({
        method: 'POST',
        headers: { authorization: 'Bearer tok', host: 'trload.vercel.app' },
        query: { action: 'save_key' },
        body: '{invalid-json'
      }, res);
      assert.strictEqual(out.statusCode, 400);
    } finally {
      global.fetch = origFetch;
    }
  });

  // 4. api/intervals-sync.js: возвращает startedAt (UTC ISO) и SyncAdapter дедуплицирует с ручным .fit по времени
  await test('api/intervals-sync.js + SyncAdapter: startedAt в UTC предотвращает дубли с ручным импортом', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
    const handler = require(path.join(root, 'api/intervals-sync.js'));
    const origFetch = global.fetch;

    const makeRes = () => {
      const out = { statusCode: 200, body: null };
      return {
        status(code) { out.statusCode = code; return this; },
        json(obj) { out.body = obj; return out; },
        get result() { return out; }
      };
    };

    try {
      global.fetch = async (url) => {
        const u = String(url);
        if (u.includes('/auth/v1/user')) {
          return { ok: true, status: 200, json: async () => ({ id: 'u1' }) };
        }
        if (u.includes('/rest/v1/user_integrations')) {
          return { ok: true, status: 200, json: async () => ([{ athlete_id: '0', access_token: 'apikey:secret' }]) };
        }
        if (u.includes('/activities?')) {
          return {
            ok: true,
            status: 200,
            json: async () => ([{
              id: 'i99999',
              type: 'Run',
              name: 'Утренний кросс',
              start_date: '2026-12-03T05:30:00Z',
              start_date_local: '2026-12-03T08:30:00',
              moving_time: 2400,
              distance: 8000,
              average_heartrate: 145
            }])
          };
        }
        if (u.includes('/wellness?')) {
          return { ok: true, status: 200, json: async () => ([]) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      };

      const resOk = makeRes();
      await handler({ headers: { authorization: 'Bearer tok' }, query: { oldest: '2026-12-01' } }, resOk);
      assert.strictEqual(resOk.result.statusCode, 200);
      assert.strictEqual(resOk.result.body.workouts.length, 1);
      const icuWorkout = resOk.result.body.workouts[0];
      assert.strictEqual(icuWorkout.startedAt, '2026-12-03T05:30:00.000Z');

      // Manual FIT import with a different ID and timestamp within 30 seconds -> must NOT duplicate
      const ctx = loadStoreContext();
      ctx.setTestWorkouts([{
        id: 'fit_1700000000_abcd',
        externalId: 'fit:2026-12-03T05:30:30.000Z',
        startedAt: '2026-12-03T05:30:30.000Z',
        date: '2026-12-03',
        startTime: '08:30',
        sport: 'Бег',
        durationSec: 2400,
        durationMin: 40,
        rpe: 6,
        source: 'morning.fit',
        segments: []
      }]);
      const adapter = ctx.SyncAdapter || ctx.window.SyncAdapter;
      const mergeRes = adapter.mergeWorkouts([icuWorkout]);
      assert.strictEqual(mergeRes.added, 0, 'Intervals.icu тренировка с тем же startedAt не должна создавать дубль');
      assert.strictEqual(mergeRes.skipped, 1);
      assert.strictEqual(ctx.getTestWorkouts().length, 1);
    } finally {
      global.fetch = origFetch;
    }
  });

  await test('api/intervals-sync.js: обновляет истёкший OAuth-токен и повторяет запрос', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
    process.env.INTERVALS_CLIENT_ID = 'test-client';
    process.env.INTERVALS_CLIENT_SECRET = 'test-secret';
    const handler = require(path.join(root, 'api/intervals-sync.js'));
    const origFetch = global.fetch;
    const makeRes = () => {
      const out = { statusCode: 200, body: null };
      return {
        status(code) { out.statusCode = code; return this; },
        json(obj) { out.body = obj; return out; },
        get result() { return out; }
      };
    };

    try {
      let refreshed = false;
      global.fetch = async (url, options = {}) => {
        const u = String(url);
        if (u.includes('/auth/v1/user')) {
          return { ok: true, status: 200, json: async () => ({ id: 'u1' }) };
        }
        if (u.includes('/rest/v1/user_integrations') && String(options.method || 'GET') === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => ([{
              athlete_id: '0',
              access_token: 'expired-access',
              refresh_token: 'refresh-token',
              expires_at: Math.floor(Date.now() / 1000) - 60
            }])
          };
        }
        if (u.includes('/oauth/token')) {
          refreshed = true;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              access_token: 'new-access',
              refresh_token: 'new-refresh',
              expires_in: 3600
            })
          };
        }
        if (u.includes('/rest/v1/user_integrations') && String(options.method) === 'PATCH') {
          return { ok: true, status: 204, json: async () => ({}) };
        }
        if (u.includes('/activities?') || u.includes('/wellness?')) {
          const auth = options.headers && options.headers.Authorization;
          if (auth === 'Bearer expired-access') {
            return { ok: false, status: 401, json: async () => ({}) };
          }
          return { ok: true, status: 200, json: async () => (u.includes('/activities?') ? [] : []) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      };

      const resOk = makeRes();
      await handler({ headers: { authorization: 'Bearer tok' }, query: { oldest: '2026-12-01' } }, resOk);
      assert.strictEqual(resOk.result.statusCode, 200);
      assert.strictEqual(resOk.result.body.connected, true);
      assert.strictEqual(refreshed, true);
    } finally {
      global.fetch = origFetch;
    }
  });

  await test('api/intervals-auth.js: OAuth state истекает по TTL и отвергает подделку', async () => {
    const handler = require(path.join(root, 'api/intervals-auth.js'));
    const secret = 'test-secret';
    const state = handler.signState('user-123', secret);
    assert.strictEqual(handler.verifyState(state, secret), 'user-123');

    const nowSec = Math.floor(Date.now() / 1000);
    assert.strictEqual(handler.verifyState(state, secret, nowSec + 16 * 60), null, 'state старше 15 минут должен отвергаться');
    assert.strictEqual(handler.verifyState(state, 'other-secret'), null, 'подпись другим секретом не проходит');
    assert.strictEqual(handler.verifyState(`${state}x`, secret), null, 'изменённая подпись не проходит');
    assert.strictEqual(handler.verifyState('user-123.deadbeefdeadbeefdeadbeef', secret), null, 'legacy-формат без метки времени не проходит');
  });

  await test('store.js: tombstones хранят время удаления, читают legacy-строки и истекают по TTL', async () => {
    const ctx = loadStoreContext();
    ctx.recordDeletedIcuWorkout({ id: 'icu_1', source: 'Intervals.icu' });
    ctx.recordDeletedIcuWorkout({ id: 'icu_1', source: 'Intervals.icu' });
    ctx.recordDeletedIcuWorkout({ id: 'manual_1', source: 'manual' });
    const raw = JSON.parse(vm.runInContext('JSON.stringify(AppState.profile.deletedIcuIds)', ctx));
    assert.strictEqual(raw.length, 1, 'дубли не добавляются, ручные тренировки не попадают в tombstones');
    assert.strictEqual(raw[0].v, 'icu_1');
    assert.ok(raw[0].at > 0, 'у записи должна быть метка времени удаления');

    vm.runInContext("AppState.profile.deletedIcuIds = ['icu_old', 'icu_2'];", ctx);
    const legacy = vm.runInContext("Array.from(tombstoneSet(AppState.profile.deletedIcuIds)).sort().join(',')", ctx);
    assert.strictEqual(legacy, 'icu_2,icu_old', 'старый формат массива строк читается');

    const expiredAt = Date.now() - 200 * 24 * 60 * 60 * 1000;
    vm.runInContext(`AppState.profile.deletedIcuIds = [{ v: 'icu_expired', at: ${expiredAt} }, { v: 'icu_fresh', at: ${Date.now()} }];`, ctx);
    const fresh = vm.runInContext("Array.from(tombstoneSet(AppState.profile.deletedIcuIds)).join(',')", ctx);
    assert.strictEqual(fresh, 'icu_fresh', 'просроченный tombstone отбрасывается');

    vm.runInContext("AppState.profile.deletedIcuWeightDates = [{ v: '2026-12-01', at: 1 }];", ctx);
    ctx.unmarkDeletedIcuWeightDate('2026-12-01');
    const weightDates = JSON.parse(vm.runInContext('JSON.stringify(AppState.profile.deletedIcuWeightDates)', ctx));
    assert.strictEqual(weightDates.length, 0, 'unmark удаляет tombstone веса');
  });

  await test('store.js: слияние wellness-данных не теряет записи и объединяет теги за один день', async () => {
    const ctx = loadStoreContext();

    const logs = vm.runInContext(`
      mergeLogsByDate(
        [{ id: 'l2', date: '2026-12-02', weight: 71 }, { id: 'nodate', weight: 99 }],
        [{ id: 'r1', date: '2026-12-01', weight: 70 }, { id: 'r2', date: '2026-12-02', weight: 72 }]
      )
    `, ctx);
    assert.deepStrictEqual(logs.map(x => x.date || 'nodate'), ['2026-12-01', '2026-12-02', 'nodate']);
    assert.strictEqual(logs[1].id, 'l2', 'запись за ту же дату берётся локальная');
    assert.strictEqual(logs[2].id, 'nodate', 'записи без даты сохраняются');

    assert.deepStrictEqual(
      JSON.parse(vm.runInContext("JSON.stringify(mergeLogsByDate([], [{ id: 'r1', date: '2026-12-01' }]))", ctx)),
      [{ id: 'r1', date: '2026-12-01' }],
      'пустой локальный список не затирает облачный'
    );

    const tags = JSON.parse(vm.runInContext(`
      JSON.stringify(mergeDayTagsMap(
        { '2026-12-01': ['Стресс'], '2026-12-03': ['Недосып'] },
        { '2026-12-01': ['Простуда'], '2026-12-02': ['Алкоголь'] }
      ))
    `, ctx));
    assert.deepStrictEqual(tags['2026-12-01'], ['Простуда', 'Стресс'], 'теги за один день объединяются');
    assert.deepStrictEqual(tags['2026-12-02'], ['Алкоголь']);
    assert.deepStrictEqual(tags['2026-12-03'], ['Недосып']);

    const rhr = JSON.parse(vm.runInContext(
      "JSON.stringify(mergeMorningRhrMap({ '2026-12-02': 52 }, { '2026-12-01': 50, '2026-12-02': 48 }))",
      ctx
    ));
    assert.deepStrictEqual(rhr, { '2026-12-01': 50, '2026-12-02': 52 }, 'локальный утренний ЧСС приоритетнее');

    assert.strictEqual(vm.runInContext("isCloudMergeable('trimp_hrv_v1')", ctx), true);
    assert.strictEqual(vm.runInContext("isCloudMergeable('trimp_profile_v1')", ctx), false, 'профиль не сливается автоматически');
  });

  await test('api/log.js: валидация, лимит размера и rate limit', async () => {
    const handler = require(path.join(root, 'api/log.js'));
    const makeRes = () => {
      const out = { statusCode: 200, body: null, ended: false, headers: {} };
      return {
        status(code) { out.statusCode = code; return this; },
        json(obj) { out.body = obj; return out; },
        end() { out.ended = true; return out; },
        setHeader(k, v) { out.headers[k] = v; },
        get result() { return out; }
      };
    };
    const origError = console.error;
    const logged = [];
    console.error = (...args) => logged.push(args.join(' '));
    try {
      const resGet = makeRes();
      await handler({ method: 'GET', headers: {}, query: {} }, resGet);
      assert.strictEqual(resGet.result.statusCode, 405);

      const resEmpty = makeRes();
      await handler({ method: 'POST', headers: {}, body: '' }, resEmpty);
      assert.strictEqual(resEmpty.result.statusCode, 400);

      const resBad = makeRes();
      await handler({ method: 'POST', headers: {}, body: '{oops' }, resBad);
      assert.strictEqual(resBad.result.statusCode, 400);

      const resNoMsg = makeRes();
      await handler({ method: 'POST', headers: {}, body: JSON.stringify({ stack: 'x' }) }, resNoMsg);
      assert.strictEqual(resNoMsg.result.statusCode, 400);

      const resBig = makeRes();
      await handler({ method: 'POST', headers: {}, body: JSON.stringify({ message: 'x'.repeat(9000) }) }, resBig);
      assert.strictEqual(resBig.result.statusCode, 413);

      const resOk = makeRes();
      await handler({
        method: 'POST',
        headers: { 'user-agent': 'test-agent', 'x-forwarded-for': '10.9.9.9' },
        body: JSON.stringify({ message: 'TypeError: boom', stack: 'at foo', source: 'app.js:1' })
      }, resOk);
      assert.strictEqual(resOk.result.statusCode, 204);
      assert.strictEqual(resOk.result.ended, true);
      assert.ok(logged.some(l => l.includes('[client-error]') && l.includes('TypeError: boom')), 'ошибка попала в лог');
      assert.ok(!logged.some(l => l.includes('test-agent') === false && l.includes('[client-error]')), 'user-agent пишется в лог');

      // Rate limit: 20 успешных запросов уже израсходованы частично, добиваем до отказа
      let lastStatus = 0;
      for (let i = 0; i < 25; i++) {
        const res = makeRes();
        await handler({
          method: 'POST',
          headers: { 'x-forwarded-for': '10.9.9.9' },
          body: JSON.stringify({ message: `spam ${i}` })
        }, res);
        lastStatus = res.result.statusCode;
      }
      assert.strictEqual(lastStatus, 429, 'после лимита возвращается 429');
    } finally {
      console.error = origError;
    }
  });

  console.log(`\nВсе тесты SyncAdapter и API пройдены (${passed}/${passed}).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
