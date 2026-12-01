// === views.js: Рендер вкладок: Главная, Журнал тренировок, Нагрузка, Графики, Кабинет, Тренер, PDF ===

const VALID_TABS = ['home', 'workouts', 'recovery', 'load', 'coach', 'profile'];
const _initialHashTab = (window.location.hash || '').replace(/^#/, '');
let activeTab = 'home';

function switchTab(tabName) {
  if (!VALID_TABS.includes(tabName)) tabName = 'home';
  activeTab = tabName;
  try {
    const targetHash = tabName === 'home' ? '' : `#${tabName}`;
    const targetUrl = window.location.pathname + window.location.search + targetHash;
    if (window.location.pathname + window.location.search + window.location.hash !== targetUrl) {
      history.replaceState(null, '', targetUrl);
    }
  } catch (e) {}
  window.scrollTo({ top: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  document.querySelectorAll('[data-tab-panel]').forEach(p => {
    p.classList.toggle('hidden', p.getAttribute('data-tab-panel') !== tabName);
  });
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-tab-btn') === tabName;
    btn.className = isAct
      ? 'nav-tab-btn px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-900 shadow-sm transition inline-flex items-center gap-1.5'
      : 'nav-tab-btn px-3.5 py-1.5 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition inline-flex items-center gap-1.5';
  });
  document.querySelectorAll('.bottom-tab-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-bottom-tab') === tabName;
    btn.className = isAct
      ? 'bottom-tab-btn relative flex flex-col items-center justify-center py-1 rounded-lg text-emerald-700 font-semibold text-[10px]'
      : 'bottom-tab-btn relative flex flex-col items-center justify-center py-1 rounded-lg text-slate-500 font-medium text-[10px]';
  });
  // Resize Chart.js canvases when their tab becomes visible
  if (tabName === 'load') {
    renderKpis();
    renderLoadHeatmap();
    renderZonesSummary();
    requestAnimationFrame(() => {
      renderLoadComparisonChart();
      renderLoadResponseChart();
      renderWeightLoadChart();
      if (zonesViewMode === 'chart') renderZonesSummary();
    });
  } else if (tabName === 'recovery') {
    renderHrvPanel();
    renderHooperPanel();
    renderWeightPanel();
  } else if (tabName === 'coach') {
    renderCoachPanel();
  } else if (tabName === 'profile') {
    renderCabinetPanel();
  }
  refreshIcons();
}

const STORAGE_KEY_USER = 'trimp_user_v1';
const STORAGE_KEY_SYNC = 'trimp_sync_v1';
let syncIntegrations = { icu: false };
let currentUser = { name: 'Гость', email: '', role: 'athlete', inviteCode: 'ATH-4829', loggedIn: false };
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
    cloudStEl.textContent = cloudOk ? '● Облако Supabase подключено' : '○ Локальный режим (войдите для синхронизации)';
    cloudStEl.className = `text-[10px] font-semibold mt-0.5 ${cloudOk ? 'text-emerald-600' : 'text-amber-600'}`;
  }
  document.getElementById('cab-avatar').textContent = (currentUser.name || 'U')[0].toUpperCase();
  const ltCab = getLevelThresholds();
  document.getElementById('cab-role-label').textContent = currentUser.role === 'coach' ? `${ltCab.label} · Тренер` : ltCab.label;
  document.getElementById('cab-invite-code').textContent = currentUser.inviteCode || 'ATH-4829';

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
    list.innerHTML = '<div class="text-xs text-slate-400 py-2">Доступ никому не выдан</div>';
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

let pendingConfirmAction = null;
function openConfirmModal(title, message, okLabel, onConfirm) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  document.getElementById('btn-confirm-ok').textContent = okLabel || 'Да, очистить';
  pendingConfirmAction = onConfirm;
  document.getElementById('modal-confirm').classList.remove('hidden');
  refreshIcons();
}

function updateCheckinReminderDot() {
  const today = isoDaysAgo(0);
  const todayPhysRow = hrvLogs.find(h => h.date === today);
  const hrvToday = (todayPhysRow && todayPhysRow.rmssd !== null && todayPhysRow.rmssd !== undefined) ? todayPhysRow : null;
  const hooperToday = hooperLogs.find(h => h.date === today);
  const hrvPaused = !!profile.hrvPaused;
  const rhrTodayVal = morningRhrMap[today] || (todayPhysRow && todayPhysRow.hrRest ? todayPhysRow.hrRest : null);
  const hrvSkippedToday = skippedHrvDates.includes(today);
  const physDoneToday = hrvPaused ? !!rhrTodayVal : (!!hrvToday || hrvSkippedToday);
  const missingCount = (physDoneToday ? 0 : 1) + (hooperToday ? 0 : 1);
  const pauseChk = document.getElementById('toggle-hrv-paused');
  if (pauseChk) pauseChk.checked = hrvPaused;

  // Toggle sensor buttons & section headings dynamically based on hrvPaused
  const secTitle = document.getElementById('hrv-section-title');
  const secTip = document.getElementById('hrv-section-tip');
  if (secTitle) secTitle.textContent = hrvPaused ? 'Утренний пульс покоя (RHR)' : 'Вариабельность сердечного ритма (HRV)';
  if (secTip) secTip.setAttribute('data-tip', hrvPaused
    ? 'Утренний пульс покоя (RHR) сопоставляется с вашей 7-дневной базой, ACWR и Индексом Хупера для оценки утомления. Вернуть замеры HRV можно в Личном кабинете.'
    : 'Утренний HRV сопоставляется с ACWR и Индексом Хупера для точной оценки утомления. Если у вас нет датчика, режим «Без HRV» можно включить в Личном кабинете.');
  const hTitle = document.getElementById('hrv-history-title');
  if (hTitle) hTitle.textContent = hrvPaused ? 'История утреннего ЧСС покоя' : 'История замеров HRV';
  const lrTip = document.getElementById('load-resp-tip');
  if (lrTip) lrTip.setAttribute('data-tip', hrvPaused
    ? 'Столбцы показывают дневную нагрузку (sRPE), а линия — как организм отреагировал на следующее утро по утреннему пульсу покоя или самочувствию (индекс Хупера), с учётом тегов дня.'
    : 'Столбцы показывают дневную нагрузку (sRPE), а линия — как организм отреагировал на следующее утро по вариабельности пульса (HRV) или самочувствию (индекс Хупера), с учётом тегов дня.');

  ['tab-recovery-dot', 'bottom-recovery-dot'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.toggle('hidden', missingCount === 0);
    }
  });

  const badge = document.getElementById('recovery-pending-badge');
  const sub = document.getElementById('recovery-pending-subtitle');
  const iconBox = document.getElementById('recovery-pending-icon');
  const btnLbl = document.getElementById('btn-open-checkin-lbl');
  const list = document.getElementById('recovery-pending-items');
  const addHrvLbl = document.getElementById('btn-add-hrv-lbl');
  const addHpLbl = document.getElementById('btn-add-hooper-lbl');
  if (addHrvLbl) addHrvLbl.textContent = hrvPaused ? (rhrTodayVal ? 'Изменить утренний ЧСС' : 'Внести утренний ЧСС') : (hrvToday ? 'Изменить утренний HRV' : 'Внести утренний HRV');
  if (addHpLbl) addHpLbl.textContent = hooperToday ? 'Изменить Индекс Хупера' : 'Внести Индекс Хупера';
  const btnAddHrv = document.getElementById('btn-add-hrv');
  const btnAddHp = document.getElementById('btn-add-hooper');
  if (btnAddHrv) {
    btnAddHrv.className = physDoneToday
      ? 'w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition shrink-0 whitespace-nowrap'
      : 'w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition shrink-0 whitespace-nowrap';
  }
  if (btnAddHp) {
    btnAddHp.className = hooperToday
      ? 'w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition shrink-0 whitespace-nowrap'
      : 'w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition shrink-0 whitespace-nowrap';
  }
  const recTabAlert = document.getElementById('recovery-tab-alert');
  const recTabAlertText = document.getElementById('recovery-tab-alert-text');
  if (recTabAlert) {
    recTabAlert.classList.toggle('hidden', missingCount === 0);
    if (missingCount > 0 && recTabAlertText) {
      const missingParts = [];
      if (!physDoneToday) missingParts.push(hrvPaused ? 'утренний пульс покоя' : 'утренний HRV');
      if (!hooperToday) missingParts.push('Индекс Хупера');
      recTabAlertText.textContent = `Осталось отметить: ${missingParts.join(' и ')} — кнопки в нужных блоках подсвечены ниже.`;
    }
  }
  if (!list) return;

  const pendingCard = document.getElementById('recovery-pending-card');
  const openCiBtn = document.getElementById('btn-open-checkin');
  if (missingCount === 0) {
    if (pendingCard) pendingCard.className = 'bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5 transition';
    if (badge) {
      badge.textContent = 'Готово';
      badge.className = 'hidden';
    }
    if (sub) sub.textContent = 'Все утренние показатели за сегодня внесены — статус готовности актуален.';
    if (iconBox) iconBox.className = 'w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5';
    if (openCiBtn) openCiBtn.className = 'w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition whitespace-nowrap shrink-0';
    if (btnLbl) btnLbl.textContent = 'Обновить';
  } else {
    if (pendingCard) pendingCard.className = 'bg-rose-50/60 rounded-2xl border-2 border-rose-300 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5 transition';
    if (badge) {
      badge.textContent = `Осталось: ${missingCount}`;
      badge.className = 'hidden';
    }
    if (sub) sub.textContent = 'Не хватает данных за сегодня — заполните утренний чек-ин для точной оценки готовности.';
    if (iconBox) iconBox.className = 'w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5';
    if (openCiBtn) openCiBtn.className = 'w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition whitespace-nowrap shrink-0';
    if (btnLbl) btnLbl.textContent = 'Пройти чек-ин';
  }

  const rhrToday = morningRhrMap[today];
  const hrvCardHtml = hrvPaused
    ? (rhrTodayVal
        ? `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <div>
              <div class="text-xs font-semibold text-emerald-900">✓ Утренний пульс покоя</div>
              <div class="text-[11px] text-emerald-700 mt-0.5">${rhrTodayVal} уд/мин (режим без HRV)</div>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-quick-rec="hrv" class="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-white/80 hover:bg-white border border-emerald-200 rounded-lg transition">Изменить</button>
            </div>
          </div>`
        : `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-white border border-rose-200">
            <div>
              <div class="text-xs font-semibold text-slate-900">Утренний пульс покоя</div>
              <div class="text-[11px] text-slate-500 mt-0.5">Введите утренний ЧСС с часов за ${today}</div>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-quick-rec="hrv" class="px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap transition">Ввести ЧСС</button>
            </div>
          </div>`)
    : hrvToday
      ? `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
          <div>
            <div class="text-xs font-semibold text-emerald-900">✓ Утренний HRV</div>
            <div class="text-[11px] text-emerald-700 mt-0.5">${hrvToday.rmssd} мс${hrvToday.hrRest ? ` · ЧСС ${hrvToday.hrRest} уд/м` : ''}</div>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" data-quick-rec="hrv" class="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-white/80 hover:bg-white border border-emerald-200 rounded-lg transition">Изменить</button>
          </div>
        </div>`
    : hrvSkippedToday
      ? `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <div class="text-xs font-semibold text-slate-800">HRV пропущен сегодня</div>
            <div class="text-[11px] text-slate-500 mt-0.5">${rhrTodayVal ? `Утр. ЧСС: ${rhrTodayVal} уд/м · ` : ''}Оценка идёт по Хуперу и нагрузке</div>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" data-quick-rec="hrv" class="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition">Ввести</button>
          </div>
        </div>`
      : `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-white border border-rose-200">
          <div>
            <div class="text-xs font-semibold text-slate-900">Утренний HRV</div>
            <div class="text-[11px] text-slate-500 mt-0.5">Ожидает замера за ${today}</div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" data-quick-rec="hrv" class="px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap transition">Ввести</button>
            <button type="button" data-quick-rec="skip-hrv" class="px-2.5 py-1 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap transition">Без HRV</button>
          </div>
        </div>`;

  const hpCardHtml = hooperToday
    ? `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
        <div>
          <div class="text-xs font-semibold text-emerald-900">✓ Индекс Хупера</div>
          <div class="text-[11px] text-emerald-700 mt-0.5">${hooperToday.total} / 28 (Сон ${hooperToday.sleep} · Уст. ${hooperToday.fatigue} · Стр. ${hooperToday.stress} · Мышцы ${hooperToday.soreness})</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" data-quick-rec="hooper" class="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-white/80 hover:bg-white border border-emerald-200 rounded-lg transition">Изменить</button>
        </div>
      </div>`
    : `<div class="flex flex-col justify-between gap-2.5 p-3 rounded-xl bg-white border border-rose-200">
        <div>
          <div class="text-xs font-semibold text-slate-900">Индекс Хупера</div>
          <div class="text-[11px] text-slate-500 mt-0.5">Сон, усталость, стресс, мышцы за ${today}</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" data-quick-rec="hooper" class="px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap transition">Оценить</button>
        </div>
      </div>`;

  list.innerHTML = hrvCardHtml + hpCardHtml;
  list.querySelectorAll('[data-quick-rec="hrv"]').forEach(b => {
    b.addEventListener('click', () => document.getElementById('btn-add-hrv').click());
  });
  list.querySelectorAll('[data-quick-rec="hooper"]').forEach(b => {
    b.addEventListener('click', () => document.getElementById('btn-add-hooper').click());
  });
  list.querySelectorAll('[data-quick-rec="skip-hrv"]').forEach(b => {
    b.addEventListener('click', () => {
      if (!skippedHrvDates.includes(today)) skippedHrvDates.push(today);
      saveState();
      renderAll();
      if (!rhrTodayVal) {
        document.getElementById('h-date').value = today;
        document.getElementById('h-rmssd-wrap').classList.add('hidden');
        document.getElementById('hrv-ble-bar')?.classList.add('hidden');
        document.getElementById('hrv-no-hrv-hint').classList.remove('hidden');
        document.getElementById('hrv-modal-title').textContent = 'Утренний пульс покоя (без HRV)';
        document.getElementById('h-rmssd').value = '';
        document.getElementById('h-hr').value = profile.hrRest || 56;
        document.getElementById('modal-hrv').classList.remove('hidden');
      } else {
        showToast('HRV за сегодня пропущен — учтён утренний ЧСС и Хупер');
      }
    });
  });
}

