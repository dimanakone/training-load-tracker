// === views-cabinet.js: Авторизация, Личный кабинет и панель тренера ===

const STORAGE_KEY_USER = 'trimp_user_v1';
const STORAGE_KEY_SYNC = 'trimp_sync_v1';
let syncIntegrations = { icu: false };
let currentUser = { name: 'Гость', email: '', role: 'athlete', loggedIn: false };
let coachesWithAccess = [];
let coachAthletes = [
  { id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true }
];
let selectedCoachAthleteId = 'self';
let chartCoachAthlete = null;
let authMode = 'login';

function loadUserAuth() {
  const u = DataStore.get(STORAGE_KEY_USER, null);
  if (u) currentUser = { ...currentUser, ...u };
  const sy = DataStore.get(STORAGE_KEY_SYNC, null);
  if (sy) syncIntegrations = { ...syncIntegrations, ...sy };
}

function saveUserAuth() {
  DataStore.set(STORAGE_KEY_USER, currentUser);
  DataStore.set(STORAGE_KEY_SYNC, syncIntegrations);
}

function updateHeaderAuthUI() {
  const lbl = document.getElementById('header-auth-label');
  const icon = document.getElementById('header-auth-icon');
  const hoverName = document.getElementById('hover-menu-name');
  const hoverRole = document.getElementById('hover-menu-role');
  const hoverMenu = document.getElementById('account-hover-menu');

  if (currentUser.loggedIn) {
    if (lbl) lbl.textContent = 'Личный кабинет';
    if (icon) icon.setAttribute('data-lucide', 'user');
    if (hoverName) hoverName.textContent = currentUser.name;
    if (hoverRole) hoverRole.textContent = currentUser.role === 'coach' ? 'Режим тренера активен' : (currentUser.email || 'Личный дневник');
  } else {
    if (lbl) lbl.textContent = 'Вход';
    if (icon) icon.setAttribute('data-lucide', 'log-in');
    if (hoverMenu) hoverMenu.classList.add('hidden');
  }

  const isCoach = currentUser.loggedIn && currentUser.role === 'coach';
  const deskCoach = document.getElementById('nav-tab-coach');
  const mobCoach = document.getElementById('bottom-tab-coach');
  const mobNav = document.getElementById('mobile-bottom-nav');
  if (deskCoach) deskCoach.style.display = isCoach ? '' : 'none';
  if (mobCoach) mobCoach.style.display = isCoach ? '' : 'none';
  if (mobNav) {
    mobNav.classList.toggle('grid-cols-5', isCoach);
    mobNav.classList.toggle('grid-cols-4', !isCoach);
  }
  if (!isCoach && activeTab === 'coach') switchTab('home');
  if (!currentUser.loggedIn && activeTab === 'profile') switchTab('home');
  refreshIcons();
}

