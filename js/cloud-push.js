// === cloud-push.js: Очередь отложенной отправки (push) в Supabase ===

function schedulePush(key, val) {
  if (!window.CloudSyncCore.activeUser) return;
  if (!window.CloudSyncCore.SYNC_DATA_KEYS.includes(key)) return;
  window.CloudSyncCore.markDirtyKey(key);
  window.CloudSyncCore.pendingValues[key] = val;
  if (window.CloudSyncCore.pushTimers[key]) clearTimeout(window.CloudSyncCore.pushTimers[key]);
  window.CloudSyncCore.pushTimers[key] = setTimeout(async () => {
    delete window.CloudSyncCore.pushTimers[key];
    await pushKey(key, window.CloudSyncCore.pendingValues[key]);
    delete window.CloudSyncCore.pendingValues[key];
  }, 1500);
}

async function pushKey(key, val) {
  const { activeUser, SUPABASE_URL, SUPABASE_ANON_KEY } = window.CloudSyncCore;
  if (!activeUser) return { ok: false, error: 'Не авторизован' };
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const payload = { user_id: activeUser.id, data_key: key, data_value: val, updated_at: new Date().toISOString() };
  let res;
  if (key === window.STORAGE_KEY_WORKOUTS) {
    res = await sb.from('workouts').upsert([val], { onConflict: 'id' });
  } else {
    res = await sb.from('user_data').upsert(payload, { onConflict: 'user_id,data_key' });
  }
  if (res.error) return { ok: false, error: res.error };
  window.CloudSyncCore.unmarkDirtyKey(key);
  return { ok: true };
}

async function flushPendingPushes() {
  const { activeUser, pushTimers, pendingValues, SYNC_DATA_KEYS } = window.CloudSyncCore;
  if (!activeUser) return { ok: true, failedKeys: [] };
  const keys = Object.keys(pendingValues).filter(k => SYNC_DATA_KEYS.includes(k));
  if (!keys.length) return { ok: true, failedKeys: [] };
  const failedKeys = [];
  await Promise.all(keys.map(async (k) => {
    const res = await pushKey(k, pendingValues[k]);
    if (!res.ok) failedKeys.push(k);
  }));
  Object.keys(pushTimers).forEach(k => {
    clearTimeout(pushTimers[k]);
    delete pushTimers[k];
  });
  Object.keys(pendingValues).forEach(k => delete pendingValues[k]);
  return { ok: failedKeys.length === 0, failedKeys };
}

async function pushAll() {
  return flushPendingPushes();
}

window.CloudSyncPush = {
  schedulePush,
  pushKey,
  flushPendingPushes,
  pushAll
};
