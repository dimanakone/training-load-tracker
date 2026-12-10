// === events-workouts-rpe.js: События модалки RPE (отсечки, сохранение, длительность) ===

window.initWorkoutRPEEvents = function () {
  const saveErrorToast = (e) => {
    console.error('Workout save failed:', e);
    showToast('Не удалось сохранить тренировку: ' + ((e && e.message) || 'неизвестная ошибка'), 'error');
  };
  // RPE Modal Mode Tabs & Segment actions
  document.getElementById('tab-rpe-segments').addEventListener('click', () => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w) return;
    AppState.rpeModalMode = 'segments';
    updateRpeModalUI(w);
  });

  ['rpe-w-dur', 'rpe-w-hr-avg'].forEach((inpId) => {
    const el = document.getElementById(inpId);
    if (!el) return;
    el.addEventListener('input', () => {
      const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
      if (!w || (Array.isArray(w.hrZones) && w.hrZones.length === 5)) return;
      const dSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, getWorkoutSec(w));
      const hrRaw = parseInt(document.getElementById('rpe-w-hr-avg')?.value, 10);
      const hrVal = (!isNaN(hrRaw) && hrRaw >= 30 && hrRaw <= 230) ? hrRaw : null;
      renderWorkoutZonesBar({ ...w, durationSec: dSec, durationMin: Math.max(1, Math.round(dSec / 60)), segments: AppState.draftSegments, hrAvg: hrVal });
    });
  });

  document.getElementById('rpe-w-sport')?.addEventListener('change', (e) => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    const sp = e.target.value;
    syncRpeSportDistanceUI(sp);
    if (w) updateRpeModalUI({ ...w, sport: sp });
  });

  document.getElementById('rpe-w-dist')?.addEventListener('input', () => {
    updateRpeHeaderPace();
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (w) updateSegmentsDurationBalance(w);
  });

  document.getElementById('tab-rpe-overall').addEventListener('click', () => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w) return;
    AppState.rpeModalMode = 'overall';
    updateRpeModalUI(w);
  });

  document.getElementById('btn-add-segment').addEventListener('click', () => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w) return;
    AppState.rpeModalMode = 'segments';
    const targetSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, getWorkoutSec(w) || 1800);
    const currentSec = AppState.draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
    const remSec = targetSec - currentSec;
    const nextSec = remSec > 0 ? Math.min(remSec, 600) : 300;
    AppState.draftSegments.push({
      id: 'seg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      name: AppState.draftSegments.length === 0 ? 'Разминка' : 'Интервал',
      type: AppState.draftSegments.length === 0 ? 'warmup' : 'interval',
      durationSec: nextSec,
      durationMin: Math.round((nextSec / 60) * 10) / 10,
      distanceKm: 0,
      hrAvg: w.hrAvg || null,
      rpe: 5
    });
    updateRpeModalUI(w);
  });

  document.getElementById('btn-seg-add-remainder').addEventListener('click', () => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w) return;
    const targetSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, getWorkoutSec(w));
    const currentSec = AppState.draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
    const remSec = targetSec - currentSec;
    if (remSec <= 0) return;
    AppState.draftSegments.push({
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
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w || AppState.draftSegments.length === 0) return;
    const segSumSec = AppState.draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
    if (segSumSec > 0) {
      const durEl = document.getElementById('rpe-w-dur'); if (durEl) durEl.value = formatSecMSS(segSumSec);
      updateRpeHeaderPace();
      updateSegmentsDurationBalance(w);
      showToast(`Общее время обновлено: ${formatSecMSS(segSumSec)}`);
    }
  });

  document.getElementById('btn-seg-sync-dist')?.addEventListener('click', () => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w || AppState.draftSegments.length === 0) return;
    const curSp = document.getElementById('rpe-w-sport')?.value || w.sport;
    const segDistKm = Math.round(AppState.draftSegments.reduce((acc, s) => acc + (Number(s.distanceKm) || 0), 0) * 100) / 100;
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
      const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
      if (!w) return;
      openConfirmModal(
        'Удалить тренировку?',
        `Тренировка «${w.sport}» от ${formatDateDMY(w.date)} (${w.durationMin} мин) будет удалена из журнала и всех расчётов нагрузки.`,
        'Удалить',
        () => {
          if (typeof recordDeletedIcuWorkout === 'function') recordDeletedIcuWorkout(w);
          AppState.workouts = AppState.workouts.filter(x => x.id !== w.id);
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
    wrap.innerHTML = RPE_SCALE.map((item) => `
      <button type="button" data-inc-rpe="${item.val}" data-tip="RPE ${item.val} — ${item.text}" class="tip-hover py-1.5 text-xs font-bold rounded-lg border transition ${item.color} ${item.val === incOverallRpe ? 'rpe-btn-active opacity-100' : 'opacity-75 hover:opacity-100'}">${item.label}</button>
    `).join('');
    wrap.querySelectorAll('[data-inc-rpe]').forEach((btn) => {
      const val = parseInt(btn.getAttribute('data-inc-rpe'), 10) || 5;
      btn.addEventListener('click', () => {
        incOverallRpe = val;
        renderIncPicker();
      });
    });
  };

  const commitRpeSave = async (forceOverallVal = null) => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w) {
      showToast('Тренировка не найдена — закройте окно и откройте её заново', 'error');
      return;
    }
    if (w) {
      w.segments = AppState.draftSegments.map((s) => ({ ...s }));
      const effMode = typeof getEffectiveRpeMode === 'function' ? getEffectiveRpeMode() : AppState.rpeModalMode;
      if (forceOverallVal !== null) {
        w.rpeMode = 'overall';
        w.rpe = forceOverallVal;
      } else if (effMode === 'segments' && AppState.draftSegments.length > 0) {
        w.rpeMode = 'segments';
        const totalSegSec = w.segments.reduce((acc, s) => acc + getSegSec(s), 0);
        if (totalSegSec > 0) {
          w.durationSec = totalSegSec;
          w.durationMin = Math.max(1, Math.round(totalSegSec / 60));
        }
        w.rpe = calcEffectiveRpe(w);
      } else {
        w.rpeMode = 'overall';
        w.rpe = AppState.selectedRpeValue;
      }
      const newDate = document.getElementById('rpe-w-date')?.value;
      const newTime = document.getElementById('rpe-w-time')?.value;
      const newSport = (document.getElementById('rpe-w-sport')?.value || '').trim();
      const newDurSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, 0);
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
        if (Array.isArray(w.segments)) w.segments.forEach((s) => { s.distanceKm = 0; });
      }
      sortWorkoutsChrono(AppState.workouts);
      const hrAvgInput = parseInt(document.getElementById('rpe-w-hr-avg')?.value, 10);
      const hrMaxInput = parseInt(document.getElementById('rpe-w-hr-max')?.value, 10);
      w.hrAvg = (!isNaN(hrAvgInput) && hrAvgInput >= 30 && hrAvgInput <= 230) ? hrAvgInput : null;
      w.hrMax = (!isNaN(hrMaxInput) && hrMaxInput >= 30 && hrMaxInput <= 230) ? hrMaxInput : null;
      w.note = (document.getElementById('rpe-note')?.value || '').trim();
      w.updatedAt = Date.now();
      try {
        await saveState();
      } catch (e) {
        saveErrorToast(e);
        return;
      }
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
      AppState.draftSegments.forEach((s, idx) => {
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
    btnRpeIncOverall.addEventListener('click', () => {
      commitRpeSave(incOverallRpe).catch(saveErrorToast);
    });
  }

  const modalRpeDur = document.getElementById('modal-rpe-dur-mismatch');
  window.pendingDurConfirmAction = null;
  const checkDurationMismatchAndRun = (proceedFn) => {
    const effMode = typeof getEffectiveRpeMode === 'function' ? getEffectiveRpeMode() : AppState.rpeModalMode;
    if (effMode === 'segments' && AppState.draftSegments.length > 0 && modalRpeDur) {
      const segTotalSec = AppState.draftSegments.reduce((acc, s) => acc + getSegSec(s), 0);
      const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
      const inputSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, getWorkoutSec(w));
      if (segTotalSec > 0 && inputSec > 0 && Math.abs(segTotalSec - inputSec) > 2) {
        const diffSec = segTotalSec - inputSec;
        const signStr = diffSec > 0 ? `+${formatSecMSS(diffSec)}` : `-${formatSecMSS(Math.abs(diffSec))}`;
        const msgEl = document.getElementById('rpe-dur-msg');
        const confBtn = document.getElementById('btn-rpe-dur-confirm');
        if (msgEl) {
          msgEl.textContent = `Сумма отсечек составляет ${formatSecMSS(segTotalSec)}, а указанное общее время тренировки — ${formatSecMSS(inputSec)} (${signStr}). Сохранить тренировку с новым временем ${formatSecMSS(segTotalSec)}?`;
        }
        if (confBtn) confBtn.textContent = `Сохранить (${formatSecMSS(segTotalSec)})`;
        window.pendingDurConfirmAction = () => {
          const durEl2 = document.getElementById('rpe-w-dur'); if (durEl2) durEl2.value = formatSecMSS(segTotalSec);
          Promise.resolve().then(() => proceedFn()).catch(saveErrorToast);
        };
        modalRpeDur.classList.remove('hidden');
        refreshIcons();
        return;
      }
    }
    Promise.resolve().then(() => proceedFn()).catch(saveErrorToast);
  };

  const btnRpeDurBack = document.getElementById('btn-rpe-dur-back');
  if (btnRpeDurBack) {
    btnRpeDurBack.addEventListener('click', () => {
      if (modalRpeDur) modalRpeDur.classList.add('hidden');
      window.pendingDurConfirmAction = null;
    });
  }
  const btnRpeDurConfirm = document.getElementById('btn-rpe-dur-confirm');
  if (btnRpeDurConfirm) {
    btnRpeDurConfirm.addEventListener('click', () => {
      if (modalRpeDur) modalRpeDur.classList.add('hidden');
      const fn = window.pendingDurConfirmAction;
      window.pendingDurConfirmAction = null;
      if (typeof fn === 'function') fn();
    });
  }

  const commitSaveNoRpe = async () => {
    const w = AppState.workouts.find(x => x.id === AppState.activeRpeWorkoutId);
    if (!w) {
      showToast('Тренировка не найдена — закройте окно и откройте её заново', 'error');
      return;
    }
    if (w) {
      w.segments = AppState.draftSegments.map((s) => ({ ...s, rpe: null }));
      if (AppState.rpeModalMode === 'segments' && AppState.draftSegments.length > 0) {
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
      const newDate = document.getElementById('rpe-w-date')?.value;
      const newTime = document.getElementById('rpe-w-time')?.value;
      const newSport = (document.getElementById('rpe-w-sport')?.value || '').trim();
      const newDurSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, 0);
      if (newDate) w.date = newDate;
      w.startTime = normalizeTimeInput(newTime, extractStartTime(w));
      w.startedAt = buildStartedAt(w.date, w.startTime);
      if (newSport) w.sport = newSport;
      if (AppState.rpeModalMode === 'overall' && newDurSec > 0) {
        w.durationSec = newDurSec;
        w.durationMin = Math.max(1, Math.round(newDurSec / 60));
      }
      if (isDistanceSport(w.sport)) {
        w.distanceKm = parseDistFromInput(document.getElementById('rpe-w-dist')?.value, w.sport);
      } else {
        w.distanceKm = 0;
      }
      sortWorkoutsChrono(AppState.workouts);
      const hrAvgInput = parseInt(document.getElementById('rpe-w-hr-avg')?.value, 10);
      const hrMaxInput = parseInt(document.getElementById('rpe-w-hr-max')?.value, 10);
      w.hrAvg = (!isNaN(hrAvgInput) && hrAvgInput >= 30 && hrAvgInput <= 230) ? hrAvgInput : null;
      w.hrMax = (!isNaN(hrMaxInput) && hrMaxInput >= 30 && hrMaxInput <= 230) ? hrMaxInput : null;
      w.note = (document.getElementById('rpe-note')?.value || '').trim();
      w.updatedAt = Date.now();
      try {
        await saveState();
      } catch (e) {
        saveErrorToast(e);
        return;
      }
      renderAll();
      showToast('Тренировка сохранена без оценки RPE — можно оценить позже', 'success');
    }
    closeRpeModal();
  };

  document.getElementById('btn-save-rpe').addEventListener('click', () => {
    try {
      const titleEl = document.getElementById('rpe-inc-title');
      const msgEl = document.getElementById('rpe-inc-msg');
      const backBtn = document.getElementById('btn-rpe-inc-back');

      const effMode = typeof getEffectiveRpeMode === 'function' ? getEffectiveRpeMode() : AppState.rpeModalMode;
      if (effMode === 'segments' && AppState.draftSegments.length > 0) {
        const unratedSegs = AppState.draftSegments.filter((s) => s.rpe === null || s.rpe === undefined || s.rpe === '');
        const ratedSegs = AppState.draftSegments.filter((s) => s.rpe !== null && s.rpe !== undefined && s.rpe !== '');
        if (ratedSegs.length > 0 && unratedSegs.length > 0 && modalRpeInc) {
          const avg = ratedSegs.reduce((acc, s) => acc + Number(s.rpe), 0) / ratedSegs.length;
          incOverallRpe = Math.max(1, Math.min(10, Math.round(avg)));
          if (titleEl) titleEl.textContent = 'RPE выставлен не у всех отсечек';
          if (msgEl) {
            msgEl.textContent = `Оценено ${ratedSegs.length} из ${AppState.draftSegments.length} отсечек (без оценки осталось ${unratedSegs.length}). Без оценки оставшихся отрезков итоговый sRPE будет неполным, а тренировка останется в списке неоценённых. Вернитесь к пропущенным отсечкам, сохраните без оценки или выберите один общий балл RPE за всю тренировку ниже.`;
          }
          if (backBtn) backBtn.textContent = 'К отсечкам';
          renderIncPicker();
          modalRpeInc.classList.remove('hidden');
          refreshIcons();
          return;
        }
      }
      checkDurationMismatchAndRun(() => commitRpeSave(null));
    } catch (e) {
      saveErrorToast(e);
    }
  });
};
