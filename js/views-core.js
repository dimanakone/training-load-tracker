// === views-core.js: Навигация, вкладки, Главная, модалка дня и общие хелперы рендера ===

const VALID_TABS = ['home', 'workouts', 'recovery', 'load', 'coach', 'profile'];
const _initialHashTab = (window.location.hash || '').replace(/^#/, '');

function upsertChart(existingChart, canvas, config) {
  if (!canvas) return existingChart || null;
  if (existingChart && existingChart.canvas === canvas && existingChart.config && existingChart.config.type === config.type) {
    existingChart.data = config.data;
    existingChart.options = config.options;
    existingChart.update('none');
    return existingChart;
  }
  if (existingChart) existingChart.destroy();
  return new Chart(canvas, config);
}

function collapseLoadCharts() {
  [
    ['btn-toggle-compare-chart', 'compare-chart-body', 'compare-chart-toggle-lbl', 'compare-chart-chevron'],
    ['btn-toggle-weekly-chart', 'weekly-chart-body', 'weekly-chart-toggle-lbl', 'weekly-chart-chevron'],
    ['btn-toggle-response-chart', 'response-chart-body', 'response-chart-toggle-lbl', 'response-chart-chevron'],
    ['btn-toggle-wload-chart', 'wload-chart-body', 'wload-chart-toggle-lbl', 'wload-chart-chevron']
  ].forEach(([btnId, bodyId, lblId, chevId]) => {
    const btn = document.getElementById(btnId);
    const body = document.getElementById(bodyId);
    const lbl = document.getElementById(lblId);
    const chev = document.getElementById(chevId);
    if (body) body.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (lbl) lbl.textContent = 'Показать';
    if (chev) chev.style.transform = '';
  });
}

function collapseProfileFaq() {
  const btn = document.getElementById('btn-toggle-faq');
  const body = document.getElementById('faq-body');
  const lbl = document.getElementById('faq-toggle-lbl');
  const chev = document.getElementById('faq-chevron');
  if (body) body.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  if (lbl) lbl.textContent = 'Показать';
  if (chev) chev.style.transform = '';
  document.querySelectorAll('.faq-tab-btn').forEach(b => {
    const act = b.getAttribute('data-faq-tab') === 'basics';
    b.setAttribute('aria-selected', act ? 'true' : 'false');
    b.className = act
      ? 'faq-tab-btn px-2.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-sm transition'
      : 'faq-tab-btn px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
  });
  document.querySelectorAll('[data-faq-panel]').forEach(p => {
    p.classList.toggle('hidden', p.getAttribute('data-faq-panel') !== 'basics');
  });
}

function switchTab(tabName) {
  if (!VALID_TABS.includes(tabName)) tabName = 'home';
  if (AppState.activeTab === 'load' && tabName !== 'load') collapseLoadCharts();
  if (AppState.activeTab === 'profile' && tabName !== 'profile') collapseProfileFaq();
  AppState.activeTab = tabName;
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
      ? 'nav-tab-btn px-2.5 lg:px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-900 shadow-sm transition inline-flex items-center gap-1.5'
      : 'nav-tab-btn px-2.5 lg:px-3.5 py-1.5 text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition inline-flex items-center gap-1.5';
  });
  document.querySelectorAll('.bottom-tab-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-bottom-tab') === tabName;
    btn.className = isAct
      ? 'bottom-tab-btn relative flex flex-col items-center justify-center py-1 rounded-lg text-emerald-700 font-semibold text-[10px]'
      : 'bottom-tab-btn relative flex flex-col items-center justify-center py-1 rounded-lg text-slate-500 font-medium text-[10px]';
  });
  // Render newly active tab lazily & update Chart.js canvases when visible
  if (tabName === 'home') {
    renderHome();
  } else if (tabName === 'workouts') {
    renderPendingRpe();
    renderWorkoutsJournal();
  } else if (tabName === 'load') {
    populateSportFilterOptions();
    renderKpis();
    renderLoadHeatmap();
    renderZonesSummary();
    requestAnimationFrame(() => {
      renderLoadComparisonChart();
      renderLoadResponseChart();
      renderWeightLoadChart();
      if (AppState.zonesViewMode === 'chart') renderZonesSummary();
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


let pendingConfirmAction = null;
function openConfirmModal(title, message, okLabel, onConfirm) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  document.getElementById('btn-confirm-ok').textContent = okLabel || 'Да, очистить';
  pendingConfirmAction = onConfirm;
  document.getElementById('modal-confirm').classList.remove('hidden');
  refreshIcons();
}

function getTodayCheckinMissing() {
  const today = isoDaysAgo(0);
  const todayPhysRow = AppState.hrvLogs.find(h => h.date === today);
  const hrvToday = (todayPhysRow && todayPhysRow.rmssd !== null && todayPhysRow.rmssd !== undefined) ? todayPhysRow : null;
  const hooperToday = AppState.hooperLogs.find(h => h.date === today);
  const rhrTodayVal = AppState.morningRhrMap[today] || (todayPhysRow && todayPhysRow.hrRest ? todayPhysRow.hrRest : null);
  const hrvSkippedToday = AppState.skippedHrvDates.includes(today);
  const physDone = AppState.profile.hrvPaused ? !!rhrTodayVal : (!!hrvToday || hrvSkippedToday);
  const missing = [];
  if (!physDone) missing.push(AppState.profile.hrvPaused ? 'утренний пульс покоя' : 'утренний HRV');
  if (!hooperToday) missing.push('Индекс Хупера');
  return { count: missing.length, items: missing };
}

function updateCheckinReminderDot() {
  const today = isoDaysAgo(0);
  const todayPhysRow = AppState.hrvLogs.find(h => h.date === today);
  const hrvToday = (todayPhysRow && todayPhysRow.rmssd !== null && todayPhysRow.rmssd !== undefined) ? todayPhysRow : null;
  const hooperToday = AppState.hooperLogs.find(h => h.date === today);
  const hrvPaused = !!AppState.profile.hrvPaused;
  const rhrTodayVal = AppState.morningRhrMap[today] || (todayPhysRow && todayPhysRow.hrRest ? todayPhysRow.hrRest : null);
  const hrvSkippedToday = AppState.skippedHrvDates.includes(today);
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
    : 'Утренний HRV учитывается вместе с ACWR и Индексом Хупера как один из ориентиров нагрузки и восстановления. Сам по себе показатель не определяет готовность. Если у вас нет датчика, режим «Без HRV» можно включить в Личном кабинете.');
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
  const recTabAlertIcon = document.getElementById('recovery-tab-alert-icon');
  const recTabAlertTitle = document.getElementById('recovery-tab-alert-title');
  const recTabAlertBadge = document.getElementById('recovery-tab-alert-badge');
  const recTabAlertText = document.getElementById('recovery-tab-alert-text');
  if (recTabAlert) {
    recTabAlert.classList.remove('hidden');
    if (missingCount === 0) {
      recTabAlert.className = 'bg-white rounded-2xl border border-slate-200 px-4 py-3.5 sm:px-5 shadow-sm transition';
      if (recTabAlertIcon) recTabAlertIcon.className = 'w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0';
      if (recTabAlertTitle) recTabAlertTitle.textContent = 'Утренний чек-ин заполнен';
      if (recTabAlertBadge) {
        recTabAlertBadge.textContent = '';
        recTabAlertBadge.className = 'hidden';
      }
      if (recTabAlertText) recTabAlertText.textContent = 'Все утренние показатели за сегодня внесены — статус готовности актуален.';
    } else {
      recTabAlert.className = 'bg-rose-50/60 rounded-2xl border-2 border-rose-300 px-4 py-3.5 sm:px-5 shadow-sm transition';
      if (recTabAlertIcon) recTabAlertIcon.className = 'w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0';
      if (recTabAlertTitle) recTabAlertTitle.textContent = 'Сегодня ещё не внесены утренние показатели';
      if (recTabAlertBadge) {
        recTabAlertBadge.textContent = `Осталось: ${missingCount}`;
        recTabAlertBadge.className = 'px-2.5 py-0.5 text-xs font-bold rounded-full bg-rose-600 text-white whitespace-nowrap shrink-0';
      }
      if (recTabAlertText) {
        const missingParts = [];
        if (!physDoneToday) missingParts.push(hrvPaused ? 'утренний пульс покоя' : 'утренний HRV');
        if (!hooperToday) missingParts.push('Индекс Хупера');
        recTabAlertText.textContent = `Осталось отметить: ${missingParts.join(' и ')} — кнопки в нужных блоках подсвечены ниже.`;
      }
    }
  }
  if (!list) return;

  const pendingCard = document.getElementById('recovery-pending-card');
  const openCiBtnDesk = document.getElementById('btn-open-checkin');
  const openCiBtnMob = document.getElementById('btn-open-checkin-mobile');
  const ciLblEls = document.querySelectorAll('.btn-open-checkin-lbl');
  if (missingCount === 0) {
    if (pendingCard) pendingCard.className = 'bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5 transition';
    if (badge) {
      badge.textContent = '';
      badge.className = 'hidden';
    }
    if (sub) sub.textContent = 'Все утренние показатели за сегодня внесены — статус готовности актуален.';
    if (iconBox) iconBox.className = 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0';
    if (openCiBtnDesk) openCiBtnDesk.className = 'btn-open-checkin-trigger hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition whitespace-nowrap shrink-0';
    if (openCiBtnMob) openCiBtnMob.className = 'btn-open-checkin-trigger sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition whitespace-nowrap';
    ciLblEls.forEach(el => { el.textContent = 'Обновить'; });
  } else {
    if (pendingCard) pendingCard.className = 'bg-rose-50/60 rounded-2xl border-2 border-rose-300 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5 transition';
    if (badge) {
      badge.textContent = `Осталось: ${missingCount}`;
      badge.className = 'hidden';
    }
    if (sub) sub.textContent = 'Не хватает данных за сегодня — заполните утренний чек-ин для точной оценки готовности.';
    if (iconBox) iconBox.className = 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0';
    if (openCiBtnDesk) openCiBtnDesk.className = 'btn-open-checkin-trigger hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition whitespace-nowrap shrink-0';
    if (openCiBtnMob) openCiBtnMob.className = 'btn-open-checkin-trigger sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition whitespace-nowrap';
    ciLblEls.forEach(el => { el.textContent = 'Пройти чек-ин'; });
  }

  const hrvCardHtml = hrvPaused
    ? (rhrTodayVal
      ? `<div class="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0 flex flex-col justify-between">
            <div class="text-xs font-semibold text-slate-800 flex items-center gap-1 min-w-0"><span class="text-emerald-600 font-bold shrink-0">✓</span><span class="truncate">Утр. ЧСС</span></div>
            <div class="text-[11px] text-slate-500 mt-0.5 truncate">${rhrTodayVal} уд/м</div>
          </div>`
      : `<div class="p-2.5 sm:p-3 rounded-xl bg-white border border-rose-200 min-w-0 flex flex-col justify-between">
            <div class="text-xs font-semibold text-slate-900 truncate">Утр. ЧСС</div>
            <div class="text-[11px] text-rose-600 mt-0.5 truncate">Не заполнено</div>
          </div>`)
    : hrvToday
      ? `<div class="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0 flex flex-col justify-between">
          <div class="text-xs font-semibold text-slate-800 flex items-center gap-1 min-w-0"><span class="text-emerald-600 font-bold shrink-0">✓</span><span class="truncate">Утренний HRV</span></div>
          <div class="text-[11px] text-slate-500 mt-0.5 truncate">${hrvToday.rmssd} мс${hrvToday.hrRest ? ` · ЧСС ${hrvToday.hrRest}` : ''}</div>
        </div>`
      : hrvSkippedToday
        ? `<div class="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0 flex flex-col justify-between">
          <div class="text-xs font-semibold text-slate-800 truncate">HRV пропущен</div>
          <div class="text-[11px] text-slate-500 mt-0.5 truncate">${rhrTodayVal ? `ЧСС ${rhrTodayVal} уд/м` : 'По Хуперу'}</div>
        </div>`
        : `<div class="p-2.5 sm:p-3 rounded-xl bg-white border border-rose-200 min-w-0 flex flex-col justify-between">
          <div class="text-xs font-semibold text-slate-900 truncate">Утренний HRV</div>
          <div class="text-[11px] text-rose-600 mt-0.5 truncate">Не заполнено</div>
        </div>`;

  const hpCardHtml = hooperToday
    ? `<div class="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0 flex flex-col justify-between">
        <div class="text-xs font-semibold text-slate-800 flex items-center gap-1 min-w-0"><span class="text-emerald-600 font-bold shrink-0">✓</span><span class="truncate">Индекс Хупера</span></div>
        <div class="text-[11px] text-slate-500 mt-0.5 truncate">${hooperToday.total} / 28</div>
      </div>`
    : `<div class="p-2.5 sm:p-3 rounded-xl bg-white border border-rose-200 min-w-0 flex flex-col justify-between">
        <div class="text-xs font-semibold text-slate-900 truncate">Индекс Хупера</div>
        <div class="text-[11px] text-rose-600 mt-0.5 truncate">Не заполнено</div>
      </div>`;

  list.innerHTML = hrvCardHtml + hpCardHtml;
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
  const lvl = AppState.profile.level || 'amateur';
  const map = {
    beginner: { label: 'Начинающий', acwrOptMax: 1.25, acwrHigh: 1.40, tsbFatigue: -15, hrvMod: -4, hrvHigh: -9 },
    amateur:  { label: 'Любитель', acwrOptMax: 1.30, acwrHigh: 1.50, tsbFatigue: -25, hrvMod: -5, hrvHigh: -12 },
    pro:      { label: 'Профи', acwrOptMax: 1.40, acwrHigh: 1.60, tsbFatigue: -35, hrvMod: -7, hrvHigh: -15 }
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

let renderAllFrameId = 0;
function renderAll() {
  if (renderAllFrameId) return;
  renderAllFrameId = requestAnimationFrame(() => {
    renderAllFrameId = 0;
    renderAllNow();
  });
}

function renderAllNow() {
  renderPendingRpe();
  updateCheckinReminderDot();
  const needMetrics = AppState.activeTab === 'home' || AppState.activeTab === 'load' || AppState.activeTab === 'recovery';
  const sharedMetrics = needMetrics ? computeMetrics() : null;

  if (AppState.activeTab === 'home') {
    renderHome(sharedMetrics);
  } else if (AppState.activeTab === 'workouts') {
    renderWorkoutsJournal();
  } else if (AppState.activeTab === 'recovery') {
    renderHrvPanel(sharedMetrics);
    renderHooperPanel();
    renderWeightPanel();
  } else if (AppState.activeTab === 'load') {
    populateSportFilterOptions();
    renderKpis(sharedMetrics);
    renderLoadHeatmap();
    renderZonesSummary();
    const isChartOpen = (id) => {
      const el = document.getElementById(id);
      return Boolean(el && !el.classList.contains('hidden'));
    };
    if (isChartOpen('compare-chart-body')) renderLoadComparisonChart();
    if (isChartOpen('weekly-chart-body')) renderWeeklyChart();
    if (isChartOpen('response-chart-body')) renderLoadResponseChart();
    if (isChartOpen('wload-chart-body')) renderWeightLoadChart();
  } else if (AppState.activeTab === 'coach') {
    renderCoachPanel();
  } else if (AppState.activeTab === 'profile') {
    renderCabinetPanel();
  }
  refreshIcons();
}

function renderHome(precomputedMetrics) {
  const isEmptyState = AppState.workouts.length === 0 && AppState.hrvLogs.length === 0 && AppState.hooperLogs.length === 0 && AppState.weightLogs.length === 0;
  const isLogged = Boolean(AppState.currentUser && AppState.currentUser.loggedIn);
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
  // 1. Render Readiness Banner directly from single computed state
  const readinessState = computeReadinessState(precomputedMetrics);
  const dstBanner = document.getElementById('home-readiness-banner');
  const dstScore = document.getElementById('home-readiness-score-pill');
  const dstBadge = document.getElementById('home-readiness-badge');
  const dstAdvice = document.getElementById('home-readiness-advice');
  if (dstBanner) dstBanner.className = readinessState.bannerClass;
  if (dstScore) dstScore.textContent = readinessState.scoreText;
  if (dstBadge) {
    dstBadge.textContent = readinessState.badgeText;
    dstBadge.className = readinessState.badgeClass;
  }
  if (dstAdvice) dstAdvice.textContent = readinessState.adviceText;

  // 2. Pending RPE Card on Home + Preliminary Readiness Disclaimer
  const pending = AppState.workouts.filter(isWorkoutPending);
  const todayCi = isoDaysAgo(0);
  const hrvPausedCi = !!AppState.profile.hrvPaused;
  const hrvTodayCi = AppState.hrvLogs.find(h => h.date === todayCi && h.rmssd !== null && h.rmssd !== undefined);
  const rhrTodayCi = AppState.morningRhrMap[todayCi] || (AppState.hrvLogs.find(h => h.date === todayCi && h.hrRest) || {}).hrRest || null;
  const hpTodayCi = AppState.hooperLogs.find(h => h.date === todayCi);
  const skippedTodayCi = AppState.skippedHrvDates.includes(todayCi);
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
    ? 'не выставлен RPE у 1 тренировки'
    : `не выставлен RPE у ${pending.length} тренировок`;
  let prelimText = '';
  if (readinessState.noMorningData && pending.length > 0) {
    prelimText = `Оценка только по нагрузке: нет свежих утренних замеров (3+ дн.) и ${rpeMissingPhrase}. После внесения данных процент может измениться.`;
  } else if (readinessState.noMorningData) {
    prelimText = 'Оценка ограничена и построена только по нагрузке: нет свежих утренних замеров (3+ дн.). Пройдите чек-ин, чтобы уточнить её.';
  } else if (checkinIncomplete && pending.length > 0) {
    prelimText = `Предварительная оценка: не заполнен утренний чек-ин за сегодня и ${rpeMissingPhrase}. После внесения данных процент может измениться.`;
  } else if (pending.length > 0) {
    prelimText = `Предварительная оценка: ${rpeMissingPhrase}. После оценки тренировок процент может измениться.`;
  } else if (checkinIncomplete) {
    prelimText = 'Предварительная оценка: не заполнен утренний чек-ин за сегодня. После заполнения процент может измениться.';
  }
  const prelimBox = document.getElementById('home-readiness-pending-note');
  const prelimTxt = document.getElementById('home-readiness-pending-text');
  if (prelimBox && prelimTxt) {
    prelimBox.classList.toggle('hidden', !prelimText);
    prelimTxt.textContent = prelimText;
  }

  let baseBox = document.getElementById('home-readiness-baseline-note');
  if (!baseBox && dstAdvice && dstAdvice.parentNode) {
    baseBox = document.createElement('div');
    baseBox.id = 'home-readiness-baseline-note';
    baseBox.className = 'hidden mt-2 flex items-start sm:items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-white/80 border border-slate-200/90 px-2.5 py-1.5 rounded-lg';
    const ico = document.createElement('span');
    ico.textContent = '•';
    ico.className = 'text-emerald-600 font-bold shrink-0';
    const sp = document.createElement('span');
    sp.id = 'home-readiness-baseline-text';
    baseBox.appendChild(ico);
    baseBox.appendChild(sp);
    const anchor = prelimBox || dstAdvice;
    anchor.insertAdjacentElement('afterend', baseBox);
  }
  const baseTxt = document.getElementById('home-readiness-baseline-text');
  const showBaseNote = Boolean(readinessState.baselineNote && !prelimText);
  if (baseBox && baseTxt) {
    baseBox.classList.toggle('hidden', !showBaseNote);
    baseTxt.textContent = showBaseNote ? readinessState.baselineNote : '';
  }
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
      if (rpeIcon) rpeIcon.className = 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0';
      rpeBadge.textContent = '';
      rpeBadge.className = 'hidden';
      if (rpeSub) rpeSub.textContent = 'Все тренировки оценены — показатели нагрузки актуальны.';
      rpeList.innerHTML = '<div class="px-3.5 py-3 sm:min-h-[58px] rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-center gap-2"><span class="text-emerald-600 font-bold">✓</span><span>Неоценённых тренировок нет</span></div>';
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
      rpeList.innerHTML = pending.slice(0, 1).map(w => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-rose-200">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-slate-900 truncate">${escapeHtml(w.sport)} · ${w.durationMin} мин${w.distanceKm ? ` · ${w.distanceKm} км` : ''}</div>
            <div class="text-[11px] text-slate-500">${formatDateDMY(w.date)} · ${extractStartTime(w)}${Array.isArray(w.segments) && w.segments.length ? ` · ${w.segments.length} отсечек` : ''}</div>
          </div>
          <button type="button" data-home-rate="${escapeHtml(w.id)}" class="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap shrink-0">Оценить</button>
        </div>
      `).join('') + (homeRest > 0 ? `<div class="text-[11px] text-rose-700 font-medium px-1">И ещё ${formatPluralRu(homeRest, 'тренировка', 'тренировки', 'тренировок')} в разделе «Тренировки»</div>` : '');
      rpeList.querySelectorAll('[data-home-rate]').forEach(btn => {
        btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-home-rate')));
      });
    }
  }

  // 3. Last Workout Summary
  const infoEl = document.getElementById('home-last-workout-info');
  const metaEl = document.getElementById('home-last-workout-meta');
  const dateEl = document.getElementById('home-last-workout-date');
  const editLastBtn = document.getElementById('home-btn-edit-last');
  const sortedW = sortWorkoutsChrono([...AppState.workouts]);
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
    } else {
      if (dateEl) {
        dateEl.textContent = `${lastW.date} · ${extractStartTime(lastW)}`;
        dateEl.classList.remove('hidden');
      }
      infoEl.textContent = `${lastW.sport} · ${lastW.durationMin} мин${lastW.distanceKm ? ` · ${lastW.distanceKm} км` : ''}`;
      const metaParts = [];
      const paceStr = formatSegmentPace(getWorkoutSec(lastW), lastW.distanceKm, lastW.sport);
      if (paceStr) metaParts.push(`Темп ${paceStr}`);
      if (lastW.hrAvg) metaParts.push(`ЧСС ср. ${lastW.hrAvg} уд/м`);
      if (lastW.hrMax) metaParts.push(`ЧСС макс. ${lastW.hrMax} уд/м`);
      metaEl.textContent = metaParts.length ? metaParts.join(' · ') : '';
    }
  }
}

function renderPendingRpe() {
  const pending = AppState.workouts.filter(isWorkoutPending);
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
    if (pending.length > 0) {
      pbEl.textContent = `Осталось: ${pending.length}`;
      pbEl.className = 'px-2.5 py-0.5 text-xs font-bold rounded-full bg-rose-600 text-white whitespace-nowrap shrink-0';
    } else {
      pbEl.textContent = '';
      pbEl.className = 'hidden';
    }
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
    <button type="button" data-rate-id="${escapeHtml(latest.id)}" class="shrink-0 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition">Оценить</button>
  `;
  container.appendChild(row);

  if (pending.length > 1) {
    const rest = pending.length - 1;
    const more = document.createElement('div');
    more.className = 'text-[11px] text-slate-500 px-0.5';
    more.textContent = `Ещё ${formatPluralRu(rest, 'тренировка', 'тренировки', 'тренировок')} без оценки — появятся здесь по очереди или ниже в журнале`;
    container.appendChild(more);
  }

  container.querySelectorAll('[data-rate-id]').forEach(btn => {
    btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-rate-id')));
  });
}


function openDayDetailModal(ds) {
  const dayWorkouts = AppState.workouts.filter(w => w.date === ds);
  const dayPhys = AppState.hrvLogs.find(h => h.date === ds);
  const dayHp = AppState.hooperLogs.find(h => h.date === ds);
  const dayTags = AppState.dayTagsMap[ds] || [];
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
    ? `${(!AppState.profile.hrvPaused && dayPhys.rmssd) ? `HRV: <strong>${dayPhys.rmssd} мс</strong>` : ''}${dayPhys.hrRest ? `${(!AppState.profile.hrvPaused && dayPhys.rmssd) ? ' · ' : ''}Утр. ЧСС: <strong>${dayPhys.hrRest} уд/м</strong>` : ''}`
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


function renderHooperTagsGrid() {
  const grid = document.getElementById('hp-tags-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (const tag of AVAILABLE_DAY_TAGS) {
    const active = AppState.selectedHooperTags.includes(tag);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = active
      ? 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-600 text-white border border-amber-700 transition'
      : 'px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition';
    btn.textContent = tag;
    btn.addEventListener('click', () => {
      if (AppState.selectedHooperTags.includes(tag)) AppState.selectedHooperTags = AppState.selectedHooperTags.filter(t => t !== tag);
      else AppState.selectedHooperTags.push(tag);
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
    const active = AppState.selectedCheckinTags.includes(tag);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = active
      ? 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-600 text-white border border-amber-700 transition'
      : 'px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition';
    btn.textContent = tag;
    btn.addEventListener('click', () => {
      if (AppState.selectedCheckinTags.includes(tag)) AppState.selectedCheckinTags = AppState.selectedCheckinTags.filter(t => t !== tag);
      else AppState.selectedCheckinTags.push(tag);
      renderCheckinTagsGrid();
    });
    grid.appendChild(btn);
  }
}


// Restore tab from URL hash on reload (pull-to-refresh)
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    const t = _initialHashTab;
    if (!t || t === 'home' || !VALID_TABS.includes(t)) return;
    if (t === 'coach' && !(AppState.currentUser && AppState.currentUser.loggedIn && AppState.currentUser.role === 'coach')) return;
    if (t === 'profile' && !(AppState.currentUser && AppState.currentUser.loggedIn)) return;
    switchTab(t);
  }, 0);
});

window.addEventListener('hashchange', () => {
  const t = (window.location.hash || '').replace(/^#/, '') || 'home';
  if (!VALID_TABS.includes(t) || t === AppState.activeTab) return;
  if (t === 'coach' && !(AppState.currentUser && AppState.currentUser.loggedIn && AppState.currentUser.role === 'coach')) return;
  if (t === 'profile' && !(AppState.currentUser && AppState.currentUser.loggedIn)) return;
  switchTab(t);
});
