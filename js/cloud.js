// === cloud.js: Облачная синхронизация и авторизация Supabase ===

const SUPABASE_URL = 'https://xfjkddggepfgjtlceuvj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_MQ1LCTyZ3u0WnztfDwM0Kg_bnrLUvDH';

const SYNC_DATA_KEYS = [
  STORAGE_KEY_WORKOUTS,
  STORAGE_KEY_PROFILE,
  STORAGE_KEY_HRV,
  STORAGE_KEY_HOOPER,
  STORAGE_KEY_TAGS,
  STORAGE_KEY_RHR,
  STORAGE_KEY_SKIP_HRV,
  STORAGE_KEY_WEIGHT
];

const CloudSync = (() => {
  let client = null;
  let activeUser = null;
  const pushTimers = {};
  const pendingValues = {};
  let pullPromise = null;

  function getClient() {
    if (!client && window.supabase && typeof window.supabase.createClient === 'function') {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return client;
  }

  function resetLocalSessionData() {
    Object.keys(pushTimers).forEach(k => {
      clearTimeout(pushTimers[k]);
      delete pushTimers[k];
      delete pendingValues[k];
    });
    SYNC_DATA_KEYS.forEach(k => {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    workouts = [];
    hrvLogs = [];
    hooperLogs = [];
    weightLogs = [];
    dayTagsMap = {};
    morningRhrMap = {};
    skippedHrvDates = [];
    profile = {
      hrRest: 56, hrMax: 188, sex: 'male', level: 'amateur',
      age: null, birthDate: null, lthr: null,
      weeklyGoalsEnabled: true, weeklyGoalHours: 5, weeklyGoalDist: 35,
      hrvPaused: false, zoneThresholds: [94, 113, 132, 150, 169]
    };
    loadState();
    renderAll();
    renderCabinetPanel();
  }

  function applySupabaseUser(sbUser) {
    activeUser = sbUser || null;
    if (activeUser) {
      const meta = activeUser.user_metadata || {};
      const email = activeUser.email || '';
      const fullName = meta.full_name || [meta.first_name, meta.last_name].filter(Boolean).join(' ') || email.split('@')[0] || 'Спортсмен';
      currentUser = {
        ...currentUser,
        id: activeUser.id,
        name: fullName,
        firstName: meta.first_name || fullName.split(' ')[0],
        lastName: meta.last_name || fullName.split(' ').slice(1).join(' '),
        email,
        role: meta.role || currentUser.role || 'athlete',
        inviteCode: currentUser.inviteCode || 'ATH-' + activeUser.id.slice(0, 4).toUpperCase(),
        loggedIn: true
      };
    } else {
      currentUser = { ...currentUser, id: null, name: 'Гость', loggedIn: false };
    }
    saveUserAuth();
    updateHeaderAuthUI();
  }

  async function pullAll() {
    if (pullPromise) return pullPromise;
    pullPromise = (async () => {
      const sb = getClient();
      if (!sb || !activeUser) return false;
      try {
        const { data, error } = await sb
          .from('user_data')
          .select('data_key, data_value, updated_at')
          .eq('user_id', activeUser.id);
        if (error) throw error;

        if (Array.isArray(data) && data.length > 0) {
          data.forEach(row => {
            if (SYNC_DATA_KEYS.includes(row.data_key)) {
              DataStore.setLocalOnly(row.data_key, row.data_value);
            }
          });
          loadState();
          renderAll();
          renderCabinetPanel();
          return true;
        } else {
          // First cloud login: strip guest demo data, keep any real entries, then upload
          clearDemoRecordsKeepReal();
          renderAll();
          renderCabinetPanel();
          await pushAll();
          return false;
        }
      } catch (err) {
        console.warn('Cloud pull error:', err);
        if (!window._cloudErrShown && typeof showToast === 'function') {
          window._cloudErrShown = true;
          showToast(`Ошибка загрузки из Supabase: ${err.message || err}`, 'error');
        }
        return false;
      } finally {
        pullPromise = null;
      }
    })();
    return pullPromise;
  }

  async function pushKey(key, val) {
    const sb = getClient();
    if (!sb || !activeUser || !SYNC_DATA_KEYS.includes(key)) return;
    try {
      const { error } = await sb
        .from('user_data')
        .upsert(
          { user_id: activeUser.id, data_key: key, data_value: val, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,data_key' }
        );
      if (error) {
        console.warn('Cloud push error:', error.message);
        if (!window._cloudErrShown && typeof showToast === 'function') {
          window._cloudErrShown = true;
          showToast(`Ошибка облака Supabase: ${error.message}`, 'error');
        }
      }
    } catch (err) {
      console.warn('Cloud push exception:', err);
    }
  }

  function schedulePush(key, val) {
    if (!activeUser || !SYNC_DATA_KEYS.includes(key)) return;
    pendingValues[key] = val;
    if (pushTimers[key]) clearTimeout(pushTimers[key]);
    pushTimers[key] = setTimeout(() => {
      delete pushTimers[key];
      const latestVal = pendingValues[key];
      delete pendingValues[key];
      pushKey(key, latestVal);
    }, 350);
  }

  async function flushPendingPushes() {
    const keys = Object.keys(pushTimers);
    if (!keys.length || !activeUser) return;
    await Promise.all(keys.map(k => {
      clearTimeout(pushTimers[k]);
      delete pushTimers[k];
      const val = pendingValues[k];
      delete pendingValues[k];
      return pushKey(k, val);
    }));
  }

  async function pushAll() {
    for (const k of SYNC_DATA_KEYS) {
      const val = DataStore.get(k, null);
      if (val !== null) await pushKey(k, val);
    }
  }

  async function init() {
    const sb = getClient();
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session && data.session.user) {
        applySupabaseUser(data.session.user);
        await pullAll();
      } else if (currentUser && currentUser.loggedIn && !String(currentUser.email || '').endsWith('@example.com')) {
        // Stale pre-Supabase local session: reset to guest so user signs in to real cloud session
        applySupabaseUser(null);
      }
      sb.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' && session && session.user) {
          applySupabaseUser(session.user);
          await pullAll();
        } else if (event === 'SIGNED_OUT') {
          applySupabaseUser(null);
          resetLocalSessionData();
        }
      });
    } catch (err) {
      console.warn('Supabase init error:', err);
    }
  }

  async function signIn(email, password) {
    const sb = getClient();
    if (!sb) return { error: { message: 'Сервис авторизации не загружен' } };
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (!error && data && data.user) {
      applySupabaseUser(data.user);
      await pullAll();
    }
    return { data, error };
  }

  async function signUp(email, password, meta = {}) {
    const sb = getClient();
    if (!sb) return { error: { message: 'Сервис авторизации не загружен' } };
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: meta }
    });
    if (!error && data && data.user && data.session) {
      clearDemoRecordsKeepReal();
      applySupabaseUser(data.user);
      renderAll();
      await pushAll();
    }
    return { data, error };
  }

  async function signOut() {
    await flushPendingPushes();
    const sb = getClient();
    if (sb) {
      try { await sb.auth.signOut(); } catch (e) {}
    }
    applySupabaseUser(null);
    resetLocalSessionData();
  }

  async function updateUserMetadata(meta = {}) {
    const sb = getClient();
    if (!sb || !activeUser) return;
    try {
      const { error } = await sb.auth.updateUser({ data: meta });
      if (error) console.warn('Cloud user_metadata update error:', error.message);
    } catch (e) {}
  }

  return { init, signIn, signUp, signOut, pullAll, pushAll, flushPendingPushes, schedulePush, updateUserMetadata, isLoggedIn: () => Boolean(activeUser) };
})();
window.CloudSync = CloudSync;
