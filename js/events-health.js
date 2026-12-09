// === events-health.js: Обработчики утреннего чек-ина, HRV, Хупера, веса и аккордеонов истории ===

function initHealthEvents() {
  // Weight, HRV & BLE HR Sensor listeners

  const modalWeight = document.getElementById('modal-weight');
  window.openWeightModal = (dateStr = isoDaysAgo(0)) => {
    const dtInput = document.getElementById('w-weight-date');
    const wInput = document.getElementById('w-weight-kg');
    const bfInput = document.getElementById('w-bodyfat-pct');
    const delBtn = document.getElementById('btn-delete-weight');
    dtInput.value = dateStr;
    const ex = AppState.weightLogs.find(x => x.date === dateStr);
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
        if (typeof recordDeletedIcuWeightDate === 'function') recordDeletedIcuWeightDate(dt);
        AppState.weightLogs = AppState.weightLogs.filter(x => x.date !== dt);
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
    if (typeof unmarkDeletedIcuWeightDate === 'function') unmarkDeletedIcuWeightDate(dt);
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
      AppState.weightChartMode = btn.getAttribute('data-weight-mode') || 'weight';
      document.querySelectorAll('.weight-chart-mode-btn').forEach(b => {
        const act = b === btn;
        b.className = `weight-chart-mode-btn px-2.5 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeightPanel();
    });
  });
  document.querySelectorAll('.weight-days-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      AppState.weightChartDays = parseInt(btn.getAttribute('data-weight-days'), 10) || 14;
      AppState.weightVisibleLimit = 20;
      document.querySelectorAll('.weight-days-btn').forEach(b => {
        const act = b === btn;
        b.className = `weight-days-btn px-2 py-1 rounded-md ${act ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
      });
      renderWeightPanel();
    });
  });
  document.getElementById('weight-period-filter')?.addEventListener('change', (e) => {
    AppState.weightHistoryPeriod = e.target.value;
    AppState.weightVisibleLimit = parseInt(AppState.weightHistoryPeriod, 10) || 14;
    renderWeightHistoryTable([...AppState.weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-weight-more')?.addEventListener('click', () => {
    AppState.weightVisibleLimit += (parseInt(AppState.weightHistoryPeriod, 10) || 14);
    renderWeightHistoryTable([...AppState.weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-clear-weight')?.addEventListener('click', () => {
    openConfirmModal('Очистить историю веса?', 'Все сохранённые замеры веса и процента жира будут удалены.', 'Очистить', () => {
      AppState.weightLogs = [];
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
    const hrvEntry = AppState.hrvLogs.find(h => h.date === dt);
    document.getElementById('h-rmssd-wrap').classList.toggle('hidden', !!AppState.profile.hrvPaused);
    document.getElementById('hrv-modal-title').textContent = AppState.profile.hrvPaused ? 'Утренний пульс покоя (RHR)' : 'Утренний замер HRV и ЧСС';
    document.getElementById('h-rmssd').value = hrvEntry ? hrvEntry.rmssd : '';
    document.getElementById('h-hr').value = AppState.morningRhrMap[dt] || (hrvEntry && hrvEntry.hrRest) || (AppState.profile.hrRest || 56);
    const delHrvBtn = document.getElementById('btn-delete-hrv');
    if (delHrvBtn) delHrvBtn.classList.toggle('hidden', !(hrvEntry || AppState.morningRhrMap[dt] || AppState.skippedHrvDates.includes(dt)));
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
          delete AppState.morningRhrMap[dt];
          AppState.hrvLogs = AppState.hrvLogs.filter(x => x.date !== dt);
          AppState.skippedHrvDates = AppState.skippedHrvDates.filter(d => d !== dt);
          if (typeof recordDeletedIcuHrvDate === 'function') recordDeletedIcuHrvDate(dt);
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
    const hasRmssd = !AppState.profile.hrvPaused && !isNaN(rmssd) && rmssd > 0;
    const hasHr = !isNaN(hrIn) && hrIn >= 30 && hrIn <= 140;

    if (!hasRmssd && !hasHr) {
      showToast('Укажите HRV или утренний пульс покоя (ЧСС)', 'error');
      return;
    }
    if (typeof unmarkDeletedIcuHrvDate === 'function') unmarkDeletedIcuHrvDate(dt);
    if (hasHr) AppState.morningRhrMap[dt] = hrIn;
    if (hasRmssd) {
      AppState.skippedHrvDates = AppState.skippedHrvDates.filter(d => d !== dt);
      upsertHrvLog({
        id: 'hrvman_' + Date.now(),
        date: dt,
        rmssd: Math.round(rmssd * 10) / 10,
        hrRest: hasHr ? hrIn : null,
        source: 'Ручной ввод'
      });
      showToast('Утренний замер HRV сохранён', 'success');
    } else {
      if (!AppState.skippedHrvDates.includes(dt)) AppState.skippedHrvDates.push(dt);
      const existing = AppState.hrvLogs.find(x => x.date === dt);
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
    const hpEntry = AppState.hooperLogs.find(h => h.date === dt);
    document.getElementById('hp-sleep').value = hpEntry ? hpEntry.sleep : 4;
    document.getElementById('hp-fatigue').value = hpEntry ? hpEntry.fatigue : 4;
    document.getElementById('hp-stress').value = hpEntry ? hpEntry.stress : 4;
    document.getElementById('hp-soreness').value = hpEntry ? hpEntry.soreness : 4;
    AppState.selectedHooperTags = [...(AppState.dayTagsMap[dt] || [])];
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
          AppState.hooperLogs = AppState.hooperLogs.filter(x => x.date !== dt);
          delete AppState.dayTagsMap[dt];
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
    if (AppState.selectedHooperTags.length > 0) AppState.dayTagsMap[hpDt] = [...AppState.selectedHooperTags];
    else delete AppState.dayTagsMap[hpDt];
    upsertHooperLog({ id: 'hp_' + Date.now(), date: hpDt, sleep, fatigue, stress, soreness, total });
    modalHooper.classList.add('hidden');
    showToast(`Индекс Хупера сохранён: ${total} / 28`, 'success');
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
    if (AppState.profile.hrvPaused) {
      const hrV = parseInt(document.getElementById('ci-hr').value, 10);
      if (ciWrap) ciWrap.innerHTML = `Утр. ЧСС: <strong id="ci-preview-hrv">${!isNaN(hrV) ? `${hrV} уд/мин` : '—'}</strong>`;
    } else if (ciWrap) ciWrap.innerHTML = `HRV: <strong id="ci-preview-hrv">${!isNaN(rmssdVal) && rmssdVal > 0 ? `${rmssdVal} мс` : 'не указан'}</strong>`;
  };
  ['ci-sleep', 'ci-fatigue', 'ci-stress', 'ci-soreness', 'ci-rmssd', 'ci-hr'].forEach(id => {
    document.getElementById(id).addEventListener('input', syncCheckinPreview);
  });
  const loadCheckinForDate = (dt) => {
    const hrvEntry = AppState.hrvLogs.find(h => h.date === dt);
    const hpEntry = AppState.hooperLogs.find(h => h.date === dt);
    document.getElementById('ci-rmssd-wrap').classList.toggle('hidden', !!AppState.profile.hrvPaused);
    const ciBleBar = document.getElementById('ci-ble-bar');
    if (ciBleBar) ciBleBar.classList.toggle('hidden', !!AppState.profile.hrvPaused);
    document.getElementById('checkin-modal-title').textContent = AppState.profile.hrvPaused ? 'Утренний чек-ин (ЧСС покоя + Хупер)' : 'Утренний чек-ин (HRV + Хупер)';
    document.getElementById('ci-rmssd').value = hrvEntry ? hrvEntry.rmssd : '';
    document.getElementById('ci-hr').value = AppState.morningRhrMap[dt] || (hrvEntry && hrvEntry.hrRest) || (AppState.profile.hrRest || 56);
    document.getElementById('ci-sleep').value = hpEntry ? hpEntry.sleep : 4;
    document.getElementById('ci-fatigue').value = hpEntry ? hpEntry.fatigue : 4;
    document.getElementById('ci-stress').value = hpEntry ? hpEntry.stress : 4;
    document.getElementById('ci-soreness').value = hpEntry ? hpEntry.soreness : 4;
    const wEntry = AppState.weightLogs.find(x => x.date === dt);
    const ciW = document.getElementById('ci-weight');
    const ciBf = document.getElementById('ci-bodyfat');
    if (ciW) ciW.value = (wEntry && wEntry.weight !== null && wEntry.weight !== undefined) ? wEntry.weight : '';
    if (ciBf) ciBf.value = (wEntry && wEntry.bodyFat !== null && wEntry.bodyFat !== undefined) ? wEntry.bodyFat : '';
    AppState.selectedCheckinTags = [...(AppState.dayTagsMap[dt] || [])];
    renderCheckinTagsGrid();
    syncCheckinPreview();
    const delCiBtn = document.getElementById('btn-delete-checkin');
    const hasAny = !!(hrvEntry || hpEntry || wEntry || AppState.morningRhrMap[dt] || AppState.skippedHrvDates.includes(dt));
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
      delete AppState.morningRhrMap[dt];
      AppState.hrvLogs = AppState.hrvLogs.filter(x => x.date !== dt);
      AppState.skippedHrvDates = AppState.skippedHrvDates.filter(d => d !== dt);
      AppState.hooperLogs = AppState.hooperLogs.filter(x => x.date !== dt);
      delete AppState.dayTagsMap[dt];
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

    if ((!isNaN(hrRest) && hrRest >= 30 && hrRest <= 140) || (!AppState.profile.hrvPaused && !isNaN(rmssd) && rmssd > 0)) {
      if (typeof unmarkDeletedIcuHrvDate === 'function') unmarkDeletedIcuHrvDate(dt);
    }
    if (!isNaN(hrRest) && hrRest >= 30 && hrRest <= 140) {
      AppState.morningRhrMap[dt] = hrRest;
    }
    if (!AppState.profile.hrvPaused && !isNaN(rmssd) && rmssd > 0) {
      AppState.hrvLogs = AppState.hrvLogs.filter(h => h.date !== dt);
      AppState.skippedHrvDates = AppState.skippedHrvDates.filter(d => d !== dt);
      AppState.hrvLogs.push({
        id: 'ci_hrv_' + Date.now(),
        date: dt,
        rmssd: Math.round(rmssd * 10) / 10,
        hrRest: !isNaN(hrRest) ? hrRest : null,
        source: 'Утренний чек-ин'
      });
      AppState.hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
    } else {
      if (!AppState.skippedHrvDates.includes(dt)) AppState.skippedHrvDates.push(dt);
      if (!isNaN(hrRest) && hrRest >= 30 && hrRest <= 140) {
        const existing = AppState.hrvLogs.find(x => x.date === dt);
        AppState.hrvLogs = AppState.hrvLogs.filter(h => h.date !== dt);
        AppState.hrvLogs.push({
          id: existing ? existing.id : ('ci_rhr_' + Date.now()),
          date: dt,
          rmssd: existing ? existing.rmssd : null,
          hrRest,
          source: 'Утренний чек-ин (ЧСС)'
        });
        AppState.hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
      }
    }
    AppState.hooperLogs = AppState.hooperLogs.filter(x => x.date !== dt);
    AppState.hooperLogs.push({ id: 'ci_hp_' + Date.now(), date: dt, sleep, fatigue, stress, soreness, total });
    AppState.hooperLogs.sort((a, b) => a.date.localeCompare(b.date));
    if (AppState.selectedCheckinTags.length > 0) AppState.dayTagsMap[dt] = [...AppState.selectedCheckinTags];
    else delete AppState.dayTagsMap[dt];

    const wKgVal = parseFloat(document.getElementById('ci-weight')?.value);
    const bfPctVal = parseFloat(document.getElementById('ci-bodyfat')?.value);
    const hasW = !isNaN(wKgVal) && wKgVal >= 25 && wKgVal <= 250;
    const hasBf = !isNaN(bfPctVal) && bfPctVal >= 3 && bfPctVal <= 60;
    if (hasW || hasBf) {
      if (typeof unmarkDeletedIcuWeightDate === 'function') unmarkDeletedIcuWeightDate(dt);
      const prevW = AppState.weightLogs.find(x => x.date === dt);
      AppState.weightLogs = AppState.weightLogs.filter(x => x.date !== dt);
      AppState.weightLogs.push({
        id: prevW ? prevW.id : ('ci_w_' + Date.now()),
        date: dt,
        weight: hasW ? Math.round(wKgVal * 10) / 10 : null,
        bodyFat: hasBf ? Math.round(bfPctVal * 10) / 10 : null,
        source: 'Утренний чек-ин'
      });
      AppState.weightLogs.sort((a, b) => a.date.localeCompare(b.date));
    }

    saveState();
    renderAll();
    modalCheckin.classList.add('hidden');
    showToast('Утренний чек-ин сохранён', 'success');
  });


  const resetHealthAccordionState = (panelId) => {
    const map = {
      'hrv-history-panel': {
        setP: (v) => { AppState.hrvPeriod = v; },
        setL: (v) => { AppState.hrvVisibleLimit = v; },
        selId: 'hrv-period-filter',
        render: () => renderHrvHistoryTable([...AppState.hrvLogs].sort((a, b) => a.date.localeCompare(b.date)))
      },
      'hooper-history-panel': {
        setP: (v) => { AppState.hooperPeriod = v; },
        setL: (v) => { AppState.hooperVisibleLimit = v; },
        selId: 'hooper-period-filter',
        render: () => renderHooperHistoryTable([...AppState.hooperLogs].sort((a, b) => a.date.localeCompare(b.date)))
      },
      'weight-history-panel': {
        setP: (v) => { AppState.weightHistoryPeriod = v; },
        setL: (v) => { AppState.weightVisibleLimit = v; },
        selId: 'weight-period-filter',
        render: () => renderWeightHistoryTable([...AppState.weightLogs].sort((a, b) => a.date.localeCompare(b.date)))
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
    if (AppState.hrvLogs.length === 0) return;
    const paused = !!AppState.profile.hrvPaused;
    openConfirmModal(
      paused ? 'Очистить историю утреннего ЧСС?' : 'Очистить историю HRV?',
      `Будут удалены все утренние физиологические замеры (${AppState.hrvLogs.length} шт.). Это действие нельзя отменить.`,
      'Очистить',
      () => {
        AppState.hrvLogs = [];
        AppState.morningRhrMap = {};
        saveState();
        renderAll();
        showToast(paused ? 'История утреннего ЧСС очищена' : 'История замеров HRV очищена');
      }
    );
  });
  document.getElementById('btn-clear-hooper').addEventListener('click', () => {
    if (AppState.hooperLogs.length === 0) return;
    openConfirmModal(
      'Очистить историю Хупера?',
      `Будут удалены все оценки Индекса Хупера (${AppState.hooperLogs.length} шт.). Это действие нельзя отменить.`,
      'Очистить',
      () => {
        AppState.hooperLogs = [];
        saveState();
        renderAll();
        showToast('История Индекса Хупера очищена');
      }
    );
  });


  document.getElementById('hrv-period-filter').addEventListener('change', (e) => {
    AppState.hrvPeriod = e.target.value;
    AppState.hrvVisibleLimit = parseInt(AppState.hrvPeriod, 10) || 14;
    renderHrvHistoryTable([...AppState.hrvLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-hrv-more').addEventListener('click', () => {
    AppState.hrvVisibleLimit += (parseInt(AppState.hrvPeriod, 10) || 14);
    renderHrvHistoryTable([...AppState.hrvLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('hooper-period-filter').addEventListener('change', (e) => {
    AppState.hooperPeriod = e.target.value;
    AppState.hooperVisibleLimit = parseInt(AppState.hooperPeriod, 10) || 14;
    renderHooperHistoryTable([...AppState.hooperLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });
  document.getElementById('btn-hooper-more').addEventListener('click', () => {
    AppState.hooperVisibleLimit += (parseInt(AppState.hooperPeriod, 10) || 14);
    renderHooperHistoryTable([...AppState.hooperLogs].sort((a, b) => a.date.localeCompare(b.date)));
  });

}
