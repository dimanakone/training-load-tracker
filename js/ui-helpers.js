// === ui-helpers.js: Общие UI-хелперы ===

// Коллапс/разворот блоков с графиками (используется 5 раз в app.js)
window.bindChartCollapse = function (btnId, bodyId, lblId, chevId, onExpand) {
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

// Переключение активного состояния кнопки без затирания её классов целиком:
// снимаем/ставим только токены active/inactive, остальные классы (размер,
// отступы, селекторный класс) сохраняются. Полная замена className срезала
// px/py/rounded и кнопки «съёживались» после первого клика.
function applyToggleState(btn, act, activeClass, inactiveClass) {
  const on = (activeClass || 'bg-white text-slate-900 shadow-sm').split(/\s+/).filter(Boolean);
  const off = (inactiveClass || 'text-slate-600 hover:text-slate-900').split(/\s+/).filter(Boolean);
  btn.classList.remove(...(act ? off : on));
  btn.classList.add(...(act ? on : off));
}
window.applyToggleState = applyToggleState;

// Управление группой переключателей (кнопки с data-атрибутом, активный стиль)
// Используется в app.js для: load-vol-mode, zones-days, zones-view, wload-days,
// cal-metric, wk-mode, wk-count, resp-load, resp-days
window.bindToggleGroup = function ({
  selector,
  dataAttr,
  stateKey, // имя свойства AppState, которое обновляем
  renderFn, // функция перерисовки после изменения
  valueParser = (v) => v,
  activeClass = 'bg-white text-slate-900 shadow-sm',
  baseClass,
  inactiveClass = 'text-slate-600 hover:text-slate-900'
}) {
  document.querySelectorAll(selector).forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute(dataAttr);
      const parsed = valueParser(val);
      if (stateKey) window.AppState[stateKey] = parsed;
      document.querySelectorAll(selector).forEach((b) => {
        const act = b === btn;
        const cls = baseClass || b.getAttribute('data-base-class');
        if (cls) cls.split(/\s+/).filter(Boolean).forEach((t) => b.classList.add(t));
        applyToggleState(b, act, activeClass, inactiveClass);
      });
      if (typeof renderFn === 'function') renderFn();
    });
  });
};

// Переключатель табов с панелями (используется для FAQ)
window.bindTabSwitcher = function ({
  btnSelector,
  btnAttr,
  panelAttr,
  activeClass = 'bg-white text-slate-900 shadow-sm',
  baseClass,
  inactiveClass = 'text-slate-600 hover:text-slate-900'
}) {
  document.querySelectorAll(btnSelector).forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute(btnAttr || panelAttr);
      document.querySelectorAll(btnSelector).forEach((b) => {
        const act = b === btn;
        b.setAttribute('aria-selected', act ? 'true' : 'false');
        const cls = baseClass || b.getAttribute('data-base-class');
        if (cls) cls.split(/\s+/).filter(Boolean).forEach((t) => b.classList.add(t));
        applyToggleState(b, act, activeClass, inactiveClass);
      });
      document.querySelectorAll(`[${panelAttr}]`).forEach((p) => {
        if (p.matches(btnSelector)) return;
        p.classList.toggle('hidden', p.getAttribute(panelAttr) !== tab);
      });
    });
  });
};

// Применение тёмной/светлой темы
window.applyTheme = function (isDark) {
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute('content', isDark ? '#0b1120' : '#059669');
  if (window.Chart) {
    Chart.defaults.color = isDark ? '#cbd5e1' : '#475569';
    Chart.defaults.borderColor = isDark
      ? 'rgba(148, 163, 184, 0.16)'
      : 'rgba(148, 163, 184, 0.25)';
  }
  const icon = document.getElementById('theme-icon');
  if (icon) icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
  const themeButton = document.getElementById('btn-toggle-theme');
  if (themeButton) {
    themeButton.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    themeButton.setAttribute('title', isDark ? 'Включена тёмная тема' : 'Включена светлая тема');
  }
  if (typeof refreshIcons === 'function') refreshIcons();
  const { workouts, hrvLogs, hooperLogs, zonesViewMode } = window.AppState;
  if (workouts.length || hrvLogs.length || hooperLogs.length) {
    if (AppState.activeTab === 'load') {
      if (typeof renderLoadComparisonChart === 'function') renderLoadComparisonChart();
      if (typeof renderLoadResponseChart === 'function') renderLoadResponseChart();
      if (typeof renderWeightLoadChart === 'function') renderWeightLoadChart();
      if (zonesViewMode === 'chart' && typeof renderZonesSummary === 'function') renderZonesSummary();
    } else if (AppState.activeTab === 'recovery') {
      if (typeof renderHrvPanel === 'function') renderHrvPanel();
      if (typeof renderHooperPanel === 'function') renderHooperPanel();
      if (typeof renderWeightPanel === 'function') renderWeightPanel();
    } else if (AppState.activeTab === 'coach' && typeof renderCoachPanel === 'function') {
      renderCoachPanel();
    }
  }
};

// Инициализация плавающих тултипов (hover + click/tap)
window.initTooltips = function () {
  const tipBox = document.getElementById('floating-tooltip');
  let tipHoverTimer = null;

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
  document.addEventListener('click', (e) => {
    const tipBtn = e.target.closest('.tip-trigger');
    if (tipBtn) {
      e.stopPropagation();
      showTipFor(tipBtn);
    } else {
      hideTip();
    }
  });
};

// Управление модальными окнами (клик по бэкдропу, скролл-лок, Escape)
window.initModalManager = function () {
  const allModals = Array.from(document.querySelectorAll('.fixed[id^="modal-"]'));
  const closeModalEl = (m) => {
    if (!m) return;
    if (m.id === 'modal-rpe') {
      if (typeof closeRpeModal === 'function') closeRpeModal();
    } else {
      m.classList.add('hidden');
    }
  };
  const syncBodyScrollLock = () => {
    const anyOpen = allModals.some((m) => !m.classList.contains('hidden'));
    document.documentElement.classList.toggle('overflow-hidden', anyOpen);
    document.body.style.touchAction = anyOpen ? 'none' : '';
  };
  const modalObserver = new MutationObserver(syncBodyScrollLock);
  allModals.forEach((m) => {
    m.classList.add('overscroll-contain');
    m.querySelectorAll('.overflow-y-auto').forEach((el) => {
      el.classList.add('overscroll-contain');
      el.style.touchAction = 'pan-y';
    });
    modalObserver.observe(m, { attributes: true, attributeFilter: ['class'] });
    m.addEventListener('click', (e) => {
      if (e.target === m) closeModalEl(m);
    });
  });

  document.addEventListener('click', (e) => {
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
};
