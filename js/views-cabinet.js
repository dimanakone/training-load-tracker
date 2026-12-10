// === views-cabinet.js: Авторизация, Личный кабинет и панель тренера ===

const STORAGE_KEY_USER = 'trimp_user_v1';
const STORAGE_KEY_SYNC = 'trimp_sync_v1';
if (!Array.isArray(AppState.coachAthletes) || AppState.coachAthletes.length === 0) AppState.coachAthletes = [{ id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true }];
let selectedCoachAthleteId = 'self';
let chartCoachAthlete = null;
// eslint-disable-next-line prefer-const
let authMode = 'login';

async function loadUserAuth() {
  if (!AppState.currentUser || typeof AppState.currentUser !== 'object') AppState.currentUser = { name: 'Гость', email: '', role: 'athlete', loggedIn: false };
  if (!AppState.syncIntegrations || typeof AppState.syncIntegrations !== 'object') AppState.syncIntegrations = { icu: false };
  const u = await DataStore.get(STORAGE_KEY_USER, null);
  if (u) AppState.currentUser = { ...AppState.currentUser, ...u };
  const sy = await DataStore.get(STORAGE_KEY_SYNC, null);
  if (sy) AppState.syncIntegrations = { ...AppState.syncIntegrations, ...sy };
}

async function saveUserAuth() {
  await Promise.all([
    DataStore.set(STORAGE_KEY_USER, AppState.currentUser),
    DataStore.set(STORAGE_KEY_SYNC, AppState.syncIntegrations)
  ]);
}

function updateHeaderAuthUI() {
  const lbl = document.getElementById('header-auth-label');
  const icon = document.getElementById('header-auth-icon');
  const hoverName = document.getElementById('hover-menu-name');
  const hoverRole = document.getElementById('hover-menu-role');
  const hoverMenu = document.getElementById('account-hover-menu');

  if (AppState.currentUser.loggedIn) {
    if (lbl) lbl.textContent = 'Личный кабинет';
    if (icon) icon.setAttribute('data-lucide', 'user');
    if (hoverName) hoverName.textContent = AppState.currentUser.name;
    if (hoverRole) hoverRole.textContent = AppState.currentUser.role === 'coach' ? 'Режим тренера активен' : (AppState.currentUser.email || 'Личный дневник');
  } else {
    if (lbl) lbl.textContent = 'Вход';
    if (icon) icon.setAttribute('data-lucide', 'log-in');
    if (hoverMenu) hoverMenu.classList.add('hidden');
  }

  const isCoach = AppState.currentUser.loggedIn && AppState.currentUser.role === 'coach';
  const deskCoach = document.getElementById('nav-tab-coach');
  const mobCoach = document.getElementById('bottom-tab-coach');
  const mobNav = document.getElementById('mobile-bottom-nav');
  if (deskCoach) deskCoach.style.display = isCoach ? '' : 'none';
  if (mobCoach) mobCoach.style.display = isCoach ? '' : 'none';
  if (mobNav) {
    mobNav.classList.toggle('grid-cols-5', isCoach);
    mobNav.classList.toggle('grid-cols-4', !isCoach);
  }
  if (!isCoach && AppState.activeTab === 'coach') switchTab('home');
  if (!AppState.currentUser.loggedIn && AppState.activeTab === 'profile') switchTab('home');
  refreshIcons();
}

