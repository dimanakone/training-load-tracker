// === cloud-pull.js: Получение данных из облака (pull) ===

async function syncWorkoutsDiff(list) {
  const core = window.CloudSyncCore;
  const { activeUser, useWorkoutsTable } = core;
  if (!activeUser || !useWorkoutsTable) return { added: 0, skipped: 0 };
  const uid = activeUser.id;
  const sb = window.CloudSyncAuth && typeof window.CloudSyncAuth.getClient === 'function'
    ? window.CloudSyncAuth.getClient()
    : window.supabase.createClient(core.SUPABASE_URL, core.SUPABASE_ANON_KEY);
  const prev = core.lastSyncedWorkoutsUserId === uid ? (core.lastSyncedWorkoutsMap.get(uid) || []) : [];
  const prevById = new Map(prev.map(w => [String(w.id), w]));
  const prevIds = new Set(prevById.keys());
  const newItems = list.filter(w => {
    const p = prevById.get(String(w.id));
    return !p || (Number(w.updatedAt) || 0) > (Number(p.updatedAt) || 0);
  });
  if (!newItems.length) return { added: 0, skipped: list.length };
  const payload = newItems.map(w => ({
    id: w.id,
    user_id: uid,
    date: w.date,
    data: w
  }));
  const push = window.CloudSyncPush && typeof window.CloudSyncPush.upsertWorkoutsRows === 'function'
    ? window.CloudSyncPush.upsertWorkoutsRows
    : null;
  const res = push
    ? await push(sb, payload)
    : await sb.from('workouts').upsert(payload, { onConflict: 'id,user_id' });
  if (res.error) return { added: 0, skipped: list.length, error: res.error };
  core.lastSyncedWorkoutsMap.set(uid, list);
  core.lastSyncedWorkoutsUserId = uid;
  return { added: newItems.length, skipped: prevIds.size };
}

function getUnsyncedOwnerInfo() {
  const { activeUser } = window.CloudSyncCore;
  if (!activeUser) return { hasUnsynced: false, ownerId: null, keys: [] };
  const keys = Array.from(window.CloudSyncCore.getDirtyKeys(activeUser.id));
  return { hasUnsynced: keys.length > 0, ownerId: activeUser.id, keys };
}

async function pullAll() {
  const core = window.CloudSyncCore;
  const { activeUser } = core;
  if (!activeUser) return { ok: false, error: 'Не авторизован' };
  if (core.pullPromise) return core.pullPromise;

  const sb = window.CloudSyncAuth && typeof window.CloudSyncAuth.getClient === 'function'
    ? window.CloudSyncAuth.getClient()
    : window.supabase.createClient(core.SUPABASE_URL, core.SUPABASE_ANON_KEY);
  const uid = activeUser.id;

  core.pullPromise = (async () => {
    try {
      const { data: remoteData, error: dataErr } = await sb
        .from('user_data')
        .select('*')
        .eq('user_id', uid)
        .order('updated_at', { ascending: false });

      if (dataErr) throw dataErr;

      const remoteByKey = {};
      (remoteData || []).forEach(r => { remoteByKey[r.data_key] = r.data_value; });

      const localWorkoutsSnapshot = await window.DataStore.get('trimp_workouts_v2', []);

      const localKeys = Object.keys(remoteByKey);
      const results = {};

      for (const key of localKeys) {
        const remoteVal = remoteByKey[key];
        if (!window.isCloudMergeable(key)) {
          results[key] = remoteVal;
          continue;
        }
        const localVal = await window.DataStore.get(key, null);
        results[key] = window.mergeCloudValue(key, localVal, remoteVal);
      }

      // Сохраняем объединённые значения локально и планируем отправку обратно в облако
      for (const [key, val] of Object.entries(results)) {
        await window.DataStore.setLocalOnly(key, val);
        if (window.isCloudMergeable(key)) {
          window.CloudSyncPush.schedulePush(key, val);
        }
      }

      // Работа с тренировками
      const { data: remoteWorkouts, error: wrErr } = await sb
        .from('workouts')
        .select('*')
        .eq('user_id', uid);

      if (!wrErr && remoteWorkouts) {
        // Merge, а не замена: локальные тренировки, которых ещё нет в облаке
        // (например, записанные на телефоне в офлайне), не должны теряться.
        // При конфликте по id побеждает версия с более свежим updatedAt:
        // локальная правка (RPE в редакторе/журнале), ещё не отправленная
        // в облако, не затирается устаревшей облачной копией.
        const byId = new Map();
        for (const r of remoteWorkouts) {
          const w = r.data || r;
          if (w && w.id) byId.set(String(w.id), w);
        }
        // Миграция legacy: пока тренировки ошибочно писались одним массивом
        // в user_data (ключ trimp_workouts_v2), а таблица workouts пуста.
        // Поднимаем данные оттуда; syncWorkoutsDiff ниже перепишет в таблицу.
        if (byId.size === 0 && Array.isArray(results['trimp_workouts_v2']) && results['trimp_workouts_v2'].length) {
          for (const w of results['trimp_workouts_v2']) {
            if (w && w.id) byId.set(String(w.id), w);
          }
        }
        const localList = Array.isArray(localWorkoutsSnapshot) ? localWorkoutsSnapshot : [];
        for (const w of localList) {
          if (!w || !w.id) continue;
          const cur = byId.get(String(w.id));
          if (!cur || (Number(w.updatedAt) || 0) > (Number(cur.updatedAt) || 0)) byId.set(String(w.id), w);
        }
        const merged = Array.from(byId.values());
        AppState.workouts = merged;
        window.sortWorkoutsChrono(AppState.workouts);
        await syncWorkoutsDiff(merged);
        await window.DataStore.setLocalOnly('trimp_workouts_v2', AppState.workouts);
      }

      await window.loadState();
      window.renderAll();

      // Метка последней успешной загрузки из облака — для бейджа синхронизации
      await window.DataStore.setLocalOnly('trimp_cloud_last_pull_v1', String(Date.now()));

      // Отправляем обратно объединённые значения
      await window.CloudSyncPush.flushPendingPushes();

      return { ok: true, keys: Object.keys(results) };
    } finally {
      window.CloudSyncCore.pullPromise = null;
    }
  })();

  return core.pullPromise;
}

window.CloudSyncPull = {
  syncWorkoutsDiff,
  getUnsyncedOwnerInfo,
  pullAll
};
