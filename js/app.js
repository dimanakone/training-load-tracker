// === app.js: Инициализация приложения, навигация, графики нагрузки, тема, тултипы, модалки и Service Worker ===

document.addEventListener('DOMContentLoaded', () => {
  loadUserAuth();
  loadState();
  updateHeaderAuthUI();
  renderAll();
  if (window.CloudSync) window.CloudSync.init();

  const bindChartCollapse = (btnId, bodyId, lblId, chevId, onExpand) => {
    const btn = document.getElementById(btnId);
    const body = document.getElementById(bodyId);
    if (!btn || !body) return;
    btn.addEventListener('click', () => {
      const willOpen = body.classList.contains('hidden');
      body.classList.toggle('hidden', !willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      const lbl = document.getElementById(lblId);
      if (lbl) lbl.textContent = willOpen ? 'Скрыть' : 'Показать';
      const chev = document.getElementById(chevId);
      if (chev) chev.style.transform = willOpen ? 'rotate(180deg)' : '';
      if (willOpen && typeof onExpand === 'function') {
        requestAnimationFrame(onExpand);
      }
    });
  };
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
  document.querySelectorAll('.faq-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-faq-tab');
      document.querySelectorAll('.faq-tab-btn').forEach(b => {
        const act = b === btn;
        b.setAttribute('aria-selected', act ? 'true' : 'false');
        b.className = act
          ? 'faq-tab-btn px-2.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-sm transition'
          : 'faq-tab-btn px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
      });
      document.querySelectorAll('[data-faq-panel]').forEach(p => {
        p.classList.toggle('hidden', p.getAttribute('data-faq-panel') !== tab);
      });
    });
  });





  // Модульные обработчики событий
  if (typeof initWorkoutEvents === 'function') initWorkoutEvents();
  if (typeof initHealthEvents === 'function') initHealthEvents();
  if (typeof initCabinetEvents === 'function') initCabinetEvents();

  // Guide Modal
  const modalGuide = document.getElementById('modal-guide');
  document.querySelectorAll('.load-vol-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-load-vol-mode') || 'week';
      document.querySelectorAll('.load-vol-mode-btn').forEach(b => {
        const act = b === btn;
        b.className = `load-vol-mode-btn px-3 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      document.getElementById('load-vol-pane-week')?.classList.toggle('hidden', mode !== 'week');
      document.getElementById('load-vol-pane-7d')?.classList.toggle('hidden', mode !== '7d');
      const rangeEl = document.getElementById('load-week-range-pill');
      if (rangeEl) rangeEl.classList.toggle('hidden', mode !== 'week');
    });
  });
  document.querySelectorAll('.zones-days-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      zoneSummaryDays = parseInt(btn.getAttribute('data-zones-days'), 10) || 7;
      document.querySelectorAll('.zones-days-btn').forEach(b => {
        const act = b === btn;
        b.className = `zones-days-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderZonesSummary();
    });
  });
  document.querySelectorAll('.zones-view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      zonesViewMode = btn.getAttribute('data-zones-view') || 'bar';
      document.querySelectorAll('.zones-view-btn').forEach(b => {
        const act = b === btn;
        b.className = `zones-view-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderZonesSummary();
    });
  });
  document.querySelectorAll('.wload-days-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      weightLoadDays = parseInt(btn.getAttribute('data-wload-days'), 10) || 14;
      document.querySelectorAll('.wload-days-btn').forEach(b => {
        const act = b === btn;
        b.className = `wload-days-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeightLoadChart();
    });
  });
  document.querySelectorAll('.cal-metric-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      calendarMetric = btn.getAttribute('data-cal-metric') || 'vol';
      document.querySelectorAll('.cal-metric-btn').forEach(b => {
        const act = b === btn;
        b.className = `cal-metric-btn px-2.5 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderLoadHeatmap();
    });
  });
  document.querySelectorAll('.wk-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      weeklyChartMode = btn.getAttribute('data-wk-mode') || 'time';
      document.querySelectorAll('.wk-mode-btn').forEach(b => {
        const act = b === btn;
        b.className = `wk-mode-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeeklyChart();
    });
  });
  document.querySelectorAll('.wk-count-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      weeklyChartCount = parseInt(btn.getAttribute('data-wk-count'), 10) || 4;
      document.querySelectorAll('.wk-count-btn').forEach(b => {
        const act = b === btn;
        b.className = `wk-count-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeeklyChart();
    });
  });

  document.getElementById('btn-open-guide')?.addEventListener('click', () => modalGuide.classList.remove('hidden'));
  document.getElementById('btn-close-guide').addEventListener('click', () => modalGuide.classList.add('hidden'));
  document.getElementById('btn-ok-guide').addEventListener('click', () => modalGuide.classList.add('hidden'));

  // Confirm modal buttons
  const closeConfirm = () => {
    document.getElementById('modal-confirm').classList.add('hidden');
    pendingConfirmAction = null;
  };
  document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);
  document.getElementById('btn-confirm-ok').addEventListener('click', () => {
    const fn = pendingConfirmAction;
    closeConfirm();
    if (typeof fn === 'function') fn();
  });


  // Tab & Mobile Menu listeners
  document.getElementById('btn-header-logo')?.addEventListener('click', () => {
    switchTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab-btn')));
  });
  document.querySelectorAll('[data-goto-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-goto-tab')));
  });
  const homeAddManual = document.getElementById('home-btn-add-manual');
  if (homeAddManual) {
    homeAddManual.addEventListener('click', () => openAddWorkoutModal('import'));
  }


  document.getElementById('load-sport-filter').addEventListener('change', (e) => {
    loadSportFilter = e.target.value;
    renderKpis();
    renderHome();
    renderLoadComparisonChart();
    renderLoadHeatmap();
    renderZonesSummary();
    renderLoadResponseChart();
    renderWeightLoadChart();
  });

  // Mobile Bottom Bar listeners
  document.querySelectorAll('.bottom-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-bottom-tab')));
  });



  // Combined Load vs Response Chart toggles
  document.querySelectorAll('.resp-load-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      responseLoadMetric = btn.getAttribute('data-resp-load') || 'srpe';
      document.querySelectorAll('.resp-load-btn').forEach(b => {
        const act = b === btn;
        b.className = `resp-load-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderLoadResponseChart();
    });
  });
  document.querySelectorAll('.resp-days-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      responseChartDays = parseInt(btn.getAttribute('data-resp-days'), 10);
      document.querySelectorAll('.resp-days-btn').forEach(b => {
        b.className = b === btn
          ? 'resp-days-btn px-2 py-1 rounded-md bg-white text-slate-900 shadow-sm'
          : 'resp-days-btn px-2 py-1 rounded-md text-slate-600 hover:text-slate-900';
      });
      renderLoadResponseChart();
    });
  });

  // Weekly Summary Report Modal & Print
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

  // Dark Mode toggle
  const applyTheme = (isDark) => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', isDark ? '#0b1120' : '#059669');
    if (window.Chart) {
      Chart.defaults.color = isDark ? '#cbd5e1' : '#475569';
      Chart.defaults.borderColor = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.25)';
    }
    const icon = document.getElementById('theme-icon');
    if (icon) icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
    const themeButton = document.getElementById('btn-toggle-theme');
    if (themeButton) {
      themeButton.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      themeButton.setAttribute('title', isDark ? 'Включена тёмная тема' : 'Включена светлая тема');
    }
    refreshIcons();
    if (workouts.length || hrvLogs.length || hooperLogs.length) {
      if (activeTab === 'load') {
        renderLoadComparisonChart();
        renderLoadResponseChart();
        renderWeightLoadChart();
        if (zonesViewMode === 'chart') renderZonesSummary();
      } else if (activeTab === 'recovery') {
        renderHrvPanel();
        renderHooperPanel();
        renderWeightPanel();
      } else if (activeTab === 'coach') {
        renderCoachPanel();
      }
    }
  };

  let initialDark = false;
  try {
    initialDark = localStorage.getItem('trimp_theme_v1') === 'dark';
  } catch (e) {}
  applyTheme(initialDark);

  const themeButton = document.getElementById('btn-toggle-theme');
  themeButton?.addEventListener('click', () => {
    const nextDark = !document.documentElement.classList.contains('dark');
    applyTheme(nextDark);
    try {
      localStorage.setItem('trimp_theme_v1', nextDark ? 'dark' : 'light');
    } catch (e) {}
  });

  // Instant Floating Tooltip Popover (hover + click/tap)
  const tipBox = document.getElementById('floating-tooltip');
  const showTipFor = (el) => {
    const txt = el.getAttribute('data-tip');
    if (!txt || !tipBox) return;
    tipBox.textContent = txt;
    tipBox.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    const boxW = tipBox.offsetWidth || 240;
    const boxH = tipBox.offsetHeight || 60;
    let left = r.left + r.width / 2 - boxW / 2;
    left = Math.max(8, Math.min(window.innerWidth - boxW - 8, left));
    let top = r.top - boxH - 8;
    if (top < 8) top = r.bottom + 8;
    tipBox.style.left = `${left}px`;
    tipBox.style.top = `${top}px`;
  };
  let tipHoverTimer = null;
  const clearTipTimer = () => {
    if (tipHoverTimer) { clearTimeout(tipHoverTimer); tipHoverTimer = null; }
  };
  const hideTip = () => {
    clearTipTimer();
    if (tipBox) tipBox.classList.add('hidden');
  };
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest('.tip-trigger, .tip-hover');
    if (!t) return;
    clearTipTimer();
    if (t.classList.contains('tip-hover')) {
      tipHoverTimer = setTimeout(() => showTipFor(t), 650);
    } else {
      showTipFor(t);
    }
  });
  document.addEventListener('mouseout', (e) => {
    const t = e.target.closest('.tip-trigger, .tip-hover');
    if (t) hideTip();
  });
  // Unified modal management: backdrop click, scroll lock, and topmost Escape close
  const allModals = Array.from(document.querySelectorAll('.fixed[id^="modal-"]'));
  const closeModalEl = (m) => {
    if (!m) return;
    if (m.id === 'modal-rpe') closeRpeModal();
    else m.classList.add('hidden');
  };
  const syncBodyScrollLock = () => {
    const anyOpen = allModals.some(m => !m.classList.contains('hidden'));
    document.documentElement.classList.toggle('overflow-hidden', anyOpen);
    document.body.style.touchAction = anyOpen ? 'none' : '';
  };
  const modalObserver = new MutationObserver(syncBodyScrollLock);
  allModals.forEach(m => {
    m.classList.add('overscroll-contain');
    m.querySelectorAll('.overflow-y-auto').forEach(el => {
      el.classList.add('overscroll-contain');
      el.style.touchAction = 'pan-y';
    });
    modalObserver.observe(m, { attributes: true, attributeFilter: ['class'] });
    m.addEventListener('click', (e) => {
      if (e.target === m) closeModalEl(m);
    });
  });

  // Global click & Escape handlers (tooltips, period popover, topmost modal)
  document.addEventListener('click', (e) => {
    const tipBtn = e.target.closest('.tip-trigger');
    if (tipBtn) {
      e.stopPropagation();
      showTipFor(tipBtn);
    } else {
      hideTip();
    }
    const pPop = document.getElementById('workouts-period-popover');
    const pWrap = document.getElementById('workouts-period-wrap');
    if (pPop && !pPop.classList.contains('hidden') && pWrap && !pWrap.contains(e.target)) {
      pPop.classList.add('hidden');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const pPop = document.getElementById('workouts-period-popover');
    if (pPop && !pPop.classList.contains('hidden')) {
      pPop.classList.add('hidden');
      return;
    }
    for (let i = allModals.length - 1; i >= 0; i--) {
      if (!allModals[i].classList.contains('hidden')) {
        closeModalEl(allModals[i]);
        break;
      }
    }
  });


  // Offline Service Worker registration (active on HTTPS / localhost)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // === Напоминание об утреннем чек-ине (локальное, один раз в день) ===
  const REMINDER_LAST_SHOWN_KEY = 'trimp_reminder_last_shown_v1';
  const REMINDER_HOUR = 8;
  const maybeShowCheckinReminder = () => {
    if (!profile.remindersEnabled) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (document.visibilityState === 'hidden') return;
    const now = new Date();
    if (now.getHours() < REMINDER_HOUR) return;
    const today = isoDaysAgo(0);
    try {
      if (localStorage.getItem(REMINDER_LAST_SHOWN_KEY) === today) return;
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
      localStorage.setItem(REMINDER_LAST_SHOWN_KEY, today);
    } catch (e) {}
  };
  maybeShowCheckinReminder();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') maybeShowCheckinReminder();
  });

  // === Установка PWA (своя кнопка вместо стандартной плашки) ===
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
  