function renderCabinetPanel() {
  document.getElementById('cab-name').textContent = AppState.currentUser.name || 'Пользователь';
  document.getElementById('cab-email').textContent = AppState.currentUser.email || '';
  const cloudStEl = document.getElementById('cab-cloud-status');
  if (cloudStEl) {
    const cloudOk = Boolean(window.CloudSync && window.CloudSync.isLoggedIn());
    cloudStEl.textContent = cloudOk ? '● База данных подключена' : '○ Локальный режим (войдите для синхронизации)';
    cloudStEl.className = `text-[10px] font-semibold mt-0.5 ${cloudOk ? 'text-emerald-600' : 'text-amber-600'}`;
  }
  document.getElementById('cab-avatar').textContent = (AppState.currentUser.name || 'U')[0].toUpperCase();
  const ltCab = getLevelThresholds();
  document.getElementById('cab-role-label').textContent = AppState.currentUser.role === 'coach' ? `${ltCab.label} · Тренер` : ltCab.label;

  const parts = (AppState.currentUser.name || '').trim().split(/\s+/);
  document.getElementById('cab-input-first-name').value = AppState.currentUser.firstName || parts[0] || '';
  document.getElementById('cab-input-last-name').value = AppState.currentUser.lastName ?? parts.slice(1).join(' ');
  document.getElementById('cab-hr-rest').value = AppState.profile.hrRest;
  document.getElementById('cab-hr-max').value = AppState.profile.hrMax;
  document.getElementById('cab-sex').value = AppState.profile.sex;
  document.getElementById('cab-level').value = AppState.profile.level || 'amateur';
  const cabDobEl = document.getElementById('cab-birthdate');
  const cabAgeLbl = document.getElementById('cab-age-calc');
  if (cabDobEl) cabDobEl.value = AppState.profile.birthDate || '';
  const curAge = getProfileAge(AppState.profile);
  if (cabAgeLbl) cabAgeLbl.textContent = curAge !== null ? formatAgeLabel(curAge) : '';
  document.getElementById('cab-lthr').value = AppState.profile.lthr ? AppState.profile.lthr : '';
  const goalMap = { 'cab-goal-time': 'weeklyGoalTimeMin', 'cab-goal-dist': 'weeklyGoalDistKm', 'cab-goal-srpe': 'weeklyGoalSrpe', 'cab-goal-trimp': 'weeklyGoalTrimp' };
  Object.entries(goalMap).forEach(([elId, key]) => {
    const el = document.getElementById(elId);
    if (!el) return;
    const v = Number(AppState.profile[key]);
    el.value = Number.isFinite(v) && v > 0 ? v : '';
  });
  const noHrvLbl = document.getElementById('cab-nohrv-switch-lbl');
  if (noHrvLbl) {
    noHrvLbl.textContent = AppState.profile.hrvPaused ? 'Вкл' : 'Выкл';
    noHrvLbl.className = `text-[11px] font-semibold ${AppState.profile.hrvPaused ? 'text-emerald-700' : 'text-slate-400'}`;
  }
  const coachOn = AppState.currentUser.role === 'coach';
  const coachTog = document.getElementById('toggle-coach-mode');
  const coachLbl = document.getElementById('cab-coach-switch-lbl');
  if (coachTog) coachTog.checked = coachOn;
  if (coachLbl) {
    coachLbl.textContent = coachOn ? 'Вкл' : 'Выкл';
    coachLbl.className = `text-[11px] font-semibold ${coachOn ? 'text-emerald-700' : 'text-slate-400'}`;
  }
  const remOn = !!AppState.profile.remindersEnabled;
  const remTog = document.getElementById('toggle-reminders');
  const remLbl = document.getElementById('cab-reminders-switch-lbl');
  if (remTog) remTog.checked = remOn;
  if (remLbl) {
    remLbl.textContent = remOn ? 'Вкл' : 'Выкл';
    remLbl.className = `text-[11px] font-semibold ${remOn ? 'text-emerald-700' : 'text-slate-400'}`;
  }
  const zt = getZoneThresholds();
  for (let i = 0; i < 5; i++) {
    const el = document.getElementById(`cab-z${i + 1}`);
    if (el) el.value = zt[i];
  }

  const list = document.getElementById('cab-coaches-list');
  list.innerHTML = '';
  if (AppState.coachesWithAccess.length === 0) {
    list.innerHTML = '<div class="text-xs text-slate-400">Доступ никому не выдан</div>';
  } else {
    AppState.coachesWithAccess.forEach((c, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs';
      row.innerHTML = `<div><span class="font-semibold text-slate-800">${escapeHtml(c.name || c.email)}</span><div class="text-[11px] text-slate-500">${escapeHtml(c.email)}</div></div>
        <button type="button" data-revoke-coach="${idx}" class="text-rose-600 hover:underline font-medium">Отозвать</button>`;
      list.appendChild(row);
    });
    list.querySelectorAll('[data-revoke-coach]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.getAttribute('data-revoke-coach'), 10);
        const target = AppState.coachesWithAccess[idx];
        if (target && window.CloudSync && window.CloudSync.isLoggedIn()) {
          const { error } = await window.CloudSync.revokeCoachAccess(target.email);
          if (error) {
            showToast(`Не удалось отозвать доступ: ${error.message || error}`, 'error');
            return;
          }
        } else {
          AppState.coachesWithAccess.splice(idx, 1);
        }
        renderCabinetPanel();
        showToast('Доступ тренера отозван');
      });
    });
  }
}

