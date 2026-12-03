// === app.js: Инициализация приложения, обработчики событий, тема и Service Worker ===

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
      if (forceOverallVal !== null) {
        w.rpeMode = 'overall';
        w.rpe = forceOverallVal;
      } else if (rpeModalMode === 'segments' && draftSegments.length > 0) {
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
      if ((rpeModalMode === 'overall' || forceOverallVal !== null) && newDurSec > 0) {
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
    if (rpeModalMode === 'segments' && draftSegments.length > 0 && modalRpeDur) {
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

    if (rpeModalMode === 'segments' && draftSegments.length > 0) {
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

  const openAddWorkoutModal = (mode = 'import') => {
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

  // HRV & BLE HR Sensor listeners
  document.getElementById('btn-ci-ble-scale')?.addEventListener('click', () => connectScaleBle('checkin'));
  document.getElementById('btn-modal-ble-scale')?.addEventListener('click', () => connectScaleBle('modal'));

  const modalWeight = document.getElementById('modal-weight');
  window.openWeightModal = (dateStr = isoDaysAgo(0)) => {
    const dtInput = document.getElementById('w-weight-date');
    const wInput = document.getElementById('w-weight-kg');
    const bfInput = document.getElementById('w-bodyfat-pct');
    const delBtn = document.getElementById('btn-delete-weight');
    dtInput.value = dateStr;
    const ex = weightLogs.find(x => x.date === dateStr);
    wInput.value = (ex && ex.weight !== null && ex.weight !== undefined) ? ex.weight : '';
    bfInput.value = (ex && ex.bodyFat !== null && ex.bodyFat !== undefined) ? ex.bodyFat : '';
    if (delBtn) delBtn.classList.toggle('hidden', !ex);
    modalWeight.classList.remove('hidden');
  };
  document.getElementById('w-weight-date')?.addEventListener('change', (e) => {
    if (e.target.value) window.openWeightModal(e.target.value);
  });
  document.getElementById('btn-add-weight')?.addEventListener('click', () => window.openWeightModal(isoDaysAgo(0)));
  document.getElementById('btn-close-weight')?.addEventListener('click', () => modalWeight.classList.add('hidden'));
  document.getElementById('btn-cancel-weight')?.addEventListener('click', () => modalWeight.classList.add('hidden'));
  document.getElementById('btn-delete-weight')?.addEventListener('click', () => {
    const dt = document.getElementById('w-weight-date').value;
    if (!dt) return;
    openConfirmModal(
      'Удалить замер веса?',
      `Вы действительно хотите удалить замер веса за ${dt}? Это действие нельзя отменить.`,
      'Да, удалить',
      () => {
        weightLogs = weightLogs.filter(x => x.date !== dt);
        saveState();
        renderWeightPanel();
        modalWeight.classList.add('hidden');
        showToast(`Замер веса за ${dt} удалён`);
      }
    );
  });
  document.getElementById('weight-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const dt = document.getElementById('w-weight-date').value;
    const wVal = parseFloat(document.getElementById('w-weight-kg').value);
    const bfVal = parseFloat(document.getElementById('w-bodyfat-pct').value);
    const hasW = !isNaN(wVal) && wVal >= 25 && wVal <= 250;
    const hasBf = !isNaN(bfVal) && bfVal >= 3 && bfVal <= 60;
    if (!hasW && !hasBf) {
      showToast('Укажите вес или процент жира', 'error');
      return;
    }
    upsertWeightLog({
      id: 'wlog_' + Date.now(),
      date: dt,
      weight: hasW ? Math.round(wVal * 10) / 10 : null,
      bodyFat: hasBf ? Math.round(bfVal * 10) / 10 : null,
      source: 'Вручную'
    });
    renderWeightPanel();
    modalWeight.classList.add('hidden');
    showToast('Замер веса сохранён', 'success');
  });

  document.querySelectorAll('.weight-chart-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      weightChartMode = btn.getAttribute('data-weight-mode') || 'weight';
      document.querySelectorAll('.weight-chart-mode-btn').forEach(b => {
        const act = b === btn;
        b.className = `weight-chart-mode-btn px-2.5 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeightPanel();
    });
  });
  document.querySelectorAll('.weight-days-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      weightChartDays = parseInt(btn.getAttribute('data-weight-days'), 10) || 14;
      weightVisibleLimit = 20;
      document.querySelectorAll('.weight-days-btn').forEach(b => {
        const act = b === btn;
        b.className = `weight-days-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeightPanel();
    });
  });
  document.getElementById('weight-period-filter')?.addEventListener('change', (e) => {
    weightHistoryPeriod = e.target.value;
    weightVisibleLimit = parseInt(weightHistoryPeriod, 10) || 14;
    renderWeightHistoryTable([...weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-weight-more')?.addEventListener('click', () => {
    weightVisibleLimit += (parseInt(weightHistoryPeriod, 10) || 14);
    renderWeightHistoryTable([...weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-clear-weight')?.addEventListener('click', () => {
    openConfirmModal('Очистить историю веса?', 'Все сохранённые замеры веса и процента жира будут удалены.', 'Очистить', () => {
      weightLogs = [];
      saveState();
      renderWeightPanel();
      showToast('История замеров веса очищена');
    });
  });
  document.getElementById('btn-hrv-modal-ble')?.addEventListener('click', () => {
    document.getElementById('modal-hrv').classList.add('hidden');
    switchTab('recovery');
    connectHrSensorBle();
  });
  const btnCiBle = document.getElementById('btn-ci-ble');
  if (btnCiBle) {
    btnCiBle.addEventListener('click', () => {
      document.getElementById('modal-checkin').classList.add('hidden');
      switchTab('recovery');
      connectHrSensorBle();
    });
  }
  document.getElementById('btn-close-ble-modal')?.addEventListener('click', () => {
    if (typeof closeBleModal === 'function') closeBleModal();
    else document.getElementById('modal-ble-hrv')?.classList.add('hidden');
  });
  document.getElementById('btn-ble-save').addEventListener('click', finishAndSaveBleReading);
  document.getElementById('btn-ble-stop').addEventListener('click', stopBleSession);
  const modalHrv = document.getElementById('modal-hrv');
  const loadHrvForDate = (dt) => {
    const hrvEntry = hrvLogs.find(h => h.date === dt);
    document.getElementById('h-rmssd-wrap').classList.toggle('hidden', !!profile.hrvPaused);
    document.getElementById('hrv-modal-title').textContent = profile.hrvPaused ? 'Утренний пульс покоя (RHR)' : 'Утренний замер HRV и ЧСС';
    document.getElementById('h-rmssd').value = hrvEntry ? hrvEntry.rmssd : '';
    document.getElementById('h-hr').value = morningRhrMap[dt] || (hrvEntry && hrvEntry.hrRest) || (profile.hrRest || 56);
    const delHrvBtn = document.getElementById('btn-delete-hrv');
    if (delHrvBtn) delHrvBtn.classList.toggle('hidden', !(hrvEntry || morningRhrMap[dt] || skippedHrvDates.includes(dt)));
  };
  document.getElementById('btn-add-hrv').addEventListener('click', () => {
    const dt = isoDaysAgo(0);
    document.getElementById('h-date').value = dt;
    loadHrvForDate(dt);
    modalHrv.classList.remove('hidden');
  });
  document.getElementById('h-date').addEventListener('change', (e) => {
    if (e.target.value) loadHrvForDate(e.target.value);
  });
  document.getElementById('btn-close-hrv').addEventListener('click', () => modalHrv.classList.add('hidden'));
  document.getElementById('btn-cancel-hrv').addEventListener('click', () => modalHrv.classList.add('hidden'));
  const btnDelHrv = document.getElementById('btn-delete-hrv');
  if (btnDelHrv) {
    btnDelHrv.addEventListener('click', () => {
      const dt = document.getElementById('h-date').value;
      if (!dt) return;
      openConfirmModal(
        'Удалить утренний замер?',
        `Вы действительно хотите удалить утренний замер за ${dt}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          delete morningRhrMap[dt];
          hrvLogs = hrvLogs.filter(x => x.date !== dt);
          skippedHrvDates = skippedHrvDates.filter(d => d !== dt);
          saveState();
          renderAll();
          modalHrv.classList.add('hidden');
          showToast(`Утренний замер за ${dt} удалён`);
        }
      );
    });
  }
  document.getElementById('hrv-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const dt = document.getElementById('h-date').value;
    const rmssd = parseFloat(document.getElementById('h-rmssd').value);
    const hrIn = parseInt(document.getElementById('h-hr').value, 10);
    const hasRmssd = !profile.hrvPaused && !isNaN(rmssd) && rmssd > 0;
    const hasHr = !isNaN(hrIn) && hrIn >= 30 && hrIn <= 140;

    if (!hasRmssd && !hasHr) {
      showToast('Укажите HRV или утренний пульс покоя (ЧСС)', 'error');
      return;
    }
    if (hasHr) morningRhrMap[dt] = hrIn;
    if (hasRmssd) {
      skippedHrvDates = skippedHrvDates.filter(d => d !== dt);
      upsertHrvLog({
        id: 'hrvman_' + Date.now(),
        date: dt,
        rmssd: Math.round(rmssd * 10) / 10,
        hrRest: hasHr ? hrIn : null,
        source: 'Ручной ввод'
      });
      showToast('Утренний замер HRV сохранён', 'success');
    } else {
      if (!skippedHrvDates.includes(dt)) skippedHrvDates.push(dt);
      const existing = hrvLogs.find(x => x.date === dt);
      upsertHrvLog({
        id: existing ? existing.id : ('rhr_' + Date.now()),
        date: dt,
        rmssd: existing ? existing.rmssd : null,
        hrRest: hrIn,
        source: 'Ручной ввод'
      });
      showToast(`Утренний пульс покоя сохранён: ${hrIn} уд/мин`, 'success');
    }
    modalHrv.classList.add('hidden');
  });

  // Hooper Index Modal
  const modalHooper = document.getElementById('modal-hooper');
  const syncHooperPreview = () => {
    const sl = parseInt(document.getElementById('hp-sleep').value, 10);
    const fa = parseInt(document.getElementById('hp-fatigue').value, 10);
    const st = parseInt(document.getElementById('hp-stress').value, 10);
    const so = parseInt(document.getElementById('hp-soreness').value, 10);
    document.getElementById('hp-lbl-sleep').textContent = formatHooperScaleLabel('sleep', sl);
    document.getElementById('hp-lbl-fatigue').textContent = formatHooperScaleLabel('fatigue', fa);
    document.getElementById('hp-lbl-stress').textContent = formatHooperScaleLabel('stress', st);
    document.getElementById('hp-lbl-soreness').textContent = formatHooperScaleLabel('soreness', so);
    document.getElementById('hp-preview-total').textContent = `${sl + fa + st + so} / 28`;
  };
  ['hp-sleep', 'hp-fatigue', 'hp-stress', 'hp-soreness'].forEach(id => {
    document.getElementById(id).addEventListener('input', syncHooperPreview);
  });
  const loadHooperForDate = (dt) => {
    const hpEntry = hooperLogs.find(h => h.date === dt);
    document.getElementById('hp-sleep').value = hpEntry ? hpEntry.sleep : 4;
    document.getElementById('hp-fatigue').value = hpEntry ? hpEntry.fatigue : 4;
    document.getElementById('hp-stress').value = hpEntry ? hpEntry.stress : 4;
    document.getElementById('hp-soreness').value = hpEntry ? hpEntry.soreness : 4;
    selectedHooperTags = [...(dayTagsMap[dt] || [])];
    renderHooperTagsGrid();
    syncHooperPreview();
    const delHpBtn = document.getElementById('btn-delete-hooper');
    if (delHpBtn) delHpBtn.classList.toggle('hidden', !hpEntry);
  };
  document.getElementById('btn-add-hooper').addEventListener('click', () => {
    const dt = isoDaysAgo(0);
    document.getElementById('hp-date').value = dt;
    loadHooperForDate(dt);
    modalHooper.classList.remove('hidden');
  });
  document.getElementById('hp-date').addEventListener('change', (e) => {
    if (e.target.value) loadHooperForDate(e.target.value);
  });
  document.getElementById('btn-close-hooper').addEventListener('click', () => modalHooper.classList.add('hidden'));
  document.getElementById('btn-cancel-hooper').addEventListener('click', () => modalHooper.classList.add('hidden'));
  const btnDelHooper = document.getElementById('btn-delete-hooper');
  if (btnDelHooper) {
    btnDelHooper.addEventListener('click', () => {
      const dt = document.getElementById('hp-date').value;
      if (!dt) return;
      openConfirmModal(
        'Удалить оценку Индекса Хупера?',
        `Вы действительно хотите удалить оценку Индекса Хупера за ${dt}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          hooperLogs = hooperLogs.filter(x => x.date !== dt);
          delete dayTagsMap[dt];
          saveState();
          renderAll();
          modalHooper.classList.add('hidden');
          showToast(`Индекс Хупера за ${dt} удалён`);
        }
      );
    });
  }
  document.getElementById('hooper-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const sleep = parseInt(document.getElementById('hp-sleep').value, 10);
    const fatigue = parseInt(document.getElementById('hp-fatigue').value, 10);
    const stress = parseInt(document.getElementById('hp-stress').value, 10);
    const soreness = parseInt(document.getElementById('hp-soreness').value, 10);
    const total = sleep + fatigue + stress + soreness;
    const hpDt = document.getElementById('hp-date').value;
    if (selectedHooperTags.length > 0) dayTagsMap[hpDt] = [...selectedHooperTags];
    else delete dayTagsMap[hpDt];
    upsertHooperLog({ id: 'hp_' + Date.now(), date: hpDt, sleep, fatigue, stress, soreness, total });
    modalHooper.classList.add('hidden');
    showToast(`Индекс Хупера сохранён: ${total} / 28`, 'success');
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
    if (!currentUser.loggedIn) return;
    if (accHoverTimer) clearTimeout(accHoverTimer);
    accHover.classList.remove('hidden');
  });
  accWrap.addEventListener('mouseleave', () => {
    accHoverTimer = setTimeout(() => accHover.classList.add('hidden'), 150);
  });

  document.getElementById('btn-open-auth').addEventListener('click', () => {
    if (currentUser.loggedIn) {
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
        profile.sex = regSex;
        profile.level = regLevel;
        if (regDob && regAge !== null) {
          profile.birthDate = regDob;
          profile.age = regAge;
          profile.hrMax = Math.round(208 - 0.7 * regAge);
          const m = profile.hrMax;
          profile.zoneThresholds = [Math.round(m * 0.5), Math.round(m * 0.6), Math.round(m * 0.7), Math.round(m * 0.8), Math.round(m * 0.9)];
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
        const { error } = await window.CloudSync.signIn(email, password);
        if (error) {
          showToast('Неверный E-mail или пароль (либо E-mail ещё не подтверждён)', 'error');
          return;
        }
        modalAuth.classList.add('hidden');
        if (currentUser.role === 'coach') switchTab('coach'); else switchTab('profile');
        showToast(`С возвращением, ${currentUser.name}!`, 'success');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = prevBtnTxt;
      }
    }
  });
  document.getElementById('btn-demo-athlete')?.addEventListener('click', () => {
    currentUser = { name: 'Атлет (Демо)', email: 'athlete@example.com', role: 'athlete', loggedIn: true };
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
    const ageVal = getAgeFromBirthDate(dobVal) ?? getProfileAge(profile);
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
    const hrMaxVal = parseInt(document.getElementById('cab-hr-max').value, 10) || profile.hrMax || 188;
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
      const pctArr = pctRawStr.split(/[,;\s]+/).map(x => parseFloat(x)).filter(x => !isNaN(x) && x > 20 && x <= 100);
      if (!pctRawStr || pctArr.length !== 5 || !(pctArr[0] < pctArr[1] && pctArr[1] < pctArr[2] && pctArr[2] < pctArr[3] && pctArr[3] < pctArr[4])) {
        showToast('Ошибка: укажите 5 возрастающих процентов от ЧСС макс. (например: 50, 60, 70, 80, 90)', 'error');
        return;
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
    currentUser.firstName = fn;
    currentUser.lastName = ln;
    currentUser.name = [fn, ln].filter(Boolean).join(' ');
    profile.hrRest = hrRestVal;
    profile.hrMax = hrMaxVal;
    profile.sex = document.getElementById('cab-sex').value;
    profile.level = document.getElementById('cab-level').value || 'amateur';
    const dobVal = document.getElementById('cab-birthdate')?.value || '';
    const ageVal = getAgeFromBirthDate(dobVal);
    profile.birthDate = dobVal || null;
    profile.age = ageVal;
    const lthrRaw = parseInt(document.getElementById('cab-lthr').value, 10); profile.lthr = (!isNaN(lthrRaw) && lthrRaw >= 100 && lthrRaw <= 210) ? lthrRaw : null;
    const gTog = document.getElementById('toggle-weekly-goals');
    profile.weeklyGoalsEnabled = gTog ? !!gTog.checked : false;
    const ghVal = parseFloat(document.getElementById('cab-goal-hours')?.value);
    const gdVal = parseFloat(document.getElementById('cab-goal-dist')?.value);
    profile.weeklyGoalHours = (!isNaN(ghVal) && ghVal >= 0) ? ghVal : 0;
    profile.weeklyGoalDist = (!isNaN(gdVal) && gdVal >= 0) ? gdVal : 0;
    profile.zoneThresholds = zVals;
    saveUserAuth();
    saveState();
    if (window.CloudSync && window.CloudSync.isLoggedIn()) {
      window.CloudSync.updateUserMetadata({
        first_name: fn,
        last_name: ln,
        full_name: currentUser.name,
        role: currentUser.role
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
    coachAthletes.push({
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
  window.updateSyncBadges = () => {
    const bIcu = document.getElementById('sync-badge-intervals');
    const btnIcu = document.getElementById('btn-toggle-intervals');
    if (bIcu && btnIcu) {
      bIcu.textContent = syncIntegrations.icu ? 'Автосинхронизация активна' : 'Не подключено';
      bIcu.className = syncIntegrations.icu ? 'px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800 whitespace-nowrap' : 'px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-200 text-slate-700 whitespace-nowrap';
      btnIcu.textContent = syncIntegrations.icu ? 'Отключить Intervals.icu' : 'Подключить Intervals.icu';
    }
  };

  window.updateSyncBadges();
  document.getElementById('btn-toggle-intervals')?.addEventListener('click', async () => {
    if (syncIntegrations.icu) {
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

  // Unified Morning Check-in listeners
  const modalCheckin = document.getElementById('modal-checkin');
  const syncCheckinPreview = () => {
    const sl = parseInt(document.getElementById('ci-sleep').value, 10);
    const fa = parseInt(document.getElementById('ci-fatigue').value, 10);
    const st = parseInt(document.getElementById('ci-stress').value, 10);
    const so = parseInt(document.getElementById('ci-soreness').value, 10);
    document.getElementById('ci-lbl-sleep').textContent = formatHooperScaleLabel('sleep', sl);
    document.getElementById('ci-lbl-fatigue').textContent = formatHooperScaleLabel('fatigue', fa);
    document.getElementById('ci-lbl-stress').textContent = formatHooperScaleLabel('stress', st);
    document.getElementById('ci-lbl-soreness').textContent = formatHooperScaleLabel('soreness', so);
    document.getElementById('ci-preview-hooper').textContent = `${sl + fa + st + so} / 28`;
    const rmssdVal = parseFloat(document.getElementById('ci-rmssd').value);
    const ciWrap = document.getElementById('ci-preview-hrv-wrap');
    if (profile.hrvPaused) {
      const hrV = parseInt(document.getElementById('ci-hr').value, 10);
      if (ciWrap) ciWrap.innerHTML = `Утр. ЧСС: <strong id="ci-preview-hrv">${!isNaN(hrV) ? `${hrV} уд/мин` : '—'}</strong>`;
    } else {
      if (ciWrap) ciWrap.innerHTML = `HRV: <strong id="ci-preview-hrv">${!isNaN(rmssdVal) && rmssdVal > 0 ? `${rmssdVal} мс` : 'не указан'}</strong>`;
    }
  };
  ['ci-sleep', 'ci-fatigue', 'ci-stress', 'ci-soreness', 'ci-rmssd', 'ci-hr'].forEach(id => {
    document.getElementById(id).addEventListener('input', syncCheckinPreview);
  });
  const loadCheckinForDate = (dt) => {
    const hrvEntry = hrvLogs.find(h => h.date === dt);
    const hpEntry = hooperLogs.find(h => h.date === dt);
    document.getElementById('ci-rmssd-wrap').classList.toggle('hidden', !!profile.hrvPaused);
    const ciBleBar = document.getElementById('ci-ble-bar');
    if (ciBleBar) ciBleBar.classList.toggle('hidden', !!profile.hrvPaused);
    document.getElementById('checkin-modal-title').textContent = profile.hrvPaused ? 'Утренний чек-ин (ЧСС покоя + Хупер)' : 'Утренний чек-ин (HRV + Хупер)';
    document.getElementById('ci-rmssd').value = hrvEntry ? hrvEntry.rmssd : '';
    document.getElementById('ci-hr').value = morningRhrMap[dt] || (hrvEntry && hrvEntry.hrRest) || (profile.hrRest || 56);
    document.getElementById('ci-sleep').value = hpEntry ? hpEntry.sleep : 4;
    document.getElementById('ci-fatigue').value = hpEntry ? hpEntry.fatigue : 4;
    document.getElementById('ci-stress').value = hpEntry ? hpEntry.stress : 4;
    document.getElementById('ci-soreness').value = hpEntry ? hpEntry.soreness : 4;
    const wEntry = weightLogs.find(x => x.date === dt);
    const ciW = document.getElementById('ci-weight');
    const ciBf = document.getElementById('ci-bodyfat');
    if (ciW) ciW.value = (wEntry && wEntry.weight !== null && wEntry.weight !== undefined) ? wEntry.weight : '';
    if (ciBf) ciBf.value = (wEntry && wEntry.bodyFat !== null && wEntry.bodyFat !== undefined) ? wEntry.bodyFat : '';
    selectedCheckinTags = [...(dayTagsMap[dt] || [])];
    renderCheckinTagsGrid();
    syncCheckinPreview();
    const delCiBtn = document.getElementById('btn-delete-checkin');
    const hasAny = !!(hrvEntry || hpEntry || wEntry || morningRhrMap[dt] || skippedHrvDates.includes(dt));
    if (delCiBtn) delCiBtn.classList.toggle('hidden', !hasAny);
  };
  document.querySelectorAll('.btn-open-checkin-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      const dt = isoDaysAgo(0);
      document.getElementById('ci-date').value = dt;
      loadCheckinForDate(dt);
      modalCheckin.classList.remove('hidden');
    });
  });
  document.getElementById('ci-date').addEventListener('change', (e) => {
    if (e.target.value) loadCheckinForDate(e.target.value);
  });
  document.getElementById('btn-close-checkin').addEventListener('click', () => modalCheckin.classList.add('hidden'));
  document.getElementById('btn-cancel-checkin').addEventListener('click', () => modalCheckin.classList.add('hidden'));
  const btnDelCheckin = document.getElementById('btn-delete-checkin');
  if (btnDelCheckin) {
    btnDelCheckin.addEventListener('click', () => {
      const dt = document.getElementById('ci-date').value;
      if (!dt) return;
      delete morningRhrMap[dt];
      hrvLogs = hrvLogs.filter(x => x.date !== dt);
      skippedHrvDates = skippedHrvDates.filter(d => d !== dt);
      hooperLogs = hooperLogs.filter(x => x.date !== dt);
      delete dayTagsMap[dt];
      saveState();
      renderAll();
      modalCheckin.classList.add('hidden');
      showToast(`Утренний чек-ин за ${dt} удалён`);
    });
  }
  document.getElementById('checkin-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const dt = document.getElementById('ci-date').value;
    const rmssd = parseFloat(document.getElementById('ci-rmssd').value);
    const hrRest = parseInt(document.getElementById('ci-hr').value, 10);
    const sleep = parseInt(document.getElementById('ci-sleep').value, 10);
    const fatigue = parseInt(document.getElementById('ci-fatigue').value, 10);
    const stress = parseInt(document.getElementById('ci-stress').value, 10);
    const soreness = parseInt(document.getElementById('ci-soreness').value, 10);
    const total = sleep + fatigue + stress + soreness;

    if (!isNaN(hrRest) && hrRest >= 30 && hrRest <= 140) {
      morningRhrMap[dt] = hrRest;
    }
    if (!profile.hrvPaused && !isNaN(rmssd) && rmssd > 0) {
      hrvLogs = hrvLogs.filter(h => h.date !== dt);
      skippedHrvDates = skippedHrvDates.filter(d => d !== dt);
      hrvLogs.push({
        id: 'ci_hrv_' + Date.now(),
        date: dt,
        rmssd: Math.round(rmssd * 10) / 10,
        hrRest: !isNaN(hrRest) ? hrRest : null,
        source: 'Утренний чек-ин'
      });
      hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
    } else {
      if (!skippedHrvDates.includes(dt)) skippedHrvDates.push(dt);
      if (!isNaN(hrRest) && hrRest >= 30 && hrRest <= 140) {
        const existing = hrvLogs.find(x => x.date === dt);
        hrvLogs = hrvLogs.filter(h => h.date !== dt);
        hrvLogs.push({
          id: existing ? existing.id : ('ci_rhr_' + Date.now()),
          date: dt,
          rmssd: existing ? existing.rmssd : null,
          hrRest,
          source: 'Утренний чек-ин (ЧСС)'
        });
        hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
      }
    }
    hooperLogs = hooperLogs.filter(x => x.date !== dt);
    hooperLogs.push({ id: 'ci_hp_' + Date.now(), date: dt, sleep, fatigue, stress, soreness, total });
    hooperLogs.sort((a, b) => a.date.localeCompare(b.date));
    if (selectedCheckinTags.length > 0) dayTagsMap[dt] = [...selectedCheckinTags];
    else delete dayTagsMap[dt];

    const wKgVal = parseFloat(document.getElementById('ci-weight')?.value);
    const bfPctVal = parseFloat(document.getElementById('ci-bodyfat')?.value);
    const hasW = !isNaN(wKgVal) && wKgVal >= 25 && wKgVal <= 250;
    const hasBf = !isNaN(bfPctVal) && bfPctVal >= 3 && bfPctVal <= 60;
    if (hasW || hasBf) {
      const prevW = weightLogs.find(x => x.date === dt);
      weightLogs = weightLogs.filter(x => x.date !== dt);
      weightLogs.push({
        id: prevW ? prevW.id : ('ci_w_' + Date.now()),
        date: dt,
        weight: hasW ? Math.round(wKgVal * 10) / 10 : null,
        bodyFat: hasBf ? Math.round(bfPctVal * 10) / 10 : null,
        source: 'Утренний чек-ин'
      });
      weightLogs.sort((a, b) => a.date.localeCompare(b.date));
    }

    saveState();
    renderAll();
    modalCheckin.classList.add('hidden');
    showToast('Утренний чек-ин сохранён', 'success');
  });

  // JSON Backup & Restore listeners
  document.getElementById('btn-export-json').addEventListener('click', () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      profile,
      currentUser,
      workouts,
      hrvLogs,
      hooperLogs,
      weightLogs,
      dayTagsMap,
      morningRhrMap,
      skippedHrvDates,
      coachesWithAccess,
      syncIntegrations
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trimp_backup_${isoDaysAgo(0)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Резервная копия JSON скачана', 'success');
  });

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
      workouts = data.workouts;
      if (Array.isArray(data.hrvLogs)) hrvLogs = data.hrvLogs;
      if (Array.isArray(data.hooperLogs)) hooperLogs = data.hooperLogs;
      if (Array.isArray(data.weightLogs)) weightLogs = data.weightLogs;
      if (data.dayTagsMap && typeof data.dayTagsMap === "object") dayTagsMap = data.dayTagsMap;
      if (data.morningRhrMap && typeof data.morningRhrMap === "object") morningRhrMap = data.morningRhrMap;
      if (Array.isArray(data.skippedHrvDates)) skippedHrvDates = data.skippedHrvDates;
      if (data.profile) profile = { ...profile, ...data.profile };
      if (data.currentUser) currentUser = { ...currentUser, ...data.currentUser };
      if (Array.isArray(data.coachesWithAccess)) coachesWithAccess = data.coachesWithAccess;
      if (data.syncIntegrations) syncIntegrations = { ...syncIntegrations, ...data.syncIntegrations };
      saveState();
      saveUserAuth();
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


  // Clean start (with confirmation)
  document.getElementById('btn-clean-start').addEventListener('click', () => {
    const icuOn = Boolean(syncIntegrations && syncIntegrations.icu);
    const cleanMsg = icuOn
      ? 'Будут удалены все текущие тренировки, замеры HRV, оценки Хупера, вес и теги дня, а синхронизация с Intervals.icu будет отключена, чтобы старые данные не загрузились обратно. Профиль ЧСС и зоны сохранятся.'
      : 'Будут удалены все текущие тренировки, замеры HRV, оценки Хупера, вес и теги дня. Профиль ЧСС и зоны сохранятся.';
    openConfirmModal(
      'Начать с чистого листа?',
      cleanMsg,
      'Очистить всё',
      async () => {
        workouts = [];
        hrvLogs = [];
        hooperLogs = [];
        weightLogs = [];
        dayTagsMap = {};
        morningRhrMap = {};
        skippedHrvDates = [];
        profile.workoutsClearedAt = null;
        profile.deletedIcuIds = [];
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

  const resetHealthAccordionState = (panelId) => {
    const map = {
      'hrv-history-panel': {
        setP: (v) => { hrvPeriod = v; },
        setL: (v) => { hrvVisibleLimit = v; },
        selId: 'hrv-period-filter',
        render: () => renderHrvHistoryTable([...hrvLogs].sort((a, b) => a.date.localeCompare(b.date)))
      },
      'hooper-history-panel': {
        setP: (v) => { hooperPeriod = v; },
        setL: (v) => { hooperVisibleLimit = v; },
        selId: 'hooper-period-filter',
        render: () => renderHooperHistoryTable([...hooperLogs].sort((a, b) => a.date.localeCompare(b.date)))
      },
      'weight-history-panel': {
        setP: (v) => { weightHistoryPeriod = v; },
        setL: (v) => { weightVisibleLimit = v; },
        selId: 'weight-period-filter',
        render: () => renderWeightHistoryTable([...weightLogs].sort((a, b) => a.date.localeCompare(b.date)))
      }
    };
    const cfg = map[panelId];
    if (cfg) {
      cfg.setP('14');
      cfg.setL(14);
      const sel = document.getElementById(cfg.selId);
      if (sel) sel.value = '14';
      cfg.render();
    }
    const p = document.getElementById(panelId);
    if (p) {
      p.querySelectorAll('.overflow-y-auto').forEach(el => { el.scrollTop = 0; });
    }
  };

  const healthAccordions = [
    { btnId: 'btn-toggle-hrv-history', panelId: 'hrv-history-panel', lblId: 'hrv-history-toggle-lbl', chevId: 'hrv-history-chevron' },
    { btnId: 'btn-toggle-hooper-history', panelId: 'hooper-history-panel', lblId: 'hooper-history-toggle-lbl', chevId: 'hooper-history-chevron' },
    { btnId: 'btn-toggle-weight-history', panelId: 'weight-history-panel', lblId: 'weight-history-toggle-lbl', chevId: 'weight-history-chevron' }
  ];
  healthAccordions.forEach(cfg => {
    const btn = document.getElementById(cfg.btnId);
    const panel = document.getElementById(cfg.panelId);
    const lbl = document.getElementById(cfg.lblId);
    const chev = document.getElementById(cfg.chevId);
    if (!btn || !panel) return;
    btn.addEventListener('click', () => {
      const willOpen = panel.classList.contains('hidden');
      healthAccordions.forEach(other => {
        if (other.panelId === cfg.panelId) return;
        const oBtn = document.getElementById(other.btnId);
        const oPanel = document.getElementById(other.panelId);
        const oLbl = document.getElementById(other.lblId);
        const oChev = document.getElementById(other.chevId);
        if (oPanel && !oPanel.classList.contains('hidden')) {
          oPanel.classList.add('hidden');
          if (oBtn) oBtn.setAttribute('aria-expanded', 'false');
          if (oLbl) oLbl.textContent = 'Показать';
          if (oChev) oChev.style.transform = 'rotate(0deg)';
          resetHealthAccordionState(other.panelId);
        }
      });
      resetHealthAccordionState(cfg.panelId);
      panel.classList.toggle('hidden', !willOpen);
      btn.setAttribute('aria-expanded', String(willOpen));
      if (lbl) lbl.textContent = willOpen ? 'Скрыть' : 'Показать';
      if (chev) chev.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      if (willOpen) {
        requestAnimationFrame(() => {
          panel.querySelectorAll('.overflow-y-auto').forEach(el => { el.scrollTop = 0; });
        });
      }
    });
  });

  document.getElementById('btn-clear-hrv').addEventListener('click', () => {
    if (hrvLogs.length === 0) return;
    const paused = !!profile.hrvPaused;
    openConfirmModal(
      paused ? 'Очистить историю утреннего ЧСС?' : 'Очистить историю HRV?',
      `Будут удалены все утренние физиологические замеры (${hrvLogs.length} шт.). Это действие нельзя отменить.`,
      'Очистить',
      () => {
        hrvLogs = [];
        morningRhrMap = {};
        saveState();
        renderAll();
        showToast(paused ? 'История утреннего ЧСС очищена' : 'История замеров HRV очищена');
      }
    );
  });
  document.getElementById('btn-clear-hooper').addEventListener('click', () => {
    if (hooperLogs.length === 0) return;
    openConfirmModal(
      'Очистить историю Хупера?',
      `Будут удалены все оценки Индекса Хупера (${hooperLogs.length} шт.). Это действие нельзя отменить.`,
      'Очистить',
      () => {
        hooperLogs = [];
        saveState();
        renderAll();
        showToast('История Индекса Хупера очищена');
      }
    );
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
    if (window.Chart) {
      Chart.defaults.color = isDark ? '#cbd5e1' : '#475569';
      Chart.defaults.borderColor = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.25)';
    }
    const icon = document.getElementById('theme-icon');
    if (icon) icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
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
  try {
    if (localStorage.getItem('trimp_theme_v1') === 'dark') applyTheme(true);
  } catch (e) {}
  document.getElementById('btn-toggle-theme').addEventListener('click', () => {
    const nextDark = !document.documentElement.classList.contains('dark');
    applyTheme(nextDark);
    try { localStorage.setItem('trimp_theme_v1', nextDark ? 'dark' : 'light'); } catch (e) {}
  });

  // Offline Service Worker registration (active on HTTPS / localhost)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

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
  document.getElementById('btn-workouts-more').addEventListener('click', () => {
    workoutsVisibleLimit += 15;
    renderWorkoutsJournal();
  });
  document.getElementById('hrv-period-filter').addEventListener('change', (e) => {
    hrvPeriod = e.target.value;
    hrvVisibleLimit = parseInt(hrvPeriod, 10) || 14;
    renderHrvHistoryTable([...hrvLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-hrv-more').addEventListener('click', () => {
    hrvVisibleLimit += (parseInt(hrvPeriod, 10) || 14);
    renderHrvHistoryTable([...hrvLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('hooper-period-filter').addEventListener('change', (e) => {
    hooperPeriod = e.target.value;
    hooperVisibleLimit = parseInt(hooperPeriod, 10) || 14;
    renderHooperHistoryTable([...hooperLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-hooper-more').addEventListener('click', () => {
    hooperVisibleLimit += (parseInt(hooperPeriod, 10) || 14);
    renderHooperHistoryTable([...hooperLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });

  document.getElementById('toggle-weekly-goals')?.addEventListener('change', (e) => {
    const on = !!e.target.checked;
    profile.weeklyGoalsEnabled = on;
    const lbl = document.getElementById('cab-goals-switch-lbl');
    const wrap = document.getElementById('cab-goals-inputs-wrap');
    if (lbl) {
      lbl.textContent = on ? 'Вкл' : 'Выкл';
      lbl.className = `text-[11px] font-semibold ${on ? 'text-emerald-700' : 'text-slate-400'}`;
    }
    if (wrap) wrap.classList.toggle('hidden', !on);
    saveState();
    renderKpis();
    renderHome();
    showToast(on ? 'Недельный план (цель) включён' : 'Недельный план (цель) выключен', on ? 'success' : 'info');
  });
  ['cab-goal-hours', 'cab-goal-dist'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      const ghVal = parseFloat(document.getElementById('cab-goal-hours')?.value);
      const gdVal = parseFloat(document.getElementById('cab-goal-dist')?.value);
      profile.weeklyGoalHours = (!isNaN(ghVal) && ghVal >= 0) ? ghVal : 0;
      profile.weeklyGoalDist = (!isNaN(gdVal) && gdVal >= 0) ? gdVal : 0;
      saveState();
      renderKpis();
      renderHome();
      showToast('Недельный план (цель) обновлён', 'success');
    });
  });

  document.getElementById('toggle-hrv-paused').addEventListener('change', (e) => {
    profile.hrvPaused = e.target.checked;
    const noHrvLbl = document.getElementById('cab-nohrv-switch-lbl');
    if (noHrvLbl) {
      noHrvLbl.textContent = profile.hrvPaused ? 'Вкл' : 'Выкл';
      noHrvLbl.className = `text-[11px] font-semibold ${profile.hrvPaused ? 'text-emerald-700' : 'text-slate-400'}`;
    }
    saveState();
    renderAll();
    showToast(profile.hrvPaused ? 'Режим без датчика HRV включён: готовность считается по Хуперу, ЧСС покоя и нагрузке' : 'Мониторинг HRV снова активен', 'info');
  });

  document.getElementById('toggle-coach-mode')?.addEventListener('change', async (e) => {
    const on = !!e.target.checked;
    currentUser.role = on ? 'coach' : 'athlete';
    const coachLbl = document.getElementById('cab-coach-switch-lbl');
    if (coachLbl) {
      coachLbl.textContent = on ? 'Вкл' : 'Выкл';
      coachLbl.className = `text-[11px] font-semibold ${on ? 'text-emerald-700' : 'text-slate-400'}`;
    }
    saveUserAuth();
    updateHeaderAuthUI();
    renderCabinetPanel();
    if (window.CloudSync && window.CloudSync.isLoggedIn()) {
      window.CloudSync.updateUserMetadata({ role: currentUser.role });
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

  document.getElementById('btn-close-day-detail').addEventListener('click', () => {
    document.getElementById('modal-day-detail').classList.add('hidden');
  });

});
  
