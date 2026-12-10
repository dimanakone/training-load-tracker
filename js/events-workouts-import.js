// === events-workouts-import.js: Импорт и ручное добавление тренировок ===

window.initWorkoutImportEvents = function () {
  // Manual / Import Modal
  const modalManual = document.getElementById('modal-manual');
  const manualImportPane = document.getElementById('manual-import-pane');
  const manualFormPane = document.getElementById('manual-form-pane');
  const manualTabImport = document.getElementById('manual-tab-import');
  const manualTabForm = document.getElementById('manual-tab-form');
  const manualFileInput = document.getElementById('manual-file-input');
  const manualFileTitle = document.getElementById('manual-file-title');
  const manualFileHint = document.getElementById('manual-file-hint');
  window.pendingManualFiles = null;

  const setAddWorkoutMode = (mode) => {
    const isImport = mode === 'import';
    if (manualImportPane) manualImportPane.classList.toggle('hidden', !isImport);
    if (manualFormPane) manualFormPane.classList.toggle('hidden', isImport);
    if (manualTabImport) {
      manualTabImport.className = isImport
        ? 'py-2 px-2.5 text-xs font-semibold rounded-lg bg-white text-emerald-700 ring-1 ring-slate-300/80 shadow-sm transition inline-flex items-center justify-center gap-1.5'
        : 'py-2 px-2.5 text-xs font-medium rounded-lg text-slate-600 hover:text-slate-900 transition inline-flex items-center justify-center gap-1.5';
    }
    if (manualTabForm) {
      manualTabForm.className = !isImport
        ? 'py-2 px-2.5 text-xs font-semibold rounded-lg bg-white text-emerald-700 ring-1 ring-slate-300/80 shadow-sm transition inline-flex items-center justify-center gap-1.5'
        : 'py-2 px-2.5 text-xs font-medium rounded-lg text-slate-600 hover:text-slate-900 transition inline-flex items-center justify-center gap-1.5';
    }
  };

  window.openAddWorkoutModal = (mode = 'import') => {
    document.getElementById('m-date').value = isoDaysAgo(0);
    setTimeMaskInput('m-time', toLocalTimeStr(new Date()));
    window.pendingManualFiles = null;
    if (manualFileInput) manualFileInput.value = '';
    if (manualFileTitle) manualFileTitle.textContent = 'Выберите файл тренировки';
    if (manualFileHint) manualFileHint.textContent = '.fit (рекомендуется), .tcx, .gpx или .csv — отсечки и пульс подтянутся автоматически';
    setAddWorkoutMode(mode);
    modalManual.classList.remove('hidden');
    refreshIcons();
  };

  if (manualTabImport) manualTabImport.addEventListener('click', () => setAddWorkoutMode('import'));
  if (manualTabForm) manualTabForm.addEventListener('click', () => setAddWorkoutMode('manual'));
  if (manualFileInput) {
    manualFileInput.addEventListener('change', (e) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        window.pendingManualFiles = files;
        if (manualFileTitle) manualFileTitle.textContent = files.length === 1 ? files[0].name : `Выбрано файлов: ${files.length}`;
        if (manualFileHint) manualFileHint.textContent = 'Нажмите «Сохранить и перейти к оценке», чтобы загрузить тренировку';
      }
    });
  }

  const runManualImport = async (openRpeAfter) => {
    if (!window.pendingManualFiles || window.pendingManualFiles.length === 0) {
      if (manualFileInput) manualFileInput.click();
      return;
    }
    const prevIds = new Set(AppState.workouts.map((w) => w.id));
    await handleFiles(window.pendingManualFiles);
    window.pendingManualFiles = null;
    if (manualFileInput) manualFileInput.value = '';
    modalManual.classList.add('hidden');
    if (openRpeAfter) {
      const newlyAdded = AppState.workouts.find((w) => !prevIds.has(w.id));
      if (newlyAdded) openRpeModal(newlyAdded.id, { isNew: true });
    } else {
      showToast('Тренировка загружена — оценить RPE можно позже', 'success');
    }
  };

  const btnManualDoImport = document.getElementById('btn-manual-do-import');
  if (btnManualDoImport) btnManualDoImport.addEventListener('click', () => runManualImport(true));
  const btnCancelManualImp = document.getElementById('btn-cancel-manual-imp');
  if (btnCancelManualImp) btnCancelManualImp.addEventListener('click', () => modalManual.classList.add('hidden'));

  const saveManualWorkout = (openRpeAfter) => {
    const formEl = document.getElementById('manual-form');
    if (formEl && !formEl.reportValidity()) return;
    const newId = 'man_' + Date.now();
    const mSport = document.getElementById('m-sport').value;
    const durSec = parseDurationSec(document.getElementById('m-duration').value, 1800);
    const dur = Math.max(1, Math.round(durSec / 60));
    const hrAvg = parseInt(document.getElementById('m-hr-avg').value, 10) || null;
    const segments = [];
    const mDate = document.getElementById('m-date').value;
    const mTime = normalizeTimeInput(document.getElementById('m-time').value, '08:00');
    AppState.workouts.unshift({
      id: newId,
      date: mDate,
      startTime: mTime,
      startedAt: buildStartedAt(mDate, mTime),
      sport: mSport,
      durationSec: durSec,
      durationMin: dur,
      distanceKm: isDistanceSport(mSport) ? parseDistFromInput(document.getElementById('m-distance').value, mSport) : 0,
      hrAvg,
      hrMax: parseInt(document.getElementById('m-hr-max').value, 10) || null,
      rpe: null,
      note: '',
      source: 'Ручной ввод',
      segments
    });
    sortWorkoutsChrono(AppState.workouts);
    saveState();
    renderAll();
    modalManual.classList.add('hidden');
    if (openRpeAfter) {
      openRpeModal(newId, { isNew: true });
    } else {
      showToast('Тренировка сохранена — оценить RPE можно позже', 'success');
    }
  };

  document.getElementById('btn-workouts-add')?.addEventListener('click', () => openAddWorkoutModal('import'));
  document.getElementById('btn-close-manual').addEventListener('click', () => modalManual.classList.add('hidden'));
  document.getElementById('btn-cancel-manual').addEventListener('click', () => modalManual.classList.add('hidden'));
  document.getElementById('manual-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveManualWorkout(true);
  });

  // Clear All Workouts (with confirmation)
  document.getElementById('btn-clear-all').addEventListener('click', () => {
    if (AppState.workouts.length === 0) {
      showToast('Журнал тренировок уже пуст');
      return;
    }
    const icuOn = Boolean(AppState.syncIntegrations && AppState.syncIntegrations.icu);
    const clearMsg = icuOn
      ? `Будут удалены все записи тренировок (${AppState.workouts.length} шт.). Синхронизация с Intervals.icu продолжит загружать только новые тренировки после очистки — старые не вернутся (историю можно вернуть, переподключив Intervals.icu в Личном кабинете).`
      : `Будут удалены все записи тренировок (${AppState.workouts.length} шт.). Это действие нельзя отменить (советуем сначала скачать бэкап JSON в Кабинете).`;
    openConfirmModal(
      'Очистить журнал тренировок?',
      clearMsg,
      'Очистить журнал',
      async () => {
        AppState.workouts = [];
        AppState.profile.workoutsClearedAt = new Date().toISOString();
        try { await window.DataStore.deleteLocalOnly('trimp_icu_last_sync_v1'); } catch (e) {}
        saveState();
        if (window.CloudSync && typeof window.CloudSync.flushPendingPushes === 'function') {
          await window.CloudSync.flushPendingPushes();
        }
        try {
          const sb = window.CloudSyncAuth && typeof window.CloudSyncAuth.getClient === 'function'
            ? window.CloudSyncAuth.getClient() : null;
          const uid = window.CloudSyncCore && window.CloudSyncCore.activeUser
            ? window.CloudSyncCore.activeUser.id : null;
          if (sb && uid) {
            const delRes = await sb.from('workouts').delete().eq('user_id', uid);
            if (!delRes.error) {
              window.CloudSyncCore.lastSyncedWorkoutsMap.set(uid, []);
              window.CloudSyncCore.lastSyncedWorkoutsUserId = uid;
            }
          }
        } catch (e) {}
        renderAll();
        showToast('Журнал тренировок очищен');
      }
    );
  });

  // Live preview & duration balance when editing duration in #modal-rpe
  const rpeDurInput = document.getElementById('rpe-w-dur');
  if (rpeDurInput) {
    const handleRpeDurChange = (normalizeDisplay) => {
      const w = AppState.workouts.find((x) => x.id === AppState.activeRpeWorkoutId);
      if (!w) return;
      const dSec = parseDurationSec(rpeDurInput.value, 0);
      if (dSec <= 0) return;
      if (normalizeDisplay) rpeDurInput.value = formatSecMSS(dSec);
      updateRpeHeaderPace();
      const updated = { ...w, durationSec: dSec, durationMin: Math.max(1, Math.round(dSec / 60)) };
      if (AppState.rpeModalMode === 'overall') updateRpePreviewSummary(updated);
      else updateSegmentsDurationBalance(updated);
    };
    rpeDurInput.addEventListener('input', () => handleRpeDurChange(false));
    rpeDurInput.addEventListener('blur', () => handleRpeDurChange(true));
  }

  // Sync manual modal distance field visibility by sport
  const syncManualSportUI = () => {
    const sp = document.getElementById('m-sport')?.value || 'Бег';
    const showDist = isDistanceSport(sp);
    const isSwim = isSwimSport(sp);
    const dWrap = document.getElementById('m-distance-wrap');
    const dLbl = document.getElementById('m-distance-label');
    const dInp = document.getElementById('m-distance');
    const mRow = document.getElementById('m-metrics-row');
    if (dWrap) dWrap.classList.toggle('hidden', !showDist);
    if (mRow) mRow.className = showDist ? 'grid grid-cols-3 gap-2.5' : 'grid grid-cols-2 gap-2.5';
    if (dLbl) dLbl.textContent = isSwim ? 'Дист. (м)' : 'Дист. (км)';
    if (dInp) {
      dInp.step = isSwim ? '25' : '0.01';
      if (isSwim && Number(dInp.value) > 0 && Number(dInp.value) < 50) dInp.value = '1500';
      else if (!isSwim && Number(dInp.value) >= 100) dInp.value = '6.5';
    }
  };
  document.getElementById('m-sport')?.addEventListener('change', syncManualSportUI);
  document.getElementById('m-duration')?.addEventListener('blur', (e) => {
    const s = parseDurationSec(e.target.value, 0);
    if (s > 0) e.target.value = formatSecMSS(s);
  });
  syncManualSportUI();
};