function buildAthleteSnapshot(id, name, sportLabel, wList, hList, hpList, pObj) {
  const safeW = Array.isArray(wList) ? wList : [];
  const safeH = Array.isArray(hList) ? hList : [];
  const safeHp = Array.isArray(hpList) ? hpList : [];
  const prof = pObj || AppState.profile;

  const weekSum = (startDaysAgo, endDaysAgo, metricFn) => {
    const startDt = isoDaysAgo(startDaysAgo);
    const endDt = isoDaysAgo(endDaysAgo);
    return Math.round(safeW.filter(w => w.date >= startDt && w.date <= endDt).reduce((s, w) => s + (metricFn(w) || 0), 0));
  };
  const srpeFn = (w) => calcSessionRpe(w);
  const trimpFn = (w) => {
    if (!w.hrAvg || !w.durationMin) return 0;
    const hrRest = Number(prof.hrRest) || 58;
    const hrMax = Number(prof.hrMax) || 188;
    const denom = hrMax - hrRest;
    if (denom <= 0) return 0;
    const hrr = Math.max(0, Math.min(1, (Number(w.hrAvg) - hrRest) / denom));
    const b = prof.sex === 'female' ? 1.67 : 1.92;
    return Math.round(Number(w.durationMin) * hrr * 0.64 * Math.exp(b * hrr));
  };

  const w0 = weekSum(6, 0, srpeFn);
  const w1 = weekSum(13, 7, srpeFn);
  const w2 = weekSum(20, 14, srpeFn);
  const w3 = weekSum(27, 21, srpeFn);
  const avg28 = (w0 + w1 + w2 + w3) / 4;
  const acwr = avg28 > 0 ? w0 / avg28 : (w0 > 0 ? 1.0 : 0);

  const t0 = weekSum(6, 0, trimpFn);
  const t1 = weekSum(13, 7, trimpFn);
  const t2 = weekSum(20, 14, trimpFn);
  const t3 = weekSum(27, 21, trimpFn);

  // EWMA CTL/ATL/TSB over last 60 days for athlete
  const todayStr = isoDaysAgo(0);
  const dailyMap60 = {};
  const dates60 = [];
  for (let i = 59; i >= 0; i--) {
    const ds = isoDaysAgo(i);
    dates60.push(ds);
    dailyMap60[ds] = 0;
  }
  safeW.forEach(w => {
    const s = srpeFn(w);
    if (s !== null && Object.prototype.hasOwnProperty.call(dailyMap60, w.date)) {
      dailyMap60[w.date] += s;
    }
  });
  let ctl = 0, atl = 0;
  const aCtl = 2 / 43, aAtl = 2 / 8;
  for (const ds of dates60) {
    ctl = dailyMap60[ds] * aCtl + ctl * (1 - aCtl);
    atl = dailyMap60[ds] * aAtl + atl * (1 - aAtl);
  }
  const tsb = Math.round(ctl - atl);
  const pastW = safeW.filter(w => w.date && w.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));
  const lastWDate = pastW.length ? pastW[pastW.length - 1].date : null;
  const daysSinceLastWorkout = lastWDate ? daysBetweenDates(lastWDate, todayStr) : null;

  const sortedHrv = safeH.filter(h => h.rmssd !== null && h.rmssd !== undefined).sort((a, b) => a.date.localeCompare(b.date));
  const latestHrv = sortedHrv[sortedHrv.length - 1];
  const prev7 = sortedHrv.slice(-8, -1);
  const basePool = prev7.length >= 2 ? prev7 : sortedHrv;
  const base = basePool.length ? basePool.reduce((a, b) => a + b.rmssd, 0) / basePool.length : 0;
  const delta = base > 0 && latestHrv ? ((latestHrv.rmssd - base) / base) * 100 : 0;
  const hrvAge = latestHrv ? daysBetweenDates(latestHrv.date, todayStr) : 999;
  const hrvMode = !latestHrv ? 'none' : (hrvAge === 0 ? 'full' : (hrvAge <= 2 ? 'recent' : 'none'));

  const sortedHp = [...safeHp].sort((a, b) => a.date.localeCompare(b.date));
  const latestHp = sortedHp.length ? sortedHp[sortedHp.length - 1] : null;
  const hpAge = latestHp ? daysBetweenDates(latestHp.date, todayStr) : 999;
  const hooperMode = !latestHp ? 'none' : (hpAge === 0 ? 'full' : (hpAge <= 2 ? 'recent' : 'none'));
  const activeHp = hooperMode !== 'none' ? latestHp : null;
  const hpPrev7 = sortedHp.slice(-8, -1);
  const hpBasePool = hpPrev7.length >= 2 ? hpPrev7 : sortedHp;
  const hpBase = hpBasePool.length ? hpBasePool.reduce((a, b) => a + b.total, 0) / hpBasePool.length : null;
  const hpDelta = (activeHp && hpBase !== null) ? (activeHp.total - hpBase) : 0;

  let topSport = sportLabel || 'Нет тренировок';
  if (!sportLabel && safeW.length) {
    const counts = {};
    safeW.forEach(w => { counts[w.sport] = (counts[w.sport] || 0) + 1; });
    topSport = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }

  return {
    id,
    name,
    sport: topSport,
    weeklyLoad: w0,
    acwr,
    ctl: Math.round(ctl),
    tsb,
    daysSinceLastWorkout,
    rmssd: latestHrv ? latestHrv.rmssd : 0,
    hrvDelta: delta,
    hrvMode,
    hooper: latestHp ? latestHp.total : null,
    activeHooper: activeHp ? activeHp.total : null,
    hooperDelta: hpDelta,
    hooperMode,
    noMorningData: hrvMode === 'none' && hooperMode === 'none',
    history: [w3, w2, w1, w0],
    hrTrimpHist: [t3, t2, t1, t0]
  };
}