function getWorkoutZoneDistribution(w) {
  if (Array.isArray(w.hrZones) && w.hrZones.length === 5 && w.hrZones.some(v => v > 0)) {
    return w.hrZones.map(v => Math.round((Number(v) || 0) * 10) / 10);
  }
  if (Array.isArray(w.segments) && w.segments.length > 0 && w.segments.some(seg => seg.hrAvg)) {
    const zMins = [0, 0, 0, 0, 0];
    for (const seg of w.segments) {
      const z = getHrZoneNumber(seg.hrAvg || w.hrAvg);
      if (z >= 1 && z <= 5) zMins[z - 1] += getSegMinutes(seg);
    }
    if (zMins.some(v => v > 0)) return zMins.map(v => Math.round(v * 10) / 10);
  }
  if (w.hrAvg && w.durationMin > 0) {
    const z = getHrZoneNumber(w.hrAvg);
    if (z >= 1 && z <= 5) {
      const zMins = [0, 0, 0, 0, 0];
      zMins[z - 1] = Math.round((Number(w.durationMin) || 0) * 10) / 10;
      return zMins;
    }
  }
  return null;
}

function renderWorkoutZonesBar(w) {
  const wrap = document.getElementById('rpe-hr-zones-wrap');
  const bar = document.getElementById('rpe-hr-zones-bar');
  const legend = document.getElementById('rpe-hr-zones-legend');
  if (!wrap || !bar || !legend) return;
  const zMins = getWorkoutZoneDistribution(w);
  if (!zMins) {
    wrap.classList.add('hidden');
    return;
  }
  const total = zMins.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    wrap.classList.add('hidden');
    return;
  }
  const colors = ['bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-600'];
  const dots = ['bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-600'];
  bar.innerHTML = zMins.map((m, i) => {
    const pct = (m / total) * 100;
    return pct > 0 ? `<div class="${colors[i]} h-full" style="width:${pct.toFixed(1)}%" title="Z${i + 1}: ${m} мин (${Math.round(pct)}%)"></div>` : '';
  }).join('');
  legend.innerHTML = zMins.map((m, i) => `
    <span class="inline-flex items-center gap-1">
      <span class="w-2 h-2 rounded-full ${dots[i]}"></span>
      <strong>Z${i + 1}:</strong> ${m} мин
    </span>
  `).join('');
  const zTitle = document.getElementById('rpe-hr-zones-title');
  if (zTitle) {
    const isExact = Array.isArray(w.hrZones) && w.hrZones.length === 5 && w.hrZones.some(v => v > 0);
    const isSegBased = !isExact && Array.isArray(w.segments) && w.segments.length > 0 && w.segments.some(seg => seg.hrAvg);
    zTitle.textContent = isExact
      ? 'Распределение по зонам ЧСС (Z1–Z5)'
      : isSegBased
        ? 'Распределение по зонам ЧСС (по отсечкам)'
        : 'Зона ЧСС (оценка по ср. пульсу)';
  }
  wrap.classList.remove('hidden');
}

function getLevelThresholds() {
  const lvl = profile.level || 'amateur';
  const map = {
    beginner: { label: 'Начинающий', acwrOptMax: 1.25, acwrHigh: 1.40, tsbFatigue: -15, hrvMod: -4, hrvHigh: -9 },
    amateur:  { label: 'Любитель',   acwrOptMax: 1.30, acwrHigh: 1.50, tsbFatigue: -25, hrvMod: -5, hrvHigh: -12 },
    pro:      { label: 'Профи',      acwrOptMax: 1.40, acwrHigh: 1.60, tsbFatigue: -35, hrvMod: -7, hrvHigh: -15 }
  };
  if (lvl === 'advanced') return map.pro;
  return map[lvl] || map.amateur;
}

function getAgeRmssdRef(age) {
  if (!age || age < 12 || age > 99) return null;
  if (age < 26) return '50–90 мс';
  if (age < 36) return '40–75 мс';
  if (age < 46) return '32–62 мс';
  if (age < 56) return '25–52 мс';
  return '20–45 мс';
}

function renderAll() {
  const sharedMetrics = computeMetrics();
  populateSportFilterOptions();
  renderPendingRpe();
  updateCheckinReminderDot();
  renderKpis(sharedMetrics);
  renderHrvPanel(sharedMetrics);
  renderHooperPanel();
  renderWeightPanel();
  renderWorkoutsJournal();
  if (activeTab === 'load') {
    renderLoadComparisonChart();
    renderLoadResponseChart();
    renderLoadHeatmap();
    renderZonesSummary();
    renderWeightLoadChart();
  }
  renderHome();
  refreshIcons();
}

