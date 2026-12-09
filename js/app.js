// === app.js: Инициализация приложения, навигация, граficи нагрузки, тема, тултипы, модалки и Service Worker ===

document.addEventListener('DOMContentLoaded', async () => {
  // Переносим прежние записи из localStorage в IndexedDB до первого чтения состояния,
  // иначе пользователи без облачной копии увидят пустой журнал после обновления.
  if (window.DataStore && typeof window.DataStore.migrateFromLocalStorage === 'function') {
    await window.DataStore.migrateFromLocalStorage();
  }
  await loadUserAuth();
  await loadState();
  if (window.CloudSyncPush && typeof window.CloudSyncPush.initOfflineQueue === 'function') {
    await window.CloudSyncPush.initOfflineQueue();
  }
  updateHeaderAuthUI();
  renderAll();
  if (window.CloudSync) window.CloudSync.init();

  // === Коллапс блоков с графиками ===
  bindChartCollapse('btn-toggle-compare-chart', 'compare-chart-body', 'compare-chart-toggle-lbl', 'compare-chart-chevron', () => {
    renderLoadComparisonChart();
  });
  bindChartCollapse('btn-toggle-weekly-chart', 'weekly-chart-body', 'weekly-chart-toggle-lbl', 'weekly-chart-chevron', () => {
    renderWeeklyChart();
  });
  bindChartCollapse('btn-toggle-response-chart', 'response-chart-body', 'response-chart-toggle-lbl', 'response-chart-chevron', () => {
    renderLoadResponseChart();
  });
  bindChartCollapse('btn-toggle-wload-chart', 'wload-chart-body', 'wload-chart-toggle-lbl', 'wload-chart-chevron', () => {
    renderWeightLoadChart();
  });
  bindChartCollapse('btn-toggle-faq', 'faq-body', 'faq-toggle-lbl', 'faq-chevron');

  // === FAQ табы ===
  bindTabSwitcher({
    btnSelector: '.faq-tab-btn',
    panelAttr: 'data-faq-tab',
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  // === Модульные обработчики событий ===
  if (typeof initWorkoutEvents === 'function') initWorkoutEvents();
  if (typeof initHealthEvents === 'function') initHealthEvents();
  if (typeof initCabinetEvents === 'function') initCabinetEvents();

  // === Guide Modal ===
  const modalGuide = document.getElementById('modal-guide');
  document.querySelectorAll('.load-vol-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-load-vol-mode') || 'week';
      document.querySelectorAll('.load-vol-mode-btn').forEach((b) => {
        const act = b === btn;
        b.className = `load-vol-mode-btn px-3 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      document.getElementById('load-vol-pane-week')?.classList.toggle('hidden', mode !== 'week');
      document.getElementById('load-vol-pane-7d')?.classList.toggle('hidden', mode !== '7d');
      const rangeEl = document.getElementById('load-week-range-pill');
      if (rangeEl) rangeEl.classList.toggle('hidden', mode !== 'week');
    });
  });

  bindToggleGroup({
    selector: '.zones-days-btn',
    dataAttr: 'data-zones-days',
    stateKey: 'zoneSummaryDays',
    valueParser: (v) => parseInt(v, 10) || 7,
    renderFn: () => { if (typeof renderZonesSummary === 'function') renderZonesSummary(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.zones-view-btn',
    dataAttr: 'data-zones-view',
    stateKey: 'zonesViewMode',
    valueParser: (v) => v || 'bar',
    renderFn: () => { if (typeof renderZonesSummary === 'function') renderZonesSummary(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.wload-days-btn',
    dataAttr: 'data-wload-days',
    stateKey: 'weightLoadDays',
    valueParser: (v) => parseInt(v, 10) || 14,
    renderFn: () => { if (typeof renderWeightLoadChart === 'function') renderWeightLoadChart(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.cal-metric-btn',
    dataAttr: 'data-cal-metric',
    stateKey: 'calendarMetric',
    valueParser: (v) => v || 'vol',
    renderFn: () => { if (typeof renderLoadHeatmap === 'function') renderLoadHeatmap(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.wk-mode-btn',
    dataAttr: 'data-wk-mode',
    stateKey: 'weeklyChartMode',
    valueParser: (v) => v || 'time',
    renderFn: () => { if (typeof renderWeeklyChart === 'function') renderWeeklyChart(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.wk-count-btn',
    dataAttr: 'data-wk-count',
    stateKey: 'weeklyChartCount',
    valueParser: (v) => parseInt(v, 10) || 4,
    renderFn: () => { if (typeof renderWeeklyChart === 'function') renderWeeklyChart(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.resp-load-btn',
    dataAttr: 'data-resp-load',
    stateKey: 'responseLoadMetric',
    valueParser: (v) => v || 'srpe',
    renderFn: () => { if (typeof renderLoadResponseChart === 'function') renderLoadResponseChart(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  bindToggleGroup({
    selector: '.resp-days-btn',
    dataAttr: 'data-resp-days',
    stateKey: 'responseChartDays',
    valueParser: (v) => parseInt(v, 10),
    renderFn: () => { if (typeof renderLoadResponseChart === 'function') renderLoadResponseChart(); },
    activeClass: 'bg-white text-slate-900 shadow-sm',
    inactiveClass: 'text-slate-600 hover:text-slate-900'
  });

  document.getElementById('btn-open-guide')?.addEventListener('click', () => modalGuide.classList.remove('hidden'));
  document.getElementById('btn-close-guide').addEventListener('click', () => modalGuide.classList.add('hidden'));
  document.getElementById('btn-ok-guide').addEventListener('click', () => modalGuide.classList.add('hidden'));

  // Confirm modal buttons
  const closeConfirm = () => {
    document.getElementById('modal-confirm').classList.add('hidden');
    window.AppState.pendingConfirmAction = null;
  };
  document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);
  document.getElementById('btn-confirm-ok').addEventListener('click', () => {
    const fn = window.AppState.pendingConfirmAction;
    closeConfirm();
    if (typeof fn === 'function') fn();
  });

  // Tab & Mobile Menu listeners
  document.getElementById('btn-header-logo')?.addEventListener('click', () => {
    switchTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab-btn')));
  });
  document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-goto-tab')));
  });
  const homeAddManual = document.getElementById('home-btn-add-manual');
  if (homeAddManual) {
    homeAddManual.addEventListener('click', () => openAddWorkoutModal('import'));
  }

  document.getElementById('load-sport-filter').addEventListener('change', (e) => {
    window.AppState.loadSportFilter = e.target.value;
    renderKpis();
    renderHome();
    renderLoadComparisonChart();
    renderLoadHeatmap();
    renderZonesSummary();
    renderLoadResponseChart();
    renderWeightLoadChart();
  });

  // Mobile Bottom Bar listeners
  document.querySelectorAll('.bottom-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-bottom-tab')));
  });

  // === Weekly Summary Report Modal & Print ===
  const modalReport = document.getElementById('modal-report');
  document.getElementById('btn-weekly-report').addEventListener('click', () => {
    const html = buildWeeklyReportHtml();
    document.getElementById('report-preview-body').innerHTML = html;
    document.getElementById('print-report-sheet').innerHTML = html;
    modalReport.classList.remove('hidden');
    refreshIcons();
  });
  document.getElementById('btn-close-report').addEventListener('click', () => modalReport.classList.add('hidden'));
  document.getElementById('btn-cancel-report').addEventListener('click', () => modalReport.classList.add('hidden'));
  document.getElementById('btn-print-report').addEventListener('click', () => {
    window.print();
  });

  // === Dark Mode toggle ===
  let initialDark = false;
  try {
    initialDark = await window.DataStore.get('trimp_theme_v1', 'light') === 'dark';
  } catch (e) {}
  applyTheme(initialDark);

  const themeButton = document.getElementById('btn-toggle-theme');
  themeButton?.addEventListener('click', async () => {
    const nextDark = !document.documentElement.classList.contains('dark');
    applyTheme(nextDark);
    try {
      await window.DataStore.set('trimp_theme_v1', nextDark ? 'dark' : 'light');
    } catch (e) {}
  });

  // === Tooltips, модальные окна, глобальные обработчики ===
  initTooltips();
  initModalManager();

  // Global click handler (period popover close)
  document.addEventListener('click', (e) => {
    const pPop = document.getElementById('workouts-period-popover');
    const pWrap = document.getElementById('workouts-period-wrap');
    if (pPop && !pPop.classList.contains('hidden') && pWrap && !pWrap.contains(e.target)) {
      pPop.classList.add('hidden');
    }
  });

  // Offline Service Worker registration (active on HTTPS / localhost)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // === Напоминание об утреннем чек-ине ===
  const REMINDER_LAST_SHOWN_KEY = 'trimp_reminder_last_shown_v1';
  const REMINDER_HOUR = 8;
  const maybeShowCheckinReminder = async () => {
    const { profile } = window.AppState;
    if (!profile.remindersEnabled) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (document.visibilityState === 'hidden') return;
    const now = new Date();
    if (now.getHours() < REMINDER_HOUR) return;
    const today = isoDaysAgo(0);
    try {
      if (await window.DataStore.get(REMINDER_LAST_SHOWN_KEY) === today) return;
    } catch (e) { return; }
    if (typeof getTodayCheckinMissing !== 'function') return;
    const missing = getTodayCheckinMissing();
    if (!missing || missing.count === 0) return;
    try {
      const reg = navigator.serviceWorker && navigator.serviceWorker.controller;
      const title = 'Утренний чек-ин не заполнен';
      const body = `Осталось внести: ${missing.items.join(', ')}. Это влияет на точность оценки готовности.`;
      if (reg) {
        reg.showNotification(title, { body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'trimp-checkin' });
      } else {
        new Notification(title, { body, icon: './icons/icon-192.png', tag: 'trimp-checkin' });
      }
      await window.DataStore.set(REMINDER_LAST_SHOWN_KEY, today);
    } catch (e) {}
  };
  maybeShowCheckinReminder();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') maybeShowCheckinReminder();
  });

  // === Установка PWA ===
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById('btn-install-pwa');
  const hideInstallBtn = () => { if (installBtn) installBtn.classList.add('hidden'); };
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    hideInstallBtn();
    if (typeof showToast === 'function') showToast('Приложение установлено на устройство', 'success');
  });
  if (installBtn) {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) hideInstallBtn();
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) {
        hideInstallBtn();
        return;
      }
      deferredInstallPrompt.prompt();
      try {
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome !== 'accepted' && typeof showToast === 'function') {
          showToast('Установка отложена — кнопка появится снова позже', 'info');
        }
      } catch (e) {}
      deferredInstallPrompt = null;
      hideInstallBtn();
    });
  }

  document.getElementById('btn-close-day-detail').addEventListener('click', () => {
    document.getElementById('modal-day-detail').classList.add('hidden');
  });
});