function renderCabinetPanel() {
  document.getElementById('cab-name').textContent = currentUser.name || 'Пользователь';
  document.getElementById('cab-email').textContent = currentUser.email || '';
  const cloudStEl = document.getElementById('cab-cloud-status');
  if (cloudStEl) {
    const cloudOk = Boolean(window.CloudSync && window.CloudSync.isLoggedIn());
    cloudStEl.textContent = cloudOk ? '● База данных подключена' : '○ Локальный режим (войдите для синхронизации)';
    cloudStEl.className = `text-[10px] font-semibold mt-0.5 ${cloudOk ? 'text-emerald-600' : 'text-amber-600'}`;
  }
  document.getElementById('cab-avatar').textContent = (currentUser.name || 'U')[0].toUpperCase();
  const ltCab = getLevelThresholds();
  document.getElementById('cab-role-label').textContent = currentUser.role === 'coach' ? `${ltCab.label} · Тренер` : ltCab.label;

  const parts = (currentUser.name || '').trim().split(/\s+/);
  document.getElementById('cab-input-first-name').value = currentUser.firstName || parts[0] || '';
  document.getElementById('cab-input-last-name').value = currentUser.lastName ?? parts.slice(1).join(' ');
  document.getElementById('cab-hr-rest').value = profile.hrRest;
  document.getElementById('cab-hr-max').value = profile.hrMax;
  document.getElementById('cab-sex').value = profile.sex;
  document.getElementById('cab-level').value = profile.level || 'amateur';
  const cabDobEl = document.getElementById('cab-birthdate');
  const cabAgeLbl = document.getElementById('cab-age-calc');
  if (cabDobEl) cabDobEl.value = profile.birthDate || '';
  const curAge = getProfileAge(profile);
  if (cabAgeLbl) cabAgeLbl.textContent = curAge !== null ? formatAgeLabel(curAge) : '';
  document.getElementById('cab-lthr').value = profile.lthr ? profile.lthr : '';
  const gEn = profile.weeklyGoalsEnabled === true;
  const gTog = document.getElementById('toggle-weekly-goals');
  const gLbl = document.getElementById('cab-goals-switch-lbl');
  const gWrap = document.getElementById('cab-goals-inputs-wrap');
  if (gTog) gTog.checked = gEn;
  if (gLbl) {
    gLbl.textContent = gEn ? 'Вкл' : 'Выкл';
    gLbl.className = `text-[11px] font-semibold ${gEn ? 'text-emerald-700' : 'text-slate-400'}`;
  }
  const noHrvLbl = document.getElementById('cab-nohrv-switch-lbl');
  if (noHrvLbl) {
    noHrvLbl.textContent = profile.hrvPaused ? 'Вкл' : 'Выкл';
    noHrvLbl.className = `text-[11px] font-semibold ${profile.hrvPaused ? 'text-emerald-700' : 'text-slate-400'}`;
  }
  const coachOn = currentUser.role === 'coach';
  const coachTog = document.getElementById('toggle-coach-mode');
  const coachLbl = document.getElementById('cab-coach-switch-lbl');
  if (coachTog) coachTog.checked = coachOn;
  if (coachLbl) {
    coachLbl.textContent = coachOn ? 'Вкл' : 'Выкл';
    coachLbl.className = `text-[11px] font-semibold ${coachOn ? 'text-emerald-700' : 'text-slate-400'}`;
  }
  if (gWrap) gWrap.classList.toggle('hidden', !gEn);
  const ghEl = document.getElementById('cab-goal-hours');
  const gdEl = document.getElementById('cab-goal-dist');
  if (ghEl) ghEl.value = (profile.weeklyGoalHours ?? 5);
  if (gdEl) gdEl.value = (profile.weeklyGoalDist ?? 35);
  const zt = getZoneThresholds();
  for (let i = 0; i < 5; i++) {
    const el = document.getElementById(`cab-z${i + 1}`);
    if (el) el.value = zt[i];
  }

  const list = document.getElementById('cab-coaches-list');
  list.innerHTML = '';
  if (coachesWithAccess.length === 0) {
    list.innerHTML = '<div class="text-xs text-slate-400">Доступ никому не выдан</div>';
  } else {
    coachesWithAccess.forEach((c, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs';
      row.innerHTML = `<div><span class="font-semibold text-slate-800">${escapeHtml(c.name || c.email)}</span><div class="text-[11px] text-slate-500">${escapeHtml(c.email)}</div></div>
        <button type="button" data-revoke-coach="${idx}" class="text-rose-600 hover:underline font-medium">Отозвать</button>`;
      list.appendChild(row);
    });
    list.querySelectorAll('[data-revoke-coach]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.getAttribute('data-revoke-coach'), 10);
        const target = coachesWithAccess[idx];
        if (target && window.CloudSync && window.CloudSync.isLoggedIn()) {
          const { error } = await window.CloudSync.revokeCoachAccess(target.email);
          if (error) {
            showToast(`Не удалось отозвать доступ: ${error.message || error}`, 'error');
            return;
          }
        } else {
          coachesWithAccess.splice(idx, 1);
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
  const prof = pObj || profile;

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

  const sortedHrv = safeH.filter(h => h.rmssd !== null && h.rmssd !== undefined).sort((a, b) => a.date.localeCompare(b.date));
  const latestHrv = sortedHrv[sortedHrv.length - 1];
  const prev7 = sortedHrv.slice(-8, -1);
  const basePool = prev7.length >= 2 ? prev7 : sortedHrv;
  const base = basePool.length ? basePool.reduce((a, b) => a + b.rmssd, 0) / basePool.length : 0;
  const delta = base > 0 && latestHrv ? ((latestHrv.rmssd - base) / base) * 100 : 0;
  const latestHp = safeHp.length ? [...safeHp].sort((a, b) => a.date.localeCompare(b.date)).pop() : null;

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
    rmssd: latestHrv ? latestHrv.rmssd : 0,
    hrvDelta: delta,
    hooper: latestHp ? latestHp.total : null,
    history: [w3, w2, w1, w0],
    hrTrimpHist: [t3, t2, t1, t0]
  };
}

function getSelfAthleteSnapshot() {
  return buildAthleteSnapshot('self', `${currentUser.name} (Вы)`, 'Личный профиль', workouts, hrvLogs, hooperLogs, profile);
}

function renderCoachPanel() {
  const tbody = document.getElementById('coach-athletes-tbody');
  tbody.innerHTML = '';
  const resolved = coachAthletes.map(a => a.isSelf ? getSelfAthleteSnapshot() : a);

  for (const ath of resolved) {
    const hpVal = ath.hooper !== null && ath.hooper !== undefined ? ath.hooper : 10;
    const isHighFatigue = ath.hrvDelta <= -10 || hpVal >= 18 || ath.acwr > 1.45;
    const isMod = !isHighFatigue && (ath.acwr > 1.3 || hpVal >= 14);
    const statusLabel = isHighFatigue ? 'Высокое утомление' : (isMod ? 'Внимание' : 'Готов');
    const statusCls = isHighFatigue ? 'bg-rose-100 text-rose-800' : (isMod ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800');
    const athScore = calcReadinessScore(ath.hrvDelta, ath.acwr, hpVal, 0, 0, isHighFatigue, isMod);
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
  const actHp = active.hooper !== null && active.hooper !== undefined ? active.hooper : 10;
  const isRisk = active.hrvDelta <= -10 || actHp >= 18 || active.acwr > 1.45;
  const badge = document.getElementById('coach-detail-badge');
  badge.textContent = isRisk ? 'Снизить нагрузку' : 'Оптимальный баланс';
  badge.className = isRisk ? 'px-2.5 py-1 text-xs font-bold rounded-full bg-rose-100 text-rose-800' : 'px-2.5 py-1 text-xs font-bold rounded-full bg-emerald-100 text-emerald-800';

  document.getElementById('coach-detail-notes').innerHTML = `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><strong>Недельная нагрузка:</strong> ${active.weeklyLoad}</div>
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><strong>Отклонение HRV:</strong> ${active.hrvDelta >= 0 ? '+' : ''}${active.hrvDelta.toFixed(1)}% от 7-дн. базы</div>
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><strong>Рекомендация тренеру:</strong> ${isRisk ? 'Высокий риск перегруза — запланируйте восстановительный день (RPE 2–3).' : 'Спортсмен хорошо переносит объём — можно сохранять плановую интенсивность.'}</div>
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

