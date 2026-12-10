// Автономные тесты облачной синхронизации (zero-dependency Node.js)
// Запуск: node tests/cloud.test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

function createCloudTestEnv({ failPush = false, upsertFails = false, remoteByUser = {} } = {}) {
  const storage = new Map();
  const idbStorage = new Map();
  const pushedUserData = [];
  const pushedWorkouts = [];
  const updatedWorkouts = [];
  const insertedWorkouts = [];
  const deletedWorkouts = [];
  let signedOutCalls = 0;

  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); }
  };
  const idbKeyval = {
    async get(key) { return idbStorage.get(key); },
    async set(key, value) { idbStorage.set(key, value); },
    async del(key) { idbStorage.delete(key); }
  };

  const mockSupabaseClient = {
    auth: {
      async getSession() { return { data: { session: null } }; },
      onAuthStateChange() {},
      async signInWithPassword({ email }) {
        const uid = email.startsWith('userA') ? 'user-a' : 'user-b';
        return { data: { user: { id: uid, email, user_metadata: { full_name: email } } }, error: null };
      },
      async signOut() {
        signedOutCalls++;
        return { error: null };
      }
    },
    from(table) {
      return {
        select() {
          const state = { userId: null };
          return {
            eq(col, val) {
              if (col === 'user_id') state.userId = val;
              return this;
            },
            order() {
              const u = remoteByUser[state.userId] || { user_data: [], workouts: [] };
              return Promise.resolve({ data: table === 'workouts' ? u.workouts : u.user_data, error: null });
            },
            then(resolve, reject) {
              const u = remoteByUser[state.userId] || { user_data: [], workouts: [] };
              const rows = table === 'workouts' ? u.workouts : (table === 'coach_links' ? [] : u.user_data);
              return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
            }
          };
        },
        upsert(payload) {
          if (upsertFails) return Promise.resolve({ error: { message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification', code: '42P10' } });
          if (failPush) return Promise.resolve({ error: { message: 'Network offline' } });
          if (table === 'workouts') pushedWorkouts.push(...(Array.isArray(payload) ? payload : [payload]));
          else pushedUserData.push(payload);
          return Promise.resolve({ error: null });
        },
        update(payload) {
          if (table === 'workouts') updatedWorkouts.push(payload);
          const builder = {
            eq() { return builder; },
            select() { return Promise.resolve({ data: [{ id: payload.id }], error: null }); },
            then(resolve, reject) { return Promise.resolve({ data: [{ id: payload.id }], error: null }).then(resolve, reject); }
          };
          return builder;
        },
        insert(payload) {
          if (table === 'workouts') insertedWorkouts.push(payload);
          return Promise.resolve({ error: null });
        },
        delete() {
          const state = { userId: null, ids: null };
          return {
            eq(col, val) {
              if (col === 'user_id') state.userId = val;
              return this;
            },
            in(col, vals) {
              if (col === 'id') state.ids = vals;
              deletedWorkouts.push({ userId: state.userId, ids: vals });
              return Promise.resolve({ error: null });
            },
            then(resolve, reject) {
              return Promise.resolve({ error: null }).then(resolve, reject);
            },
            catch(onRejected) {
              return Promise.resolve({ error: null }).catch(onRejected);
            }
          };
        }
      };
    }
  };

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
    Promise,
    setTimeout,
    clearTimeout,
    localStorage,
    window: {
      supabase: { createClient: () => mockSupabaseClient },
      idbKeyval,
      location: { search: '', pathname: '/' },
      history: { replaceState: () => {} },
      addEventListener: () => {}
    },
    document: {
      visibilityState: 'visible',
      addEventListener: () => {},
      getElementById: () => null
    },
    STORAGE_KEY_WORKOUTS: 'trimp_workouts_v2',
    STORAGE_KEY_PROFILE: 'trimp_profile_v1',
    STORAGE_KEY_HRV: 'trimp_hrv_v1',
    STORAGE_KEY_HOOPER: 'trimp_hooper_v1',
    STORAGE_KEY_TAGS: 'trimp_day_tags_v1',
    STORAGE_KEY_RHR: 'trimp_morning_rhr_v1',
    STORAGE_KEY_SKIP_HRV: 'trimp_skip_hrv_v1',
    STORAGE_KEY_WEIGHT: 'trimp_weight_v1',
    DataStore: {
      get: (k, fb) => {
        const raw = localStorage.getItem(k);
        return raw ? JSON.parse(raw) : fb;
      },
      setLocalOnly: (k, v) => localStorage.setItem(k, JSON.stringify(v))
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
    clearDemoRecordsKeepReal: () => {},
    getInitialSampleHrv: () => [],
    getInitialSampleHooper: () => [],
    getInitialSampleWeight: () => [],
    showToast: () => {},
    fetch: () => Promise.resolve({ ok: false, json: async () => ({}) }),
    updateSyncBadges: () => {},
    saveState: () => {}
  };
  // Явно выставляем заглушки как window-свойства для cloud-модулей
  sandbox.window.renderAll = sandbox.renderAll;
  sandbox.window.saveState = sandbox.saveState;
  sandbox.window.updateSyncBadges = sandbox.updateSyncBadges;
  sandbox.window.saveUserAuth = sandbox.saveUserAuth;
  sandbox.window.updateHeaderAuthUI = sandbox.updateHeaderAuthUI;
  sandbox.window.loadState = sandbox.loadState;
  sandbox.window.renderCabinetPanel = sandbox.renderCabinetPanel;

  vm.createContext(sandbox);
  const utilsCode = fs.readFileSync(path.join(root, 'js/utils.js'), 'utf8');
  vm.runInContext(utilsCode, sandbox, { filename: 'js/utils.js' });
  const stateCode = fs.readFileSync(path.join(root, 'js/state.js'), 'utf8');
  vm.runInContext(stateCode, sandbox, { filename: 'js/state.js' });
  sandbox.AppState = sandbox.window.AppState;
  const storeCode = fs.readFileSync(path.join(root, 'js/store.js'), 'utf8');
  vm.runInContext(storeCode, sandbox, { filename: 'js/store.js' });
  for (const rel of ['js/cloud-core.js', 'js/cloud-push.js', 'js/cloud-pull.js', 'js/cloud-auth.js', 'js/cloud-coach.js', 'js/cloud-intervals.js', 'js/cloud.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), sandbox, { filename: rel });
  }
  sandbox.AppState = sandbox.window.AppState;
  // В браузере window === globalThis, и function declaration из store.js/utils.js
  // доступны как window.*; в vm sandbox.window — отдельный объект, пробрасываем вручную
  for (const fn of ['filterByPeriod', 'mergeCloudValue', 'isCloudMergeable', 'saveState', 'loadState', 'sortWorkoutsChrono']) {
    if (typeof sandbox[fn] === 'function') sandbox.window[fn] = sandbox[fn];
  }
  sandbox.DataStore = sandbox.window.DataStore;

  return {
    sandbox,
    CloudSync: sandbox.window.CloudSync,
    storage,
    idbStorage,
    pushedUserData,
    pushedWorkouts,
    updatedWorkouts,
    insertedWorkouts,
    deletedWorkouts,
    getSignedOutCalls: () => signedOutCalls
  };
}

async function run() {
  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  }

  // Test 1: signOut without network does NOT wipe local data and returns { ok: false }
  await test('signOut при сбое сети не очищает локальные данные и возвращает unsyncedKeys', async () => {
    const env = createCloudTestEnv({
      failPush: true,
      remoteByUser: {
        'user-a': {
          user_data: [{ data_key: 'trimp_profile_v1', data_value: { hrRest: 55 } }],
          workouts: []
        }
      }
    });
    await env.CloudSync.signIn('userA@test.com', '123456');
    await env.sandbox.DataStore.setLocalOnly('trimp_profile_v1', { hrRest: 52 });
    env.CloudSync.schedulePush('trimp_profile_v1', { hrRest: 52 });

    const res = await env.CloudSync.signOut();
    assert.strictEqual(res.ok, false);
    assert.ok(res.unsyncedKeys.includes('trimp_profile_v1'));
    assert.strictEqual(env.CloudSync.isLoggedIn(), true);
    assert.strictEqual(env.getSignedOutCalls(), 0);
    assert.deepStrictEqual(await env.sandbox.DataStore.get('trimp_profile_v1', null), { hrRest: 52 });
    assert.ok(env.storage.has('trimp_cloud_dirty_keys_v1:user-a'));

    // Forced signOut keeps local copy intact (need a fresh pending push)
    env.CloudSync.schedulePush('trimp_profile_v1', { hrRest: 52 });
    const resKeep = await env.CloudSync.signOut({ forceKeepLocal: true });
    assert.strictEqual(resKeep.ok, true);
    assert.strictEqual(resKeep.keptLocal, true);
    assert.strictEqual(env.CloudSync.isLoggedIn(), false);
    assert.deepStrictEqual(await env.sandbox.DataStore.get('trimp_profile_v1', null), { hrRest: 52 });
    assert.ok(env.storage.has('trimp_cloud_dirty_keys_v1:user-a'));
  });

  // Test 2: Switching account isolates dirtyKeys and lastSyncedWorkoutsMap by user.id
  await test('Смена аккаунта изолирует dirtyKeys и карту тренировок по user.id', async () => {
    const env = createCloudTestEnv({
      failPush: false,
      remoteByUser: {
        'user-a': {
          user_data: [{ data_key: 'trimp_profile_v1', data_value: { hrRest: 50 } }],
          workouts: [{ id: 'wA1', date: '2026-12-01', data: { id: 'wA1', date: '2026-12-01', sport: 'Бег' } }]
        },
        'user-b': {
          user_data: [{ data_key: 'trimp_profile_v1', data_value: { hrRest: 62 } }],
          workouts: [{ id: 'wB1', date: '2026-12-02', data: { id: 'wB1', date: '2026-12-02', sport: 'Велосипед' } }]
        }
      }
    });

    await env.CloudSync.signIn('userA@test.com', '123456');
    // User A makes a local change that hasn't flushed yet
    await env.sandbox.DataStore.setLocalOnly('trimp_profile_v1', { hrRest: 49 });
    env.CloudSync.schedulePush('trimp_profile_v1', { hrRest: 49 });
    assert.ok(env.storage.has('trimp_cloud_dirty_keys_v1:user-a'));

    // Switch directly to User B without signing out
    await env.CloudSync.signIn('userB@test.com', '123456');

    // User A's profile (49) must NOT be pushed to User B
    const pushedToB = env.pushedUserData.filter(r => r.user_id === 'user-b');
    assert.strictEqual(pushedToB.length, 0);
    // User B's remote profile (62) should be loaded locally
    assert.deepStrictEqual(await env.sandbox.DataStore.get('trimp_profile_v1', null), { hrRest: 62 });
    // No deletion of wA1 should be issued against user-b
    assert.strictEqual(env.deletedWorkouts.length, 0);
  });

  await test('Очередь сохраняет неотправленные данные отдельно для каждого аккаунта', async () => {
    const env = createCloudTestEnv({ failPush: true });
    await env.CloudSync.signIn('userA@test.com', '123456');
    env.CloudSync.schedulePush('trimp_profile_v1', { hrRest: 49 });

    const flushResult = await env.CloudSync.flushPendingPushes();
    assert.strictEqual(flushResult.ok, false);
    assert.strictEqual(env.idbStorage.get('trimp_offline_push_queue_v1:user-a').trimp_profile_v1.hrRest, 49);

    await env.CloudSync.signIn('userB@test.com', '123456');
    assert.strictEqual(env.idbStorage.has('trimp_offline_push_queue_v1:user-b'), false);
    assert.strictEqual(env.idbStorage.get('trimp_offline_push_queue_v1:user-a').trimp_profile_v1.hrRest, 49);
    assert.strictEqual(env.pushedUserData.some(row => row.user_id === 'user-b'), false);
  });


  // Test 3: Switching from User A to User B with EMPTY cloud must NOT upload User A's workouts to User B
  await test('Смена аккаунта на пустое облако не переносит локальные данные прежнего пользователя', async () => {
    const env = createCloudTestEnv({
      failPush: false,
      remoteByUser: {
        'user-a': {
          user_data: [{ data_key: 'trimp_profile_v1', data_value: { hrRest: 50 } }],
          workouts: [{ id: 'wA_secret', date: '2026-12-01', data: { id: 'wA_secret', date: '2026-12-01', sport: 'Бег' } }]
        },
        'user-b': {
          user_data: [],
          workouts: []
        }
      }
    });

    await env.CloudSync.signIn('userA@test.com', '123456');
    assert.strictEqual((await env.sandbox.DataStore.get('trimp_workouts_v2', [])).length, 1);

    // Switch directly to User B whose cloud is completely empty
    await env.CloudSync.signIn('userB@test.com', '123456');

    // User A's workout must NOT be pushed to User B
    const leakedToB = env.pushedWorkouts.filter(w => w.user_id === 'user-b' && w.id === 'wA_secret');
    assert.strictEqual(leakedToB.length, 0);
    // Local workouts for User B should be empty
    assert.deepStrictEqual(await env.sandbox.DataStore.get('trimp_workouts_v2', []), []);
  });

  // Test 4: wellness-логи сливаются по датам вместо перезаписи целого ключа
  await test('pullAll сливает wellness-логи по датам и отправляет объединённый результат', async () => {
    const env = createCloudTestEnv({
      failPush: false,
      remoteByUser: {
        'user-a': {
          user_data: [
            { data_key: 'trimp_hrv_v1', data_value: [{ id: 'r1', date: '2026-12-01', rmssd: 50 }] },
            { data_key: 'trimp_weight_v1', data_value: [{ id: 'rw1', date: '2026-12-01', weight: 70 }] },
            { data_key: 'trimp_day_tags_v1', data_value: { '2026-12-01': ['Стресс'] } },
            { data_key: 'trimp_morning_rhr_v1', data_value: { '2026-12-01': 50 } },
            { data_key: 'trimp_skip_hrv_v1', data_value: ['2026-12-01'] }
          ],
          workouts: []
        }
      }
    });

    // Локальные записи сделаны на другом устройстве (другие даты)
    await env.sandbox.DataStore.setLocalOnly('trimp_hrv_v1', [{ id: 'l1', date: '2026-12-02', rmssd: 60 }]);
    await env.sandbox.DataStore.setLocalOnly('trimp_weight_v1', [{ id: 'lw1', date: '2026-12-02', weight: 71 }]);
    await env.sandbox.DataStore.setLocalOnly('trimp_day_tags_v1', { '2026-12-02': ['Недосып'] });
    await env.sandbox.DataStore.setLocalOnly('trimp_morning_rhr_v1', { '2026-12-02': 52 });
    await env.sandbox.DataStore.setLocalOnly('trimp_skip_hrv_v1', ['2026-12-02']);

    await env.CloudSync.signIn('userA@test.com', '123456');

    const hrv = await env.sandbox.DataStore.get('trimp_hrv_v1', []);
    assert.strictEqual(JSON.stringify(hrv.map(x => x.date)), JSON.stringify(['2026-12-01', '2026-12-02']), 'HRV с обоих устройств сохранён');
    const weight = await env.sandbox.DataStore.get('trimp_weight_v1', []);
    assert.strictEqual(JSON.stringify(weight.map(x => x.date)), JSON.stringify(['2026-12-01', '2026-12-02']), 'вес с обоих устройств сохранён');
    const tags = await env.sandbox.DataStore.get('trimp_day_tags_v1', {});
    assert.strictEqual(JSON.stringify(tags['2026-12-01']), JSON.stringify(['Стресс']));
    assert.strictEqual(JSON.stringify(tags['2026-12-02']), JSON.stringify(['Недосып']));
    const rhr = await env.sandbox.DataStore.get('trimp_morning_rhr_v1', {});
    assert.strictEqual(rhr['2026-12-01'], 50);
    assert.strictEqual(rhr['2026-12-02'], 52);
    assert.strictEqual(JSON.stringify(await env.sandbox.DataStore.get('trimp_skip_hrv_v1', [])), JSON.stringify(['2026-12-01', '2026-12-02']));

    // Объединённые значения уходят обратно в облако
    const pushedKeys = env.pushedUserData.filter(r => r.user_id === 'user-a').map(r => r.data_key);
    assert.ok(pushedKeys.includes('trimp_hrv_v1'), 'объединённый HRV отправлен в облако');
    assert.ok(pushedKeys.includes('trimp_weight_v1'), 'объединённый вес отправлен в облако');
    const pushedHrv = env.pushedUserData.find(r => r.data_key === 'trimp_hrv_v1');
    assert.strictEqual(pushedHrv.data_value.length, 2);
  });

  // Test 5: локальная запись приоритетнее облачной за ту же дату
  await test('pullAll: при конфликте за одну дату побеждает локальная запись', async () => {
    const env = createCloudTestEnv({
      failPush: false,
      remoteByUser: {
        'user-a': {
          user_data: [
            { data_key: 'trimp_hooper_v1', data_value: [{ id: 'r1', date: '2026-12-01', score: 10 }] }
          ],
          workouts: []
        }
      }
    });
    await env.sandbox.DataStore.setLocalOnly('trimp_hooper_v1', [{ id: 'l1', date: '2026-12-01', score: 22 }]);

    await env.CloudSync.signIn('userA@test.com', '123456');

    const hooper = await env.sandbox.DataStore.get('trimp_hooper_v1', []);
    assert.strictEqual(hooper.length, 1);
    assert.strictEqual(hooper[0].score, 22, 'ручная запись не перезаписана облачной');
  });

  // Test 6: тренировки уходят в облако построчно, а не одним массивом
  await test('pushKey для тренировок делает построчный upsert в таблицу workouts', async () => {
    const env = createCloudTestEnv({ failPush: false, remoteByUser: {} });
    await env.CloudSync.signIn('userA@test.com', '123456');
    env.pushedWorkouts.length = 0;

    const res = await env.sandbox.window.CloudSyncPush.pushKey('trimp_workouts_v2', [
      { id: 'w1', date: '2026-12-01', sport: 'Бег', rpe: null },
      { id: 'w2', date: '2026-12-02', sport: 'Вело', rpe: 7 }
    ], 'user-a');
    assert.strictEqual(res.ok, true);
    assert.strictEqual(env.pushedWorkouts.length, 2);
    assert.strictEqual(env.pushedWorkouts[0].id, 'w1');
    assert.strictEqual(env.pushedWorkouts[0].user_id, 'user-a');
    assert.strictEqual(env.pushedWorkouts[0].data.id, 'w1');
    assert.ok(env.pushedWorkouts.every(r => r && typeof r === 'object' && !Array.isArray(r)), 'каждая отправляемая строка — объект тренировки, не массив');

    const emptyRes = await env.sandbox.window.CloudSyncPush.pushKey('trimp_workouts_v2', [], 'user-a');
    assert.strictEqual(emptyRes.ok, true);
    assert.strictEqual(env.pushedWorkouts.length, 2, 'пустой список не вызывает upsert');
  });

  // Test 7: pullAll объединяет тренировки вместо замены локального списка облачным
  await test('pullAll сохраняет локальные тренировки, которых нет в облаке, и отправляет их наверх', async () => {
    const env = createCloudTestEnv({
      failPush: false,
      remoteByUser: {
        'user-a': {
          workouts: [
            { id: 'r1', user_id: 'user-a', date: '2026-12-01', data: { id: 'r1', date: '2026-12-01', sport: 'Бег' } }
          ]
        }
      }
    });
    const localWorkout = { id: 'l1', date: '2026-12-02', sport: 'Вело' };
    await env.sandbox.DataStore.setLocalOnly('trimp_workouts_v2', [localWorkout]);
    env.sandbox.AppState.workouts = [localWorkout];

    await env.CloudSync.signIn('userA@test.com', '123456');

    const ids = (await env.sandbox.DataStore.get('trimp_workouts_v2', [])).map(w => w.id).sort();
    assert.strictEqual(JSON.stringify(ids), JSON.stringify(['l1', 'r1']), 'тренировки с обоих устройств на месте');
    assert.ok(env.pushedWorkouts.some(r => r.id === 'l1'), 'локальная тренировка отправлена в облако');
  });

  // Test 8: без подходящего уникального ограничения upsert падает — нужен построчный update
  await test('pushKey при недоступном upsert обновляет строки workouts через update', async () => {
    const env = createCloudTestEnv({ failPush: false, upsertFails: true, remoteByUser: {} });
    await env.CloudSync.signIn('userA@test.com', '123456');
    env.updatedWorkouts.length = 0;
    env.insertedWorkouts.length = 0;

    const res = await env.sandbox.window.CloudSyncPush.pushKey('trimp_workouts_v2', [
      { id: 'w1', date: '2026-12-01', sport: 'Бег', rpe: 8, segments: [{ name: 'A', durationSec: 600, rpe: 8 }], updatedAt: 123 }
    ], 'user-a');
    assert.strictEqual(res.ok, true);
    assert.strictEqual(env.updatedWorkouts.length, 1);
    assert.strictEqual(env.updatedWorkouts[0].data.segments[0].rpe, 8, 'отсечки с телефона ушли в облако целиком');
    assert.strictEqual(env.insertedWorkouts.length, 0);
  });

  console.log(`\nВсе тесты облачной синхронизации пройдены (${passed}/${passed}).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
