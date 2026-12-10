// === cloud-auth.js: Авторизация и инициализация Supabase ===

const STORAGE_KEY_OWNER = 'trimp_cloud_owner_id_v1';

function getClient() {
  const core = window.CloudSyncCore;
  if (!core.client && window.supabase && typeof window.supabase.createClient === 'function') {
    core.client = window.supabase.createClient(core.SUPABASE_URL, core.SUPABASE_ANON_KEY);
  }
  return core.client;
}

async function applySupabaseUser(sbUser) {
  const core = window.CloudSyncCore;
  const prevUserId = core.activeUser && core.activeUser.id;
  const nextUserId = sbUser && sbUser.id;
  if (prevUserId !== nextUserId) {
    if (prevUserId) await window.CloudSyncPush.persistQueue(prevUserId);
    core.clearInMemoryPushQueue();
  }
  if (sbUser) {
    core.activeUser = sbUser;
    await window.CloudSyncPush.restoreQueue(sbUser.id);
    AppState.currentUser = {
      name: sbUser.user_metadata?.full_name || sbUser.email || 'Пользователь',
      email: sbUser.email,
      role: 'athlete',
      loggedIn: true
    };
    try { await window.DataStore.set(STORAGE_KEY_OWNER, sbUser.id); } catch (e) {}
    if (typeof window.saveUserAuth === 'function') await window.saveUserAuth();
    if (typeof window.updateHeaderAuthUI === 'function') window.updateHeaderAuthUI();
  } else {
    core.activeUser = null;
    AppState.currentUser = { name: 'Гость', email: '', role: 'athlete', loggedIn: false };
    await window.DataStore.deleteLocalOnly(STORAGE_KEY_OWNER);
    if (typeof window.saveUserAuth === 'function') await window.saveUserAuth();
    if (typeof window.updateHeaderAuthUI === 'function') window.updateHeaderAuthUI();
  }
}

async function resetLocalSessionData(prevUserId) {
  const core = window.CloudSyncCore;
  core.clearInMemoryPushQueue();
  core.lastSyncedWorkoutsMap.clear();
  core.lastSyncedWorkoutsUserId = null;
  core.clearDirtyKeys(prevUserId);
  await window.CloudSyncPush.clearPersistedQueue(prevUserId);
  await window.DataStore.deleteLocalOnly(STORAGE_KEY_OWNER);
  await Promise.all(core.SYNC_DATA_KEYS.map(k => window.DataStore.deleteLocalOnly(k)));
  AppState.workouts = [];
  AppState.hrvLogs = [];
  AppState.hooperLogs = [];
  AppState.weightLogs = [];
  AppState.dayTagsMap = {};
  AppState.morningRhrMap = {};
  AppState.skippedHrvDates = [];
  AppState.profile = {
    hrRest: 56, hrMax: 188, sex: 'male', level: 'amateur',
    age: null, birthDate: null, lthr: null,
    hrvPaused: false, zoneThresholds: [94, 113, 132, 150, 169]
  };
  AppState.coachesWithAccess = [];
  AppState.coachAthletes = [{ id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true }];
  AppState.syncIntegrations = { icu: false };
  if (typeof window.saveUserAuth === 'function') await window.saveUserAuth();
  if (typeof window.updateSyncBadges === 'function') window.updateSyncBadges();
  await window.loadState();
  window.renderAll();
  window.renderCabinetPanel();
}

async function clearLocalCacheForAccountSwitch() {
  const core = window.CloudSyncCore;
  core.lastSyncedWorkoutsMap.clear();
  core.lastSyncedWorkoutsUserId = null;
  await Promise.all([
    ...core.SYNC_DATA_KEYS.map(k => window.DataStore.deleteLocalOnly(k)),
    window.DataStore.deleteLocalOnly(STORAGE_KEY_OWNER)
  ]);
  AppState.workouts = [];
  AppState.hrvLogs = [];
  AppState.hooperLogs = [];
  AppState.weightLogs = [];
  AppState.dayTagsMap = {};
  AppState.morningRhrMap = {};
  AppState.skippedHrvDates = [];
  AppState.profile = {
    hrRest: 56, hrMax: 188, sex: 'male', level: 'amateur',
    age: null, birthDate: null, lthr: null,
    hrvPaused: false, zoneThresholds: [94, 113, 132, 150, 169]
  };
  AppState.coachesWithAccess = [];
  AppState.coachAthletes = [{ id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true }];
}

