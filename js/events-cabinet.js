// === events-cabinet.js: Авторизация, Личный кабинет, режимы, Intervals.icu, JSON-бэкап и чистый старт ===

function initCabinetEvents() {
  // Auth Modal listeners
  const modalAuth = document.getElementById('modal-auth');
  const setAuthMode = (mode) => {
    authMode = mode;
    const isReg = mode === 'register';
    document.getElementById('auth-name-wrap').classList.toggle('hidden', !isReg);
    document.getElementById('auth-extra-wrap').classList.toggle('hidden', !isReg);
    document.getElementById('auth-first-name').required = isReg;
    document.getElementById('auth-sex').required = isReg;
    document.getElementById('auth-submit-btn').textContent = isReg ? 'Создать аккаунт' : 'Войти';
    document.getElementById('auth-tab-login').className = !isReg ? 'flex-1 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-900 shadow-sm' : 'flex-1 py-1.5 text-xs font-semibold rounded-lg text-slate-600';
    document.getElementById('auth-tab-register').className = isReg ? 'flex-1 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-900 shadow-sm' : 'flex-1 py-1.5 text-xs font-semibold rounded-lg text-slate-600';
  };
  const accWrap = document.getElementById('account-menu-wrap');
  const accHover = document.getElementById('account-hover-menu');
  let accHoverTimer = null;
  accWrap.addEventListener('mouseenter', () => {
    if (!AppState.currentUser.loggedIn) return;
    if (accHoverTimer) clearTimeout(accHoverTimer);
    accHover.classList.remove('hidden');
  });
  accWrap.addEventListener('mouseleave', () => {
    accHoverTimer = setTimeout(() => accHover.classList.add('hidden'), 150);
  });

  document.getElementById('btn-open-auth').addEventListener('click', () => {
    if (AppState.currentUser.loggedIn) {
      accHover.classList.add('hidden');
      switchTab('profile');
    } else {
      modalAuth.classList.remove('hidden');
    }
  });
  document.getElementById('btn-hover-cabinet').addEventListener('click', () => {
    accHover.classList.add('hidden');
    switchTab('profile');
  });
  document.getElementById('btn-hover-switch').addEventListener('click', () => {
    accHover.classList.add('hidden');
    modalAuth.classList.remove('hidden');
  });
  document.getElementById('btn-hover-logout').addEventListener('click', () => {
    accHover.classList.add('hidden');
    document.getElementById('btn-cab-logout').click();
  });
  document.getElementById('btn-cab-auth').addEventListener('click', () => modalAuth.classList.remove('hidden'));
  document.getElementById('btn-close-auth').addEventListener('click', () => modalAuth.classList.add('hidden'));
  document.getElementById('auth-tab-login').addEventListener('click', () => setAuthMode('login'));
  document.getElementById('auth-tab-register').addEventListener('click', () => setAuthMode('register'));
  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    if (!email || !email.includes('@') || !password || password.length < 6) {
      showToast('Укажите корректный E-mail и пароль (минимум 6 символов)', 'error');
      return;
    }
    const firstName = document.getElementById('auth-first-name').value.trim();
    const lastName = document.getElementById('auth-last-name').value.trim();
    const regSex = document.getElementById('auth-sex').value;
    const regLevel = document.getElementById('auth-level').value || 'amateur';
    if (authMode === 'register' && (!firstName || !regSex)) {
      showToast('Укажите имя и пол для регистрации', 'error');
      return;
    }

    const submitBtn = document.getElementById('auth-submit-btn');
    const prevBtnTxt = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = authMode === 'register' ? 'Создание...' : 'Вход...';
    }

    try {
      if (authMode === 'register') {
        const regDob = document.getElementById('auth-birthdate')?.value || '';
        const regAge = getAgeFromBirthDate(regDob);
        AppState.profile.sex = regSex;
        AppState.profile.level = regLevel;
        if (regDob && regAge !== null) {
          AppState.profile.birthDate = regDob;
          AppState.profile.age = regAge;
          AppState.profile.hrMax = Math.round(208 - 0.7 * regAge);
          const m = AppState.profile.hrMax;
          AppState.profile.zoneThresholds = [Math.round(m * 0.5), Math.round(m * 0.6), Math.round(m * 0.7), Math.round(m * 0.8), Math.round(m * 0.9)];
        }
        saveState();
        const fullName = [firstName, lastName].filter(Boolean).join(' ');
        const { data, error } = await window.CloudSync.signUp(email, password, {
          full_name: fullName,
          first_name: firstName,
          last_name: lastName,
          role: 'athlete'
        });
        if (error) {
          showToast(error.message || 'Не удалось создать аккаунт', 'error');
          return;
        }
        modalAuth.classList.add('hidden');
        if (data && !data.session) {
          showToast('Аккаунт создан! Подтвердите E-mail по ссылке из письма, затем войдите.', 'info');
        } else {
          switchTab('profile');
          showToast(`Добро пожаловать, ${fullName}! Данные синхронизируются с облаком.`, 'success');
        }
      } else {
        const performSignIn = async () => {
          const { error } = await window.CloudSync.signIn(email, password);
          if (error) {
            showToast('Неверный E-mail или пароль (либо E-mail ещё не подтверждён)', 'error');
            return;
          }
          modalAuth.classList.add('hidden');
          if (AppState.currentUser.role === 'coach') switchTab('coach'); else switchTab('profile');
          showToast(`С возвращением, ${AppState.currentUser.name}!`, 'success');
        };
        if (window.CloudSync && typeof window.CloudSync.getUnsyncedOwnerInfo === 'function') {
          if (window.CloudSync.isLoggedIn() && typeof window.CloudSync.flushPendingPushes === 'function') {
            await window.CloudSync.flushPendingPushes();
          }
          const unsynced = window.CloudSync.getUnsyncedOwnerInfo();
          if (unsynced && unsynced.hasUnsynced) {
            openConfirmModal(
              'Есть несинхронизированные данные',
              'На этом устройстве остались локальные изменения прежнего аккаунта, которые не успели отправиться в облако. При входе в другой аккаунт они будут удалены. Вы можете отменить вход и сначала скачать JSON-бэкап, либо продолжить вход.',
              'Продолжить вход',
              async () => { await performSignIn(); }
            );
            return;
          }
        }
        await performSignIn();
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = prevBtnTxt;
      }
    }
  });
  document.getElementById('btn-demo-athlete')?.addEventListener('click', () => {
    AppState.currentUser = { name: 'Атлет (Демо)', email: 'athlete@example.com', role: 'athlete', loggedIn: true };
    loadSampleDemoData();
    saveUserAuth();
    updateHeaderAuthUI();
    modalAuth.classList.add('hidden');
    switchTab('home');
    showToast('Демо-режим активирован (режим тренера можно включить в Кабинете)', 'success');
  });

  // Profile Cabinet listeners
  document.getElementById('btn-calc-hrmax-age').addEventListener('click', () => {
    const dobVal = document.getElementById('cab-birthdate')?.value || '';
    const ageVal = getAgeFromBirthDate(dobVal) ?? getProfileAge(AppState.profile);
    if (ageVal === null) {
      showToast('Укажите корректную дату рождения', 'error');
      return;
    }
    const estMax = Math.round(208 - 0.7 * ageVal);
    document.getElementById('cab-hr-max').value = estMax;
    showToast(`Расчётный ЧСС макс. по Танака (${formatAgeLabel(ageVal)}): ${estMax} уд/мин (нажмите «Сохранить профиль»)`, 'info');
  });
  document.getElementById('cab-birthdate')?.addEventListener('change', (e) => {
    const lbl = document.getElementById('cab-age-calc');
    const a = getAgeFromBirthDate(e.target.value);
    if (lbl) lbl.textContent = a !== null ? formatAgeLabel(a) : '';
  });
  document.getElementById('auth-birthdate')?.addEventListener('change', (e) => {
    const lbl = document.getElementById('auth-age-calc');
    const a = getAgeFromBirthDate(e.target.value);
    if (lbl) lbl.textContent = a !== null ? formatAgeLabel(a) : '';
  });
  document.getElementById('btn-calc-pct-zones').addEventListener('click', () => {
    const hrMaxVal = parseInt(document.getElementById('cab-hr-max').value, 10) || AppState.profile.hrMax || 188;
    const pctStr = (document.getElementById('cab-zone-pcts').value || '').trim();
    if (!pctStr) {
      showToast('Ошибка: поле % от ЧСС макс. пустое — введите 5 процентов (например: 50, 60, 70, 80, 90)', 'error');
      return;
    }
    const rawPcts = pctStr
      .split(/[,;\s]+/)
      .map(x => parseFloat(x))
      .filter(x => !isNaN(x) && x > 20 && x <= 100);
    if (rawPcts.length !== 5 || !(rawPcts[0] < rawPcts[1] && rawPcts[1] < rawPcts[2] && rawPcts[2] < rawPcts[3] && rawPcts[3] < rawPcts[4])) {
      showToast('Ошибка: укажите 5 возрастающих процентов (например: 50, 60, 70, 80, 90)', 'error');
      return;
    }
    rawPcts.forEach((p, idx) => {
      document.getElementById(`cab-z${idx + 1}`).value = Math.round((hrMaxVal * p) / 100);
    });
    showToast('Зоны рассчитаны по % от ЧСС макс. (нажмите «Сохранить профиль»)', 'info');
  });
  document.getElementById('cab-zone-method')?.addEventListener('change', (e) => {
    const mode = e.target.value || 'pct';
    document.getElementById('cab-zones-pane-pct')?.classList.toggle('hidden', mode !== 'pct');
    document.getElementById('cab-zones-pane-lthr')?.classList.toggle('hidden', mode !== 'lthr');
  });
  document.getElementById('btn-calc-lthr-zones').addEventListener('click', () => {
    const lthr = parseInt(document.getElementById('cab-lthr').value, 10);
    if (isNaN(lthr) || lthr < 100 || lthr > 210) {
      showToast('Укажите корректный ПАНО (100–210 уд/мин)', 'error');
      return;
    }
    const computed = [Math.round(lthr * 0.65), Math.round(lthr * 0.81), Math.round(lthr * 0.89), Math.round(lthr * 0.94), Math.round(lthr * 1.00)];
    computed.forEach((v, idx) => { document.getElementById(`cab-z${idx + 1}`).value = v; });
    showToast('Зоны ЧСС рассчитаны от ПАНО (нажмите «Сохранить профиль»)', 'info');
  });
  document.getElementById('cab-hr-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const hrRestVal = parseInt(document.getElementById('cab-hr-rest').value, 10);
    const hrMaxVal = parseInt(document.getElementById('cab-hr-max').value, 10);
    if (isNaN(hrRestVal) || isNaN(hrMaxVal) || hrRestVal >= hrMaxVal || (hrMaxVal - hrRestVal) < 20) {
      showToast('Ошибка: ЧСС покоя должна быть меньше ЧСС макс. минимум на 20 уд/мин', 'error');
      return;
    }
    const pctPane = document.getElementById('cab-zones-pane-pct');
    if (pctPane && !pctPane.classList.contains('hidden')) {
      const pctRawStr = (document.getElementById('cab-zone-pcts')?.value || '').trim();
      if (pctRawStr) {
        const pctArr = pctRawStr.split(/[,;\s]+/).map(x => parseFloat(x)).filter(x => !isNaN(x) && x > 20 && x <= 100);
        if (pctArr.length !== 5 || !(pctArr[0] < pctArr[1] && pctArr[1] < pctArr[2] && pctArr[2] < pctArr[3] && pctArr[3] < pctArr[4])) {
          showToast('Ошибка: укажите 5 возрастающих процентов от ЧСС макс. (например: 50, 60, 70, 80, 90)', 'error');
          return;
        }
      }
    }
    const zVals = [1, 2, 3, 4, 5].map(i => parseInt(document.getElementById(`cab-z${i}`).value, 10));
    if (zVals.some(isNaN) || !(zVals[0] < zVals[1] && zVals[1] < zVals[2] && zVals[2] < zVals[3] && zVals[3] < zVals[4])) {
      showToast('Ошибка: границы зон Z1–Z5 должны идти строго по возрастанию', 'error');
      return;
    }
    const fn = document.getElementById('cab-input-first-name').value.trim();
    const ln = document.getElementById('cab-input-last-name').value.trim();
    if (!fn) {
      showToast('Имя не может быть пустым', 'error');
      return;
    }
    AppState.currentUser.firstName = fn;
    AppState.currentUser.lastName = ln;
    AppState.currentUser.name = [fn, ln].filter(Boolean).join(' ');
    AppState.profile.hrRest = hrRestVal;
    AppState.profile.hrMax = hrMaxVal;
    AppState.profile.sex = document.getElementById('cab-sex').value;
    AppState.profile.level = document.getElementById('cab-level').value || 'amateur';
    const dobVal = document.getElementById('cab-birthdate')?.value || '';
    const ageVal = getAgeFromBirthDate(dobVal);
    AppState.profile.birthDate = dobVal || null;
    AppState.profile.age = ageVal;
    const lthrRaw = parseInt(document.getElementById('cab-lthr').value, 10); AppState.profile.lthr = (!isNaN(lthrRaw) && lthrRaw >= 100 && lthrRaw <= 210) ? lthrRaw : null;
    const readGoal = (id) => {
      const raw = (document.getElementById(id)?.value || '').trim();
      const num = parseFloat(raw);
      return raw !== '' && Number.isFinite(num) && num > 0 ? Math.round(num) : null;
    };
    AppState.profile.weeklyGoalTimeMin = readGoal('cab-goal-time');
    AppState.profile.weeklyGoalDistKm = readGoal('cab-goal-dist');
    AppState.profile.weeklyGoalSrpe = readGoal('cab-goal-srpe');
    AppState.profile.weeklyGoalTrimp = readGoal('cab-goal-trimp');
    AppState.profile.zoneThresholds = zVals;
    saveUserAuth();
    saveState();
    if (window.CloudSync && window.CloudSync.isLoggedIn()) {
      window.CloudSync.updateUserMetadata({
        first_name: fn,
        last_name: ln,
        full_name: AppState.currentUser.name,
        role: AppState.currentUser.role
      });
      window.CloudSync.flushPendingPushes();
    }
    updateHeaderAuthUI();
    renderAll();
    renderCabinetPanel();
    showToast('Личный кабинет обновлён', 'success');
  });
  document.getElementById('cab-grant-coach-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('cab-coach-email').value.trim();
    if (!email) return;
    const { error } = await window.CloudSync.grantCoachAccess(email);
    if (error) {
      showToast(`Ошибка выдачи доступа: ${error.message || error}`, 'error');
      return;
    }
    document.getElementById('cab-coach-email').value = '';
    renderCabinetPanel();
    showToast('Доступ тренеру открыт', 'success');
  });
  document.getElementById('btn-cab-logout').addEventListener('click', async () => {
    const res = await window.CloudSync.signOut();
    if (res && res.ok === false) {
      openConfirmModal(
        'Не удалось синхронизировать данные',
        'Последние изменения ещё не отправлены в облако (нет сети или ошибка сервера). Вы можете остаться в аккаунте и повторить позже, либо выйти сейчас — локальная копия сохранится на этом устройстве.',
        'Выйти, сохранив локально',
        async () => {
          await window.CloudSync.signOut({ forceKeepLocal: true });
          showToast('Вы вышли из аккаунта. Локальная копия данных сохранена', 'info');
        }
      );
      return;
    }
    showToast('Вы вышли из аккаунта');
  });

  // Coach Add Athlete listener
  document.getElementById('coach-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = document.getElementById('coach-invite-input').value.trim();
    if (!code) return;
    if (window.CloudSync && window.CloudSync.isLoggedIn()) {
      document.getElementById('coach-invite-input').value = '';
      showToast('Чтобы добавить реального ученика, попросите его открыть доступ вашему email в разделе «Доступ для тренеров» и нажмите «Обновить»', 'info');
      return;
    }
    const newId = 'ath_' + Date.now();
    AppState.coachAthletes.push({
      id: newId,
      name: `Спортсмен (${code})`,
      sport: 'Бег',
      weeklyLoad: 1120,
      acwr: 1.05,
      rmssd: 62.5,
      hrvDelta: 2.4,
      hooper: 10,
      history: [950, 1010, 1080, 1120],
      hrTrimpHist: [820, 880, 910, 960]
    });
    selectedCoachAthleteId = newId;
    document.getElementById('coach-invite-input').value = '';
    renderCoachPanel();
    showToast(`Спортсмен ${code} добавлен в команду`, 'success');
  });

  // Integrations & Sync listeners inside Personal Cabinet
  const formatSyncAgo = (ts) => {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'только что';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} мин назад`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} ч назад`;
    const dt = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(dt.getDate())}-${pad(dt.getMonth() + 1)}-${dt.getFullYear()} в ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };

  const formatIcuLastSync = (ts) => `Синхронизировано ${formatSyncAgo(ts)}`;

  window.updateSyncBadges = async () => {
    const bIcu = document.getElementById('sync-badge-intervals');
    const btnIcu = document.getElementById('btn-toggle-intervals');
    const btnRefresh = document.getElementById('btn-sync-intervals-now');
    const lastEl = document.getElementById('sync-last-intervals');
    if (bIcu && btnIcu) {
      bIcu.textContent = AppState.syncIntegrations.icu ? 'Автосинхронизация активна' : 'Не подключено';
      bIcu.className = AppState.syncIntegrations.icu ? 'px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800 whitespace-nowrap' : 'px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-200 text-slate-700 whitespace-nowrap';
      btnIcu.textContent = AppState.syncIntegrations.icu ? 'Отключить Intervals.icu' : 'Подключить Intervals.icu';
    }
    if (btnRefresh) {
      btnRefresh.classList.toggle('hidden', !AppState.syncIntegrations.icu);
    }
    if (lastEl) {
      let lastTs = 0;
      try { lastTs = parseInt((await window.DataStore.get('trimp_icu_last_sync_v1', '0')) || '0', 10) || 0; } catch (e) {}
      if (AppState.syncIntegrations.icu && lastTs > 0) {
        lastEl.textContent = formatIcuLastSync(lastTs);
        lastEl.classList.remove('hidden');
      } else {
        lastEl.textContent = '';
        lastEl.classList.add('hidden');
      }
    }
  };

  document.getElementById('btn-sync-intervals-now')?.addEventListener('click', async () => {
    if (!AppState.syncIntegrations.icu || !window.CloudSync) return;
    const btn = document.getElementById('btn-sync-intervals-now');
    if (btn) {
      btn.disabled = true;
      btn.classList.add('opacity-60', 'cursor-wait');
      btn.innerHTML = '<i data-lucide="refresh-cw" class="w-3.5 h-3.5 animate-spin"></i><span>Обновление...</span>';
      refreshIcons();
    }
    try {
      const res = await window.CloudSync.syncIntervalsAuto({ force: true, days: 14 });
      window.updateSyncBadges();
      if (res && res.error) {
        showToast(res.error, 'error');
      } else if (!res || !res.connected) {
        showToast('Не удалось обновить данные из Intervals.icu', 'error');
      } else if (!res.added) {
        showToast('Данные актуальны — новых тренировок в Intervals.icu нет', 'info');
      }
    } catch (e) {
      showToast('Ошибка синхронизации с Intervals.icu: ' + ((e && e.message) || 'неизвестная ошибка'), 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('opacity-60', 'cursor-wait');
        btn.innerHTML = '<i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i><span>Обновить</span>';
        refreshIcons();
      }
    }
  });

  window.updateSyncBadges();
  document.getElementById('btn-toggle-intervals')?.addEventListener('click', async () => {
    if (AppState.syncIntegrations.icu) {
      openConfirmModal(
        'Отключить Intervals.icu?',
        'Автоматическая загрузка новых тренировок и утренних метрик из Intervals.icu остановится. Уже загруженные данные в журнале сохранятся.',
        'Отключить',
        async () => {
          const res = await window.CloudSync.disconnectIntervals();
          window.updateSyncBadges();
          if (res && !res.ok) {
            showToast(res.error || 'Не удалось отключить Intervals.icu', 'error');
            return;
          }
          showToast('Intervals.icu отключён', 'info');
        }
      );
    } else {
      await window.CloudSync.connectIntervals();
    }
  });

  const modalIcuKey = document.getElementById('modal-intervals-key');
  document.getElementById('btn-close-intervals-key')?.addEventListener('click', () => modalIcuKey?.classList.add('hidden'));
  document.getElementById('btn-cancel-intervals-key')?.addEventListener('click', () => modalIcuKey?.classList.add('hidden'));
  document.getElementById('intervals-key-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyVal = document.getElementById('intervals-api-key-input')?.value.trim() || '';
    const daysVal = parseInt(document.getElementById('intervals-history-days')?.value ?? '30', 10);
    const res = await window.CloudSync.submitIntervalsConnect(keyVal, daysVal);
    if (res.redirecting) return;
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    if (document.getElementById('intervals-api-key-input')) document.getElementById('intervals-api-key-input').value = '';
    modalIcuKey?.classList.add('hidden');
    window.updateSyncBadges();
    showToast('Intervals.icu подключён — данные синхронизированы', 'success');
  });


  // JSON Backup & Restore listeners
  // Состояние диалога экспорта (хранится между открытиями)
  const exportScopeState = {
    kind: 'all', // 'all' | 'cycle10' | 'last14' | 'last30' | 'custom'
    dateFrom: '',
    dateTo: '',
    cycleNumber: ''
  };

  const modalExportBackup = document.getElementById('modal-export-backup');
  const exportScopeRadios = document.querySelectorAll('.export-scope-radio');
  const exportCustomWrap = document.getElementById('export-custom-wrap');
  const exportDateError = document.getElementById('export-date-error');
  const exportDateFrom = document.getElementById('export-date-from');
  const exportDateTo = document.getElementById('export-date-to');
  const exportCycleNumber = document.getElementById('export-cycle-number');

  const refreshExportScopeUI = () => {
    const scopeRadio = document.querySelector(`#modal-export-backup input[name="export-scope"][value="${exportScopeState.kind}"]`);
    if (scopeRadio) scopeRadio.checked = true;
    exportCustomWrap.classList.toggle('hidden', exportScopeState.kind !== 'custom');
    exportDateError.classList.add('hidden');
    if (exportDateFrom) exportDateFrom.value = exportScopeState.dateFrom || '';
    if (exportDateTo) exportDateTo.value = exportScopeState.dateTo || '';
    if (exportCycleNumber) exportCycleNumber.value = exportScopeState.cycleNumber || '';
  };

  const openExportModal = () => {
    refreshExportScopeUI();
    if (modalExportBackup) modalExportBackup.classList.remove('hidden');
    refreshIcons();
  };

  document.getElementById('btn-export-json').addEventListener('click', openExportModal);
  document.getElementById('btn-export-csv').addEventListener('click', openExportModal);

  document.getElementById('btn-close-export-backup')?.addEventListener('click', () => {
    if (modalExportBackup) modalExportBackup.classList.add('hidden');
  });
  document.getElementById('btn-cancel-export-backup')?.addEventListener('click', () => {
    if (modalExportBackup) modalExportBackup.classList.add('hidden');
  });

  Array.from(exportScopeRadios).forEach((radio) => {
    radio.addEventListener('change', () => {
      exportScopeState.kind = radio.value;
      exportCustomWrap.classList.toggle('hidden', radio.value !== 'custom');
      exportDateError.classList.add('hidden');
    });
  });

  // Вычислить границы диапазона [dateFrom, dateTo] (включительно) по выбранному scopes.
  // Возвращает null при невалидном «своем периоде».
  const resolveExportRange = () => {
    const today = todayDateStr();
    const kind = exportScopeState.kind;
    let dateFrom = null;
    let dateTo = null;
    if (kind === 'all') {
      return { dateFrom: null, dateTo: null };
    } else if (kind === 'cycle10') {
      dateFrom = shiftDateStr(today, -9);
      dateTo = today;
    } else if (kind === 'last14') {
      dateFrom = shiftDateStr(today, -13);
      dateTo = today;
    } else if (kind === 'last30') {
      dateFrom = shiftDateStr(today, -29);
      dateTo = today;
    } else if (kind === 'custom') {
      dateFrom = (exportDateFrom && exportDateFrom.value) || exportScopeState.dateFrom || null;
      dateTo = (exportDateTo && exportDateTo.value) || exportScopeState.dateTo || null;
      if (!dateFrom || !dateTo) {
        showToast('Укажите обе даты периода «С» и «По»', 'error');
        return null;
      }
      if (dateFrom > dateTo) {
        showToast('Дата «С» не может быть позже даты «По». Укажите корректный период.', 'error');
        exportDateError.classList.remove('hidden');
        return null;
      }
    }
    return { dateFrom, dateTo };
  };

  const buildBackupFilename = (range) => {
    const today = todayDateStr();
    if (!range) return `trimp_backup_${today}.json`;
    let name = `trimp_backup_${range.dateFrom}_to_${range.dateTo}.json`;
    const cn = exportScopeState.cycleNumber ? parseInt(exportScopeState.cycleNumber, 10) : null;
    if (cn && Number.isFinite(cn)) name = `trimp_backup_${range.dateFrom}_to_${range.dateTo}_cycle-${cn}.json`;
    return name;
  };

  const buildBackupPayload = (range) => {
    const meta = {
      scope: range ? 'range' : 'all',
      dateFrom: range ? range.dateFrom : null,
      dateTo: range ? range.dateTo : null,
      cycleNumber: exportScopeState.cycleNumber ? parseInt(exportScopeState.cycleNumber, 10) || null : null
    };
    const inRange = (dateStr) => {
      if (!range) return true;
      if (!dateStr || typeof dateStr !== 'string') return false;
      return dateStr >= range.dateFrom && dateStr <= range.dateTo;
    };
    const filterMapByRange = (map) => {
      if (!range) return map;
      const result = {};
      for (const [key, val] of Object.entries(map || {})) {
        if (key >= range.dateFrom && key <= range.dateTo) result[key] = val;
      }
      return result;
    };
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      exportMeta: meta,
      profile: AppState.profile,
      currentUser: AppState.currentUser,
      workouts: AppState.workouts.filter((w) => inRange(w && w.date)),
      hrvLogs: AppState.hrvLogs.filter((h) => inRange(h && h.date)),
      hooperLogs: AppState.hooperLogs.filter((h) => inRange(h && h.date)),
      weightLogs: AppState.weightLogs.filter((w) => inRange(w && w.date)),
      dayTagsMap: filterMapByRange(AppState.dayTagsMap),
      morningRhrMap: filterMapByRange(AppState.morningRhrMap),
      skippedHrvDates: AppState.skippedHrvDates,
      coachesWithAccess: AppState.coachesWithAccess,
      syncIntegrations: AppState.syncIntegrations
    };
  };

  const downloadBackup = (payload, filename) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const performExport = (format) => {
    const range = resolveExportRange();
    if (range === null) return;
    // Сохраняем выбранные даты/цикл в состоянии диалога
    if (exportScopeState.kind === 'custom') {
      exportScopeState.dateFrom = exportDateFrom ? exportDateFrom.value : '';
      exportScopeState.dateTo = exportDateTo ? exportDateTo.value : '';
    } else {
      exportScopeState.dateFrom = range.dateFrom || '';
      exportScopeState.dateTo = range.dateTo || '';
    }
    exportScopeState.cycleNumber = exportCycleNumber ? exportCycleNumber.value.trim() : '';
    if (modalExportBackup) modalExportBackup.classList.add('hidden');

    if (format === 'csv') {
      const rows = [...buildBackupPayload(range).workouts].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      if (!rows.length) {
        showToast('В выбранном диапазоне нет тренировок — нечего экспортировать', 'info');
        return;
      }
      const header = ['Дата', 'Время', 'Вид спорта', 'Длительность (мин)', 'Дистанция (км)', 'Ср. ЧСС', 'Макс. ЧСС', 'RPE', 'sRPE', 'HR TRIMP', 'Источник', 'Заметка'];
      const cell = (v) => {
        if (v === null || v === undefined) return '';
        const s = String(v);
        return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [header.map(cell).join(';')];
      for (const w of rows) {
        const rpe = typeof calcEffectiveRpe === 'function' ? calcEffectiveRpe(w) : w.rpe;
        lines.push([
          formatDateDMY(w.date),
          w.startTime || '',
          w.sport || '',
          Number(w.durationMin) || 0,
          Number(w.distanceKm) || 0,
          w.hrAvg || '',
          w.hrMax || '',
          rpe === null || rpe === undefined || isNaN(rpe) ? '' : Math.round(rpe * 10) / 10,
          calcSessionRpe(w) ?? '',
          calcBanisterTrimp(w) ?? '',
          w.source || '',
          w.note || ''
        ].map(cell).join(';'));
      }
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trimp_workouts_${todayDateStr()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Экспортировано тренировок: ${rows.length}`, 'success');
      return;
    }

    // JSON
    const payload = buildBackupPayload(range);
    downloadBackup(payload, buildBackupFilename(range));
    showToast('Резервная копия JSON скачана', 'success');
  };

  document.getElementById('btn-export-backup-json')?.addEventListener('click', () => performExport('json'));
  document.getElementById('btn-export-backup-csv')?.addEventListener('click', () => performExport('csv'));

  document.getElementById('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.workouts)) {
        showToast('Неверный формат файла бэкапа', 'error');
        return;
      }
      const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
      const isDateStr = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
      AppState.workouts = data.workouts.filter(w => isObj(w) && isDateStr(w.date));
      if (Array.isArray(data.hrvLogs)) AppState.hrvLogs = data.hrvLogs.filter(h => isObj(h) && isDateStr(h.date));
      if (Array.isArray(data.hooperLogs)) AppState.hooperLogs = data.hooperLogs.filter(h => isObj(h) && isDateStr(h.date));
      if (Array.isArray(data.weightLogs)) AppState.weightLogs = data.weightLogs.filter(w => isObj(w) && isDateStr(w.date));
      if (isObj(data.dayTagsMap)) AppState.dayTagsMap = data.dayTagsMap;
      if (isObj(data.morningRhrMap)) AppState.morningRhrMap = data.morningRhrMap;
      if (Array.isArray(data.skippedHrvDates)) AppState.skippedHrvDates = data.skippedHrvDates.filter(isDateStr);
      if (isObj(data.profile)) AppState.profile = { ...AppState.profile, ...data.profile };
      if (isObj(data.currentUser)) AppState.currentUser = { ...AppState.currentUser, ...data.currentUser };
      if (Array.isArray(data.coachesWithAccess)) AppState.coachesWithAccess = data.coachesWithAccess.filter(isObj);
      if (isObj(data.syncIntegrations)) AppState.syncIntegrations = { ...AppState.syncIntegrations, ...data.syncIntegrations };
      saveState();
      saveUserAuth();
      if (window.CloudSync && window.CloudSync.isLoggedIn() && typeof window.CloudSync.flushPendingPushes === 'function') {
        window.CloudSync.flushPendingPushes();
      }
      updateHeaderAuthUI();
      updateSyncBadges();
      renderAll();
      renderCabinetPanel();
      showToast('Данные успешно восстановлены из бэкапа', 'success');
    } catch (err) {
      showToast('Ошибка чтения JSON-файла', 'error');
    }
  });


  document.getElementById('guest-btn-auth')?.addEventListener('click', () => {
    setAuthMode('register');
    modalAuth.classList.remove('hidden');
  });
  document.getElementById('guest-btn-demo')?.addEventListener('click', () => {
    loadSampleDemoData();
    showToast('Демо-данные за 30 дней загружены для ознакомления', 'success');
  });
  document.getElementById('demo-banner-btn-auth')?.addEventListener('click', () => {
    setAuthMode('register');
    modalAuth.classList.remove('hidden');
  });
  document.getElementById('demo-banner-btn-clear')?.addEventListener('click', () => {
    clearDemoRecordsKeepReal();
    renderAll();
    showToast('Демо-данные очищены', 'success');
  });
  document.getElementById('onb-btn-add-workout')?.addEventListener('click', () => openAddWorkoutModal('import'));
  document.getElementById('onb-btn-checkin')?.addEventListener('click', () => document.getElementById('btn-open-checkin')?.click());
  document.getElementById('onb-btn-load-demo')?.addEventListener('click', () => {
    loadSampleDemoData();
    showToast('Демо-данные за 30 дней загружены для ознакомления', 'success');
  });
  document.getElementById('btn-load-sample-data')?.addEventListener('click', () => {
    openConfirmModal(
      'Загрузить демо-пример?',
      'Будут добавлены тестовые 30 дней тренировок, HRV, Хупера и веса для ознакомления с графиками.',
      'Загрузить',
      () => {
        loadSampleDemoData();
        showToast('Демо-данные за 30 дней загружены', 'success');
      }
    );
  });


  // Clean start (with confirmation)
  document.getElementById('btn-clean-start').addEventListener('click', () => {
    const icuOn = Boolean(AppState.syncIntegrations && AppState.syncIntegrations.icu);
    const cleanMsg = icuOn
      ? 'Будут удалены все текущие тренировки, замеры HRV, оценки Хупера, вес и теги дня, а синхронизация с Intervals.icu будет отключена, чтобы старые данные не загрузились обратно. Профиль ЧСС и зоны сохранятся.'
      : 'Будут удалены все текущие тренировки, замеры HRV, оценки Хупера, вес и теги дня. Профиль ЧСС и зоны сохранятся.';
    openConfirmModal(
      'Начать с чистого листа?',
      cleanMsg,
      'Очистить всё',
      async () => {
        AppState.workouts = [];
        AppState.hrvLogs = [];
        AppState.hooperLogs = [];
        AppState.weightLogs = [];
        AppState.dayTagsMap = {};
        AppState.morningRhrMap = {};
        AppState.skippedHrvDates = [];
        AppState.profile.workoutsClearedAt = null;
        AppState.profile.deletedIcuIds = [];
        if (icuOn && window.CloudSync && typeof window.CloudSync.disconnectIntervals === 'function') {
          await window.CloudSync.disconnectIntervals();
          if (typeof window.updateSyncBadges === 'function') window.updateSyncBadges();
        }
        saveState();
        if (window.CloudSync && typeof window.CloudSync.flushPendingPushes === 'function') {
          await window.CloudSync.flushPendingPushes();
        }
        renderAll();
        renderLoadHeatmap();
        renderLoadResponseChart();
        switchTab('workouts');
        showToast(icuOn ? 'Данные очищены, Intervals.icu отключён — можно начинать с чистого листа!' : 'Данные очищены — можно начинать с чистого листа!', 'success');
      }
    );
  });


  document.getElementById('toggle-hrv-paused').addEventListener('change', (e) => {
    AppState.profile.hrvPaused = e.target.checked;
    const noHrvLbl = document.getElementById('cab-nohrv-switch-lbl');
    if (noHrvLbl) {
      noHrvLbl.textContent = AppState.profile.hrvPaused ? 'Вкл' : 'Выкл';
      noHrvLbl.className = `text-[11px] font-semibold ${AppState.profile.hrvPaused ? 'text-emerald-700' : 'text-slate-400'}`;
    }
    saveState();
    renderAll();
    showToast(AppState.profile.hrvPaused ? 'Режим без датчика HRV включён: готовность считается по Хуперу, ЧСС покоя и нагрузке' : 'Мониторинг HRV снова активен', 'info');
  });

  document.getElementById('toggle-reminders')?.addEventListener('change', async (e) => {
    const on = !!e.target.checked;
    const lbl = document.getElementById('cab-reminders-switch-lbl');
    const applyLbl = (val) => {
      if (!lbl) return;
      lbl.textContent = val ? 'Вкл' : 'Выкл';
      lbl.className = `text-[11px] font-semibold ${val ? 'text-emerald-700' : 'text-slate-400'}`;
    };
    if (on && 'Notification' in window && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          e.target.checked = false;
          applyLbl(false);
          AppState.profile.remindersEnabled = false;
          saveState();
          showToast('Уведомления заблокированы в браузере — напоминания не включены', 'info');
          return;
        }
      } catch (err) {
        e.target.checked = false;
        applyLbl(false);
        AppState.profile.remindersEnabled = false;
        saveState();
        showToast('Не удалось запросить разрешение на уведомления', 'error');
        return;
      }
    }
    if (on && !('Notification' in window)) {
      e.target.checked = false;
      applyLbl(false);
      AppState.profile.remindersEnabled = false;
      saveState();
      showToast('Этот браузер не поддерживает уведомления', 'info');
      return;
    }
    AppState.profile.remindersEnabled = on;
    saveState();
    applyLbl(on);
    showToast(on ? 'Напоминания о утреннем чек-ине включены' : 'Напоминания отключены', 'info');
  });

  document.getElementById('toggle-coach-mode')?.addEventListener('change', async (e) => {
    const on = !!e.target.checked;
    AppState.currentUser.role = on ? 'coach' : 'athlete';
    const coachLbl = document.getElementById('cab-coach-switch-lbl');
    if (coachLbl) {
      coachLbl.textContent = on ? 'Вкл' : 'Выкл';
      coachLbl.className = `text-[11px] font-semibold ${on ? 'text-emerald-700' : 'text-slate-400'}`;
    }
    saveUserAuth();
    updateHeaderAuthUI();
    renderCabinetPanel();
    if (window.CloudSync && window.CloudSync.isLoggedIn()) {
      window.CloudSync.updateUserMetadata({ role: AppState.currentUser.role });
      if (on) await window.CloudSync.fetchCoachAthletes();
    }
    showToast(
      on
        ? 'Режим тренера включён: в меню открыта вкладка «Тренер»'
        : 'Режим тренера выключен',
      on ? 'success' : 'info'
    );
  });

  document.getElementById('btn-coach-refresh')?.addEventListener('click', async () => {
    if (window.CloudSync && window.CloudSync.isLoggedIn()) {
      await window.CloudSync.fetchCoachAthletes();
      renderCoachPanel();
      showToast('Данные подопечных обновлены', 'success');
    } else {
      renderCoachPanel();
      showToast('Обновлено (локальный режим)', 'info');
    }
  });

}
