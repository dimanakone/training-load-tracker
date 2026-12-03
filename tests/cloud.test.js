// Автономные тесты облачной синхронизации (zero-dependency Node.js)
// Запуск: node tests/cloud.test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

function createCloudTestEnv({ failPush = false, remoteByUser = {} } = {}) {
  const storage = new Map();
  const pushedUserData = [];
  const pushedWorkouts = [];
  const deletedWorkouts = [];
  let signedOutCalls = 0;

  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); }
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
          if (failPush) return Promise.resolve({ error: { message: 'Network offline' } });
          if (table === 'workouts') pushedWorkouts.push(...(Array.isArray(payload) ? payload : [payload]));
          else pushedUserData.push(payload);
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
    workouts: [],
    hrvLogs: [],
    hooperLogs: [],
    weightLogs: [],
    dayTagsMap: {},
    morningRhrMap: {},
    skippedHrvDates: [],
    profile: { hrRest: 58, hrMax: 188, sex: 'male' },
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
    showToast: () => {},
    fetch: () => Promise.resolve({ ok: false, json: async () => ({}) })
  };

  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(root, 'js/cloud.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'js/cloud.js' });

  return {
    sandbox,
    CloudSync: sandbox.window.CloudSync,
    storage,
    pushedUserData,
    pushedWorkouts,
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
    env.sandbox.DataStore.setLocalOnly('trimp_profile_v1', { hrRest: 52 });
    env.CloudSync.schedulePush('trimp_profile_v1', { hrRest: 52 });

    const res = await env.CloudSync.signOut();
    assert.strictEqual(res.ok, false);
    assert.ok(res.unsyncedKeys.includes('trimp_profile_v1'));
    assert.strictEqual(env.CloudSync.isLoggedIn(), true);
    assert.strictEqual(env.getSignedOutCalls(), 0);
    assert.deepStrictEqual(env.sandbox.DataStore.get('trimp_profile_v1', null), { hrRest: 52 });
    assert.ok(env.storage.has('trimp_cloud_dirty_keys_v1:user-a'));

    // Forced signOut keeps local copy intact
    const resKeep = await env.CloudSync.signOut({ forceKeepLocal: true });
    assert.strictEqual(resKeep.ok, true);
    assert.strictEqual(resKeep.keptLocal, true);
    assert.strictEqual(env.CloudSync.isLoggedIn(), false);
    assert.deepStrictEqual(env.sandbox.DataStore.get('trimp_profile_v1', null), { hrRest: 52 });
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
    env.sandbox.DataStore.setLocalOnly('trimp_profile_v1', { hrRest: 49 });
    env.CloudSync.schedulePush('trimp_profile_v1', { hrRest: 49 });
    assert.ok(env.storage.has('trimp_cloud_dirty_keys_v1:user-a'));

    // Switch directly to User B without signing out
    await env.CloudSync.signIn('userB@test.com', '123456');

    // User A's profile (49) must NOT be pushed to User B
    const pushedToB = env.pushedUserData.filter(r => r.user_id === 'user-b');
    assert.strictEqual(pushedToB.length, 0);
    // User B's remote profile (62) should be loaded locally
    assert.deepStrictEqual(env.sandbox.DataStore.get('trimp_profile_v1', null), { hrRest: 62 });
    // No deletion of wA1 should be issued against user-b
    assert.strictEqual(env.deletedWorkouts.length, 0);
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
    assert.strictEqual(env.sandbox.DataStore.get('trimp_workouts_v2', []).length, 1);

    // Switch directly to User B whose cloud is completely empty
    await env.CloudSync.signIn('userB@test.com', '123456');

    // User A's workout must NOT be pushed to User B
    const leakedToB = env.pushedWorkouts.filter(w => w.user_id === 'user-b' && w.id === 'wA_secret');
    assert.strictEqual(leakedToB.length, 0);
    // Local workouts for User B should be empty
    assert.deepStrictEqual(env.sandbox.DataStore.get('trimp_workouts_v2', []), []);
  });

  console.log(`\nВсе тесты облачной синхронизации пройдены (${passed}/${passed}).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