function renderHome() {
  const isEmptyState = workouts.length === 0 && hrvLogs.length === 0 && hooperLogs.length === 0 && weightLogs.length === 0;
  const isLogged = Boolean(currentUser && currentUser.loggedIn);
  const demoActive = hasDemoRecords();

  const guestCard = document.getElementById('home-guest-card');
  if (guestCard) guestCard.classList.toggle('hidden', isLogged || !isEmptyState);

  const onbCard = document.getElementById('home-onboarding-card');
  if (onbCard) onbCard.classList.toggle('hidden', !isLogged || !isEmptyState);

  const demoBanner = document.getElementById('home-demo-banner');
  if (demoBanner) {
    demoBanner.classList.toggle('hidden', !demoActive);
    const demoAuthBtn = document.getElementById('demo-banner-btn-auth');
    const demoHint = document.getElementById('home-demo-banner-hint');
    if (demoAuthBtn) demoAuthBtn.classList.toggle('hidden', isLogged);
    if (demoHint) {
      demoHint.textContent = isLogged
        ? 'Нажмите «Очистить демо», когда закончите знакомство с графиками.'
        : 'Создайте аккаунт, чтобы начать свой чистый дневник.';
    }
  }
  // 1. Mirror Readiness Banner from Recovery
  const srcBanner = document.getElementById('readiness-banner');
  const dstBanner = document.getElementById('home-readiness-banner');
  if (srcBanner && dstBanner) {
    dstBanner.className = srcBanner.className;
  }
  [
    ['readiness-score-pill', 'home-readiness-score-pill'],
    ['readiness-badge', 'home-readiness-badge'],
    ['readiness-advice', 'home-readiness-advice']
  ].forEach(([sId, dId]) => {
    const s = document.getElementById(sId);
    const d = document.getElementById(dId);
    if (s && d) {
      d.textContent = s.textContent;
      if (sId !== 'readiness-advice') d.className = s.className;
    }
  });

  // 2. Pending RPE Card on Home + Preliminary Readiness Disclaimer
  const pending = workouts.filter(isWorkoutPending);
  const todayCi = isoDaysAgo(0);
  const hrvPausedCi = !!profile.hrvPaused;
  const hrvTodayCi = hrvLogs.find(h => h.date === todayCi && h.rmssd !== null && h.rmssd !== undefined);
  const rhrTodayCi = morningRhrMap[todayCi] || (hrvLogs.find(h => h.date === todayCi && h.hrRest) || {}).hrRest || null;
  const hpTodayCi = hooperLogs.find(h => h.date === todayCi);
  const skippedTodayCi = skippedHrvDates.includes(todayCi);
  const checkinIncomplete = (hrvPausedCi ? !rhrTodayCi : (!hrvTodayCi && !skippedTodayCi)) || !hpTodayCi;
  document.querySelectorAll('.home-health-link-sync').forEach(hLink => {
    const isMob = hLink.hasAttribute('data-mobile-nav-btn');
    const layout = isMob
      ? 'sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap'
      : 'hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition whitespace-nowrap shrink-0';
    if (checkinIncomplete) {
      hLink.className = `home-health-link-sync home-link-rose ${layout} text-rose-700 hover:text-rose-800 bg-rose-500/10 hover:bg-rose-500/20 border-rose-600/25`;
    } else {
      hLink.className = `home-health-link-sync home-link-emerald ${layout} text-emerald-700 hover:text-emerald-800 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-600/20`;
    }
  });
  const rpeMissingPhrase = pending.length === 1
    ? 'не заполнена оценка RPE у тренировки'
    : `не заполнена оценка RPE у ${pending.length} тренировок`;
  let prelimText = '';
  if (checkinIncomplete && pending.length > 0) {
    prelimText = `Предварительная оценка: не заполнен утренний чек-ин за сегодня и ${rpeMissingPhrase} — после внесения данных итог может измениться.`;
  } else if (pending.length > 0) {
    prelimText = `Предварительная оценка: ${rpeMissingPhrase} — после внесения данных итог может измениться.`;
  } else if (checkinIncomplete) {
    prelimText = 'Предварительная оценка: не заполнен утренний чек-ин за сегодня — после внесения данных итог может измениться.';
  }
  [['home-readiness-pending-note', 'home-readiness-pending-text'], ['readiness-pending-note', 'readiness-pending-text']].forEach(([boxId, txtId]) => {
    const box = document.getElementById(boxId);
    const txt = document.getElementById(txtId);
    if (box && txt) {
      box.classList.toggle('hidden', !prelimText);
      txt.textContent = prelimText;
    }
  });
  const rpeCard = document.getElementById('home-rpe-card');
  const rpeIcon = document.getElementById('home-rpe-icon');
  const rpeBadge = document.getElementById('home-rpe-badge');
  const rpeSub = document.getElementById('home-rpe-subtitle');
  const rpeList = document.getElementById('home-rpe-list');
  if (rpeCard && rpeBadge && rpeList) {
    if (pending.length === 0) {
      rpeCard.className = 'bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5 transition';
      document.querySelectorAll('.home-rpe-link-sync').forEach(rpeLink => {
        const isMob = rpeLink.hasAttribute('data-mobile-nav-btn');
        rpeLink.className = isMob
          ? 'home-rpe-link-sync home-link-emerald sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-600/20 transition whitespace-nowrap'
          : 'home-rpe-link-sync home-link-emerald hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-600/20 transition whitespace-nowrap shrink-0';
      });
      if (rpeIcon) rpeIcon.className = 'w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0';
      rpeBadge.textContent = '';
      rpeBadge.className = 'hidden';
      if (rpeSub) rpeSub.textContent = 'Все тренировки оценены — показатели нагрузки актуальны.';
      rpeList.innerHTML = `<div class="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-center gap-2"><span class="text-emerald-600 font-bold">✓</span><span>Неоценённых тренировок нет</span></div>`;
    } else {
      rpeCard.className = 'bg-rose-50/60 rounded-2xl border-2 border-rose-300 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5 transition';
      document.querySelectorAll('.home-rpe-link-sync').forEach(rpeLink => {
        const isMob = rpeLink.hasAttribute('data-mobile-nav-btn');
        rpeLink.className = isMob
          ? 'home-rpe-link-sync home-link-rose sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:text-rose-800 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-600/25 transition whitespace-nowrap'
          : 'home-rpe-link-sync home-link-rose hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-700 hover:text-rose-800 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-600/25 transition whitespace-nowrap shrink-0';
      });
      if (rpeIcon) rpeIcon.className = 'w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0';
      rpeBadge.textContent = pending.length > 99 ? '99+' : String(pending.length);
      rpeBadge.className = 'ml-0.5 -mt-1.5 self-start inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] leading-none font-bold rounded-full bg-rose-600 text-white whitespace-nowrap shrink-0';
      if (rpeSub) rpeSub.textContent = 'Проставьте субъективную тяжесть тренировки в баллах RPE от 1 до 10 после занятия для точного расчёта вашей тренировочной нагрузки.';
      const homeRest = pending.length - 1;
      const homeRestWord = (homeRest % 10 === 1 && homeRest % 100 !== 11)
        ? 'тренировка'
        : ([2, 3, 4].includes(homeRest % 10) && ![12, 13, 14].includes(homeRest % 100) ? 'тренировки' : 'тренировок');
      rpeList.innerHTML = pending.slice(0, 1).map(w => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-rose-200">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-slate-900 truncate">${escapeHtml(w.sport)} · ${w.durationMin} мин${w.distanceKm ? ` · ${w.distanceKm} км` : ''}</div>
            <div class="text-[11px] text-slate-500">${formatDateDMY(w.date)} · ${extractStartTime(w)}${Array.isArray(w.segments) && w.segments.length ? ` · ${w.segments.length} отсечек` : ''}</div>
          </div>
          <button type="button" data-home-rate="${w.id}" class="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap shrink-0">Оценить</button>
        </div>
      `).join('') + (homeRest > 0 ? `<div class="text-[11px] text-rose-700 font-medium px-1">И ещё ${homeRest} ${homeRestWord} в разделе «Тренировки»</div>` : '');
      rpeList.querySelectorAll('[data-home-rate]').forEach(btn => {
        btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-home-rate')));
      });
    }
  }

  // 3. Calendar Week ("За эту неделю", Monday -> Today vs Previous Monday -> Sunday)
  const sfPill = document.getElementById('home-sport-filter-pill');
  if (sfPill) {
    if (loadSportFilter && loadSportFilter !== 'all') {
      sfPill.textContent = loadSportFilter;
      sfPill.classList.remove('hidden');
    } else {
      sfPill.classList.add('hidden');
    }
  }
  const nowDt = new Date();
  const dowMon = (nowDt.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const currMonStr = isoDaysAgo(dowMon);
  const currSunDt = new Date(nowDt);
  currSunDt.setDate(currSunDt.getDate() + (6 - dowMon));
  const currSunStr = toLocalDateStr(currSunDt);
  const prevMonStr = isoDaysAgo(dowMon + 7);
  const prevSunStr = isoDaysAgo(dowMon + 1);
  const rangeLabel = `${currMonStr.slice(8)}.${currMonStr.slice(5, 7)}–${currSunStr.slice(8)}.${currSunStr.slice(5, 7)}`;
  ['home-week-range-pill', 'load-week-range-pill'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = rangeLabel;
  });

  const fltHomeW = getFilteredLoadWorkouts();
  const thisWkW = fltHomeW.filter(w => w.date >= currMonStr && w.date <= currSunStr);
  const prevWkW = fltHomeW.filter(w => w.date >= prevMonStr && w.date <= prevSunStr);

  const wkTimeMin = Math.round(thisWkW.reduce((a, w) => a + (Number(w.durationMin) || 0), 0));
  const prevTimeMin = Math.round(prevWkW.reduce((a, w) => a + (Number(w.durationMin) || 0), 0));
  const wkDistKm = Math.round(thisWkW.reduce((a, w) => a + (Number(w.distanceKm) || 0), 0) * 10) / 10;
  const prevDistKm = Math.round(prevWkW.reduce((a, w) => a + (Number(w.distanceKm) || 0), 0) * 10) / 10;
  const wkSrpe = Math.round(thisWkW.filter(w => calcSessionRpe(w) !== null).reduce((a, w) => a + calcSessionRpe(w), 0));
  const prevSrpe = Math.round(prevWkW.filter(w => calcSessionRpe(w) !== null).reduce((a, w) => a + calcSessionRpe(w), 0));
  const wkTrimp = Math.round(thisWkW.reduce((a, w) => a + (calcBanisterTrimp(w) || 0), 0));
  const prevTrimp = Math.round(prevWkW.reduce((a, w) => a + (calcBanisterTrimp(w) || 0), 0));

  const fmtHm = (mins) => {
    const m = Math.max(0, Math.round(mins));
    if (!m) return '0 мин';
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h > 0 ? (r > 0 ? `${h} ч ${String(r).padStart(2, '0')} мин` : `${h} ч`) : `${r} мин`;
  };
  const formatWeekDeltaText = (pct) => {
    if (pct > 0) return `На ${pct}% больше пр. нед.`;
    if (pct < 0) return `На ${Math.abs(pct)}% меньше пр. нед.`;
    return 'Как на пр. нед.';
  };
  const setWeekDelta = (elIds, currVal, prevVal) => {
    elIds.forEach(elId => {
      const el = document.getElementById(elId);
      if (!el) return;
      if (prevVal > 0) {
        const pct = Math.round(((currVal - prevVal) / prevVal) * 100);
        el.textContent = formatWeekDeltaText(pct);
        el.className = `inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap ${pct > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : (pct < 0 ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-600 border border-slate-200')}`;
      } else {
        el.textContent = '';
        el.className = 'hidden';
      }
    });
  };

  ['home-vol-time', 'load-thiswk-time'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = fmtHm(wkTimeMin); });
  ['home-vol-dist', 'load-thiswk-dist'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = wkDistKm.toFixed(1); });
  ['home-vol-load', 'load-thiswk-load'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = wkSrpe.toLocaleString('ru-RU'); });
  ['home-vol-trimp', 'load-thiswk-trimp'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = wkTrimp.toLocaleString('ru-RU'); });

  setWeekDelta(['load-thiswk-time-delta'], wkTimeMin, prevTimeMin);
  setWeekDelta(['load-thiswk-dist-delta'], wkDistKm, prevDistKm);
  setWeekDelta(['load-thiswk-load-delta'], wkSrpe, prevSrpe);
  setWeekDelta(['load-thiswk-trimp-delta'], wkTrimp, prevTrimp);

  const setCompactHomeDelta = (elId, currVal, prevVal) => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (prevVal > 0) {
      const pct = Math.round(((currVal - prevVal) / prevVal) * 100);
      el.textContent = pct > 0 ? `+${pct}%` : (pct < 0 ? `${pct}%` : '0%');
      el.title = pct > 0 ? `На ${pct}% больше прошлой недели` : (pct < 0 ? `На ${Math.abs(pct)}% меньше прошлой недели` : 'На уровне прошлой недели');
      el.className = `inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap ${pct > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : (pct < 0 ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-600 border border-slate-200')}`;
    } else {
      el.textContent = '';
      el.className = 'hidden';
    }
  };
  setCompactHomeDelta('home-vol-time-delta', wkTimeMin, prevTimeMin);
  setCompactHomeDelta('home-vol-dist-delta', wkDistKm, prevDistKm);
  setCompactHomeDelta('home-vol-load-delta', wkSrpe, prevSrpe);
  setCompactHomeDelta('home-vol-trimp-delta', wkTrimp, prevTrimp);

  const updatePrevBar = (targets, currVal, prevVal) => {
    targets.forEach(([wId, bId, pId]) => {
      const wrap = document.getElementById(wId);
      const bar = document.getElementById(bId);
      const lbl = document.getElementById(pId);
      if (prevVal > 0) {
        if (wrap) wrap.classList.remove('hidden');
        const pct = Math.round((currVal / prevVal) * 100);
        if (bar) bar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
        if (lbl) lbl.textContent = `Прошлая неделя: ${prevVal.toLocaleString('ru-RU')} (${pct}%)`;
      } else {
        if (wrap) wrap.classList.add('hidden');
      }
    });
  };
  updatePrevBar([['load-thiswk-load-bar-wrap', 'load-thiswk-load-bar', 'load-thiswk-load-prev']], wkSrpe, prevSrpe);
  updatePrevBar([['load-thiswk-trimp-bar-wrap', 'load-thiswk-trimp-bar', 'load-thiswk-trimp-prev']], wkTrimp, prevTrimp);

  // Weekly Goals progress — if goals disabled or 0, compare against previous week just like sRPE & TRIMP
  const goalsOnHome = profile.weeklyGoalsEnabled === true;
  const gTimeMin = Math.round(Number(profile.weeklyGoalHours || 0) * 60);
  const gDistKm = Number(profile.weeklyGoalDist || 0);

  [['load-thiswk-time-goal-wrap', 'load-thiswk-time-goal-bar', 'load-thiswk-time-goal-lbl']].forEach(([wId, bId, lId]) => {
    const wrap = document.getElementById(wId);
    const bar = document.getElementById(bId);
    const lbl = document.getElementById(lId);
    if (goalsOnHome && gTimeMin > 0) {
      if (wrap) wrap.classList.remove('hidden');
      const pctT = Math.round((wkTimeMin / gTimeMin) * 100);
      if (bar) bar.style.width = `${Math.min(100, Math.max(0, pctT))}%`;
      if (lbl) {
        const diffMin = wkTimeMin - gTimeMin;
        if (diffMin > 0) {
          lbl.textContent = `Цель ${fmtHm(gTimeMin)} перевыполнена на ${fmtHm(diffMin)}`;
          lbl.className = 'text-[10px] font-medium text-emerald-700 leading-snug';
        } else if (diffMin === 0) {
          lbl.textContent = `Цель ${fmtHm(gTimeMin)} выполнена`;
          lbl.className = 'text-[10px] font-medium text-emerald-700 leading-snug';
        } else {
          lbl.textContent = `До цели (${fmtHm(gTimeMin)}) ещё ${fmtHm(-diffMin)}`;
          lbl.className = 'text-[10px] text-slate-500 leading-snug';
        }
      }
    } else if (prevTimeMin > 0) {
      if (wrap) wrap.classList.remove('hidden');
      const pctPrev = Math.round((wkTimeMin / prevTimeMin) * 100);
      if (bar) bar.style.width = `${Math.min(100, Math.max(0, pctPrev))}%`;
      if (lbl) {
        lbl.textContent = `Прошлая неделя: ${fmtHm(prevTimeMin)} (${pctPrev}%)`;
        lbl.className = 'text-[10px] text-slate-500 leading-snug';
      }
    } else {
      if (wrap) wrap.classList.add('hidden');
    }
  });

  [['load-thiswk-dist-goal-wrap', 'load-thiswk-dist-goal-bar', 'load-thiswk-dist-goal-lbl']].forEach(([wId, bId, lId]) => {
    const wrap = document.getElementById(wId);
    const bar = document.getElementById(bId);
    const lbl = document.getElementById(lId);
    if (goalsOnHome && gDistKm > 0) {
      if (wrap) wrap.classList.remove('hidden');
      const pctD = Math.round((wkDistKm / gDistKm) * 100);
      if (bar) bar.style.width = `${Math.min(100, Math.max(0, pctD))}%`;
      if (lbl) {
        const diffKm = Math.round((wkDistKm - gDistKm) * 10) / 10;
        if (diffKm > 0) {
          lbl.textContent = `Цель ${gDistKm} км перевыполнена на ${diffKm.toFixed(1)} км`;
          lbl.className = 'text-[10px] font-medium text-emerald-700 leading-snug';
        } else if (diffKm === 0) {
          lbl.textContent = `Цель ${gDistKm} км выполнена`;
          lbl.className = 'text-[10px] font-medium text-emerald-700 leading-snug';
        } else {
          lbl.textContent = `До цели (${gDistKm} км) ещё ${Math.abs(diffKm).toFixed(1)} км`;
          lbl.className = 'text-[10px] text-slate-500 leading-snug';
        }
      }
    } else if (prevDistKm > 0) {
      if (wrap) wrap.classList.remove('hidden');
      const pctPrev = Math.round((wkDistKm / prevDistKm) * 100);
      if (bar) bar.style.width = `${Math.min(100, Math.max(0, pctPrev))}%`;
      if (lbl) {
        lbl.textContent = `Прошлая неделя: ${prevDistKm.toFixed(1)} км (${pctPrev}%)`;
        lbl.className = 'text-[10px] text-slate-500 leading-snug';
      }
    } else {
      if (wrap) wrap.classList.add('hidden');
    }
  });

  // 3b. Mirror Form & Risk Indices from KPI elements
  [
    ['kpi-acwr', 'home-idx-acwr', false],
    ['kpi-acwr-zone', 'home-idx-acwr-zone', true],
    ['kpi-tsb', 'home-idx-tsb', false],
    ['kpi-tsb-zone', 'home-idx-tsb-zone', true],
    ['kpi-monotony', 'home-idx-mono', false],
    ['kpi-monotony-zone', 'home-idx-mono-zone', true],
    ['kpi-effort-ratio', 'home-idx-effort', false],
    ['kpi-effort-badge', 'home-idx-effort-zone', true]
  ].forEach(([sId, dId, copyClass]) => {
    const s = document.getElementById(sId);
    const d = document.getElementById(dId);
    if (s && d) {
      d.textContent = s.textContent;
      if (copyClass) {
        const compactCls = s.className
          .replace(/\btext-xs\b/g, 'text-[10px] sm:text-xs')
          .replace(/\bpx-2\b/g, 'px-1.5 sm:px-2');
        d.className = `${compactCls} whitespace-nowrap shrink-0`;
        const tip = s.getAttribute('data-tip');
        if (tip) d.setAttribute('data-tip', tip);
      }
    }
  });

  // 4. Last Workout Summary
  const infoEl = document.getElementById('home-last-workout-info');
  const metaEl = document.getElementById('home-last-workout-meta');
  const dateEl = document.getElementById('home-last-workout-date');
  const pendEl = document.getElementById('home-last-workout-pending');
  const editLastBtn = document.getElementById('home-btn-edit-last');
  const sortedW = sortWorkoutsChrono([...workouts]);
  const lastW = sortedW[0];
  if (editLastBtn) {
    if (lastW) {
      editLastBtn.classList.remove('hidden');
      editLastBtn.onclick = () => openRpeModal(lastW.id);
    } else {
      editLastBtn.classList.add('hidden');
      editLastBtn.onclick = null;
    }
  }
  if (infoEl && metaEl) {
    if (!lastW) {
      infoEl.textContent = 'Нет записанных тренировок';
      metaEl.textContent = 'Добавьте тренировку вручную или загрузите файл с часов';
      if (dateEl) dateEl.classList.add('hidden');
      if (pendEl) pendEl.classList.add('hidden');
    } else {
      const srpe = calcSessionRpe(lastW);
      const needsRpe = isWorkoutPending(lastW);
      if (dateEl) {
        dateEl.textContent = `${lastW.date} · ${extractStartTime(lastW)}`;
        dateEl.classList.remove('hidden');
      }
      if (pendEl) pendEl.classList.toggle('hidden', !needsRpe);
      infoEl.textContent = `${lastW.sport} · ${lastW.durationMin} мин${lastW.distanceKm ? ` · ${lastW.distanceKm} км` : ''}`;
      const metaParts = [];
      if (lastW.hrAvg) metaParts.push(`ЧСС ср. ${lastW.hrAvg} уд/м`);
      if (!needsRpe && srpe !== null) metaParts.push(`sRPE ${srpe}`);
      metaEl.textContent = metaParts.length ? `· ${metaParts.join(' · ')}` : '';
    }
  }
}