async function init() {
  const core = window.CloudSyncCore;
  const sb = getClient();
  if (!sb) return;
  try {
    const { data } = await sb.auth.getSession();
    if (data && data.session && data.session.user) {
      await applySupabaseUser(data.session.user);
      await window.CloudSyncPull.pullAll();
      const urlParams = new URLSearchParams(window.location.search);
      const icuParam = urlParams.get('intervals');
      if (icuParam) {
        urlParams.delete('intervals');
        const cleanUrl = window.location.pathname + (urlParams.toString() ? '?' + urlParams.toString() : '');
        window.history.replaceState({}, '', cleanUrl);
        if (icuParam === 'connected') {
          let pendingDays = 30;
          try {
            const rawD = await window.DataStore.get('trimp_icu_pending_days_v1', null);
            if (rawD !== null && rawD !== undefined) pendingDays = Math.min(90, Math.max(0, parseInt(rawD, 10) || 0));
            await window.DataStore.deleteLocalOnly('trimp_icu_pending_days_v1');
          } catch (e) {}
          if (AppState.profile && (
            AppState.profile.workoutsClearedAt ||
            (Array.isArray(AppState.profile.deletedIcuIds) && AppState.profile.deletedIcuIds.length) ||
            (Array.isArray(AppState.profile.deletedIcuWeightDates) && AppState.profile.deletedIcuWeightDates.length) ||
            (Array.isArray(AppState.profile.deletedIcuHrvDates) && AppState.profile.deletedIcuHrvDates.length)
          )) {
            AppState.profile.workoutsClearedAt = null;
            AppState.profile.deletedIcuIds = [];
            AppState.profile.deletedIcuWeightDates = [];
            AppState.profile.deletedIcuHrvDates = [];
            await window.saveState();
          }
          await window.CloudSyncIntervals.syncIntervalsAuto({ force: true, days: pendingDays });
          if (typeof window.updateSyncBadges === 'function') window.updateSyncBadges();
        } else if (icuParam === 'need_key') {
          const modal = document.getElementById('modal-intervals-key');
          if (modal) modal.classList.remove('hidden');
        } else if (typeof window.showToast === 'function') {
          window.showToast('Не удалось подключить Intervals.icu — проверьте настройки доступа', 'error');
        }
      } else {
        await window.CloudSyncIntervals.checkIntervalsStatusAndSync();
      }
    } else if (AppState.currentUser && AppState.currentUser.loggedIn && !String(AppState.currentUser.email || '').endsWith('@example.com')) {
      await applySupabaseUser(null);
    }
    sb.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session && session.user) {
        await applySupabaseUser(session.user);
        await window.CloudSyncPull.pullAll();
        await window.CloudSyncIntervals.checkIntervalsStatusAndSync();
      } else if (event === 'SIGNED_OUT') {
        await applySupabaseUser(null);
        if (core.explicitSignOut) {
          core.explicitSignOut = false;
          await resetLocalSessionData(null);
        } else if (typeof window.showToast === 'function') {
          window.showToast('Сессия завершена — локальные данные сохранены, войдите снова для синхронизации', 'info');
        }
      }
    });

    let lastVisiblePullTs = 0;
    let lastFocusPullTs = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        window.CloudSyncPush.flushPendingPushes();
      } else if (document.visibilityState === 'visible' && core.activeUser) {
        const now = Date.now();
        if (now - lastVisiblePullTs > 5000) {
          lastVisiblePullTs = now;
          window.CloudSyncPull.pullAll();
        }
        if (AppState.syncIntegrations && AppState.syncIntegrations.icu) {
          window.CloudSyncIntervals.syncIntervalsAuto({ force: false, days: 14, cooldownMs: 2 * 60 * 1000 });
        }
      }
    });
    window.addEventListener('focus', () => {
      if (!core.activeUser || document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusPullTs < 30 * 1000) return;
      lastFocusPullTs = now;
      window.CloudSyncPull.pullAll()
        .then(() => {
          if (AppState.syncIntegrations && AppState.syncIntegrations.icu) {
            window.CloudSyncIntervals.syncIntervalsAuto({ force: false, days: 14, cooldownMs: 2 * 60 * 1000 });
          }
        })
        .catch(() => {});
    });
    window.addEventListener('online', () => { if (core.activeUser) window.CloudSyncPush.flushPendingPushes(); });
    window.addEventListener('pagehide', () => { window.CloudSyncPush.flushPendingPushes(); });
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
    const prevUserId = window.CloudSyncCore.activeUser && window.CloudSyncCore.activeUser.id ? window.CloudSyncCore.activeUser.id : null;
    if (prevUserId && prevUserId !== data.user.id) {
      await clearLocalCacheForAccountSwitch();
    }
    await applySupabaseUser(data.user);
    await window.CloudSyncPull.pullAll();
    await window.CloudSyncIntervals.checkIntervalsStatusAndSync();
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
    await window.clearDemoRecordsKeepReal();
    await applySupabaseUser(data.user);
    window.renderAll();
    await window.CloudSyncPush.pushAll();
  }
  return { data, error };
}

async function signOut(options = {}) {
  const core = window.CloudSyncCore;
  const forceKeepLocal = Boolean(options && options.forceKeepLocal);
  const prevUserId = core.activeUser && core.activeUser.id ? core.activeUser.id : null;
  const flushRes = await window.CloudSyncPush.flushPendingPushes();
  if (!flushRes.ok && !forceKeepLocal) {
    return { ok: false, unsyncedKeys: flushRes.failedKeys };
  }
  const keepLocal = !flushRes.ok && forceKeepLocal;
  core.explicitSignOut = !keepLocal;
  const sb = getClient();
  if (sb) {
    try { await sb.auth.signOut(); } catch (e) {}
  }
  await applySupabaseUser(null);
  if (keepLocal) {
    core.clearInMemoryPushQueue();
    core.lastSyncedWorkoutsMap.clear();
    core.lastSyncedWorkoutsUserId = null;
    return { ok: true, keptLocal: true, unsyncedKeys: flushRes.failedKeys };
  }
  if (core.explicitSignOut) {
    core.explicitSignOut = false;
    await resetLocalSessionData(prevUserId);
  }
  return { ok: true, keptLocal: false, unsyncedKeys: [] };
}

async function updateUserMetadata(meta = {}) {
  const core = window.CloudSyncCore;
  const sb = getClient();
  if (!sb || !core.activeUser) return;
  try {
    const { error } = await sb.auth.updateUser({ data: meta });
    if (error) console.warn('Cloud user_metadata update error:', error.message);
  } catch (e) {}
}

window.CloudSyncAuth = {
  getClient,
  applySupabaseUser,
  resetLocalSessionData,
  clearLocalCacheForAccountSwitch,
  init,
  signIn,
  signUp,
  signOut,
  updateUserMetadata
};
