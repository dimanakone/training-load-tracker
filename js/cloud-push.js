// === cloud-push.js: Очередь отложенной отправки (push) в Supabase ===

const OFFLINE_QUEUE_KEY_PREFIX = 'trimp_offline_push_queue_v1:';

function getOfflineQueueKey(userId) {
  return userId ? `${OFFLINE_QUEUE_KEY_PREFIX}${userId}` : null;
}

function schedulePush(key, val) {
  const core = window.CloudSyncCore;
  if (!core.activeUser || !core.SYNC_DATA_KEYS.includes(key)) return;
  const userId = core.activeUser.id;
  core.markDirtyKey(key);
  core.pendingValues[key] = val;
  persistQueue(userId).catch((e) => console.warn('Offline queue write failed:', e));
  if (core.pushTimers[key]) clearTimeout(core.pushTimers[key]);
  core.pushTimers[key] = setTimeout(async () => {
    delete core.pushTimers[key];
    if (!core.activeUser || core.activeUser.id !== userId) return;
    const value = core.pendingValues[key];
    let res;
    try {
      res = await pushKey(key, value, userId);
    } catch (error) {
      res = { ok: false, error };
    }
    if (res.ok && core.activeUser && core.activeUser.id === userId && core.pendingValues[key] === value) {
      delete core.pendingValues[key];
      core.unmarkDirtyKey(key, userId);
    }
    await persistQueue(userId);
  }, 1500);
}

// Запись строк тренировок в public.workouts без привязки к схеме ограничений:
// сначала upsert по (id, user_id), затем по одному id, и если в таблице нет
// подходящего уникального ограничения — построчные update (insert при отсутствии).
// Без этого правки существующих тренировок (отсечки, RPE с телефона) могли
// молча не доходить до облака и не появляться на других устройствах.
async function upsertWorkoutsRows(sb, rows) {
  let res = await sb.from('workouts').upsert(rows, { onConflict: 'id,user_id' });
  if (!res.error) return res;
  res = await sb.from('workouts').upsert(rows, { onConflict: 'id' });
  if (!res.error) return res;
  for (const row of rows) {
    const table = () => sb.from('workouts');
    const upd = await table().update(row).eq('id', row.id).eq('user_id', row.user_id).select('id');
    if (upd.error) return upd;
    if (upd.data && upd.data.length) continue;
    const ins = await table().insert(row);
    if (ins.error && ins.error.code === '23505') {
      const retryUpd = await table().update(row).eq('id', row.id).eq('user_id', row.user_id).select('id');
      if (retryUpd.error) return retryUpd;
      continue;
    }
    if (ins.error) return ins;
  }
  return { error: null, data: rows };
}

async function pushKey(key, val, userId = window.CloudSyncCore.activeUser && window.CloudSyncCore.activeUser.id) {
  const { activeUser, SUPABASE_URL, SUPABASE_ANON_KEY } = window.CloudSyncCore;
  if (!activeUser || activeUser.id !== userId) return { ok: false, error: 'Не авторизован' };
  const sb = window.CloudSyncAuth && typeof window.CloudSyncAuth.getClient === 'function'
    ? window.CloudSyncAuth.getClient()
    : window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const payload = { user_id: userId, data_key: key, data_value: val, updated_at: new Date().toISOString() };
  let res;
  if (key === window.STORAGE_KEY_WORKOUTS) {
    // Таблица workouts — по строке на тренировку: массив целиком одной
    // строкой не upsertится, нужна построчная отправка (как в syncWorkoutsDiff)
    const list = Array.isArray(val) ? val : [];
    const byId = new Map();
    for (const w of list) {
      if (w && w.id) byId.set(String(w.id), w);
    }
    const rows = Array.from(byId.values()).map(w => ({
      id: w.id,
      user_id: userId,
      date: w.date,
      data: w
    }));
    if (rows.length) {
      res = await upsertWorkoutsRows(sb, rows);
      if (!res.error) {
        window.CloudSyncCore.lastSyncedWorkoutsMap.set(userId, list.slice());
        window.CloudSyncCore.lastSyncedWorkoutsUserId = userId;
      }
    } else {
      res = { error: null };
    }
  } else {
    res = await sb.from('user_data').upsert(payload, { onConflict: 'user_id,data_key' });
  }
  if (res.error) {
    console.error('pushKey failed for', key, res.error);
    return { ok: false, error: res.error };
  }
  return { ok: true };
}

async function persistQueue(userId = window.CloudSyncCore.activeUser && window.CloudSyncCore.activeUser.id, values = window.CloudSyncCore.pendingValues) {
  const key = getOfflineQueueKey(userId);
  if (!key) return;
  const snapshot = { ...values };
  if (Object.keys(snapshot).length) {
    await window.DataStore.setLocalOnly(key, snapshot);
  } else {
    await window.DataStore.deleteLocalOnly(key);
  }
}

async function restoreQueue(userId = window.CloudSyncCore.activeUser && window.CloudSyncCore.activeUser.id) {
  const core = window.CloudSyncCore;
  const key = getOfflineQueueKey(userId);
  if (!key || !core.activeUser || core.activeUser.id !== userId) return;
  const saved = await window.DataStore.get(key, null);
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    for (const [pendingKey, value] of Object.entries(saved)) {
      if (core.SYNC_DATA_KEYS.includes(pendingKey)) core.pendingValues[pendingKey] = value;
    }
  }
}

async function clearPersistedQueue(userId) {
  const key = getOfflineQueueKey(userId);
  if (key) await window.DataStore.deleteLocalOnly(key);
}

async function flushPendingPushes() {
  const core = window.CloudSyncCore;
  const { activeUser, pushTimers, pendingValues, SYNC_DATA_KEYS } = core;
  if (!activeUser) return { ok: true, failedKeys: [] };
  const userId = activeUser.id;
  const keys = Object.keys(pendingValues).filter(k => SYNC_DATA_KEYS.includes(k));
  if (!keys.length) return { ok: true, failedKeys: [] };
  const failedKeys = [];
  await Promise.all(keys.map(async (k) => {
    const value = pendingValues[k];
    let res;
    try {
      res = await pushKey(k, value, userId);
    } catch (error) {
      res = { ok: false, error };
    }
    if (!res.ok) {
      failedKeys.push(k);
    } else if (core.activeUser && core.activeUser.id === userId && pendingValues[k] === value) {
      delete pendingValues[k];
      core.unmarkDirtyKey(k, userId);
    }
  }));
  Object.keys(pushTimers).forEach(k => {
    clearTimeout(pushTimers[k]);
    delete pushTimers[k];
  });
  await persistQueue(userId);
  return { ok: failedKeys.length === 0, failedKeys };
}

async function pushAll() {
  return flushPendingPushes();
}

async function initOfflineQueue() {
  window.addEventListener('online', async () => {
    if (window.CloudSyncCore.activeUser) {
      await flushPendingPushes();
    }
  });
}

window.CloudSyncPush = {
  schedulePush,
  pushKey,
  upsertWorkoutsRows,
  flushPendingPushes,
  pushAll,
  persistQueue,
  restoreQueue,
  clearPersistedQueue,
  initOfflineQueue
};
