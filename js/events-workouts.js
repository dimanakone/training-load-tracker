// === events-workouts.js: Обработчики модалки RPE, добавления/импорта тренировок и фильтров журнала ===

function initWorkoutEvents() {
  // RPE Modal Mode Tabs & Segment actions
  document.getElementById('tab-rpe-segments').addEventListener('click', () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (!w) return;
    rpeModalMode = 'segments';
    updateRpeModalUI(w);
  });

  ['rpe-w-dur', 'rpe-hr-avg'].forEach(inpId => {
    const el = document.getElementById(inpId);
    if (!el) return;
    el.addEventListener('input', () => {
      const w = workouts.find(x => x.id === activeRpeWorkoutId);
      if (!w || (Array.isArray(w.hrZones) && w.hrZones.length === 5)) return;
      const dSec = parseDurationSec(document.getElementById('rpe-w-dur').value, getWorkoutSec(w));
      const hrRaw = parseInt(document.getElementById('rpe-hr-avg').value, 10);
      const hrVal = (!isNaN(hrRaw) && hrRaw >= 30 && hrRaw <= 230) ? hrRaw : null;
      renderWorkoutZonesBar({ ...w, durationSec: dSec, durationMin: Math.max(1, Math.round(dSec / 60)), segments: draftSegments, hrAvg: hrVal });
    });
  });

  document.getElementById('rpe-w-sport')?.addEventListener('change', (e) => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    const sp = e.target.value;
    syncRpeSportDistanceUI(sp);
    if (w) updateRpeModalUI({ ...w, sport: sp });
  });

  document.getElementById('rpe-w-dist')?.addEventListener('input', () => {
    updateRpeHeaderPace();
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (w) updateSegmentsDurationBalance(w);
  });

  document.getElementById('tab-rpe-overall').addEventListener('click', () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (!w) return;
    rpeModalMode = 'overall';
    updateRpeModalUI(w);
  });

  document.getElementById('btn-add-segment').addEventListener('click', () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (!w) return;
    rpeModalMode = 'segments';
    const targetSec = parseDurationSec(document.getElementById('rpe-w-dur').value, getWorkoutSec(w) || 1800);
    const currentSec = draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
    const remSec = targetSec - currentSec;
    const nextSec = remSec > 0 ? Math.min(remSec, 600) : 300;
    draftSegments.push({
      id: 'seg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      name: draftSegments.length === 0 ? 'Разминка' : 'Интервал',
      type: draftSegments.length === 0 ? 'warmup' : 'interval',
      durationSec: nextSec,
      durationMin: Math.round((nextSec / 60) * 10) / 10,
      distanceKm: 0,
      hrAvg: w.hrAvg || null,
      rpe: 5
    });
    updateRpeModalUI(w);
  });

  document.getElementById('btn-seg-add-remainder').addEventListener('click', () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (!w) return;
    const targetSec = parseDurationSec(document.getElementById('rpe-w-dur').value, getWorkoutSec(w));
    const currentSec = draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
    const remSec = targetSec - currentSec;
    if (remSec <= 0) return;
    draftSegments.push({
      id: 'seg_' + Date.now() + '_rem',
      name: 'Заминка / остаток',
      type: 'cooldown',
      durationSec: remSec,
      durationMin: Math.round((remSec / 60) * 10) / 10,
      distanceKm: 0,
      hrAvg: w.hrAvg || null,
      rpe: 3
    });
    updateRpeModalUI(w);
  });

  document.getElementById('btn-seg-sync-total').addEventListener('click', () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (!w || draftSegments.length === 0) return;
    const segSumSec = draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
    if (segSumSec > 0) {
      document.getElementById('rpe-w-dur').value = formatSecMSS(segSumSec);
      updateRpeHeaderPace();
      updateSegmentsDurationBalance(w);
      showToast(`Общее время обновлено: ${formatSecMSS(segSumSec)}`);
    }
  });

  document.getElementById('btn-seg-sync-dist')?.addEventListener('click', () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (!w || draftSegments.length === 0) return;
    const curSp = document.getElementById('rpe-w-sport')?.value || w.sport;
    const segDistKm = Math.round(draftSegments.reduce((acc, s) => acc + (Number(s.distanceKm) || 0), 0) * 100) / 100;
    const distInp = document.getElementById('rpe-w-dist');
    if (distInp && segDistKm > 0) {
      distInp.value = formatDistForInput(segDistKm, curSp);
      updateRpeHeaderPace();
      updateSegmentsDurationBalance(w);
      showToast(isSwimSport(curSp) ? `Дистанция обновлена: ${Math.round(segDistKm * 1000)} м` : `Дистанция обновлена: ${segDistKm.toFixed(2)} км`);
    }
  });


  // RPE Modal Save / Close
  document.getElementById('btn-close-rpe').addEventListener('click', closeRpeModal);
  document.getElementById('btn-cancel-rpe').addEventListener('click', closeRpeModal);
  const btnDelRpeW = document.getElementById('btn-delete-rpe-workout');
  if (btnDelRpeW) {
    btnDelRpeW.addEventListener('click', () => {
      const w = workouts.find(x => x.id === activeRpeWorkoutId);
      if (!w) return;
      openConfirmModal(
        'Удалить тренировку?',
        `Тренировка «${w.sport}» от ${formatDateDMY(w.date)} (${w.durationMin} мин) будет удалена из журнала и всех расчётов нагрузки.`,
        'Удалить',
        () => {
          if (typeof recordDeletedIcuWorkout === 'function') recordDeletedIcuWorkout(w);
          workouts = workouts.filter(x => x.id !== w.id);
          saveState();
          renderAll();
          closeRpeModal();
          showToast('Тренировка удалена');
        }
      );
    });
  }
  let incOverallRpe = 5;
  const modalRpeInc = document.getElementById('modal-rpe-incomplete');
  const renderIncPicker = () => {
    const wrap = document.getElementById('rpe-inc-picker');
    const lbl = document.getElementById('rpe-inc-val-lbl');
    const curObj = RPE_SCALE.find(x => x.val === incOverallRpe) || RPE_SCALE[4];
    if (lbl) lbl.textContent = `${curObj.val} / 10 · ${curObj.short}`;
    if (!wrap) return;
    wrap.innerHTML = RPE_SCALE.map(item => `
      <button type="button" data-inc-rpe="${item.val}" data-tip="RPE ${item.val} — ${item.text}" class="tip-hover py-1.5 text-xs font-bold rounded-lg border transition ${item.color} ${item.val === incOverallRpe ? 'rpe-btn-active opacity-100' : 'opacity-75 hover:opacity-100'}">${item.label}</button>
    `).join('');
    wrap.querySelectorAll('[data-inc-rpe]').forEach(btn => {
      const val = parseInt(btn.getAttribute('data-inc-rpe'), 10) || 5;
      btn.addEventListener('click', () => {
        incOverallRpe = val;
        renderIncPicker();
      });
    });
  };

  const commitRpeSave = (forceOverallVal = null) => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (w) {
      w.segments = draftSegments.map(s => ({ ...s }));
      const effMode = typeof getEffectiveRpeMode === 'function' ? getEffectiveRpeMode() : rpeModalMode;
      if (forceOverallVal !== null) {
        w.rpeMode = 'overall';
        w.rpe = forceOverallVal;
      } else if (effMode === 'segments' && draftSegments.length > 0) {
        w.rpeMode = 'segments';
        const totalSegSec = w.segments.reduce((acc, s) => acc + getSegSec(s), 0);
        if (totalSegSec > 0) {
          w.durationSec = totalSegSec;
          w.durationMin = Math.max(1, Math.round(totalSegSec / 60));
        }
        w.rpe = calcEffectiveRpe(w);
      } else {
        w.rpeMode = 'overall';
        w.rpe = selectedRpeValue;
      }
      const newDate = document.getElementById('rpe-w-date').value;
      const newTime = document.getElementById('rpe-w-time').value;
      const newSport = document.getElementById('rpe-w-sport').value.trim();
      const newDurSec = parseDurationSec(document.getElementById('rpe-w-dur').value, 0);
      if (newDate) w.date = newDate;
      w.startTime = normalizeTimeInput(newTime, extractStartTime(w));
      w.startedAt = buildStartedAt(w.date, w.startTime);
      if (newSport) w.sport = newSport;
      if ((effMode === 'overall' || forceOverallVal !== null) && newDurSec > 0) {
        w.durationSec = newDurSec;
        w.durationMin = Math.max(1, Math.round(newDurSec / 60));
      }
      if (isDistanceSport(w.sport)) {
        w.distanceKm = parseDistFromInput(document.getElementById('rpe-w-dist')?.value, w.sport);
      } else {
        w.distanceKm = 0;
        if (Array.isArray(w.segments)) w.segments.forEach(s => { s.distanceKm = 0; });
      }
      sortWorkoutsChrono(workouts);
      const hrAvgInput = parseInt(document.getElementById('rpe-hr-avg').value, 10);
      const hrMaxInput = parseInt(document.getElementById('rpe-hr-max').value, 10);
      w.hrAvg = (!isNaN(hrAvgInput) && hrAvgInput >= 30 && hrAvgInput <= 230) ? hrAvgInput : null;
      w.hrMax = (!isNaN(hrMaxInput) && hrMaxInput >= 30 && hrMaxInput <= 230) ? hrMaxInput : null;
      w.note = document.getElementById('rpe-note').value.trim();
      saveState();
      renderAll();
      const finalLoad = calcSessionRpe(w);
      showToast(finalLoad !== null ? `Сохранено: sRPE ${finalLoad}` : 'Сохранено без оценки RPE', 'success');
    }
    if (modalRpeInc) modalRpeInc.classList.add('hidden');
    closeRpeModal();
  };

  const btnRpeIncBack = document.getElementById('btn-rpe-inc-back');
  if (btnRpeIncBack) {
    btnRpeIncBack.addEventListener('click', () => {
      if (modalRpeInc) modalRpeInc.classList.add('hidden');
      const segRows = document.querySelectorAll('#segments-editor-list > div');
      let scrolled = false;
      draftSegments.forEach((s, idx) => {
        const row = segRows[idx];
        if (!row) return;
        const missing = s.rpe === null || s.rpe === undefined || s.rpe === '';
        row.classList.toggle('ring-2', missing);
        row.classList.toggle('ring-rose-500', missing);
        if (missing && !scrolled) {
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          scrolled = true;
        }
      });
    });
  }
  const btnRpeIncNoRpe = document.getElementById('btn-rpe-inc-no-rpe');
  if (btnRpeIncNoRpe) {
    btnRpeIncNoRpe.addEventListener('click', () => {
      if (modalRpeInc) modalRpeInc.classList.add('hidden');
      checkDurationMismatchAndRun(commitSaveNoRpe);
    });
  }
  const btnRpeIncOverall = document.getElementById('btn-rpe-inc-overall');
  if (btnRpeIncOverall) {
    btnRpeIncOverall.addEventListener('click', () => commitRpeSave(incOverallRpe));
  }

  const modalRpeDur = document.getElementById('modal-rpe-dur-mismatch');
  let pendingDurConfirmAction = null;
  const checkDurationMismatchAndRun = (proceedFn) => {
    const effMode = typeof getEffectiveRpeMode === 'function' ? getEffectiveRpeMode() : rpeModalMode;
    if (effMode === 'segments' && draftSegments.length > 0 && modalRpeDur) {
      const segTotalSec = draftSegments.reduce((acc, s) => acc + getSegSec(s), 0);
      const w = workouts.find(x => x.id === activeRpeWorkoutId);
      const inputSec = parseDurationSec(document.getElementById('rpe-w-dur').value, getWorkoutSec(w));
      if (segTotalSec > 0 && inputSec > 0 && Math.abs(segTotalSec - inputSec) > 2) {
        const diffSec = segTotalSec - inputSec;
        const signStr = diffSec > 0 ? `+${formatSecMSS(diffSec)}` : `-${formatSecMSS(Math.abs(diffSec))}`;
        const msgEl = document.getElementById('rpe-dur-msg');
        const confBtn = document.getElementById('btn-rpe-dur-confirm');
        if (msgEl) {
          msgEl.textContent = `Сумма отсечек составляет ${formatSecMSS(segTotalSec)}, а указанное общее время тренировки — ${formatSecMSS(inputSec)} (${signStr}). Сохранить тренировку с новым временем ${formatSecMSS(segTotalSec)}?`;
        }
        if (confBtn) confBtn.textContent = `Сохранить (${formatSecMSS(segTotalSec)})`;
        pendingDurConfirmAction = () => {
          document.getElementById('rpe-w-dur').value = formatSecMSS(segTotalSec);
          proceedFn();
        };
        modalRpeDur.classList.remove('hidden');
        refreshIcons();
        return;
      }
    }
    proceedFn();
  };

  const btnRpeDurBack = document.getElementById('btn-rpe-dur-back');
  if (btnRpeDurBack) {
    btnRpeDurBack.addEventListener('click', () => {
      if (modalRpeDur) modalRpeDur.classList.add('hidden');
      pendingDurConfirmAction = null;
    });
  }
  const btnRpeDurConfirm = document.getElementById('btn-rpe-dur-confirm');
  if (btnRpeDurConfirm) {
    btnRpeDurConfirm.addEventListener('click', () => {
      if (modalRpeDur) modalRpeDur.classList.add('hidden');
      const fn = pendingDurConfirmAction;
      pendingDurConfirmAction = null;
      if (typeof fn === 'function') fn();
    });
  }

  const commitSaveNoRpe = () => {
    const w = workouts.find(x => x.id === activeRpeWorkoutId);
    if (w) {
      w.segments = draftSegments.map(s => ({ ...s, rpe: null }));
      if (rpeModalMode === 'segments' && draftSegments.length > 0) {
        w.rpeMode = 'segments';
        const totalSegSec = w.segments.reduce((acc, s) => acc + getSegSec(s), 0);
        if (totalSegSec > 0) {
          w.durationSec = totalSegSec;
          w.durationMin = Math.max(1, Math.round(totalSegSec / 60));
        }
      } else {
        w.rpeMode = 'overall';
      }
      w.rpe = null;
      const newDate = document.getElementById('rpe-w-date').value;
      const newTime = document.getElementById('rpe-w-time').value;
      const newSport = document.getElementById('rpe-w-sport').value.trim();
      const newDurSec = parseDurationSec(document.getElementById('rpe-w-dur').value, 0);
      if (newDate) w.date = newDate;
      w.startTime = normalizeTimeInput(newTime, extractStartTime(w));
      w.startedAt = buildStartedAt(w.date, w.startTime);
      if (newSport) w.sport = newSport;
      if (rpeModalMode === 'overall' && newDurSec > 0) {
        w.durationSec = newDurSec;
        w.durationMin = Math.max(1, Math.round(newDurSec / 60));
      }
      if (isDistanceSport(w.sport)) {
        w.distanceKm = parseDistFromInput(document.getElementById('rpe-w-dist')?.value, w.sport);
      } else {
        w.distanceKm = 0;
      }
      sortWorkoutsChrono(workouts);
      const hrAvgInput = parseInt(document.getElementById('rpe-hr-avg').value, 10);
      const hrMaxInput = parseInt(document.getElementById('rpe-hr-max').value, 10);
      w.hrAvg = (!isNaN(hrAvgInput) && hrAvgInput >= 30 && hrAvgInput <= 230) ? hrAvgInput : null;
      w.hrMax = (!isNaN(hrMaxInput) && hrMaxInput >= 30 && hrMaxInput <= 230) ? hrMaxInput : null;
      w.note = document.getElementById('rpe-note').value.trim();
      saveState();
      renderAll();
      showToast('Тренировка сохранена без оценки RPE — можно оценить позже', 'success');
    }
    closeRpeModal();
  };

  document.getElementById('btn-save-rpe').addEventListener('click', () => {
    const titleEl = document.getElementById('rpe-inc-title');
    const msgEl = document.getElementById('rpe-inc-msg');
    const backBtn = document.getElementById('btn-rpe-inc-back');

    const effMode = typeof getEffectiveRpeMode === 'function' ? getEffectiveRpeMode() : rpeModalMode;
    if (effMode === 'segments' && draftSegments.length > 0) {
      const unratedSegs = draftSegments.filter(s => s.rpe === null || s.rpe === undefined || s.rpe === '');
      const ratedSegs = draftSegments.filter(s => s.rpe !== null && s.rpe !== undefined && s.rpe !== '');
      // Show warning ONLY when segments are partially rated (some rated, some missed)
      if (ratedSegs.length > 0 && unratedSegs.length > 0 && modalRpeInc) {
        const avg = ratedSegs.reduce((acc, s) => acc + Number(s.rpe), 0) / ratedSegs.length;
        incOverallRpe = Math.max(1, Math.min(10, Math.round(avg)));
        if (titleEl) titleEl.textContent = 'RPE выставлен не у всех отсечек';
        if (msgEl) {
          msgEl.textContent = `Оценено ${ratedSegs.length} из ${draftSegments.length} отсечек (без оценки осталось ${unratedSegs.length}). Без оценки оставшихся отрезков итоговый sRPE будет неполным, а тренировка останется в списке неоценённых. Вернитесь к пропущенным отсечкам, сохраните без оценки или выберите один общий балл RPE за всю тренировку ниже.`;
        }
        if (backBtn) backBtn.textContent = 'К отсечкам';
        renderIncPicker();
        modalRpeInc.classList.remove('hidden');
        refreshIcons();
        return;
      }
    }
    checkDurationMismatchAndRun(() => commitRpeSave(null));
  });

  // Manual / Import Modal
  const modalManual = document.getElementById('modal-manual');
  const manualImportPane = document.getElementById('manual-import-pane');
  const manualFormPane = document.getElementById('manual-form-pane');
  const manualTabImport = document.getElementById('manual-tab-import');
  const manualTabForm = document.getElementById('manual-tab-form');
  const manualFileInput = document.getElementById('manual-file-input');
  const manualFileTitle = document.getElementById('manual-file-title');
  const manualFileHint = document.getElementById('manual-file-hint');
  let pendingManualFiles = null;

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

  const openAddWorkoutModal = window.openAddWorkoutModal = (mode = 'import') => {
    document.getElementById('m-date').value = isoDaysAgo(0);
    setTimeMaskInput('m-time', toLocalTimeStr(new Date()));
    pendingManualFiles = null;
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
        pendingManualFiles = files;
        if (manualFileTitle) manualFileTitle.textContent = files.length === 1 ? files[0].name : `Выбрано файлов: ${files.length}`;
        if (manualFileHint) manualFileHint.textContent = 'Нажмите «Сохранить и перейти к оценке», чтобы загрузить тренировку';
      }
    });
  }
  const runManualImport = async (openRpeAfter) => {
    if (!pendingManualFiles || pendingManualFiles.length === 0) {
      if (manualFileInput) manualFileInput.click();
      return;
    }
    const prevIds = new Set(workouts.map(w => w.id));
    await handleFiles(pendingManualFiles);
    pendingManualFiles = null;
    if (manualFileInput) manualFileInput.value = '';
    modalManual.classList.add('hidden');
    if (openRpeAfter) {
      const newlyAdded = workouts.find(w => !prevIds.has(w.id));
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
    workouts.unshift({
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
    sortWorkoutsChrono(workouts);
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
    if (workouts.length === 0) {
      showToast('Журнал тренировок уже пуст');
      return;
    }
    const icuOn = Boolean(syncIntegrations && syncIntegrations.icu);
    const clearMsg = icuOn
      ? `Будут удалены все записи тренировок (${workouts.length} шт.). Синхронизация с Intervals.icu продолжит загружать только новые тренировки после очистки — старые не вернутся (историю можно вернуть, переподключив Intervals.icu в Личном кабинете).`
      : `Будут удалены все записи тренировок (${workouts.length} шт.). Это действие нельзя отменить (советуем сначала скачать бэкап JSON в Кабинете).`;
    openConfirmModal(
      'Очистить журнал тренировок?',
      clearMsg,
      'Очистить журнал',
      async () => {
        workouts = [];
        profile.workoutsClearedAt = new Date().toISOString();
        try { localStorage.removeItem('trimp_icu_last_sync_v1'); } catch (e) {}
        saveState();
        if (window.CloudSync && typeof window.CloudSync.flushPendingPushes === 'function') {
          await window.CloudSync.flushPendingPushes();
        }
        renderAll();
        showToast('Журнал тренировок очищен');
      }
    );
  });


  // Live preview & duration balance when editing duration in #modal-rpe
  const rpeDurInput = document.getElementById('rpe-w-dur');
  if (rpeDurInput) {
    const handleRpeDurChange = (normalizeDisplay) => {
      const w = workouts.find(x => x.id === activeRpeWorkoutId);
      if (!w) return;
      const dSec = parseDurationSec(rpeDurInput.value, 0);
      if (dSec <= 0) return;
      if (normalizeDisplay) rpeDurInput.value = formatSecMSS(dSec);
      updateRpeHeaderPace();
      const updated = { ...w, durationSec: dSec, durationMin: Math.max(1, Math.round(dSec / 60)) };
      if (rpeModalMode === 'overall') updateRpePreviewSummary(updated);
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


  // Period filters, search, and pagination listeners
  const formatShortDate = (iso) => {
    if (!iso || iso.length < 10) return iso;
    return `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  };
  const syncWorkoutsPeriodUI = () => {
    const clr = document.getElementById('btn-workouts-date-clear');
    const btn = document.getElementById('btn-workouts-period');
    const lbl = document.getElementById('workouts-period-label');
    const hasRange = !!(workoutsDateFrom || workoutsDateTo);
    if (clr) clr.classList.toggle('hidden', !hasRange);
    if (lbl) {
      if (workoutsDateFrom && workoutsDateTo) lbl.textContent = `${formatShortDate(workoutsDateFrom)} – ${formatShortDate(workoutsDateTo)}`;
      else if (workoutsDateFrom) lbl.textContent = `с ${formatShortDate(workoutsDateFrom)}`;
      else if (workoutsDateTo) lbl.textContent = `по ${formatShortDate(workoutsDateTo)}`;
      else lbl.textContent = 'Период';
    }
    if (btn) {
      btn.className = hasRange
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg transition'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg transition';
    }
  };
  const periodPop = document.getElementById('workouts-period-popover');
  document.getElementById('btn-workouts-period').addEventListener('click', (e) => {
    e.stopPropagation();
    if (periodPop) periodPop.classList.toggle('hidden');
  });
  document.getElementById('btn-workouts-period-close').addEventListener('click', () => {
    if (periodPop) periodPop.classList.add('hidden');
  });
  document.getElementById('workouts-date-from').addEventListener('change', (e) => {
    workoutsDateFrom = e.target.value || '';
    workoutsVisibleLimit = 15;
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('workouts-date-to').addEventListener('change', (e) => {
    workoutsDateTo = e.target.value || '';
    workoutsVisibleLimit = 15;
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('btn-workouts-date-clear').addEventListener('click', () => {
    workoutsDateFrom = '';
    workoutsDateTo = '';
    document.getElementById('workouts-date-from').value = '';
    document.getElementById('workouts-date-to').value = '';
    workoutsVisibleLimit = 15;
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('workouts-sport-filter').addEventListener('change', (e) => {
    workoutsSportFilter = e.target.value;
    renderWorkoutsJournal();
  });
  document.getElementById('workouts-search').addEventListener('input', (e) => {
    workoutsSearchQuery = e.target.value;
    workoutsVisibleLimit = 15;
    renderWorkoutsJournal();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-clear-workout-filters]')) return;
    workoutsSearchQuery = '';
    workoutsSportFilter = 'all';
    workoutsDateFrom = '';
    workoutsDateTo = '';
    workoutsVisibleLimit = 15;
    document.getElementById('workouts-search').value = '';
    document.getElementById('workouts-sport-filter').value = 'all';
    document.getElementById('workouts-date-from').value = '';
    document.getElementById('workouts-date-to').value = '';
    if (periodPop) periodPop.classList.add('hidden');
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('btn-workouts-more').addEventListener('click', () => {
    workoutsVisibleLimit += 15;
    renderWorkoutsJournal();
  });
}
