// === cloud-intervals.js: Интеграция с Intervals.icu ===

let intervalsOauthAvailable = false;

function ensureSyncIntegrations() {
  if (!AppState.syncIntegrations || typeof AppState.syncIntegrations !== 'object') AppState.syncIntegrations = { icu: false };
  return AppState.syncIntegrations;
}

async function getAccessToken() {
  const sb = window.CloudSyncAuth.getClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data && data.session ? data.session.access_token : null;
}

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
    try { await window.DataStore.setLocalOnly('trimp_icu_pending_days_v1', String(safeDays)); } catch (e) {}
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
  ensureSyncIntegrations().icu = true;
  if (typeof window.saveUserAuth === 'function') window.saveUserAuth();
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
    window.saveState();
  }
  const syncRes = await syncIntervalsAuto({ force: true, days: safeDays });
  if (syncRes && syncRes.error) return { error: syncRes.error };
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
  ensureSyncIntegrations().icu = false;
  if (typeof window.saveUserAuth === 'function') window.saveUserAuth();
  try { await window.DataStore.deleteLocalOnly('trimp_icu_last_sync_v1'); } catch (e) {}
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
    ensureSyncIntegrations().icu = Boolean(data && data.connected);
    if (typeof window.saveUserAuth === 'function') window.saveUserAuth();
    if (typeof window.updateSyncBadges === 'function') window.updateSyncBadges();
    if (ensureSyncIntegrations().icu) {
      await syncIntervalsAuto({ force: false, days: 14 });
      if (typeof window.updateSyncBadges === 'function') window.updateSyncBadges();
    }
    return ensureSyncIntegrations().icu;
  } catch (e) {
    return false;
  }
}

async function syncIntervalsAuto({ force = false, days = 30, cooldownMs = 20 * 1000 } = {}) {
  const token = await getAccessToken();
  if (!token) return { connected: false, added: 0 };
  try {
    const lastTs = parseInt((await window.DataStore.get('trimp_icu_last_sync_v1', '0')) || '0', 10);
    if (!force && lastTs && Date.now() - lastTs < cooldownMs) {
      return { connected: !!ensureSyncIntegrations().icu, added: 0, skippedCooldown: true };
    }
    const icuWorkouts = AppState.workouts.filter(w => w.source === 'Intervals.icu' && w.date);
    const zParam = typeof window.getZoneThresholds === 'function'
      ? `&zones=${encodeURIComponent(window.getZoneThresholds().join(','))}`
      : '';
    const clearedAtIso = (!force && AppState.profile && AppState.profile.workoutsClearedAt) ? AppState.profile.workoutsClearedAt : null;
    const clearedMs = clearedAtIso ? Date.parse(clearedAtIso) : NaN;
    const clearedDateStr = (!isNaN(clearedMs) && typeof window.toLocalDateStr === 'function')
      ? window.toLocalDateStr(new Date(clearedMs))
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
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      let detail = '';
      try { detail = (JSON.parse(errText) || {}).error || ''; } catch (e) {}
      console.error('Intervals.icu API error', resp.status, errText);
      return {
        connected: false,
        added: 0,
        error: detail
          ? `Ошибка API Intervals.icu (${resp.status}): ${detail}`
          : `Ошибка API Intervals.icu (${resp.status})`
      };
    }
    const data = await resp.json();
    ensureSyncIntegrations().icu = !!data.connected;
    if (typeof window.saveUserAuth === 'function') window.saveUserAuth();
    if (!data.connected) return { connected: false, added: 0 };
    await window.DataStore.setLocalOnly('trimp_icu_last_sync_v1', String(Date.now()));
    if (typeof window.updateSyncBadges === 'function') window.updateSyncBadges();

    let incomingWorkouts = Array.isArray(data.workouts) ? data.workouts : [];
    const deletedSet = typeof window.tombstoneSet === 'function'
      ? window.tombstoneSet(AppState.profile && AppState.profile.deletedIcuIds)
      : new Set(Array.isArray(AppState.profile && AppState.profile.deletedIcuIds) ? AppState.profile.deletedIcuIds.map(String) : []);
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
      const deletedHrvSet = typeof window.tombstoneSet === 'function'
        ? window.tombstoneSet(AppState.profile && AppState.profile.deletedIcuHrvDates)
        : new Set(Array.isArray(AppState.profile && AppState.profile.deletedIcuHrvDates) ? AppState.profile.deletedIcuHrvDates.map(String) : []);
      const deletedWeightSet = typeof window.tombstoneSet === 'function'
        ? window.tombstoneSet(AppState.profile && AppState.profile.deletedIcuWeightDates)
        : new Set(Array.isArray(AppState.profile && AppState.profile.deletedIcuWeightDates) ? AppState.profile.deletedIcuWeightDates.map(String) : []);
      let changedWell = false;
      data.wellness.forEach(w => {
        const skipHrv = deletedHrvSet.has(String(w.date));
        const skipWeight = deletedWeightSet.has(String(w.date));
        if (!skipHrv && w.hrRest && !AppState.morningRhrMap[w.date]) {
          AppState.morningRhrMap[w.date] = w.hrRest;
          changedWell = true;
        }
        if (!skipHrv && w.rmssd && !AppState.hrvLogs.some(h => h.date === w.date)) {
          AppState.hrvLogs.push({ id: `icu_hrv_${w.date}`, date: w.date, rmssd: w.rmssd, hrRest: w.hrRest || null, source: 'Intervals.icu' });
          changedWell = true;
        }
        if (!skipWeight && w.weight && !AppState.weightLogs.some(x => x.date === w.date)) {
          AppState.weightLogs.push({ id: `icu_w_${w.date}`, date: w.date, weight: w.weight, bodyFat: w.bodyFat || null });
          changedWell = true;
        }
      });
      if (changedWell) {
        AppState.hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
        AppState.weightLogs.sort((a, b) => a.date.localeCompare(b.date));
        window.saveState();
        window.renderAll();
      }
    }
    if (addedW > 0 && typeof window.showToast === 'function' && document.visibilityState !== 'hidden') {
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
      window.showToast(msg, 'success');
    }
    return { connected: true, added: addedW };
  } catch (e) {
    console.error('Intervals.icu sync error:', e);
    return {
      connected: !!ensureSyncIntegrations().icu,
      added: 0,
      error: 'Ошибка синхронизации с Intervals.icu: ' + ((e && e.message) || 'неизвестная ошибка')
    };
  }
}

window.CloudSyncIntervals = {
  connectIntervals,
  submitIntervalsConnect,
  disconnectIntervals,
  checkIntervalsStatusAndSync,
  syncIntervalsAuto
};
