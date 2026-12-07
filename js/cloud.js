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
  let useWorkoutsTable = true;
  let explicitSignOut = false;
  const lastSyncedWorkoutsMap = new Map();
  let lastSyncedWorkoutsUserId = null;
  const STORAGE_KEY_DIRTY_PREFIX = 'trimp_cloud_dirty_keys_v1:';

  function getDirtyStorageKey(userId) {
    const uid = userId || (activeUser && activeUser.id) || null;
    return uid ? `${STORAGE_KEY_DIRTY_PREFIX}${uid}` : null;
  }

  function getDirtyKeys(userId) {
    const sk = getDirtyStorageKey(userId);
    if (!sk) return new Set();
    try {
      const raw = localStorage.getItem(sk);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter(k => SYNC_DATA_KEYS.includes(k)) : []);
    } catch (e) { return new Set(); }
  }

  function saveDirtyKeys(setObj, userId) {
    const sk = getDirtyStorageKey(userId);
    if (!sk) return;
    try {
      const arr = Array.from(setObj).filter(k => SYNC_DATA_KEYS.includes(k));
      if (arr.length) localStorage.setItem(sk, JSON.stringify(arr));
      else localStorage.removeItem(sk);
    } catch (e) {}
  }

  function markDirtyKey(key, userId) {
    if (!SYNC_DATA_KEYS.includes(key)) return;
    const sk = getDirtyStorageKey(userId);
    if (!sk) return;
    const s = getDirtyKeys(userId);
    if (!s.has(key)) {
      s.add(key);
      saveDirtyKeys(s, userId);
    }
  }

  function unmarkDirtyKey(key, userId) {
    const sk = getDirtyStorageKey(userId);
    if (!sk) return;
    const s = getDirtyKeys(userId);
    if (s.delete(key)) saveDirtyKeys(s, userId);
  }

  function clearDirtyKeys(userId) {
    const sk = getDirtyStorageKey(userId);
    if (!sk) return;
    try { localStorage.removeItem(sk); } catch (e) {}
  }

  function clearInMemoryPushQueue() {
    Object.keys(pushTimers).forEach(k => {
      clearTimeout(pushTimers[k]);
      delete pushTimers[k];
    });
    Object.keys(pendingValues).forEach(k => {
      delete pendingValues[k];
    });
  }

  function getClient() {
    if (!client && window.supabase && typeof window.supabase.createClient === 'function') {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return client;
  }

  function resetLocalSessionData(prevUserId) {
    clearInMemoryPushQueue();
    lastSyncedWorkoutsMap.clear();
    lastSyncedWorkoutsUserId = null;
    clearDirtyKeys(prevUserId);
    try { localStorage.removeItem(STORAGE_KEY_OWNER); } catch (e) {}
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
      hrvPaused: false, zoneThresholds: [94, 113, 132, 150, 169]
    };
    coachesWithAccess = [];
    coachAthletes = [{ id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true }];
    syncIntegrations = { icu: false };
    saveUserAuth();
    if (typeof updateSyncBadges === 'function') updateSyncBadges();
    loadState();
    renderAll();
    renderCabinetPanel();
  }

  const STORAGE_KEY_OWNER = 'trimp_cloud_owner_id_v1';

  function getUnsyncedOwnerInfo() {
    let ownerId = activeUser && activeUser.id ? activeUser.id : null;
    if (!ownerId) {
      try { ownerId = localStorage.getItem(STORAGE_KEY_OWNER); } catch (e) { ownerId = null; }
    }
    if (!ownerId) return { hasUnsynced: false, ownerId: null, keys: [] };
    const keySet = new Set([
      ...Array.from(getDirtyKeys(ownerId)),
      ...(activeUser && activeUser.id === ownerId ? Object.keys(pendingValues) : []),
      ...(activeUser && activeUser.id === ownerId ? Object.keys(pushTimers) : [])
    ]);
    const keys = Array.from(keySet).filter(k => SYNC_DATA_KEYS.includes(k));
    return { hasUnsynced: keys.length > 0, ownerId, keys };
  }

  function clearLocalCacheForAccountSwitch(prevUserId) {
    clearInMemoryPushQueue();
    lastSyncedWorkoutsMap.clear();
    lastSyncedWorkoutsUserId = null;
    if (prevUserId) clearDirtyKeys(prevUserId);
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
      hrvPaused: false, zoneThresholds: [94, 113, 132, 150, 169]
    };
    coachesWithAccess = [];
    coachAthletes = [{ id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true }];
  }

  function applySupabaseUser(sbUser) {
    const prevUserId = (activeUser && activeUser.id) || (() => {
      try { return localStorage.getItem(STORAGE_KEY_OWNER); } catch (e) { return null; }
    })();
    const nextUserId = sbUser && sbUser.id ? sbUser.id : null;
    if (prevUserId && nextUserId && prevUserId !== nextUserId) {
      clearLocalCacheForAccountSwitch(prevUserId);
    }
    if (nextUserId) {
      try { localStorage.setItem(STORAGE_KEY_OWNER, nextUserId); } catch (e) {}
    }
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
      currentUser = { ...currentUser, id: null, name: 'Гость', role: 'athlete', loggedIn: false };
    }
    saveUserAuth();
    updateHeaderAuthUI();
    if (typeof window.updateCloudSyncBadge === 'function') window.updateCloudSyncBadge();
  }

  function indexSyncedWorkouts(list) {
    lastSyncedWorkoutsMap.clear();
    lastSyncedWorkoutsUserId = activeUser && activeUser.id ? activeUser.id : null;
    if (!Array.isArray(list)) return;
    for (const w of list) {
      if (w && w.id) lastSyncedWorkoutsMap.set(String(w.id), JSON.stringify(w));
    }
  }

  async function syncWorkoutsDiff(list) {
    const sb = getClient();
    if (!sb || !activeUser || !Array.isArray(list)) return;
    if (lastSyncedWorkoutsUserId && lastSyncedWorkoutsUserId !== activeUser.id) {
      lastSyncedWorkoutsMap.clear();
    }
    lastSyncedWorkoutsUserId = activeUser.id;
    const nowIso = new Date().toISOString();
    const currentIds = new Set();
    const toUpsert = [];

    for (const w of list) {
      if (!w || !w.id) continue;
      const idStr = String(w.id);
      currentIds.add(idStr);
      const serialized = JSON.stringify(w);
      if (lastSyncedWorkoutsMap.get(idStr) !== serialized) {
        toUpsert.push({
          user_id: activeUser.id,
          id: idStr,
          date: String(w.date || ''),
          data: w,
          updated_at: nowIso
        });
      }
    }

    const toDelete = [];
    for (const oldId of lastSyncedWorkoutsMap.keys()) {
      if (!currentIds.has(oldId)) toDelete.push(oldId);
    }

    for (let i = 0; i < toUpsert.length; i += 100) {
      const batch = toUpsert.slice(i, i + 100);
      const { error } = await sb.from('workouts').upsert(batch, { onConflict: 'user_id,id' });
      if (error) throw error;
      batch.forEach(r => lastSyncedWorkoutsMap.set(r.id, JSON.stringify(r.data)));
    }

    if (list.length === 0) {
      const { error } = await sb.from('workouts').delete().eq('user_id', activeUser.id);
      if (error) throw error;
      lastSyncedWorkoutsMap.clear();
      // Also remove legacy trimp_workouts_v2 row in user_data so old workouts never resurrect on next pullAll
      await sb.from('user_data').delete().eq('user_id', activeUser.id).eq('data_key', STORAGE_KEY_WORKOUTS).catch(() => {});
    } else {
      for (let i = 0; i < toDelete.length; i += 100) {
        const batch = toDelete.slice(i, i + 100);
        const { error } = await sb.from('workouts').delete().eq('user_id', activeUser.id).in('id', batch);
        if (error) throw error;
        batch.forEach(id => lastSyncedWorkoutsMap.delete(id));
      }
    }
  }

  function markPullCompleted() {
    try { localStorage.setItem('trimp_cloud_last_pull_v1', String(Date.now())); } catch (e) {}
    if (typeof window.updateCloudSyncBadge === 'function') window.updateCloudSyncBadge();
  }

  async function pullAll() {
    if (pullPromise) return pullPromise;
    pullPromise = (async () => {
      const sb = getClient();
      if (!sb || !activeUser) return false;
      try {
        const [udRes, wRes] = await Promise.all([
          sb.from('user_data').select('data_key, data_value, updated_at').eq('user_id', activeUser.id),
          sb.from('workouts').select('id, date, data').eq('user_id', activeUser.id).order('date', { ascending: false })
        ]);
        if (udRes.error) throw udRes.error;

        const data = udRes.data || [];
        const hasDedicatedTable = !wRes.error;
        useWorkoutsTable = hasDedicatedTable;
        const tableWorkouts = hasDedicatedTable && Array.isArray(wRes.data)
          ? wRes.data.map(r => r.data).filter(Boolean)
          : [];

        if (data.length > 0 || tableWorkouts.length > 0) {
          let legacyWorkouts = null;
          const dirtySet = getDirtyKeys();
          const hasPendingKey = (k) => Boolean(pushTimers[k]) || Object.prototype.hasOwnProperty.call(pendingValues, k) || dirtySet.has(k);
          data.forEach(row => {
            if (row.data_key === STORAGE_KEY_WORKOUTS) {
              legacyWorkouts = Array.isArray(row.data_value) ? row.data_value : [];
              if (!hasDedicatedTable && !hasPendingKey(STORAGE_KEY_WORKOUTS)) {
                DataStore.setLocalOnly(STORAGE_KEY_WORKOUTS, legacyWorkouts);
              }
              return;
            }
            if (!SYNC_DATA_KEYS.includes(row.data_key)) return;
            const remoteVal = row.data_value;
            const canMerge = typeof isCloudMergeable === 'function' && typeof mergeCloudValue === 'function' && isCloudMergeable(row.data_key);
            if (!canMerge) {
              if (!hasPendingKey(row.data_key)) DataStore.setLocalOnly(row.data_key, remoteVal);
              return;
            }
            const localVal = DataStore.get(row.data_key, null);
            const merged = mergeCloudValue(row.data_key, localVal, remoteVal);
            DataStore.setLocalOnly(row.data_key, merged);
            if (JSON.stringify(merged) !== JSON.stringify(remoteVal)) {
              markDirtyKey(row.data_key);
              pendingValues[row.data_key] = merged;
            }
          });

          if (hasDedicatedTable && !hasPendingKey(STORAGE_KEY_WORKOUTS)) {
            if (tableWorkouts.length > 0) {
              DataStore.setLocalOnly(STORAGE_KEY_WORKOUTS, tableWorkouts);
              indexSyncedWorkouts(tableWorkouts);
            } else if (Array.isArray(legacyWorkouts) && legacyWorkouts.length > 0) {
              // Seamless one-time migration from legacy user_data JSON to public.workouts rows
              DataStore.setLocalOnly(STORAGE_KEY_WORKOUTS, legacyWorkouts);
              lastSyncedWorkoutsMap.clear();
              await syncWorkoutsDiff(legacyWorkouts).catch(e => console.warn('Workouts migration warn:', e));
              await sb.from('user_data').delete().eq('user_id', activeUser.id).eq('data_key', STORAGE_KEY_WORKOUTS).catch(() => {});
            } else {
              DataStore.setLocalOnly(STORAGE_KEY_WORKOUTS, []);
              lastSyncedWorkoutsMap.clear();
            }
          }

          loadState();
          if (dirtySet.size > 0 || Object.keys(pendingValues).length > 0) {
            await flushPendingPushes();
          }
          await fetchMyCoachLinks();
          if (currentUser.role === 'coach') await fetchCoachAthletes();
          renderAll();
          renderCabinetPanel();
          markPullCompleted();
          return true;
        } else {
          // First cloud login: strip guest demo data, keep any real entries, then upload
          clearDemoRecordsKeepReal();
          await fetchMyCoachLinks();
          if (currentUser.role === 'coach') await fetchCoachAthletes();
          renderAll();
          renderCabinetPanel();
          await pushAll();
          markPullCompleted();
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
    if (!sb || !activeUser || !SYNC_DATA_KEYS.includes(key)) return false;
    try {
      if (key === STORAGE_KEY_WORKOUTS && useWorkoutsTable) {
        await syncWorkoutsDiff(val);
        unmarkDirtyKey(key);
        return true;
      }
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
        return false;
      }
      unmarkDirtyKey(key);
      return true;
    } catch (err) {
      console.warn('Cloud push exception:', err);
      if (key === STORAGE_KEY_WORKOUTS && useWorkoutsTable) {
        useWorkoutsTable = false;
        return await pushKey(key, val);
      }
      return false;
    }
  }

  function schedulePush(key, val) {
    if (!SYNC_DATA_KEYS.includes(key)) return;
    if (!activeUser) return;
    const ownerId = activeUser.id;
    markDirtyKey(key, ownerId);
    pendingValues[key] = val;
    if (pushTimers[key]) clearTimeout(pushTimers[key]);
    pushTimers[key] = setTimeout(async () => {
      delete pushTimers[key];
      const latestVal = pendingValues[key];
      const ok = await pushKey(key, latestVal);
      if (ok && pendingValues[key] === latestVal) {
        delete pendingValues[key];
      }
    }, 350);
  }

  async function flushPendingPushes() {
    if (!activeUser) return { ok: true, failedKeys: [] };
    const ownerId = activeUser.id;
    const keySet = new Set([
      ...Object.keys(pushTimers),
      ...Object.keys(pendingValues),
      ...Array.from(getDirtyKeys(ownerId))
    ]);
    const keys = Array.from(keySet).filter(k => SYNC_DATA_KEYS.includes(k));
    if (!keys.length) return { ok: true, failedKeys: [] };
    const failedKeys = [];
    await Promise.all(keys.map(async (k) => {
      if (pushTimers[k]) {
        clearTimeout(pushTimers[k]);
        delete pushTimers[k];
      }
      const hasMem = Object.prototype.hasOwnProperty.call(pendingValues, k);
      const val = hasMem ? pendingValues[k] : DataStore.get(k, null);
      if (val === null || val === undefined) {
        unmarkDirtyKey(k, ownerId);
        if (hasMem) delete pendingValues[k];
        return;
      }
      const ok = await pushKey(k, val);
      if (ok && (!hasMem || pendingValues[k] === val)) {
        delete pendingValues[k];
      } else if (!ok) {
        failedKeys.push(k);
        if (!Object.prototype.hasOwnProperty.call(pendingValues, k)) {
          pendingValues[k] = val;
        }
      }
    }));
    return { ok: failedKeys.length === 0, failedKeys };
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
        const urlParams = new URLSearchParams(window.location.search);
        const icuParam = urlParams.get('intervals');
        if (icuParam) {
          urlParams.delete('intervals');
          const cleanUrl = window.location.pathname + (urlParams.toString() ? '?' + urlParams.toString() : '');
          window.history.replaceState({}, '', cleanUrl);
          if (icuParam === 'connected') {
            let pendingDays = 30;
            try {
              const rawD = localStorage.getItem('trimp_icu_pending_days_v1');
              if (rawD !== null) pendingDays = Math.min(90, Math.max(0, parseInt(rawD, 10) || 0));
              localStorage.removeItem('trimp_icu_pending_days_v1');
            } catch (e) {}
            if (profile && (
              profile.workoutsClearedAt ||
              (Array.isArray(profile.deletedIcuIds) && profile.deletedIcuIds.length) ||
              (Array.isArray(profile.deletedIcuWeightDates) && profile.deletedIcuWeightDates.length) ||
              (Array.isArray(profile.deletedIcuHrvDates) && profile.deletedIcuHrvDates.length)
            )) {
              profile.workoutsClearedAt = null;
              profile.deletedIcuIds = [];
              profile.deletedIcuWeightDates = [];
              profile.deletedIcuHrvDates = [];
              saveState();
            }
            await syncIntervalsAuto({ force: true, days: pendingDays });
            if (typeof updateSyncBadges === 'function') updateSyncBadges();
          } else if (icuParam === 'need_key') {
            const modal = document.getElementById('modal-intervals-key');
            if (modal) modal.classList.remove('hidden');
          } else if (typeof showToast === 'function') {
            showToast('Не удалось подключить Intervals.icu — проверьте настройки доступа', 'error');
          }
        } else {
          await checkIntervalsStatusAndSync();
        }
      } else if (currentUser && currentUser.loggedIn && !String(currentUser.email || '').endsWith('@example.com')) {
        // Stale pre-Supabase local session: reset to guest so user signs in to real cloud session
        applySupabaseUser(null);
      }
      sb.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' && session && session.user) {
          applySupabaseUser(session.user);
          await pullAll();
          await checkIntervalsStatusAndSync();
        } else if (event === 'SIGNED_OUT') {
          applySupabaseUser(null);
          if (explicitSignOut) {
            explicitSignOut = false;
            resetLocalSessionData();
          } else if (typeof showToast === 'function') {
            showToast('Сессия завершена — локальные данные сохранены, войдите снова для синхронизации', 'info');
          }
        }
      });

      let lastVisiblePullTs = 0;
      let lastFocusPullTs = 0;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushPendingPushes();
        } else if (document.visibilityState === 'visible' && activeUser) {
          const now = Date.now();
          if (now - lastVisiblePullTs > 5000) {
            lastVisiblePullTs = now;
            pullAll();
          }
          if (syncIntegrations && syncIntegrations.icu) {
            syncIntervalsAuto({ force: false, days: 14, cooldownMs: 2 * 60 * 1000 });
          }
        }
      });
      // Возврат к окну/вкладке: подтягиваем изменения с других устройств (не чаще раза в 30 с).
      window.addEventListener('focus', () => {
        if (!activeUser || document.visibilityState === 'hidden') return;
        const now = Date.now();
        if (now - lastFocusPullTs < 30 * 1000) return;
        lastFocusPullTs = now;
        pullAll()
          .then(() => {
            if (syncIntegrations && syncIntegrations.icu) {
              syncIntervalsAuto({ force: false, days: 14, cooldownMs: 2 * 60 * 1000 });
            }
          })
          .catch(() => {});
      });
      window.addEventListener('online', () => { if (activeUser) flushPendingPushes(); });
      window.addEventListener('pagehide', () => { flushPendingPushes(); });
      if (typeof window.updateCloudSyncBadge === 'function') window.updateCloudSyncBadge();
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
      await checkIntervalsStatusAndSync();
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

  async function signOut(options = {}) {
    const forceKeepLocal = Boolean(options && options.forceKeepLocal);
    const prevUserId = activeUser && activeUser.id ? activeUser.id : null;
    const flushRes = await flushPendingPushes();
    if (!flushRes.ok && !forceKeepLocal) {
      return { ok: false, unsyncedKeys: flushRes.failedKeys };
    }
    const keepLocal = !flushRes.ok && forceKeepLocal;
    explicitSignOut = !keepLocal;
    const sb = getClient();
    if (sb) {
      try { await sb.auth.signOut(); } catch (e) {}
    }
    applySupabaseUser(null);
    if (keepLocal) {
      clearInMemoryPushQueue();
      lastSyncedWorkoutsMap.clear();
      lastSyncedWorkoutsUserId = null;
      return { ok: true, keptLocal: true, unsyncedKeys: flushRes.failedKeys };
    }
    if (explicitSignOut) {
      explicitSignOut = false;
      resetLocalSessionData(prevUserId);
    }
    return { ok: true, keptLocal: false, unsyncedKeys: [] };
  }

  async function updateUserMetadata(meta = {}) {
    const sb = getClient();
    if (!sb || !activeUser) return;
    try {
      const { error } = await sb.auth.updateUser({ data: meta });
      if (error) console.warn('Cloud user_metadata update error:', error.message);
    } catch (e) {}
  }

  async function fetchMyCoachLinks() {
    const sb = getClient();
    if (!sb || !activeUser) return null;
    try {
      const { data, error } = await sb
        .from('coach_links')
        .select('id, coach_email, status, created_at')
        .eq('athlete_id', activeUser.id)
        .order('created_at', { ascending: false });
      if (error) return null;
      coachesWithAccess = (data || []).map(r => ({
        id: r.id,
        email: r.coach_email,
        name: r.coach_email.split('@')[0],
        status: r.status
      }));
      renderCabinetPanel();
      return coachesWithAccess;
    } catch (e) {
      return null;
    }
  }

  async function grantCoachAccess(coachEmail) {
    const sb = getClient();
    const cleanEmail = String(coachEmail || '').trim().toLowerCase();
    if (!cleanEmail) return { error: { message: 'Укажите email тренера' } };
    if (!sb || !activeUser) {
      if (!coachesWithAccess.some(c => String(c.email || '').toLowerCase() === cleanEmail)) {
        coachesWithAccess.push({ email: cleanEmail, name: cleanEmail.split('@')[0], status: 'local' });
      }
      return { data: null, error: null };
    }
    const { data, error } = await sb
      .from('coach_links')
      .upsert({
        athlete_id: activeUser.id,
        athlete_name: currentUser.name || cleanEmail,
        athlete_email: (currentUser.email || '').toLowerCase(),
        invite_code: currentUser.inviteCode || ('ATH-' + activeUser.id.slice(0, 4).toUpperCase()),
        coach_email: cleanEmail,
        status: 'active'
      }, { onConflict: 'athlete_id,coach_email' })
      .select();
    if (!error) await fetchMyCoachLinks();
    return { data, error };
  }

  async function revokeCoachAccess(coachEmail) {
    const sb = getClient();
    const cleanEmail = String(coachEmail || '').trim().toLowerCase();
    if (!sb || !activeUser) {
      coachesWithAccess = coachesWithAccess.filter(c => String(c.email || '').toLowerCase() !== cleanEmail);
      return { error: null };
    }
    const { error } = await sb
      .from('coach_links')
      .delete()
      .eq('athlete_id', activeUser.id)
      .eq('coach_email', cleanEmail);
    if (!error) await fetchMyCoachLinks();
    return { error };
  }

  async function fetchCoachAthletes() {
    const sb = getClient();
    if (!sb || !activeUser || !activeUser.email) return null;
    try {
      const { data: links, error: lErr } = await sb
        .from('coach_links')
        .select('athlete_id, athlete_name, athlete_email, status')
        .ilike('coach_email', activeUser.email.trim())
        .eq('status', 'active');
      if (lErr) {
        console.warn('coach_links fetch error:', lErr.message);
        return null;
      }
      const selfItem = { id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true };
      const athleteIds = (links || []).map(l => l.athlete_id).filter(Boolean);
      if (!athleteIds.length) {
        coachAthletes = [selfItem];
        if (typeof renderCoachPanel === 'function' && activeTab === 'coach') renderCoachPanel();
        return coachAthletes;
      }
      const [udRes, wRes] = await Promise.all([
        sb.from('user_data').select('user_id, data_key, data_value').in('user_id', athleteIds),
        sb.from('workouts').select('user_id, data').in('user_id', athleteIds)
      ]);
      if (udRes.error) {
        console.warn('athlete user_data fetch error:', udRes.error.message);
        return null;
      }
      const byUser = {};
      (udRes.data || []).forEach(r => {
        if (!byUser[r.user_id]) byUser[r.user_id] = {};
        byUser[r.user_id][r.data_key] = r.data_value;
      });
      const workoutsByUser = {};
      if (!wRes.error && Array.isArray(wRes.data)) {
        wRes.data.forEach(r => {
          if (!workoutsByUser[r.user_id]) workoutsByUser[r.user_id] = [];
          if (r.data) workoutsByUser[r.user_id].push(r.data);
        });
      }
      const built = (links || []).map(l => {
        const d = byUser[l.athlete_id] || {};
        const wList = (workoutsByUser[l.athlete_id] && workoutsByUser[l.athlete_id].length)
          ? workoutsByUser[l.athlete_id]
          : (Array.isArray(d[STORAGE_KEY_WORKOUTS]) ? d[STORAGE_KEY_WORKOUTS] : []);
        const hList = Array.isArray(d[STORAGE_KEY_HRV]) ? d[STORAGE_KEY_HRV] : [];
        const hpList = Array.isArray(d[STORAGE_KEY_HOOPER]) ? d[STORAGE_KEY_HOOPER] : [];
        const pObj = d[STORAGE_KEY_PROFILE] || null;
        return buildAthleteSnapshot(l.athlete_id, l.athlete_name || l.athlete_email || 'Спортсмен', null, wList, hList, hpList, pObj);
      });
      coachAthletes = [selfItem, ...built];
      if (typeof renderCoachPanel === 'function' && activeTab === 'coach') renderCoachPanel();
      return coachAthletes;
    } catch (e) {
      return null;
    }
  }

  async function getAccessToken() {
    const sb = getClient();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data && data.session ? data.session.access_token : null;
  }

  let intervalsOauthAvailable = false;

  async function connectIntervals() {
    const token = await getAccessToken();
    if (!token) {
      if (typeof showToast === 'function') showToast('Войдите в аккаунт Supabase, чтобы подключить Intervals.icu', 'error');
      return;
    }
    try {
      const modeResp = await fetch('/api/intervals-auth?action=mode');
      const mode = modeResp.ok ? await modeResp.json() : { oauthConfigured: false };
      intervalsOauthAvailable = Boolean(mode.oauthConfigured);
    } catch (e) {
      intervalsOauthAvailable = false;
    }
    const keyWrap = document.getElementById('intervals-apikey-wrap');
    const keyInput = document.getElementById('intervals-api-key-input');
    if (keyWrap) keyWrap.classList.toggle('hidden', intervalsOauthAvailable);
    if (keyInput) keyInput.required = !intervalsOauthAvailable;
    const modal = document.getElementById('modal-intervals-key');
    if (modal) modal.classList.remove('hidden');
  }

  async function submitIntervalsConnect(apiKey, days = 30) {
    const token = await getAccessToken();
    if (!token) return { error: 'Требуется вход в аккаунт' };
    const safeDays = Math.min(90, Math.max(0, parseInt(days, 10) || 0));
    if (intervalsOauthAvailable) {
      try { localStorage.setItem('trimp_icu_pending_days_v1', String(safeDays)); } catch (e) {}
      window.location.href = `/api/intervals-auth?action=login&token=${encodeURIComponent(token)}`;
      return { redirecting: true };
    }
    const resp = await fetch('/api/intervals-auth?action=save_key', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ apiKey })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: data.error || 'Не удалось подключить' };
    syncIntegrations.icu = true;
    saveUserAuth();
    if (profile && (
      profile.workoutsClearedAt ||
      (Array.isArray(profile.deletedIcuIds) && profile.deletedIcuIds.length) ||
      (Array.isArray(profile.deletedIcuWeightDates) && profile.deletedIcuWeightDates.length) ||
      (Array.isArray(profile.deletedIcuHrvDates) && profile.deletedIcuHrvDates.length)
    )) {
      profile.workoutsClearedAt = null;
      profile.deletedIcuIds = [];
      profile.deletedIcuWeightDates = [];
      profile.deletedIcuHrvDates = [];
      saveState();
    }
    await syncIntervalsAuto({ force: true, days: safeDays });
    return { ok: true };
  }

  async function disconnectIntervals() {
    const token = await getAccessToken();
    if (token) {
      try {
        const resp = await fetch('/api/intervals-auth?action=disconnect', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!resp.ok) {
          const errData = await resp.json().catch(() => ({}));
          return { ok: false, error: errData.error || 'Не удалось отключить Intervals.icu' };
        }
      } catch (e) {
        return { ok: false, error: 'Ошибка сети при отключении Intervals.icu' };
      }
    }
    syncIntegrations.icu = false;
    saveUserAuth();
    try { localStorage.removeItem('trimp_icu_last_sync_v1'); } catch (e) {}
    return { ok: true };
  }

  async function checkIntervalsStatusAndSync() {
    const token = await getAccessToken();
    if (!token) return false;
    try {
      const resp = await fetch('/api/intervals-sync?status=1', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) return false;
      const data = await resp.json();
      syncIntegrations.icu = Boolean(data && data.connected);
      saveUserAuth();
      if (typeof updateSyncBadges === 'function') updateSyncBadges();
      if (syncIntegrations.icu) {
        await syncIntervalsAuto({ force: false, days: 14 });
        if (typeof updateSyncBadges === 'function') updateSyncBadges();
      }
      return syncIntegrations.icu;
    } catch (e) {
      return false;
    }
  }

  async function syncIntervalsAuto({ force = false, days = 30, cooldownMs = 20 * 1000 } = {}) {
    const token = await getAccessToken();
    if (!token) return { connected: false, added: 0 };
    try {
      const lastTs = parseInt(localStorage.getItem('trimp_icu_last_sync_v1') || '0', 10);
      if (!force && lastTs && Date.now() - lastTs < cooldownMs) {
        return { connected: !!syncIntegrations.icu, added: 0, skippedCooldown: true };
      }
      const icuWorkouts = workouts.filter(w => w.source === 'Intervals.icu' && w.date);
      const zParam = typeof getZoneThresholds === 'function' ? `&zones=${encodeURIComponent(getZoneThresholds().join(','))}` : '';
      const clearedAtIso = (!force && profile && profile.workoutsClearedAt) ? profile.workoutsClearedAt : null;
      const clearedMs = clearedAtIso ? Date.parse(clearedAtIso) : NaN;
      const clearedDateStr = (!isNaN(clearedMs) && typeof toLocalDateStr === 'function')
        ? toLocalDateStr(new Date(clearedMs))
        : (clearedAtIso ? String(clearedAtIso).slice(0, 10) : null);

      let url = `/api/intervals-sync?days=${days}${zParam}`;
      let oldestDate = null;
      if (!force && icuWorkouts.length > 0) {
        const latestDt = icuWorkouts.map(w => w.date).sort().pop();
        oldestDate = new Date(new Date(latestDt + 'T00:00:00').getTime() - 86400000).toISOString().slice(0, 10);
        url = `/api/intervals-sync?oldest=${oldestDate}${zParam}`;
      }
      if (clearedDateStr && (!oldestDate || clearedDateStr > oldestDate)) {
        oldestDate = clearedDateStr;
        url = `/api/intervals-sync?oldest=${oldestDate}${zParam}`;
      }
      if (!force && icuWorkouts.length > 0) {
        const knownIds = icuWorkouts
          .filter(w => !oldestDate || w.date >= oldestDate)
          .map(w => String(w.id || '').replace(/^icu_/, ''))
          .filter(Boolean)
          .slice(0, 50);
        if (knownIds.length > 0) {
          url += `&known=${encodeURIComponent(knownIds.join(','))}`;
        }
      }
      const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) return { connected: !!syncIntegrations.icu, added: 0 };
      const data = await resp.json();
      syncIntegrations.icu = !!data.connected;
      saveUserAuth();
      if (!data.connected) return { connected: false, added: 0 };
      localStorage.setItem('trimp_icu_last_sync_v1', String(Date.now()));
      if (typeof updateSyncBadges === 'function') updateSyncBadges();

      let incomingWorkouts = Array.isArray(data.workouts) ? data.workouts : [];
      const deletedSet = typeof tombstoneSet === 'function'
        ? tombstoneSet(profile && profile.deletedIcuIds)
        : new Set(Array.isArray(profile && profile.deletedIcuIds) ? profile.deletedIcuIds.map(String) : []);
      if (deletedSet.size > 0 && incomingWorkouts.length > 0) {
        incomingWorkouts = incomingWorkouts.filter(w => w && w.id && !deletedSet.has(String(w.id)));
      }
      if (clearedAtIso && !isNaN(clearedMs) && incomingWorkouts.length > 0) {
        incomingWorkouts = incomingWorkouts.filter(w => {
          if (!w || !w.date) return false;
          const tStr = (w.startTime && /^\d{2}:\d{2}$/.test(w.startTime)) ? w.startTime : '00:00';
          const wMs = w.startedAt ? Date.parse(w.startedAt) : Date.parse(`${w.date}T${tStr}:00`);
          if (!isNaN(wMs)) return wMs > clearedMs;
          return clearedDateStr ? w.date > clearedDateStr : true;
        });
      }

      let addedW = 0;
      if (incomingWorkouts.length && window.TrainingTrackerSync) {
        const res = window.TrainingTrackerSync.mergeWorkouts(incomingWorkouts);
        addedW = res.added || 0;
      }
      if (Array.isArray(data.wellness) && data.wellness.length) {
        const deletedHrvSet = typeof tombstoneSet === 'function'
          ? tombstoneSet(profile && profile.deletedIcuHrvDates)
          : new Set(Array.isArray(profile && profile.deletedIcuHrvDates) ? profile.deletedIcuHrvDates.map(String) : []);
        const deletedWeightSet = typeof tombstoneSet === 'function'
          ? tombstoneSet(profile && profile.deletedIcuWeightDates)
          : new Set(Array.isArray(profile && profile.deletedIcuWeightDates) ? profile.deletedIcuWeightDates.map(String) : []);
        let changedWell = false;
        data.wellness.forEach(w => {
          const skipHrv = deletedHrvSet.has(String(w.date));
          const skipWeight = deletedWeightSet.has(String(w.date));
          if (!skipHrv && w.hrRest && !morningRhrMap[w.date]) {
            morningRhrMap[w.date] = w.hrRest;
            changedWell = true;
          }
          if (!skipHrv && w.rmssd && !hrvLogs.some(h => h.date === w.date)) {
            hrvLogs.push({ id: `icu_hrv_${w.date}`, date: w.date, rmssd: w.rmssd, hrRest: w.hrRest || null, source: 'Intervals.icu' });
            changedWell = true;
          }
          if (!skipWeight && w.weight && !weightLogs.some(x => x.date === w.date)) {
            weightLogs.push({ id: `icu_w_${w.date}`, date: w.date, weight: w.weight, bodyFat: w.bodyFat || null });
            changedWell = true;
          }
        });
        if (changedWell) {
          hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
          weightLogs.sort((a, b) => a.date.localeCompare(b.date));
          saveState();
          renderAll();
        }
      }
      if (addedW > 0 && typeof showToast === 'function' && document.visibilityState !== 'hidden') {
        const m10 = addedW % 10;
        const m100 = addedW % 100;
        let msg = '';
        if (m10 === 1 && m100 !== 11) {
          msg = `Синхронизация с Intervals.icu прошла — добавлена ${addedW} новая тренировка`;
        } else if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) {
          msg = `Синхронизация с Intervals.icu прошла — добавлены ${addedW} новые тренировки`;
        } else {
          msg = `Синхронизация с Intervals.icu прошла — добавлено ${addedW} новых тренировок`;
        }
        showToast(msg, 'success');
      }
      return { connected: true, added: addedW };
    } catch (e) {
      return { connected: !!syncIntegrations.icu, added: 0 };
    }
  }

  return { init, signIn, signUp, signOut, pullAll, pushAll, flushPendingPushes, getUnsyncedOwnerInfo, schedulePush, updateUserMetadata, fetchMyCoachLinks, grantCoachAccess, revokeCoachAccess, fetchCoachAthletes, connectIntervals, submitIntervalsConnect, disconnectIntervals, syncIntervalsAuto, isLoggedIn: () => Boolean(activeUser) };
})();
window.CloudSync = CloudSync;