function getSelfAthleteSnapshot() {
  return buildAthleteSnapshot('self', `${AppState.currentUser.name} (Вы)`, 'Личный профиль', AppState.workouts, AppState.hrvLogs, AppState.hooperLogs, AppState.profile);
}

function renderCoachPanel() {
  const tbody = document.getElementById('coach-athletes-tbody');
  tbody.innerHTML = '';
  const resolved = AppState.coachAthletes.map(a => a.isSelf ? getSelfAthleteSnapshot() : a);

  const evalCoachStatus = (ath) => {
    const hrvMode = ath.hrvMode || (ath.rmssd > 0 ? 'full' : 'none');
    const hooperMode = ath.hooperMode || (ath.hooper !== null && ath.hooper !== undefined ? 'full' : 'none');
    const activeHp = ath.activeHooper !== undefined ? ath.activeHooper : (hooperMode !== 'none' ? ath.hooper : null);
    const hpDelta = ath.hooperDelta || 0;
    const isHighHrv = hrvMode === 'full' && ath.hrvDelta <= -12;
    const isHighHp = activeHp !== null && (activeHp >= 18 || hpDelta >= 5);
    const isHighFatigue = isHighHrv || isHighHp || ath.acwr > 1.5;
    const isModHrv = hrvMode !== 'none' && ath.hrvDelta < -5;
    const isModHp = activeHp !== null && (activeHp >= 13 || hpDelta >= 3);
    const isMod = !isHighFatigue && (isModHrv || isModHp || ath.acwr > 1.35);
    const noMorning = Boolean(ath.noMorningData);
    const score = calcReadinessScore(
      ath.hrvDelta, ath.acwr, activeHp, hpDelta, ath.tsb || 0, isHighFatigue, isMod, hrvMode, null,
      { ctl: ath.ctl ?? null, daysSinceLastWorkout: ath.daysSinceLastWorkout ?? null, hooperMode, noMorningData: noMorning }
    );
    const isPause = (ath.daysSinceLastWorkout !== null && ath.daysSinceLastWorkout !== undefined && ath.daysSinceLastWorkout >= 8) || ((ath.tsb || 0) > 25);
    if (isHighFatigue || score < 55) {
      return { score, tier: 'high', label: 'Высокое утомление', cls: 'bg-rose-100 text-rose-800', isPause };
    }
    if (isMod || score < 70) {
      return { score, tier: 'mod', label: 'Умеренное утомление', cls: 'bg-amber-100 text-amber-800', isPause };
    }
    if (score >= 85 && !noMorning && !isPause) {
      return { score, tier: 'peak', label: 'Пик готовности', cls: 'bg-emerald-200 text-emerald-900', isPause };
    }
    return { score, tier: 'ready', label: 'Готов к нагрузке', cls: 'bg-emerald-100 text-emerald-800', isPause };
  };

  for (const ath of resolved) {
    const st = evalCoachStatus(ath);
    const statusLabel = st.label;
    const statusCls = st.cls;
    const athScore = st.score;
    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50 cursor-pointer ${ath.id === selectedCoachAthleteId ? 'bg-emerald-50/40' : ''}`;
    tr.innerHTML = `
      <td class="py-3 px-4"><div class="font-semibold text-slate-900">${escapeHtml(ath.name)}</div><div class="text-xs text-slate-500">${escapeHtml(ath.sport)}</div></td>
      <td class="py-3 px-4 font-bold text-slate-800">${ath.weeklyLoad}</td>
      <td class="py-3 px-4 font-semibold">${ath.acwr.toFixed(2)}</td>
      <td class="py-3 px-4">${ath.rmssd.toFixed(1)} мс <span class="text-xs ${ath.hrvDelta < -5 ? 'text-rose-600' : 'text-emerald-600'}">(${ath.hrvDelta >= 0 ? '+' : ''}${ath.hrvDelta.toFixed(1)}%)</span></td>
      <td class="py-3 px-4 font-medium">${ath.hooper !== null && ath.hooper !== undefined ? `${ath.hooper} / 28` : '—'}</td>
      <td class="py-3 px-4"><span class="px-2 py-0.5 text-xs font-bold rounded-full ${statusCls}">${athScore}% · ${statusLabel}</span></td>
      <td class="py-3 px-4 text-right"><button type="button" data-inspect-ath="${ath.id}" class="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg">Анализировать</button></td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('[data-inspect-ath]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedCoachAthleteId = btn.getAttribute('data-inspect-ath');
      renderCoachPanel();
    });
  });

  const active = resolved.find(a => a.id === selectedCoachAthleteId) || resolved[0];
  if (!active) return;
  document.getElementById('coach-detail-title').textContent = `${active.name} — динамика за 4 недели`;
  document.getElementById('coach-detail-sub').textContent = `${active.sport} · ACWR ${active.acwr.toFixed(2)} · HRV ${active.rmssd.toFixed(1)} мс · Хупер ${active.hooper !== null && active.hooper !== undefined ? `${active.hooper}/28` : '—'}`;
  const actSt = evalCoachStatus(active);
  const badge = document.getElementById('coach-detail-badge');
  badge.textContent = `${actSt.score}% · ${actSt.label}`;
  badge.className = `px-2.5 py-1 text-xs font-bold rounded-full ${actSt.cls}`;

  const coachAdvice = actSt.tier === 'high'
    ? 'Высокое утомление — запланируйте день отдыха или лёгкую восстановительную работу (RPE 2–3).'
    : actSt.tier === 'mod'
      ? 'Умеренное утомление — лучше оставить спокойный аэробный объём в Z1–Z2 без интервалов.'
      : actSt.isPause
        ? 'Спортсмен выходит из паузы — запланируйте втягивающий объём в Z1–Z2 без резкого скачка интенсивности.'
        : actSt.tier === 'peak'
          ? 'Пик готовности — отличное окно для старта, контрольной или ключевой развивающей работы.'
          : 'Спортсмен хорошо переносит объём — можно сохранять плановую нагрузку.';

  document.getElementById('coach-detail-notes').innerHTML = `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><strong>Недельная нагрузка:</strong> ${active.weeklyLoad}</div>
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><strong>Отклонение HRV:</strong> ${active.hrvDelta >= 0 ? '+' : ''}${active.hrvDelta.toFixed(1)}% от 7-дн. базы</div>
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><strong>Рекомендация тренеру:</strong> ${coachAdvice}</div>
  `;

  if (chartCoachAthlete) chartCoachAthlete.destroy();
  chartCoachAthlete = new Chart(document.getElementById('chart-coach-athlete'), {
    type: 'bar',
    data: {
      labels: ['Неделя -3', 'Неделя -2', 'Неделя -1', 'Текущая'],
      datasets: [
        { label: 'sRPE', data: active.history, backgroundColor: '#10b981', borderRadius: 6 },
        { label: 'HR TRIMP', data: active.hrTrimpHist, type: 'line', borderColor: '#0284c7', tension: 0.3 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
  });
}