function renderPendingRpe() {
  const pending = workouts.filter(isWorkoutPending);
  const rpeCard = document.getElementById('rpe-pending-card');
  const rpeIcon = document.getElementById('rpe-pending-icon');
  const rpeTitle = document.getElementById('rpe-pending-title');
  const rpeSub = document.getElementById('rpe-pending-subtitle');
  if (rpeCard) {
    rpeCard.className = pending.length > 0
      ? 'bg-rose-50/60 rounded-2xl border-2 border-rose-300 p-4 sm:p-5 shadow-sm transition'
      : 'bg-white rounded-2xl border border-slate-200 px-4 py-3.5 sm:px-5 shadow-sm transition';
  }
  if (rpeIcon) {
    rpeIcon.className = pending.length > 0
      ? 'w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5'
      : 'w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0';
  }
  if (rpeTitle) {
    rpeTitle.textContent = pending.length > 0 ? 'Ожидают оценки RPE' : 'Все тренировки оценены';
  }
  if (rpeSub) {
    rpeSub.textContent = pending.length > 0
      ? 'Оцените субъективную тяжесть (RPE 1–10) целиком или по отсечкам — для точного расчёта sRPE и готовности.'
      : 'Показатели нагрузки sRPE и готовности актуальны.';
  }
  const pbEl = document.getElementById('pending-badge');
  if (pbEl) {
    pbEl.textContent = pending.length > 0 ? `Осталось: ${pending.length}` : 'Готово';
    pbEl.className = pending.length > 0
      ? 'px-2.5 py-0.5 text-xs font-bold rounded-full bg-rose-600 text-white whitespace-nowrap shrink-0'
      : 'px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 whitespace-nowrap shrink-0';
  }
  ['tab-pending-badge', 'bottom-pending-badge'].forEach(bid => {
    const el = document.getElementById(bid);
    if (el) {
      el.textContent = pending.length;
      el.classList.toggle('hidden', pending.length === 0);
    }
  });
  const container = document.getElementById('pending-list');
  container.innerHTML = '';

  if (pending.length === 0) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');

  const latest = pending[0];
  const segInfo = Array.isArray(latest.segments) && latest.segments.length > 0 ? ` · ${latest.segments.length} отсечек` : '';
  if (pending.length > 1) {
    const label = document.createElement('div');
    label.className = 'text-[11px] font-medium text-rose-700/90 px-0.5';
    label.textContent = 'Последняя неоценённая';
    container.appendChild(label);
  }
  const row = document.createElement('div');
  row.className = 'flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-rose-200';
  row.innerHTML = `
    <div class="min-w-0">
      <div class="text-xs font-semibold text-slate-900 truncate">${escapeHtml(latest.sport)} · ${latest.durationMin} мин${segInfo}</div>
      <div class="text-[11px] text-slate-500">${formatDateDMY(latest.date)}${latest.hrAvg ? ` · ${latest.hrAvg} уд/мин` : ''}</div>
    </div>
    <button type="button" data-rate-id="${latest.id}" class="shrink-0 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition">Оценить</button>
  `;
  container.appendChild(row);

  if (pending.length > 1) {
    const rest = pending.length - 1;
    const word = (rest % 10 === 1 && rest % 100 !== 11)
      ? 'тренировка'
      : ([2, 3, 4].includes(rest % 10) && ![12, 13, 14].includes(rest % 100) ? 'тренировки' : 'тренировок');
    const more = document.createElement('div');
    more.className = 'text-[11px] text-slate-500 px-0.5';
    more.textContent = `Ещё ${rest} ${word} без оценки — появятся здесь по очереди или ниже в журнале`;
    container.appendChild(more);
  }

  container.querySelectorAll('[data-rate-id]').forEach(btn => {
    btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-rate-id')));
  });
}

function renderKpis(precomputedMetrics) {
  const m = precomputedMetrics || computeMetrics();


  const render7dStrip = (elId, values, dates, tone, fmtVal) => {
    const el = document.getElementById(elId);
    if (!el) return;
    const maxVal = Math.max(...values, 0);
    const palette = tone === 'sky'
      ? ['bg-slate-200/80', 'bg-sky-200', 'bg-sky-400', 'bg-sky-500']
      : ['bg-slate-200/80', 'bg-emerald-200', 'bg-emerald-400', 'bg-emerald-500'];
    el.innerHTML = values.map((v, idx) => {
      let cls = palette[0];
      if (v > 0 && maxVal > 0) {
        const ratio = v / maxVal;
        cls = ratio < 0.45 ? palette[1] : (ratio < 0.78 ? palette[2] : palette[3]);
      }
      const tip = `${formatDateDMY(dates[idx])}: ${v > 0 ? fmtVal(v) : 'отдых'}`;
      return `<span title="${tip}" class="h-full rounded-full ${cls} transition-colors"></span>`;
    }).join('');
  };

  const d7Dates = m.dailySeries7.map(d => d.date);
  const d7Time = m.dailySeries7.map(d => d.timeMin);
  const d7Dist = m.dailySeries7.map(d => Math.round(d.distKm * 10) / 10);
  const d7Srpe = m.dailySeries7.map(d => Math.round(d.srpe));
  const d7Trimp = m.dailySeries7.map(d => Math.round(d.trimp));

  // Card 1: Время (7 дн.)
  const timeEl = document.getElementById('kpi-weekly-time');
  const timeAvgPill = document.getElementById('kpi-time-avg-pill');
  const timeSubEl = document.getElementById('kpi-weekly-time-sub');
  if (timeEl) timeEl.textContent = formatDurationHM(m.weeklyTimeMin);
  if (timeAvgPill) timeAvgPill.textContent = `Ср. в день: ${formatDurationHM(Math.round(m.weeklyTimeMin / 7))}`;
  if (timeSubEl) {
    timeSubEl.textContent = m.totalSessions7 > 0
      ? `Тренировок: ${m.totalSessions7} · активных дней: ${m.activeDays7} из 7`
      : 'Нет тренировок за 7 дн.';
  }
  render7dStrip('kpi-time-7d-strip', d7Time, d7Dates, 'emerald', v => formatDurationHM(v));

  // Card 2: Километраж (7 дн.)
  const distEl = document.getElementById('kpi-weekly-dist');
  const distAvgPill = document.getElementById('kpi-dist-avg-pill');
  const distSubEl = document.getElementById('kpi-weekly-dist-sub');
  const maxDayDist = Math.max(...d7Dist, 0);
  if (distEl) distEl.textContent = m.weeklyDistKm.toFixed(1);
  if (distAvgPill) distAvgPill.textContent = `Ср. в день: ${(m.weeklyDistKm / 7).toFixed(1)} км`;
  if (distSubEl) {
    distSubEl.textContent = m.distSessions7 > 0
      ? `Ср. за трен.: ${(m.weeklyDistKm / m.distSessions7).toFixed(1)} км · пик дня: ${maxDayDist.toFixed(1)} км`
      : 'Нет дистанционных трен.';
  }
  render7dStrip('kpi-dist-7d-strip', d7Dist, d7Dates, 'emerald', v => `${v.toFixed(1)} км`);

  // Card 3: Нагрузка sRPE (7 дн.)
  const loadEl = document.getElementById('kpi-weekly-load');
  const loadAvgPill = document.getElementById('kpi-load-avg-pill');
  const loadSubEl = document.getElementById('kpi-weekly-load-avg');
  const maxDaySrpe = Math.max(...d7Srpe, 0);
  if (loadEl) loadEl.textContent = m.weeklyLoad.toLocaleString('ru-RU');
  if (loadAvgPill) loadAvgPill.textContent = `Ср. в день: ${Math.round(m.weeklyLoad / 7).toLocaleString('ru-RU')}`;
  if (loadSubEl) {
    loadSubEl.textContent = m.sessions7 > 0
      ? `Ср. за трен.: ${Math.round(m.weeklyLoad / m.sessions7).toLocaleString('ru-RU')} · пик дня: ${maxDaySrpe.toLocaleString('ru-RU')}`
      : 'Нет оценённых трен.';
  }
  render7dStrip('kpi-load-7d-strip', d7Srpe, d7Dates, 'emerald', v => `${v.toLocaleString('ru-RU')}`);

  // Card 4: Нагрузка HR TRIMP (7 дн.)
  const trimpEl = document.getElementById('kpi-weekly-trimp');
  const trimpAvgPill = document.getElementById('kpi-trimp-avg-pill');
  const trimpSubEl = document.getElementById('kpi-weekly-trimp-avg');
  const maxDayTrimp = Math.max(...d7Trimp, 0);
  if (trimpEl) trimpEl.textContent = m.weeklyTrimp.toLocaleString('ru-RU');
  if (trimpAvgPill) trimpAvgPill.textContent = `Ср. в день: ${Math.round(m.weeklyTrimp / 7).toLocaleString('ru-RU')}`;
  if (trimpSubEl) {
    trimpSubEl.textContent = m.trimpSessions7 > 0
      ? `Ср. за трен.: ${Math.round(m.weeklyTrimp / m.trimpSessions7).toLocaleString('ru-RU')} · пик дня: ${maxDayTrimp.toLocaleString('ru-RU')}`
      : 'Нет тренировок с пульсом';
  }
  render7dStrip('kpi-trimp-7d-strip', d7Trimp, d7Dates, 'sky', v => `${v.toLocaleString('ru-RU')}`);

  const setBadgeTip = (el, text, toneCls, tip) => {
    if (!el) return;
    el.textContent = text;
    el.setAttribute('data-tip', tip);
    el.className = `tip-trigger cursor-help text-xs font-medium px-2 py-0.5 rounded-full ${toneCls}`;
  };

  const acwrEl = document.getElementById('kpi-acwr');
  const zoneEl = document.getElementById('kpi-acwr-zone');
  if (m.acwr !== null) {
    acwrEl.textContent = m.acwr.toFixed(2);
    const lt = getLevelThresholds();
    const rangeEl = document.getElementById('kpi-acwr-range');
    if (rangeEl) rangeEl.textContent = `Оптимум: 0.80 – ${lt.acwrOptMax.toFixed(2)} (${lt.label})`;
    if (m.acwr < 0.8) {
      setBadgeTip(zoneEl, 'Недогруз', 'bg-sky-100 text-sky-800', 'ACWR ниже 0.80 — недельная нагрузка заметно ниже вашей 4-недельной базы (разгрузочная неделя или пауза).');
    } else if (m.acwr <= lt.acwrOptMax) {
      setBadgeTip(zoneEl, 'Оптимум', 'bg-emerald-100 text-emerald-800', 'ACWR в оптимальном коридоре — плавный набор формы с минимальным риском перегрузки и травм.');
    } else if (m.acwr <= lt.acwrHigh) {
      setBadgeTip(zoneEl, 'Повышенная', 'bg-amber-100 text-amber-800', 'Нагрузка за неделю выросла быстрее обычного — следите за восстановлением и не добавляйте лишних тяжёлых работ.');
    } else {
      setBadgeTip(zoneEl, 'Риск перегруза', 'bg-rose-100 text-rose-800', 'Резкий скачок нагрузки относительно 4-недельной базы — повышенный риск перетренированности и травм, стоит снизить объём.');
    }
  } else {
    acwrEl.textContent = '—';
    setBadgeTip(zoneEl, 'Нет данных', 'bg-slate-100 text-slate-600', 'Нужны тренировки с оценкой RPE за последние 1–4 недели для расчёта ACWR.');
  }

  document.getElementById('kpi-monotony').textContent = m.monotony !== null ? m.monotony.toFixed(2) : '—';
  const monoZoneEl = document.getElementById('kpi-monotony-zone');
  if (monoZoneEl) {
    if (m.monotony === null) {
      setBadgeTip(monoZoneEl, 'Нет данных', 'bg-slate-100 text-slate-600', 'Нужно несколько тренировок за последние 7 дней для оценки монотонности нагрузки.');
    } else if (m.monotony > 2.0) {
      setBadgeTip(monoZoneEl, 'Высокая (> 2.0)', 'bg-rose-100 text-rose-800', 'Монотонность выше 2.0 — слишком много одинаковых дней подряд, повышен риск переутомления. Вставьте день отдыха.');
    } else if (m.monotony >= 1.5) {
      setBadgeTip(monoZoneEl, 'Умеренная', 'bg-amber-100 text-amber-800', 'Монотонность 1.5–2.0 — нагрузка становится однообразной, полезно добавить более выраженный лёгкий день.');
    } else {
      setBadgeTip(monoZoneEl, 'В норме', 'bg-emerald-100 text-emerald-800', 'Монотонность < 1.5 — тяжёлые, лёгкие дни и отдых хорошо чередуются.');
    }
  }
  document.getElementById('kpi-strain').textContent = m.strain.toLocaleString('ru-RU');

  // TSB
  const tsbEl = document.getElementById('kpi-tsb');
  const tsbZone = document.getElementById('kpi-tsb-zone');
  const tsbDetail = document.getElementById('kpi-tsb-detail');
  tsbEl.textContent = (m.tsb > 0 ? '+' : '') + m.tsb;
  tsbDetail.textContent = `CTL (42д): ${m.ctl} · ATL (7д): ${m.atl}`;
  if (m.tsb > 5) {
    setBadgeTip(tsbZone, 'Пик свежести', 'bg-emerald-100 text-emerald-800', 'TSB > +5 — усталость минимальна, вы свежи и готовы к старту, тесту или ключевой скоростной работе.');
  } else if (m.tsb >= -10) {
    setBadgeTip(tsbZone, 'Баланс', 'bg-sky-100 text-sky-800', 'TSB от -10 до +5 — сбалансированное состояние между формой и усталостью, комфортный рабочий режим.');
  } else if (m.tsb >= getLevelThresholds().tsbFatigue) {
    setBadgeTip(tsbZone, 'Набор формы', 'bg-amber-100 text-amber-800', 'Умеренный минус по TSB — идёт продуктивный тренировочный блок с накоплением рабочей усталости.');
  } else {
    setBadgeTip(tsbZone, 'Усталость', 'bg-rose-100 text-rose-800', 'Глубокий минус по TSB — накопилась значительная усталость, пора запланировать разгрузочные дни или отдых.');
  }

  // Effort Price (sRPE / HR TRIMP)
  const efEl = document.getElementById('kpi-effort-ratio');
  const efBadge = document.getElementById('kpi-effort-badge');
  const efDetail = document.getElementById('kpi-effort-detail');
  if (m.effortRatio !== null) {
    efEl.textContent = m.effortRatio.toFixed(2);
    const diffPct = m.effortBase > 0 ? ((m.effortRatio - m.effortBase) / m.effortBase) * 100 : 0;
    efDetail.textContent = `Норма: ${m.effortBase.toFixed(2)} (${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(0)}%)`;
    if (diffPct >= 20) {
      setBadgeTip(efBadge, 'Тяжелее нормы', 'bg-rose-100 text-rose-800', 'Отношение sRPE / HR TRIMP выше вашей нормы на 20%+ — при том же пульсе тренировка даётся заметно тяжелее, возможна скрытая усталость.');
    } else if (diffPct <= -15) {
      setBadgeTip(efBadge, 'Хорошая форма', 'bg-emerald-100 text-emerald-800', 'Отношение sRPE / HR TRIMP ниже вашей нормы на 15%+ — тренировка ощущается легче обычного при том же пульсе.');
    } else {
      setBadgeTip(efBadge, 'В норме', 'bg-sky-100 text-sky-800', 'Субъективная тяжесть (sRPE) соответствует физиологической работе сердца (HR TRIMP) — адекватный отклик на нагрузку.');
    }
  } else {
    efEl.textContent = '—';
    setBadgeTip(efBadge, 'Нет данных', 'bg-slate-100 text-slate-600', 'Нужны тренировки, где заполнены одновременно оценка RPE и пульс.');
    efDetail.textContent = 'Нужны тренировки с RPE и пульсом';
  }
}

let expandedWorkoutSegId = null;

function renderWorkoutsJournal() {
  const tbody = document.getElementById('workouts-tbody');
  const mobCards = document.getElementById('workouts-mobile-cards');
  tbody.innerHTML = '';
  if (mobCards) mobCards.innerHTML = '';

  const q = workoutsSearchQuery.trim().toLowerCase();
  const allMatched = [...workouts].sort((a, b) => {
    const dc = (b.date || '').localeCompare(a.date || '');
    if (dc !== 0) return dc;
    return extractStartTime(b).localeCompare(extractStartTime(a));
  }).filter(w => {
    if (workoutsSportFilter !== 'all' && w.sport !== workoutsSportFilter) return false;
    if (workoutsDateFrom && (w.date || '') < workoutsDateFrom) return false;
    if (workoutsDateTo && (w.date || '') > workoutsDateTo) return false;
    if (q) {
      const hay = `${w.date} ${w.sport || ''} ${w.note || ''} ${w.source || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const visible = allMatched.slice(0, workoutsVisibleLimit);
  const remaining = allMatched.length - visible.length;
  const moreWrap = document.getElementById('workouts-more-wrap');
  const moreBtn = document.getElementById('btn-workouts-more');
  const shownCountEl = document.getElementById('workouts-shown-count');
  if (moreWrap) moreWrap.classList.toggle('hidden', workouts.length === 0);
  const clearBtnEl = document.getElementById('btn-clear-all');
  if (clearBtnEl) clearBtnEl.classList.toggle('hidden', workouts.length === 0);
  if (shownCountEl) shownCountEl.textContent = `Показано ${visible.length} из ${allMatched.length}`;
  if (moreBtn) {
    moreBtn.classList.toggle('hidden', remaining <= 0);
    if (remaining > 0) moreBtn.textContent = `Показать ещё ${Math.min(15, remaining)}`;
  }

  if (visible.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-sm text-slate-400">Тренировки за выбранный период не найдены.</td></tr>`;
    if (mobCards) mobCards.innerHTML = `<div class="py-8 px-4 text-center text-sm text-slate-400">Тренировки за выбранный период не найдены.</div>`;
    return;
  }

  for (const w of visible) {
    const srpe = calcSessionRpe(w);
    const effRpe = calcEffectiveRpe(w);
    const hrTrimp = calcBanisterTrimp(w);
    const hasSegs = Array.isArray(w.segments) && w.segments.length > 0;
    const isPend = isWorkoutPending(w);
    const ratedSegs = hasSegs ? w.segments.filter(s => s.rpe !== null && s.rpe !== undefined && s.rpe !== '').length : 0;
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition';

    const rpeBadge = (!isPend && effRpe !== null)
      ? `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 whitespace-nowrap">${effRpe} / 10${hasSegs ? (w.rpeMode === 'overall' ? ' (общий)' : ' (взвеш.)') : ''}</span>`
      : `<button type="button" data-rpe-pick-workout="${w.id}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap text-rose-800 bg-rose-100 hover:bg-rose-200 border border-rose-200"><span>${hasSegs && ratedSegs > 0 ? `Дооценить (${ratedSegs}/${w.segments.length})` : 'Оценить RPE'}</span><i data-lucide="chevron-down" class="w-3 h-3 opacity-70"></i></button>`;

    const isExpanded = hasSegs && expandedWorkoutSegId === w.id;
    if (isExpanded) tr.className = 'bg-slate-50/80 transition';
    const showSegDist = isDistanceSport(w.sport);
    const segTableRowsHtml = hasSegs ? w.segments.map((s, idx) => {
      const st = SEGMENT_TYPES[s.type] || SEGMENT_TYPES.steady;
      const segSec = s.durationSec || Math.round((Number(s.durationMin) || 0) * 60);
      const segDist = (showSegDist && s.distanceKm)
        ? (isSwimSport(w.sport) ? `${Math.round(s.distanceKm * 1000)} м` : `${s.distanceKm} км`)
        : '—';
      const segPace = showSegDist ? (formatSegmentPace(segSec, s.distanceKm, w.sport) || '—') : '';
      return `
        <tr class="border-t border-slate-100 first:border-t-0">
          <td class="py-1.5 px-2.5 text-[11px] text-slate-400 font-medium w-7">${idx + 1}.</td>
          <td class="py-1.5 px-2 text-xs font-medium text-slate-800">${escapeHtml(s.name)}</td>
          <td class="py-1.5 px-2"><span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${st.badge}">${st.label}</span></td>
          <td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${formatSegDuration(s)}</td>
          ${showSegDist ? `<td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${segDist}</td><td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${segPace}</td>` : ''}
          <td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${s.hrAvg ? `${s.hrAvg}` : '—'}</td>
          <td class="py-1.5 px-2.5 text-xs font-semibold text-slate-800 text-right whitespace-nowrap">${isPend ? `<button type="button" data-rpe-pick-seg="${w.id}" data-seg-idx="${idx}" class="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md transition cursor-pointer ${s.rpe ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200' : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'}"><span>${s.rpe ? s.rpe : 'нет'}</span><i data-lucide="chevron-down" class="w-3 h-3 opacity-60"></i></button>` : (s.rpe ? `${s.rpe}` : '<span class="text-slate-400">—</span>')}</td>
        </tr>
      `;
    }).join('') : '';
    const allSegPillsHtml = hasSegs ? w.segments.map((s, idx) => {
      const st = SEGMENT_TYPES[s.type] || SEGMENT_TYPES.steady;
      const segSec = s.durationSec || Math.round((Number(s.durationMin) || 0) * 60);
      const segDist = (showSegDist && s.distanceKm)
        ? (isSwimSport(w.sport) ? `${Math.round(s.distanceKm * 1000)} м` : `${s.distanceKm} км`)
        : '';
      const segPace = showSegDist ? formatSegmentPace(segSec, s.distanceKm, w.sport) : '';
      const metaParts = [formatSegDuration(s), segDist, segPace, s.hrAvg ? `${s.hrAvg} уд/м` : ''].filter(Boolean).join(' · ');
      return `<div class="py-2 px-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] space-y-1">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-slate-400 font-medium">${idx + 1}.</span>
            <span class="font-medium text-slate-800 truncate">${escapeHtml(s.name)}</span>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-medium ${st.badge} shrink-0">${st.label}</span>
          </div>
          <div class="shrink-0">
            ${isPend ? `<button type="button" data-rpe-pick-seg="${w.id}" data-seg-idx="${idx}" class="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-semibold rounded-md border ${s.rpe ? 'bg-white text-slate-800 border-slate-200' : 'bg-rose-50 text-rose-700 border-rose-200'}"><span>${s.rpe ? `RPE ${s.rpe}` : 'RPE —'}</span><i data-lucide="chevron-down" class="w-2.5 h-2.5 opacity-60"></i></button>` : `<span class="font-semibold text-slate-800">${s.rpe ? `RPE ${s.rpe}` : '—'}</span>`}
          </div>
        </div>
        <div class="text-[11px] text-slate-500 pl-4">${metaParts}</div>
      </div>`;
    }).join('') : '';

    const wTime = extractStartTime(w);
    const wPace = formatSegmentPace(getWorkoutSec(w), w.distanceKm, w.sport);
    const wDistDisplay = (isDistanceSport(w.sport) && w.distanceKm)
      ? (isSwimSport(w.sport) ? `${Math.round(w.distanceKm * 1000)} м` : `${w.distanceKm} км`)
      : '—';
    tr.innerHTML = `
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap align-top">
        <div class="text-xs text-slate-500 font-medium">${formatDateDMY(w.date)}</div>
        <div class="text-[11px] text-slate-400">${wTime}</div>
      </td>
      <td class="py-3 px-2 lg:px-3 align-top overflow-hidden">
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" data-action="rate" data-id="${w.id}" class="font-medium text-slate-900 text-left cursor-pointer">${escapeHtml(w.sport)}</button>
          ${hasSegs ? `<button type="button" data-toggle-seg="${w.id}" class="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition cursor-pointer shrink-0" title="Показать отсечки">${w.segments.length} отсечек <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3 h-3"></i></button>` : ''}
        </div>
        ${w.note ? `<div class="text-xs text-slate-500 mt-0.5 break-words whitespace-normal">${escapeHtml(w.note)}</div>` : ''}
      </td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-700 align-top">${w.durationMin} мин</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-700 align-top">${wDistDisplay}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-600 text-xs align-top">${wPace || '—'}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-700 align-top">${w.hrAvg ? `${w.hrAvg} / ${w.hrMax || '—'}` : '—'}</td>
      <td class="py-3 px-2 lg:px-3 align-top">${rpeBadge}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap font-bold align-top ${srpe !== null ? 'text-emerald-700' : 'text-slate-400'}">${srpe !== null ? `${srpe}` : '—'}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-sky-700 font-medium align-top">${hrTrimp !== null ? `${hrTrimp}` : '—'}</td>
      <td class="py-3 px-2 lg:px-3 text-right align-top">
        <div class="inline-flex flex-wrap items-center justify-end gap-1">
          <button type="button" data-action="rate" data-id="${w.id}" class="text-xs font-medium text-slate-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-slate-100 transition">Редактировать</button>
          <button type="button" data-action="delete" data-id="${w.id}" class="text-xs font-medium text-rose-600 hover:text-rose-800 px-2 py-1 rounded hover:bg-rose-50 transition">Удалить</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
    if (isExpanded) {
      const segTr = document.createElement('tr');
      segTr.className = 'bg-slate-50/80';
      segTr.innerHTML = `
        <td colspan="10" class="px-4 pb-3 pt-1">
          <div class="rounded-xl border border-slate-200 bg-white overflow-hidden max-w-3xl shadow-2xs">
            <table class="w-full text-left border-collapse">
              <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th class="py-1.5 px-2.5 font-semibold">#</th>
                  <th class="py-1.5 px-2 font-semibold">Отсечка</th>
                  <th class="py-1.5 px-2 font-semibold">Тип</th>
                  <th class="py-1.5 px-2 font-semibold">Время</th>
                  ${showSegDist ? '<th class="py-1.5 px-2 font-semibold">Дистанция</th><th class="py-1.5 px-2 font-semibold">Темп</th>' : ''}
                  <th class="py-1.5 px-2 font-semibold">ЧСС</th>
                  <th class="py-1.5 px-2.5 font-semibold text-right">RPE</th>
                </tr>
              </thead>
              <tbody>${segTableRowsHtml}</tbody>
            </table>
          </div>
        </td>
      `;
      tbody.appendChild(segTr);
    }
    if (mobCards) {
      const pluralSegs = (n) => {
        const m10 = n % 10, m100 = n % 100;
        if (m10 === 1 && m100 !== 11) return `${n} отсечка`;
        if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} отсечки`;
        return `${n} отсечек`;
      };
      const mobStatusHtml = isPend
        ? ((hasSegs && ratedSegs > 0)
          ? `<span class="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">Отсечки: ${ratedSegs}/${w.segments.length}</span>`
          : `<span class="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">Без RPE</span>`)
        : '';

      const card = document.createElement('div');
      card.className = 'p-4 space-y-3';
      card.innerHTML = `
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <button type="button" data-action="rate" data-id="${w.id}" class="font-semibold text-[15px] text-slate-900 leading-snug text-left cursor-pointer">${escapeHtml(w.sport)}</button>
            ${w.note ? `<div class="text-xs text-slate-500 mt-0.5 line-clamp-2 break-words" title="${escapeHtml(w.note)}">${escapeHtml(w.note)}</div>` : ''}
          </div>
          <div class="text-right shrink-0 flex flex-col items-end gap-1">
            <div class="text-xs text-slate-400 whitespace-nowrap tabular-nums">${formatDateDMY(w.date)} · ${wTime}</div>
            ${mobStatusHtml}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-slate-700">
          <span class="inline-flex items-center gap-1.5"><i data-lucide="clock" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${w.durationMin} мин</span></span>
          ${(isDistanceSport(w.sport) && w.distanceKm) ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="route" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${wDistDisplay}</span></span>` : ''}
          ${wPace ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="gauge" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${wPace}</span></span>` : ''}
          ${w.hrAvg ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="heart-pulse" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${w.hrAvg}${w.hrMax ? ` / ${w.hrMax}` : ''} уд</span></span>` : ''}
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div class="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2">
            <div class="text-[10px] font-medium text-emerald-700">sRPE</div>
            <div class="text-sm font-bold ${srpe !== null ? 'text-emerald-700' : 'text-slate-400'} mt-0.5">${srpe !== null ? srpe : '—'}</div>
          </div>
          ${isPend
            ? `<button type="button" data-rpe-pick-workout="${w.id}" class="text-left rounded-xl bg-rose-50/70 border-rose-200 border px-3 py-2 transition hover:border-rose-300">
                <div class="text-[10px] font-medium text-rose-600 flex items-center justify-between"><span>RPE</span><i data-lucide="chevron-down" class="w-3 h-3 opacity-70"></i></div>
                <div class="text-sm font-bold text-rose-700 mt-0.5">Оценить</div>
              </button>`
            : `<div class="rounded-xl bg-slate-50/80 border border-slate-200/80 px-3 py-2">
                <div class="text-[10px] font-medium text-slate-400">RPE</div>
                <div class="text-sm font-bold text-slate-800 mt-0.5">${effRpe !== null ? `${effRpe} / 10` : '—'}</div>
              </div>`}
          <div class="rounded-xl bg-sky-50/70 border border-sky-200/70 px-3 py-2">
            <div class="text-[10px] font-medium text-sky-700">HR TRIMP</div>
            <div class="text-sm font-bold ${hrTrimp !== null ? 'text-sky-700' : 'text-slate-400'} mt-0.5">${hrTrimp !== null ? hrTrimp : '—'}</div>
          </div>
        </div>
        ${isExpanded ? `<div class="space-y-1.5">${allSegPillsHtml}</div>` : ''}
        <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div>
            ${hasSegs ? `<button type="button" data-toggle-seg="${w.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition">
              <span>${pluralSegs(w.segments.length)}</span>
              <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3.5 h-3.5"></i>
            </button>` : ''}
          </div>
          <div class="flex items-center gap-1 ml-auto">
            <button type="button" data-action="rate" data-id="${w.id}" class="${isPend ? 'px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg' : 'text-xs font-medium text-slate-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-slate-100'} transition">${isPend ? (hasSegs && ratedSegs > 0 ? 'Дооценить' : 'Оценить') : 'Редактировать'}</button>
            <button type="button" data-action="delete" data-id="${w.id}" class="text-xs font-medium text-rose-600 hover:text-rose-800 px-2 py-1 rounded hover:bg-rose-50 transition">Удалить</button>
          </div>
        </div>
      `;
      mobCards.appendChild(card);
    }
  }

  const bindSegToggles = (root) => {
    if (!root) return;
    root.querySelectorAll('[data-toggle-seg]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-seg');
        expandedWorkoutSegId = (expandedWorkoutSegId === id) ? null : id;
        renderWorkoutsJournal();
        refreshIcons();
      });
    });
  };
  const openInlineRpePopover = (triggerEl, currentVal, onSelect) => {
    const pop = document.getElementById('inline-rpe-popover');
    if (!pop) return;
    const hasVal = currentVal !== null && currentVal !== undefined && currentVal !== '';
    pop.innerHTML = `
      <div class="text-[11px] font-semibold text-slate-500 px-1.5 pb-1 border-b border-slate-100 flex items-center justify-between">
        <span>Выберите RPE (1–10)</span>
        ${hasVal ? '<button type="button" data-pop-rpe="" class="text-[11px] font-semibold text-rose-600 hover:underline">Сбросить</button>' : ''}
      </div>
      <div class="grid grid-cols-1 gap-1 max-h-64 overflow-y-auto pt-1">
        ${RPE_SCALE.map(r => {
          const isSel = hasVal && Math.round(Number(currentVal)) === r.val;
          return `<button type="button" data-pop-rpe="${r.val}" class="w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center gap-2 border transition ${isSel ? 'ring-2 ring-emerald-500 font-bold ' + r.color : 'border-transparent hover:bg-slate-50 text-slate-700'}">
            <span class="w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 border ${r.color}">${r.val}</span>
            <span class="truncate">${r.short}</span>
          </button>`;
        }).join('')}
      </div>
    `;
    pop.classList.remove('hidden');
    const rect = triggerEl.getBoundingClientRect();
    const popW = 256;
    const popH = Math.min(310, pop.offsetHeight || 290);
    let left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left));
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 6);
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    const closePop = () => {
      pop.classList.add('hidden');
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
      window.removeEventListener('scroll', closePop, true);
    };
    const onDocClick = (ev) => {
      if (!pop.contains(ev.target) && !triggerEl.contains(ev.target)) closePop();
    };
    const onEsc = (ev) => { if (ev.key === 'Escape') closePop(); };
    setTimeout(() => {
      document.addEventListener('mousedown', onDocClick);
      document.addEventListener('keydown', onEsc);
      window.addEventListener('scroll', closePop, true);
    }, 0);

    pop.querySelectorAll('[data-pop-rpe]').forEach(btn => {
      btn.addEventListener('click', () => {
        const raw = btn.getAttribute('data-pop-rpe');
        const val = raw ? parseInt(raw, 10) : null;
        closePop();
        onSelect(val);
      });
    });
  };

  const bindInlineRpeSelects = (root) => {
    if (!root) return;
    root.querySelectorAll('[data-rpe-pick-workout]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-rpe-pick-workout');
        const w = workouts.find(x => x.id === id);
        if (!w) return;
        const hasSegs = Array.isArray(w.segments) && w.segments.length > 0;
        const curEff = calcEffectiveRpe(w);
        openInlineRpePopover(btn, isWorkoutPending(w) ? null : curEff, (val) => {
          if (hasSegs) {
            if (val !== null) {
              w.rpeMode = 'overall';
              w.rpe = val;
            } else {
              w.rpeMode = 'segments';
              w.rpe = null;
              w.segments.forEach(s => { s.rpe = null; });
            }
          } else {
            w.rpe = val;
          }
          saveState();
          renderAll();
          showToast(val ? `Общий RPE ${val} сохранён` : 'Оценка RPE сброшена', val ? 'success' : 'info');
        });
      });
    });
    root.querySelectorAll('[data-rpe-pick-seg]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-rpe-pick-seg');
        const segIdx = parseInt(btn.getAttribute('data-seg-idx'), 10);
        const w = workouts.find(x => x.id === id);
        if (!w || !Array.isArray(w.segments) || !w.segments[segIdx]) return;
        openInlineRpePopover(btn, w.segments[segIdx].rpe, (val) => {
          w.segments[segIdx].rpe = val;
          w.rpeMode = 'segments';
          const allRated = w.segments.every(s => s.rpe !== null && s.rpe !== undefined && s.rpe !== '');
          w.rpe = allRated ? calcEffectiveRpe(w) : null;
          expandedWorkoutSegId = w.id;
          saveState();
          renderAll();
          if (allRated) showToast('Все отсечки оценены — sRPE пересчитан', 'success');
        });
      });
    });
  };
  bindSegToggles(tbody);
  bindSegToggles(mobCards);
  bindInlineRpeSelects(tbody);
  bindInlineRpeSelects(mobCards);
  refreshIcons();

  tbody.querySelectorAll('[data-action="rate"]').forEach(btn => {
    btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-id')));
  });
  if (mobCards) {
    mobCards.querySelectorAll('[data-action="rate"]').forEach(btn => {
      btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-id')));
    });
    mobCards.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const wObj = workouts.find(w => w.id === id);
        const label = wObj ? `${wObj.sport} (${formatDateDMY(wObj.date)} · ${extractStartTime(wObj)})` : 'тренировку';
        openConfirmModal(
          'Удалить тренировку?',
          `Вы действительно хотите удалить тренировку «${label}»? Это действие нельзя отменить.`,
          'Да, удалить',
          () => {
            workouts = workouts.filter(w => w.id !== id);
            saveState();
            renderAll();
            showToast('Тренировка удалена');
          }
        );
      });
    });
  }
  tbody.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const wObj = workouts.find(w => w.id === id);
      const label = wObj ? `${wObj.sport} (${formatDateDMY(wObj.date)} · ${extractStartTime(wObj)})` : 'тренировку';
      openConfirmModal(
        'Удалить тренировку?',
        `Вы действительно хотите удалить тренировку «${label}»? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          workouts = workouts.filter(w => w.id !== id);
          saveState();
          renderAll();
          showToast('Тренировка удалена');
        }
      );
    });
  });
}

function openDayDetailModal(ds) {
  const dayWorkouts = workouts.filter(w => w.date === ds);
  const dayPhys = hrvLogs.find(h => h.date === ds);
  const dayHp = hooperLogs.find(h => h.date === ds);
  const dayTags = dayTagsMap[ds] || [];
  document.getElementById('day-detail-title').textContent = `Сводка за ${formatDateDMY(ds)}`;

  const wHtml = dayWorkouts.length
    ? dayWorkouts.map(w => {
        const srpeVal = calcSessionRpe(w);
        const trimpVal = calcBanisterTrimp(w);
        return `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center gap-3">
          <div class="min-w-0">
            <div class="font-semibold text-slate-900">${escapeHtml(w.sport)}</div>
            <div class="text-[11px] text-slate-500">${w.durationMin} мин${w.hrAvg ? ` · ${w.hrAvg} уд/м` : ''}${w.note ? ` · ${escapeHtml(w.note)}` : ''}</div>
          </div>
          <div class="text-right shrink-0 space-y-0.5">
            <div class="text-xs font-bold ${srpeVal !== null ? 'text-emerald-700' : 'text-slate-400'} whitespace-nowrap">${srpeVal !== null ? `sRPE ${srpeVal}` : 'Без RPE'}</div>
            <div class="text-[11px] font-semibold ${trimpVal !== null ? 'text-sky-700' : 'text-slate-400'} whitespace-nowrap">${trimpVal !== null ? `TRIMP ${trimpVal}` : 'TRIMP —'}</div>
          </div>
        </div>`;
      }).join('')
    : '<div class="text-slate-400">День отдыха (тренировок нет)</div>';

  const physStr = dayPhys
    ? `${(!profile.hrvPaused && dayPhys.rmssd) ? `HRV: <strong>${dayPhys.rmssd} мс</strong>` : ''}${dayPhys.hrRest ? `${(!profile.hrvPaused && dayPhys.rmssd) ? ' · ' : ''}Утр. ЧСС: <strong>${dayPhys.hrRest} уд/м</strong>` : ''}`
    : 'Нет замера';
  const hpStr = dayHp
    ? `<strong>${dayHp.total} / 28</strong> (Сон ${dayHp.sleep}, Уст. ${dayHp.fatigue}, Стр. ${dayHp.stress}, Мышцы ${dayHp.soreness})`
    : 'Нет оценки';

  document.getElementById('day-detail-body').innerHTML = `
    <div class="space-y-1.5"><div class="font-semibold text-slate-600 uppercase text-[10px]">Тренировки</div>${wHtml}</div>
    <div class="grid grid-cols-1 gap-1.5 pt-2 border-t border-slate-100">
      <div><span class="text-slate-500">Восстановление:</span> ${physStr || 'Нет данных'}</div>
      <div><span class="text-slate-500">Индекс Хупера:</span> ${hpStr}</div>
      ${dayTags.length ? `<div class="flex flex-wrap gap-1 pt-1">${dayTags.map(t => `<span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
    </div>
  `;
  document.getElementById('modal-day-detail').classList.remove('hidden');
  refreshIcons();
}

function renderLoadHeatmap() {
  const grid = document.getElementById('load-heatmap-grid');
  const mobWrap = document.getElementById('load-heatmap-mobile');
  if (!grid) return;
  grid.innerHTML = '';
  if (mobWrap) mobWrap.innerHTML = '';
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  let weekSrpe = 0, weekTrimp = 0, weekDist = 0, weekTime = 0;
  let dayInWeek = 0;
  let weekDaysBuf = [];

  for (let i = 27; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const ds = toLocalDateStr(d);
    const dayWorkouts = filteredW.filter(w => w.date === ds);
    const dayLoad = dayWorkouts
      .filter(w => calcSessionRpe(w) !== null)
      .reduce((acc, w) => acc + calcSessionRpe(w), 0);
    const dayTrimp = Math.round(dayWorkouts.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    const dayDist = Math.round(dayWorkouts.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    const dayTime = Math.round(dayWorkouts.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));

    weekSrpe += dayLoad;
    weekTrimp += dayTrimp;
    weekDist = Math.round((weekDist + dayDist) * 10) / 10;
    weekTime += dayTime;

    const isVolMode = calendarMetric === 'vol';
    const hasActivity = isVolMode ? (dayTime > 0 || dayDist > 0) : (dayLoad > 0 || dayTrimp > 0);

    let cls = 'bg-slate-100 text-slate-500 border-slate-200';
    if (hasActivity) {
      if (isVolMode) {
        if (dayTime >= 110 || dayDist >= 18) cls = 'bg-rose-500 text-white border-rose-600';
        else if (dayTime >= 75 || dayDist >= 11) cls = 'bg-amber-400 text-amber-950 border-amber-500';
        else if (dayTime >= 45 || dayDist >= 6) cls = 'bg-emerald-400 text-emerald-950 border-emerald-500';
        else cls = 'bg-emerald-200 text-emerald-900 border-emerald-300';
      } else {
        if (dayLoad > 700 || dayTrimp > 220) cls = 'bg-rose-500 text-white border-rose-600';
        else if (dayLoad >= 450 || dayTrimp >= 140) cls = 'bg-amber-400 text-amber-950 border-amber-500';
        else if (dayLoad >= 250 || dayTrimp >= 80) cls = 'bg-emerald-400 text-emerald-950 border-emerald-500';
        else cls = 'bg-emerald-200 text-emerald-900 border-emerald-300';
      }
    }

    const primaryValHtml = !hasActivity
      ? '—'
      : (isVolMode
        ? `${dayTime}<span class="font-normal opacity-80"> мин</span>`
        : `${dayLoad > 0 ? dayLoad : '—'}`);
    const secondaryValHtml = !hasActivity
      ? '&nbsp;'
      : (isVolMode
        ? (dayDist > 0 ? `${dayDist}<span class="font-normal opacity-80"> км</span>` : '—')
        : `${dayTrimp > 0 ? dayTrimp : '—'}`);

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `rounded-xl border py-1.5 px-1 sm:py-2 sm:px-2 text-center transition hover:brightness-95 active:opacity-90 cursor-pointer flex flex-col justify-center ${cls}`;
    cell.title = `${ds}: ${dayTime} мин · ${dayDist} км · sRPE ${dayLoad} · HR TRIMP ${dayTrimp} (нажмите для деталей)`;
    cell.addEventListener('click', () => openDayDetailModal(ds));
    cell.innerHTML = `
      <div class="text-[10px] sm:text-[11px] font-medium opacity-75 leading-tight mb-1">${ds.slice(8)}.${ds.slice(5, 7)}</div>
      <div class="text-[10px] sm:text-xs font-semibold tabular-nums leading-snug whitespace-nowrap truncate">${primaryValHtml}</div>
      <div class="text-[10px] sm:text-xs font-semibold tabular-nums leading-snug whitespace-nowrap truncate">${secondaryValHtml}</div>
    `;
    grid.appendChild(cell);
    weekDaysBuf.push({ ds, cls, hasActivity, dayTime, dayDist, dayLoad, dayTrimp });

    dayInWeek++;
    if (dayInWeek === 7) {
      const sumCell = document.createElement('div');
      sumCell.className = 'rounded-xl border border-emerald-200 bg-emerald-50/70 py-1.5 px-1 sm:py-2 sm:px-2 text-center flex flex-col justify-center';
      const sumLine1 = isVolMode
        ? `${weekTime}<span class="font-normal text-emerald-700"> мин</span>`
        : `${weekSrpe}`;
      const sumLine2 = isVolMode
        ? `${weekDist.toFixed(1)}<span class="font-normal text-emerald-700"> км</span>`
        : `${weekTrimp}`;
      sumCell.title = `Итог за неделю: ${weekTime} мин · ${weekDist.toFixed(1)} км · sRPE ${weekSrpe} · HR TRIMP ${weekTrimp}`;
      sumCell.innerHTML = `
        <div class="text-[10px] sm:text-[11px] font-medium text-emerald-700 leading-tight mb-1">Итого</div>
        <div class="text-[10px] sm:text-xs font-bold text-emerald-900 tabular-nums leading-snug whitespace-nowrap truncate">${sumLine1}</div>
        <div class="text-[10px] sm:text-xs font-bold text-emerald-900 tabular-nums leading-snug whitespace-nowrap truncate">${sumLine2}</div>
      `;
      grid.appendChild(sumCell);

      if (mobWrap && weekDaysBuf.length === 7) {
        const wStart = `${weekDaysBuf[0].ds.slice(8)}.${weekDaysBuf[0].ds.slice(5, 7)}`;
        const wEnd = `${weekDaysBuf[6].ds.slice(8)}.${weekDaysBuf[6].ds.slice(5, 7)}`;
        const mobSumText = isVolMode
          ? `${weekTime} мин · ${weekDist.toFixed(1)} км`
          : `sRPE ${weekSrpe} · TRIMP ${weekTrimp}`;
        const wkCard = document.createElement('div');
        wkCard.className = 'rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5';
        const hdr = document.createElement('div');
        hdr.className = 'flex items-center justify-between gap-2 text-[11px] px-0.5';
        hdr.innerHTML = `
          <span class="font-medium text-slate-500">${wStart} – ${wEnd}</span>
          <span class="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full text-[10px] tabular-nums">${mobSumText}</span>
        `;
        const rowGrid = document.createElement('div');
        rowGrid.className = 'grid grid-cols-7 gap-1';
        weekDaysBuf.forEach(item => {
          const mBtn = document.createElement('button');
          mBtn.type = 'button';
          mBtn.className = `rounded-lg border py-1.5 px-0.5 text-center flex flex-col justify-center active:opacity-85 ${item.cls}`;
          mBtn.addEventListener('click', () => openDayDetailModal(item.ds));
          const mVal1 = !item.hasActivity ? '—' : (isVolMode ? `${item.dayTime}` : `${item.dayLoad > 0 ? item.dayLoad : '—'}`);
          const mVal2 = !item.hasActivity ? '&nbsp;' : (isVolMode ? (item.dayDist > 0 ? `${item.dayDist}` : '—') : `${item.dayTrimp > 0 ? item.dayTrimp : '—'}`);
          mBtn.innerHTML = `
            <div class="text-[9px] font-medium opacity-75 leading-tight mb-0.5">${item.ds.slice(8)}.${item.ds.slice(5, 7)}</div>
            <div class="text-[10px] font-semibold tabular-nums leading-tight truncate">${mVal1}</div>
            <div class="text-[10px] font-semibold tabular-nums leading-tight truncate">${mVal2}</div>
          `;
          rowGrid.appendChild(mBtn);
        });
        wkCard.appendChild(hdr);
        wkCard.appendChild(rowGrid);
        mobWrap.appendChild(wkCard);
      }

      weekSrpe = 0; weekTrimp = 0; weekDist = 0; weekTime = 0;
      dayInWeek = 0;
      weekDaysBuf = [];
    }
  }
  refreshIcons();
}


function renderZonesSummary() {
  const barEl = document.getElementById('zones-summary-bar');
  const legEl = document.getElementById('zones-summary-legend');
  const polEl = document.getElementById('zones-summary-polar');
  const badgeEl = document.getElementById('zones-summary-badge');
  if (!barEl || !legEl || !polEl) return;

  const cutoff = isoDaysAgo(zoneSummaryDays - 1);
  const filteredW = getFilteredLoadWorkouts().filter(w => w.date >= cutoff);
  const totals = [0, 0, 0, 0, 0];
  filteredW.forEach(w => {
    const dist = getWorkoutZoneDistribution(w);
    if (Array.isArray(dist) && dist.length === 5) {
      for (let i = 0; i < 5; i++) totals[i] += (Number(dist[i]) || 0);
    }
  });
  const totalMin = totals.reduce((a, b) => a + b, 0);
  const colors = ['bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-500'];
  const dotColors = ['bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-500'];

  const barView = document.getElementById('zones-bar-view');
  const chartView = document.getElementById('zones-chart-view');
  if (barView) barView.classList.toggle('hidden', zonesViewMode !== 'bar');
  if (chartView) chartView.classList.toggle('hidden', zonesViewMode !== 'chart');

  if (totalMin <= 0) {
    barEl.innerHTML = '<div class="w-full h-full bg-slate-200/70"></div>';
    legEl.innerHTML = '';
    if (chartZonesDoughnut) { chartZonesDoughnut.destroy(); chartZonesDoughnut = null; }
    polEl.innerHTML = '<span class="text-slate-400">Нет данных с пульсом за выбранный период</span>';
    if (badgeEl) {
      badgeEl.textContent = 'Нет данных';
      badgeEl.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500';
    }
    return;
  }

  const pcts = totals.map(v => Math.round((v / totalMin) * 100));
  barEl.innerHTML = totals.map((v, i) => v > 0
    ? `<div class="${colors[i]} h-full transition-all" style="width:${(v / totalMin) * 100}%" title="Z${i + 1}: ${Math.round(v)} мин (${pcts[i]}%)"></div>`
    : ''
  ).join('');

  legEl.innerHTML = totals.map((v, i) => `
    <div class="px-1 py-1.5 sm:p-1.5 rounded-lg bg-slate-50 border border-slate-200/80">
      <div class="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600"><span class="w-2 h-2 rounded-full ${dotColors[i]} shrink-0"></span>Z${i + 1}</div>
      <div class="text-xs font-bold text-slate-900 mt-0.5">${pcts[i]}%</div>
      <div class="text-[9.5px] sm:text-[10px] text-slate-500 whitespace-nowrap">${Math.round(v)} мин</div>
    </div>
  `).join('');

  const easyPct = Math.round(((totals[0] + totals[1]) / totalMin) * 100);
  const modPct = Math.round((totals[2] / totalMin) * 100);
  const hardPct = Math.max(0, 100 - easyPct - modPct);

  let statusLabel = 'Хороший баланс 80/20';
  let statusCls = 'bg-emerald-100 text-emerald-800';
  if (modPct >= 35) {
    statusLabel = 'Много «серой зоны» Z3';
    statusCls = 'bg-amber-100 text-amber-800';
  } else if (hardPct >= 30) {
    statusLabel = 'Высокая доля интенсивности';
    statusCls = 'bg-rose-100 text-rose-800';
  } else if (easyPct < 60) {
    statusLabel = 'Мало лёгкого объёма Z1–Z2';
    statusCls = 'bg-amber-100 text-amber-800';
  }
  if (badgeEl) {
    badgeEl.textContent = statusLabel;
    badgeEl.className = `text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusCls}`;
  }
  polEl.innerHTML = `
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span><strong class="text-emerald-700">Лёгкая (Z1–Z2):</strong> ${easyPct}%</span>
      <span><strong class="text-amber-700">Умеренная (Z3):</strong> ${modPct}%</span>
      <span><strong class="text-rose-700">Тяжёлая (Z4–Z5):</strong> ${hardPct}%</span>
    </div>
  `;

  const doughnutCanvas = document.getElementById('chart-zones-doughnut');
  if (doughnutCanvas && zonesViewMode === 'chart') {
    if (chartZonesDoughnut) chartZonesDoughnut.destroy();
    chartZonesDoughnut = new Chart(doughnutCanvas, {
      type: 'doughnut',
      data: {
        labels: totals.map((v, i) => `Z${i + 1} (${pcts[i]}%)`),
        datasets: [{
          data: totals.map(v => Math.round(v)),
          backgroundColor: ['#38bdf8', '#10b981', '#fbbf24', '#f97316', '#f43f5e'],
          borderWidth: 2,
          borderColor: document.documentElement.classList.contains('dark') ? '#162032' : '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '58%',
        animation: { duration: 220 },
        plugins: {
          legend: {
            position: 'right',
            labels: { boxWidth: 10, padding: 10, font: { size: 11 } }
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const idx = ctx.dataIndex;
                return `Z${idx + 1}: ${Math.round(totals[idx])} мин (${pcts[idx]}%)`;
              }
            }
          }
        }
      }
    });
  }
}

function renderWeightLoadChart() {
  updateWeightStatusBadges([...weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  const canvas = document.getElementById('chart-weight-load');
  if (!canvas) return;
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  const dates = [];
  for (let i = weightLoadDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateStr(d));
  }

  const loadSeries = dates.map(ds => {
    const dayW = filteredW.filter(w => w.date === ds);
    return dayW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
  });
  const weightSeries = dates.map(ds => {
    const item = weightLogs.find(x => x.date === ds);
    return (item && item.weight !== null && item.weight !== undefined) ? item.weight : null;
  });
  const fatSeries = dates.map(ds => {
    const item = weightLogs.find(x => x.date === ds);
    return (item && item.bodyFat !== null && item.bodyFat !== undefined) ? item.bodyFat : null;
  });

  const maxWLoad = Math.max(...loadSeries, 10);
  const yWLoadMax = Math.ceil((maxWLoad * 1.15) / 10) * 10;
  const validW = weightSeries.filter(v => v !== null && !isNaN(v));
  const wMin = validW.length ? Math.floor((Math.min(...validW) - 0.8) * 2) / 2 : 65;
  const wMax = validW.length ? Math.ceil((Math.max(...validW) + 0.8) * 2) / 2 : 80;
  const validF = fatSeries.filter(v => v !== null && !isNaN(v));
  const fMin = validF.length ? Math.max(0, Math.floor(Math.min(...validF) - 1)) : 8;
  const fMax = validF.length ? Math.ceil(Math.max(...validF) + 1) : 25;

  if (chartWeightLoad) chartWeightLoad.destroy();
  chartWeightLoad = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: dates.map(ds => ds.slice(5)),
      datasets: [
        {
          label: 'Нагрузка sRPE',
          data: loadSeries,
          backgroundColor: 'rgba(16, 185, 129, 0.35)',
          borderRadius: 4,
          yAxisID: 'y',
          order: 3
        },
        {
          label: 'Вес (кг)',
          data: weightSeries,
          type: 'line',
          borderColor: '#0284c7',
          backgroundColor: 'rgba(2, 132, 199, 0.12)',
          pointBackgroundColor: '#0284c7',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y1',
          order: 1
        },
        {
          label: '% жира',
          data: fatSeries,
          type: 'line',
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.1)',
          pointBackgroundColor: '#6366f1',
          borderWidth: 2,
          borderDash: [4, 4],
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3,
          yAxisID: 'y2',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      transitions: {
        hide: { animations: { y: { duration: 0 }, base: { duration: 0 } } },
        show: { animations: { y: { duration: 180 }, base: { duration: 0 } } }
      },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        }
      },
      scales: {
        y: { min: 0, max: yWLoadMax, position: 'left', title: { display: true, text: 'sRPE' } },
        y1: {
          position: 'right',
          min: wMin,
          max: wMax,
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Вес (кг)' }
        },
        y2: {
          display: false,
          min: fMin,
          max: fMax
        }
      }
    }
  });
}

function renderLoadResponseChart() {
  const canvas = document.getElementById('chart-load-response');
  if (!canvas) return;
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  const dates = [];
  for (let i = responseChartDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateStr(d));
  }

  const loadMetaMap = {
    srpe:  { label: 'Нагрузка sRPE', axis: 'sRPE', color: 'rgba(16, 185, 129, 0.72)' },
    trimp: { label: 'HR TRIMP', axis: 'TRIMP', color: 'rgba(2, 132, 199, 0.72)' },
    dist:  { label: 'Объём (км)', axis: 'км', color: 'rgba(14, 165, 233, 0.72)' },
    time:  { label: 'Время (мин)', axis: 'мин', color: 'rgba(13, 148, 136, 0.72)' }
  };
  const lm = loadMetaMap[responseLoadMetric] || loadMetaMap.srpe;
  const loadSeries = dates.map(ds => {
    const dayW = filteredW.filter(w => w.date === ds);
    if (responseLoadMetric === 'trimp') {
      return Math.round(dayW.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    }
    if (responseLoadMetric === 'dist') {
      return Math.round(dayW.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    }
    if (responseLoadMetric === 'time') {
      return Math.round(dayW.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));
    }
    return dayW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
  });
  const isRhrMode = !!profile.hrvPaused;
  const rhrList = isRhrMode ? getCombinedRhrSeries() : [];

  const physSeries = dates.map(ds => {
    if (isRhrMode) {
      const item = rhrList.find(x => x.date === ds);
      return item ? item.hrRest : null;
    }
    const item = hrvLogs.find(h => h.date === ds);
    return item ? item.rmssd : null;
  });
  const hooperSeries = dates.map(ds => {
    const item = hooperLogs.find(h => h.date === ds);
    return item ? item.total : null;
  });
  const maxRespLoad = Math.max(...loadSeries, 5);
  const yRespMax = maxRespLoad <= 50 ? Math.ceil((maxRespLoad * 1.15) / 5) * 5 : Math.ceil((maxRespLoad * 1.15) / 10) * 10;
  const validPhys = physSeries.filter(v => v !== null && !isNaN(v));
  const physMin = validPhys.length ? Math.max(0, Math.floor(Math.min(...validPhys) - 4)) : 40;
  const physMax = validPhys.length ? Math.ceil(Math.max(...validPhys) + 4) : 90;

  if (chartLoadResponse) chartLoadResponse.destroy();
  chartLoadResponse = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: dates.map(ds => ds.slice(5)),
      datasets: [
        {
          label: lm.label,
          data: loadSeries,
          backgroundColor: lm.color,
          borderRadius: 5,
          yAxisID: 'y',
          order: 3
        },
        {
          label: isRhrMode ? 'ЧСС покоя (уд/м)' : 'HRV (мс)',
          data: physSeries,
          type: 'line',
          borderColor: isRhrMode ? '#0284c7' : '#4f46e5',
          backgroundColor: isRhrMode ? 'rgba(2, 132, 199, 0.12)' : 'rgba(79, 70, 229, 0.12)',
          pointBackgroundColor: isRhrMode ? '#0284c7' : '#4f46e5',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y1',
          order: 1
        },
        {
          label: 'Индекс Хупера',
          data: hooperSeries,
          type: 'line',
          borderColor: '#d97706',
          backgroundColor: 'rgba(217, 119, 6, 0.12)',
          pointBackgroundColor: '#d97706',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y2',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      transitions: {
        hide: { animations: { y: { duration: 0 }, base: { duration: 0 } } },
        show: { animations: { y: { duration: 180 }, base: { duration: 0 } } }
      },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        },
        tooltip: {
          callbacks: {
            afterBody(items) {
              if (!items || !items.length) return '';
              const ds = dates[items[0].dataIndex];
              const tags = dayTagsMap[ds];
              return (tags && tags.length) ? `Теги дня: ${tags.join(', ')}` : '';
            }
          }
        }
      },
      scales: {
        y: { min: 0, max: yRespMax, position: 'left', title: { display: true, text: lm.axis } },
        y1: {
          display: true,
          position: 'right',
          min: physMin,
          max: physMax,
          grid: { drawOnChartArea: false },
          title: { display: true, text: isRhrMode ? 'ЧСС покоя (уд/м)' : 'HRV (мс)' }
        },
        y2: {
          display: false,
          min: 0,
          max: 28
        }
      }
    }
  });
}

function renderHooperTagsGrid() {
  const grid = document.getElementById('hp-tags-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (const tag of AVAILABLE_DAY_TAGS) {
    const active = selectedHooperTags.includes(tag);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = active
      ? 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-600 text-white border border-amber-700 transition'
      : 'px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition';
    btn.textContent = tag;
    btn.addEventListener('click', () => {
      if (selectedHooperTags.includes(tag)) selectedHooperTags = selectedHooperTags.filter(t => t !== tag);
      else selectedHooperTags.push(tag);
      renderHooperTagsGrid();
    });
    grid.appendChild(btn);
  }
}

function renderCheckinTagsGrid() {
  const grid = document.getElementById('ci-tags-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (const tag of AVAILABLE_DAY_TAGS) {
    const active = selectedCheckinTags.includes(tag);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = active
      ? 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-600 text-white border border-amber-700 transition'
      : 'px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition';
    btn.textContent = tag;
    btn.addEventListener('click', () => {
      if (selectedCheckinTags.includes(tag)) selectedCheckinTags = selectedCheckinTags.filter(t => t !== tag);
      else selectedCheckinTags.push(tag);
      renderCheckinTagsGrid();
    });
    grid.appendChild(btn);
  }
}

function buildWeeklyReportHtml() {
  const m = computeMetrics();
  const cutoff7 = isoDaysAgo(6);
  const weekWorkouts = workouts.filter(w => w.date >= cutoff7).sort((a, b) => a.date.localeCompare(b.date));
  const weekHrv = hrvLogs.filter(h => h.date >= cutoff7 && h.rmssd !== null && h.rmssd !== undefined);
  const avgRmssd = weekHrv.length ? (weekHrv.reduce((a, b) => a + b.rmssd, 0) / weekHrv.length).toFixed(1) : '—';
  const weekRhr = getCombinedRhrSeries().filter(x => x.date >= cutoff7);
  const avgRhr = weekRhr.length ? (weekRhr.reduce((a, b) => a + b.hrRest, 0) / weekRhr.length).toFixed(1) : '—';
  const weekHp = hooperLogs.filter(h => h.date >= cutoff7);
  const avgHp = weekHp.length ? (weekHp.reduce((a, b) => a + b.total, 0) / weekHp.length).toFixed(1) : '—';

  const recentTags = [];
  for (let i = 6; i >= 0; i--) {
    const ds = isoDaysAgo(i);
    if (dayTagsMap[ds] && dayTagsMap[ds].length) recentTags.push(`${ds.slice(5)}: ${dayTagsMap[ds].join(', ')}`);
  }

  const rowsHtml = weekWorkouts.length
    ? weekWorkouts.map(w => `
        <tr class="border-b border-slate-200">
          <td class="py-1.5 pr-3 font-medium">${w.date}</td>
          <td class="py-1.5 pr-3">${escapeHtml(w.sport)}${w.segments && w.segments.length ? ` (${w.segments.length} отс.)` : ''}</td>
          <td class="py-1.5 pr-3">${w.durationMin} мин</td>
          <td class="py-1.5 pr-3">${w.hrAvg || '—'}</td>
          <td class="py-1.5 pr-3">${calcEffectiveRpe(w) ?? '—'}</td>
          <td class="py-1.5 font-bold">${calcSessionRpe(w) !== null ? `${calcSessionRpe(w)}` : '—'}</td>
        </tr>`).join('')
    : '<tr><td colspan="6" class="py-3 text-slate-400">Тренировок за последние 7 дней нет</td></tr>';

  return `
    <div class="space-y-4">
      <div class="flex items-start justify-between border-b border-slate-200 pb-3">
        <div>
          <h2 class="text-lg font-bold text-slate-900">Недельный отчёт спортсмена</h2>
          <p class="text-xs text-slate-500">${escapeHtml(currentUser.name)} · Период: ${cutoff7} — ${isoDaysAgo(0)}</p>
        </div>
        <div class="text-right text-xs text-slate-500">ЧСС покоя / макс: <strong>${profile.hrRest} / ${profile.hrMax}</strong></div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">Нагрузка 7 дн.</div><div class="text-lg font-bold">${m.weeklyLoad}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">ACWR / TSB</div><div class="text-lg font-bold">${m.acwr ? m.acwr.toFixed(2) : '—'} / ${m.tsb > 0 ? '+' + m.tsb : m.tsb}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">${profile.hrvPaused ? 'Средний утр. ЧСС' : 'Средний HRV'}</div><div class="text-lg font-bold">${profile.hrvPaused ? `${avgRhr} уд/м` : `${avgRmssd} мс`}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">Средний Хупер</div><div class="text-lg font-bold">${avgHp} / 28</div></div>
      </div>

      <div>
        <h4 class="text-xs font-bold uppercase text-slate-600 mb-2">Тренировки за неделю (${weekWorkouts.length})</h4>
        <div class="overflow-x-auto -mx-1 px-1">
          <table class="w-full text-left border-collapse text-xs">
            <thead><tr class="border-b-2 border-slate-300 text-slate-500 whitespace-nowrap"><th class="py-1.5 pr-3">Дата</th><th class="py-1.5 pr-3">Активность</th><th class="py-1.5 pr-3">Длит.</th><th class="py-1.5 pr-3">Ср. ЧСС</th><th class="py-1.5 pr-3">RPE</th><th class="py-1.5">sRPE</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>

      ${recentTags.length ? `<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs"><strong>Отмеченные факторы недели:</strong> ${escapeHtml(recentTags.join(' · '))}</div>` : ''}
    </div>
  `;
}

function renderLoadComparisonChart() {
  const rated = [...getFilteredLoadWorkouts()]
    .filter(w => calcSessionRpe(w) !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12);

  const labels1 = rated.map(w => `${w.date.slice(5)} (${w.sport.slice(0, 3)})`);
  const dataSrpe = rated.map(w => calcSessionRpe(w));
  const dataHrTrimp = rated.map(w => calcBanisterTrimp(w) || 0);

  if (chartCompare) chartCompare.destroy();
  chartCompare = new Chart(document.getElementById('chart-trimp-compare'), {
    type: 'line',
    data: {
      labels: labels1,
      datasets: [
        { label: 'sRPE', data: dataSrpe, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.12)', tension: 0.3, fill: false, pointRadius: 4, pointBackgroundColor: '#10b981', borderWidth: 2.5 },
        { label: 'HR TRIMP (Banister)', data: dataHrTrimp, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.12)', tension: 0.3, fill: false, pointRadius: 4, pointBackgroundColor: '#0284c7', borderWidth: 2.5 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 8 } },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        },
        tooltip: {
          callbacks: {
            afterLabel(ctx) {
              const w = rated[ctx.dataIndex];
              if (!w) return '';
              if (ctx.datasetIndex === 0) {
                const eff = calcEffectiveRpe(w);
                return eff !== null ? `Взвешенный RPE: ${eff} / 10` : '';
              }
              return '';
            }
          }
        }
      },
      scales: { y: { beginAtZero: true } }
    }
  });

  renderWeeklyChart();
}

function renderWeeklyChart() {
  const today = new Date();
  const weekLabels = [];
  const weekSums = [];
  const weekTrimp = [];
  const weekDists = [];
  const weekTimes = [];
  const filteredAll = getFilteredLoadWorkouts();
  for (let wIdx = weeklyChartCount - 1; wIdx >= 0; wIdx--) {
    const end = new Date(today);
    end.setDate(end.getDate() - wIdx * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const sStr = toLocalDateStr(start);
    const eStr = toLocalDateStr(end);
    const wkW = filteredAll.filter(w => w.date >= sStr && w.date <= eStr);
    const sum = wkW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
    const trimpSum = Math.round(wkW.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    const distSum = Math.round(wkW.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    const timeSum = Math.round(wkW.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));
    weekLabels.push(weeklyChartCount > 4 ? `${sStr.slice(8)}.${sStr.slice(5, 7)}` : `${sStr.slice(8)}.${sStr.slice(5, 7)}–${eStr.slice(8)}.${eStr.slice(5, 7)}`);
    weekSums.push(sum);
    weekTrimp.push(trimpSum);
    weekDists.push(distSum);
    weekTimes.push(timeSum);
  }

  if (chartWeekly) chartWeekly.destroy();
  const wkCfgMap = {
    time:  { label: 'Время (мин)', data: weekTimes, color: '#0d9488', fill: 'rgba(13, 148, 136, 0.18)', axis: 'мин' },
    dist:  { label: 'Объём (км)',  data: weekDists, color: '#0284c7', fill: 'rgba(2, 132, 199, 0.18)',  axis: 'км' },
    srpe:  { label: 'Нагрузка sRPE', data: weekSums, color: '#10b981', fill: 'rgba(16, 185, 129, 0.18)', axis: 'sRPE' },
    trimp: { label: 'HR TRIMP', data: weekTrimp, color: '#2563eb', fill: 'rgba(37, 99, 235, 0.18)', axis: 'HR TRIMP' }
  };
  const wkCfg = wkCfgMap[weeklyChartMode] || wkCfgMap.time;
  chartWeekly = new Chart(document.getElementById('chart-weekly-load'), {
    type: 'line',
    data: {
      labels: weekLabels,
      datasets: [{
        label: wkCfg.label,
        data: wkCfg.data,
        borderColor: wkCfg.color,
        backgroundColor: wkCfg.fill,
        pointBackgroundColor: wkCfg.color,
        borderWidth: 2.5,
        pointRadius: 4,
        pointHoverRadius: 6,
        tension: 0.35,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label(ctx) {
              const val = ctx.parsed.y || 0;
              if (weeklyChartMode === 'time') {
                const h = Math.floor(val / 60), r = val % 60;
                return `Время: ${h > 0 ? `${h} ч ${String(r).padStart(2, '0')} мин` : `${r} мин`} (${val} мин)`;
              }
              if (weeklyChartMode === 'dist') return `Объём: ${val} км`;
              if (weeklyChartMode === 'trimp') return `HR TRIMP: ${val}`;
              return `sRPE: ${val}`;
            }
          }
        }
      },
      scales: { y: { beginAtZero: true, title: { display: true, text: wkCfg.axis, font: { size: 10 } } } }
    }
  });
}

// RPE Modal Logic (Segments + Overall)

// Restore tab from URL hash on reload (pull-to-refresh)
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    const t = _initialHashTab;
    if (!t || t === 'home' || !VALID_TABS.includes(t)) return;
    if (t === 'coach' && !(currentUser && currentUser.loggedIn && currentUser.role === 'coach')) return;
    if (t === 'profile' && !(currentUser && currentUser.loggedIn)) return;
    switchTab(t);
  }, 0);
});

window.addEventListener('hashchange', () => {
  const t = (window.location.hash || '').replace(/^#/, '') || 'home';
  if (!VALID_TABS.includes(t) || t === activeTab) return;
  if (t === 'coach' && !(currentUser && currentUser.loggedIn && currentUser.role === 'coach')) return;
  if (t === 'profile' && !(currentUser && currentUser.loggedIn)) return;
  switchTab(t);
});
