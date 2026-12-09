// === rpe-modal.js: Модальное окно редактирования тренировки, отсечек, темпа и шкалы RPE ===

function hasRatedDraftSegments() {
  return Array.isArray(AppState.draftSegments) && AppState.draftSegments.length > 0 &&
    AppState.draftSegments.some(s => s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe));
}

function getEffectiveRpeMode() {
  if (AppState.rpeModalMode === 'segments' && AppState.draftSegments.length > 0) return 'segments';
  if (
    AppState.rpeModalMode === 'overall' &&
    (AppState.selectedRpeValue === null || AppState.selectedRpeValue === undefined || isNaN(AppState.selectedRpeValue)) &&
    hasRatedDraftSegments()
  ) {
    return 'segments';
  }
  return 'overall';
}

function updateRpeHeaderPace() {
  const paceEl = document.getElementById('rpe-w-pace');
  if (!paceEl) return;
  const sp = document.getElementById('rpe-w-sport')?.value || 'Бег';
  const dSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, 0);
  const dKm = parseDistFromInput(document.getElementById('rpe-w-dist')?.value, sp);
  const paceTxt = formatSegmentPace(dSec, dKm, sp);
  paceEl.textContent = paceTxt;
  paceEl.classList.toggle('hidden', !paceTxt);
}

function syncRpeSportDistanceUI(sport) {
  const showDist = isDistanceSport(sport);
  const isSwim = isSwimSport(sport);
  const wrap = document.getElementById('rpe-w-dist-wrap');
  const lbl = document.getElementById('rpe-w-dist-label');
  const inp = document.getElementById('rpe-w-dist');
  const row = document.getElementById('rpe-metrics-row');
  if (wrap) wrap.classList.toggle('hidden', !showDist);
  if (row) row.className = showDist ? 'grid grid-cols-2 sm:grid-cols-4 gap-2' : 'grid grid-cols-3 gap-2';
  if (lbl) lbl.textContent = isSwim ? 'Дист. (м)' : 'Дист. (км)';
  if (inp) {
    inp.step = isSwim ? '25' : '0.01';
    inp.placeholder = isSwim ? '1500' : '—';
  }
  updateRpeHeaderPace();
}

function openRpeModal(workoutId, options = {}) {
  const w = AppState.workouts.find(x => x.id === workoutId);
  if (!w) return;
  AppState.activeRpeWorkoutId = workoutId;
  AppState.isNewRpeWorkout = Boolean(options && options.isNew);
  const rpeTitleEl = document.getElementById('rpe-modal-title');
  const rpeCancelBtn = document.getElementById('btn-cancel-rpe');
  if (rpeTitleEl) rpeTitleEl.textContent = AppState.isNewRpeWorkout ? 'Тренировка добавлена — оцените RPE' : 'Редактирование тренировки и RPE';
  if (rpeCancelBtn) rpeCancelBtn.textContent = AppState.isNewRpeWorkout ? 'Оценить позже' : 'Отмена';
  // Clone segments into draft (never lost when switching RPE mode)
  AppState.draftSegments = Array.isArray(w.segments) ? w.segments.map(s => ({ ...s })) : [];
  if (w.rpeMode === 'overall') {
    AppState.rpeModalMode = 'overall';
  } else {
    AppState.rpeModalMode = AppState.draftSegments.length > 0 ? 'segments' : 'overall';
  }
  const segsHaveRpe = hasRatedDraftSegments();
  if (w.rpeMode !== 'overall' && segsHaveRpe) {
    // When workout is rated by segments, keep overall scale unselected until explicitly picked
    AppState.selectedRpeValue = null;
  } else {
    AppState.selectedRpeValue = (w.rpe !== null && w.rpe !== undefined && !isNaN(w.rpe)) ? Math.round(w.rpe) : null;
  }

  const wStartTime = extractStartTime(w);
  document.getElementById('rpe-workout-meta').textContent =
    `${formatDateDMY(w.date)} · ${wStartTime}${w.source ? ` · Источник: ${w.source}` : ''}`;
  document.getElementById('rpe-note').value = w.note || '';
  document.getElementById('rpe-w-date').value = w.date || isoDaysAgo(0);
  setTimeMaskInput('rpe-w-time', wStartTime);
  const normSp = normalizeSportType(w.sport);
  document.getElementById('rpe-w-sport').value = normSp;
  document.getElementById('rpe-w-dur').value = formatSecMSS(getWorkoutSec(w) || 1800);
  const rpeDistInp = document.getElementById('rpe-w-dist');
  if (rpeDistInp) rpeDistInp.value = formatDistForInput(w.distanceKm, normSp);
  syncRpeSportDistanceUI(normSp);
  document.getElementById('rpe-hr-avg').value = w.hrAvg ?? '';
  document.getElementById('rpe-hr-max').value = w.hrMax ?? '';

  renderWorkoutZonesBar(w);
  updateRpeModalUI(w);
  const rpeModal = document.getElementById('modal-rpe');
  rpeModal.classList.remove('hidden');
  requestAnimationFrame(() => {
    rpeModal.querySelectorAll('.overflow-y-auto').forEach(el => { el.scrollTop = 0; });
  });
}

function updateRpeModalUI(w) {
  const tabSeg = document.getElementById('tab-rpe-segments');
  const tabOver = document.getElementById('tab-rpe-overall');
  const panelSeg = document.getElementById('panel-rpe-segments');
  const panelOver = document.getElementById('panel-rpe-overall');
  const sheet = document.getElementById('rpe-tab-sheet');

  const activeCardCls = 'text-left p-2.5 sm:p-3 rounded-t-xl border border-b-0 border-slate-200 bg-white relative z-10 -mb-px transition flex items-start gap-2 sm:gap-2.5';
  const idleCardCls = 'text-left p-2.5 sm:p-3 rounded-t-xl border border-transparent bg-slate-100/75 hover:bg-slate-100 transition flex items-start gap-2 sm:gap-2.5 opacity-75 hover:opacity-100';
  const setCardIcon = (btn, isAct) => {
    const iconWrap = btn && btn.querySelector('div');
    if (iconWrap) {
      iconWrap.className = isAct
        ? 'w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5'
        : 'w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-200/80 text-slate-500 flex items-center justify-center shrink-0 mt-0.5';
    }
  };

  if (AppState.rpeModalMode === 'segments') {
    tabSeg.className = activeCardCls;
    tabOver.className = idleCardCls;
    if (sheet) sheet.className = 'relative z-0 border border-slate-200 bg-white rounded-b-xl p-3.5 sm:p-4 space-y-3.5';
    setCardIcon(tabSeg, true);
    setCardIcon(tabOver, false);
    panelSeg.classList.remove('hidden');
    panelOver.classList.add('hidden');
    renderSegmentsEditor(w);
  } else {
    tabOver.className = activeCardCls;
    tabSeg.className = idleCardCls;
    if (sheet) sheet.className = 'relative z-0 border border-slate-200 bg-white rounded-b-xl p-3.5 sm:p-4 space-y-3.5';
    setCardIcon(tabOver, true);
    setCardIcon(tabSeg, false);
    panelOver.classList.remove('hidden');
    panelSeg.classList.add('hidden');
    renderRpeScaleGrid(w.durationMin);
  }
  updateRpePreviewSummary(w);
  refreshIcons();
}

function renderSegmentsEditor(w) {
  const list = document.getElementById('segments-editor-list');
  list.innerHTML = '';

  if (AppState.draftSegments.length === 0) {
    list.innerHTML = `
      <div class="text-center py-5 px-4 border border-dashed border-slate-300 rounded-xl bg-slate-50 text-xs text-slate-500">
        У этой тренировки пока нет отсечек. Нажмите <strong>«+ Добавить отсечку»</strong> ниже, чтобы разбить её на разминку, интервалы и заминку.
      </div>
    `;
    return;
  }

  const canReorder = !w || !w.source || w.source === 'Ручной ввод';
  const reorderHint = document.getElementById('rpe-reorder-hint');
  if (reorderHint) {
    reorderHint.textContent = canReorder
      ? 'Перетаскивайте отсечки за ⋮⋮ или стрелками ↑↓'
      : 'Порядок кругов из файла зафиксирован';
  }

  let dragSrcIdx = null;
  AppState.draftSegments.forEach((seg, idx) => {
    const card = document.createElement('div');
    card.className = 'p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 transition';
    card.dataset.segRowIdx = idx;

    if (canReorder) {
      card.setAttribute('draggable', 'true');
      card.addEventListener('dragstart', (e) => {
        if (e.target && ['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName)) {
          e.preventDefault();
          return;
        }
        dragSrcIdx = idx;
        card.classList.add('opacity-50');
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('opacity-50');
        list.querySelectorAll('[data-seg-row-idx]').forEach(el => el.classList.remove('ring-2', 'ring-emerald-500'));
        dragSrcIdx = null;
      });
      card.addEventListener('dragover', (e) => {
        if (dragSrcIdx === null || dragSrcIdx === idx) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        card.classList.add('ring-2', 'ring-emerald-500');
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('ring-2', 'ring-emerald-500');
      });
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('ring-2', 'ring-emerald-500');
        if (dragSrcIdx === null || dragSrcIdx === idx) return;
        const [moved] = AppState.draftSegments.splice(dragSrcIdx, 1);
        AppState.draftSegments.splice(idx, 0, moved);
        dragSrcIdx = null;
        renderSegmentsEditor(w);
        updateRpePreviewSummary(w);
        refreshIcons();
      });
    }

    const rpeButtonsHtml = RPE_SCALE.map(item => {
      const active = Number(seg.rpe) === item.val;
      return `<button type="button" data-seg-idx="${idx}" data-seg-rpe="${item.val}" data-tip="RPE ${item.val} — ${item.text}" class="tip-hover w-7 h-7 rounded-lg text-xs font-bold border transition ${active ? `${item.color} rpe-btn-active opacity-100` : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400 hover:text-slate-900'}">${item.label}</button>`;
    }).join('');
    const segRpeObj = RPE_SCALE.find(x => x.val === Number(seg.rpe));

    const curModalSport = document.getElementById('rpe-w-sport')?.value || (w ? w.sport : 'Бег');
    const showSegDist = isDistanceSport(curModalSport);
    const isSegSwim = isSwimSport(curModalSport);
    const segPaceStr = formatSegmentPace(getSegSec(seg), seg.distanceKm, curModalSport);
    const segLoad = seg.rpe ? Math.round(getSegMinutes(seg) * Number(seg.rpe)) : 0;

    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
          ${canReorder ? '<span class="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700 p-0.5 shrink-0 inline-flex items-center" title="Перетащить отсечку"><i data-lucide="grip-vertical" class="w-4 h-4"></i></span>' : ''}
          <select data-seg-type="${idx}" class="px-2 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md shrink-0 focus:outline-none focus:ring-1 focus:ring-emerald-500">
            ${Object.entries(SEGMENT_TYPES).map(([k, v]) => `<option value="${k}" ${seg.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
          <input type="text" data-seg-name="${idx}" value="${escapeHtml(seg.name)}" placeholder="Описание отсечки" class="px-2 py-1 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md flex-1 min-w-[110px] max-w-[190px] focus:outline-none focus:ring-1 focus:ring-emerald-500" />
        </div>
        <div class="inline-flex items-center gap-0.5 shrink-0 pt-0.5">
          ${canReorder ? `
            <button type="button" data-seg-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="Выше" class="inline-flex items-center justify-center p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded">
              <i data-lucide="chevron-up" class="w-4 h-4"></i>
            </button>
            <button type="button" data-seg-down="${idx}" ${idx === AppState.draftSegments.length - 1 ? 'disabled' : ''} title="Ниже" class="inline-flex items-center justify-center p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded">
              <i data-lucide="chevron-down" class="w-4 h-4"></i>
            </button>
          ` : ''}
          <button type="button" data-seg-dup="${idx}" title="Продублировать отсечку" class="inline-flex items-center justify-center p-1 text-slate-400 hover:text-emerald-700 rounded">
            <i data-lucide="copy" class="w-4 h-4"></i>
          </button>
          <button type="button" data-seg-del="${idx}" title="Удалить отсечку" class="inline-flex items-center justify-center p-1 text-rose-500 hover:text-rose-700 rounded">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center gap-1">
            <label class="text-slate-500">Время:</label>
            <input type="text" inputmode="numeric" placeholder="10:00" data-seg-dur="${idx}" value="${formatSecMSS(getSegSec(seg))}" class="w-16 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded-md text-center font-medium tracking-wide" />
          </div>
          ${showSegDist ? `
            <div class="inline-flex items-center gap-1">
              <label class="text-slate-500">${isSegSwim ? 'М:' : 'Км:'}</label>
              <input type="number" min="0" step="${isSegSwim ? '25' : '0.01'}" placeholder="—" data-seg-dist="${idx}" value="${formatDistForInput(seg.distanceKm, curModalSport)}" class="w-16 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded-md text-center font-medium" />
            </div>
          ` : ''}
          <div class="inline-flex items-center gap-1">
            <label class="text-slate-500">ЧСС:</label>
            <input type="number" min="30" max="230" placeholder="—" data-seg-hr="${idx}" value="${seg.hrAvg ?? ''}" class="w-14 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded-md text-center font-medium" />
          </div>
          ${segPaceStr ? `<span data-seg-pace="${idx}" class="text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">${segPaceStr}</span>` : `<span data-seg-pace="${idx}" class="hidden text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap"></span>`}
        </div>
        <span data-seg-load="${idx}" class="font-bold text-emerald-700 whitespace-nowrap">${seg.rpe ? `sRPE ${segLoad}` : 'sRPE —'}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1 pt-0.5">
        <span class="text-[11px] font-medium text-slate-500 mr-1">RPE:</span>
        ${rpeButtonsHtml}
        ${segRpeObj ? `<span class="text-[11px] text-slate-500 ml-1.5">${segRpeObj.short}</span>` : ''}
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll('[data-seg-rpe]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.getAttribute('data-seg-idx'), 10);
      const v = parseInt(btn.getAttribute('data-seg-rpe'), 10);
      AppState.draftSegments[i].rpe = (Number(AppState.draftSegments[i].rpe) === v) ? null : v;
      if (hasRatedDraftSegments()) AppState.selectedRpeValue = null;
      renderSegmentsEditor(w);
      updateRpePreviewSummary(w);
      refreshIcons();
    });
  });
  list.querySelectorAll('[data-seg-name]').forEach(inp => {
    inp.addEventListener('input', () => {
      AppState.draftSegments[parseInt(inp.getAttribute('data-seg-name'), 10)].name = inp.value;
    });
  });
  list.querySelectorAll('[data-seg-type]').forEach(sel => {
    sel.addEventListener('change', () => {
      const i = parseInt(sel.getAttribute('data-seg-type'), 10);
      const nextType = sel.value;
      AppState.draftSegments[i].type = nextType;
      const nextLabel = (SEGMENT_TYPES[nextType] && SEGMENT_TYPES[nextType].label) ? SEGMENT_TYPES[nextType].label : AppState.draftSegments[i].name;
      AppState.draftSegments[i].name = nextLabel;
      const nameInp = list.querySelector(`[data-seg-name="${i}"]`);
      if (nameInp) nameInp.value = nextLabel;
    });
  });
  const updateSegPaceBadge = (i) => {
    const paceEl = list.querySelector(`[data-seg-pace="${i}"]`);
    if (!paceEl) return;
    const sp = document.getElementById('rpe-w-sport')?.value || (w ? w.sport : 'Бег');
    const txt = formatSegmentPace(getSegSec(AppState.draftSegments[i]), AppState.draftSegments[i].distanceKm, sp);
    paceEl.textContent = txt;
    paceEl.classList.toggle('hidden', !txt);
  };
  list.querySelectorAll('[data-seg-dur]').forEach(inp => {
    const applySegDur = (normalizeDisplay) => {
      const i = parseInt(inp.getAttribute('data-seg-dur'), 10);
      const curSec = parseDurationSec(inp.value, 0);
      if (curSec <= 0) return;
      AppState.draftSegments[i].durationSec = curSec;
      AppState.draftSegments[i].durationMin = Math.round((curSec / 60) * 10) / 10;
      if (normalizeDisplay) inp.value = formatSecMSS(curSec);
      const loadBadge = list.querySelector(`[data-seg-load="${i}"]`);
      if (loadBadge) {
        const sRpe = AppState.draftSegments[i].rpe;
        loadBadge.textContent = sRpe ? `sRPE ${Math.round((curSec / 60) * Number(sRpe))}` : 'sRPE —';
      }
      updateSegPaceBadge(i);
      updateRpePreviewSummary(w);
      renderWorkoutZonesBar({ ...w, segments: AppState.draftSegments, hrAvg: parseInt(document.getElementById('rpe-hr-avg').value, 10) || w.hrAvg });
    };
    inp.addEventListener('input', () => applySegDur(false));
    inp.addEventListener('blur', () => applySegDur(true));
  });
  list.querySelectorAll('[data-seg-dist]').forEach(inp => {
    inp.addEventListener('input', () => {
      const i = parseInt(inp.getAttribute('data-seg-dist'), 10);
      const sp = document.getElementById('rpe-w-sport')?.value || (w ? w.sport : 'Бег');
      AppState.draftSegments[i].distanceKm = parseDistFromInput(inp.value, sp);
      updateSegPaceBadge(i);
      updateSegmentsDurationBalance(w);
    });
  });
  list.querySelectorAll('[data-seg-hr]').forEach(inp => {
    inp.addEventListener('input', () => {
      const i = parseInt(inp.getAttribute('data-seg-hr'), 10);
      const v = parseInt(inp.value, 10);
      AppState.draftSegments[i].hrAvg = (!isNaN(v) && v >= 30 && v <= 230) ? v : null;
      const ratedHrs = AppState.draftSegments.filter(x => x.hrAvg);
      if (ratedHrs.length > 0) {
        const totalD = ratedHrs.reduce((a, x) => a + (Number(x.durationMin) || 0), 0);
        const sumH = ratedHrs.reduce((a, x) => a + (Number(x.durationMin) || 0) * x.hrAvg, 0);
        if (totalD > 0) document.getElementById('rpe-hr-avg').value = Math.round(sumH / totalD);
      }
      renderWorkoutZonesBar({ ...w, segments: AppState.draftSegments, hrAvg: parseInt(document.getElementById('rpe-hr-avg').value, 10) || w.hrAvg });
    });
  });
  list.querySelectorAll('[data-seg-up]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.getAttribute('data-seg-up'), 10);
      if (i <= 0) return;
      [AppState.draftSegments[i - 1], AppState.draftSegments[i]] = [AppState.draftSegments[i], AppState.draftSegments[i - 1]];
      renderSegmentsEditor(w);
      updateRpePreviewSummary(w);
      refreshIcons();
    });
  });
  list.querySelectorAll('[data-seg-down]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.getAttribute('data-seg-down'), 10);
      if (i >= AppState.draftSegments.length - 1) return;
      [AppState.draftSegments[i], AppState.draftSegments[i + 1]] = [AppState.draftSegments[i + 1], AppState.draftSegments[i]];
      renderSegmentsEditor(w);
      updateRpePreviewSummary(w);
      refreshIcons();
    });
  });
  list.querySelectorAll('[data-seg-dup]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.getAttribute('data-seg-dup'), 10);
      const src = AppState.draftSegments[i];
      if (!src) return;
      const clone = {
        ...src,
        id: 'seg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
      };
      AppState.draftSegments.splice(i + 1, 0, clone);
      renderSegmentsEditor(w);
      updateRpePreviewSummary(w);
      renderWorkoutZonesBar({ ...w, segments: AppState.draftSegments, hrAvg: parseInt(document.getElementById('rpe-hr-avg').value, 10) || w.hrAvg });
      refreshIcons();
    });
  });
  list.querySelectorAll('[data-seg-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.getAttribute('data-seg-del'), 10);
      AppState.draftSegments.splice(i, 1);
      renderSegmentsEditor(w);
      updateRpePreviewSummary(w);
      refreshIcons();
    });
  });
}

function renderRpeScaleGrid(durationMin) {
  const grid = document.getElementById('rpe-scale-grid');
  const selLbl = document.getElementById('rpe-overall-selected-lbl');
  grid.innerHTML = '';
  const activeObj = RPE_SCALE.find(x => x.val === AppState.selectedRpeValue);
  if (selLbl) selLbl.textContent = activeObj ? `${activeObj.val} / 10 · ${activeObj.short}` : '';

  for (const item of RPE_SCALE) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = item.val === AppState.selectedRpeValue;
    btn.className = `tip-hover py-2 px-1 rounded-xl border text-center transition flex flex-col items-center justify-center ${item.color} ${isActive ? 'rpe-btn-active opacity-100' : 'opacity-80 hover:opacity-100'}`;
    btn.setAttribute('data-tip', `RPE ${item.val} — ${item.text}`);
    btn.innerHTML = `<span class="text-sm font-bold leading-tight">${item.label}</span><span class="hidden sm:block text-[9px] font-medium leading-tight opacity-85 truncate max-w-full mt-0.5">${item.short}</span>`;
    btn.addEventListener('click', () => {
      AppState.selectedRpeValue = (AppState.selectedRpeValue === item.val) ? null : item.val;
      renderRpeScaleGrid(durationMin);
      updateRpePreviewSummary({ durationMin });
    });
    grid.appendChild(btn);
  }
}

function updateSegmentsDurationBalance(w) {
  const box = document.getElementById('seg-duration-balance');
  const txt = document.getElementById('seg-duration-text');
  const btnRem = document.getElementById('btn-seg-add-remainder');
  const btnSync = document.getElementById('btn-seg-sync-total');
  const btnDistSync = document.getElementById('btn-seg-sync-dist');
  if (!box || !txt) return;
  if (AppState.rpeModalMode !== 'segments' || AppState.draftSegments.length === 0) {
    box.classList.add('hidden');
    return;
  }
  const targetSec = parseDurationSec(document.getElementById('rpe-w-dur')?.value, getWorkoutSec(w));
  const segSumSec = AppState.draftSegments.reduce((acc, seg) => acc + getSegSec(seg), 0);
  const diffSec = segSumSec - targetSec;
  const timeMismatch = Math.abs(diffSec) > 2;

  const curSp = document.getElementById('rpe-w-sport')?.value || (w ? w.sport : 'Бег');
  const segDistKm = Math.round(AppState.draftSegments.reduce((acc, s) => acc + (Number(s.distanceKm) || 0), 0) * 100) / 100;
  const headerDistKm = parseDistFromInput(document.getElementById('rpe-w-dist')?.value, curSp);
  const distMismatch = isDistanceSport(curSp) && segDistKm > 0 && Math.abs(segDistKm - headerDistKm) > 0.05;

  if (!timeMismatch && !distMismatch) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');

  if (!timeMismatch) {
    box.className = 'rounded-xl border border-amber-300 bg-amber-50 text-amber-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';
    const segD = isSwimSport(curSp) ? `${Math.round(segDistKm * 1000)} м` : `${segDistKm.toFixed(2)} км`;
    const hdrD = isSwimSport(curSp) ? `${Math.round(headerDistKm * 1000)} м` : `${headerDistKm.toFixed(2)} км`;
    txt.textContent = `Дистанция отсечек (${segD}) отличается от общей (${hdrD})`;
    btnRem.classList.add('hidden');
    btnSync.classList.add('hidden');
  } else if (diffSec < 0) {
    const remSec = Math.abs(diffSec);
    box.className = 'rounded-xl border border-sky-200 bg-sky-50 text-sky-900 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';
    txt.textContent = `Отсечки: ${formatSecMSS(segSumSec)} из ${formatSecMSS(targetSec)} (не распределено ${formatSecMSS(remSec)})`;
    btnRem.textContent = `+ Остаток (${formatSecMSS(remSec)})`;
    btnRem.classList.remove('hidden');
    btnSync.textContent = `Сделать общую ${formatSecMSS(segSumSec)}`;
    btnSync.classList.remove('hidden');
  } else {
    box.className = 'rounded-xl border border-amber-300 bg-amber-50 text-amber-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';
    txt.textContent = `Отсечки (${formatSecMSS(segSumSec)}) превышают общую (${formatSecMSS(targetSec)}) на +${formatSecMSS(diffSec)}`;
    btnRem.classList.add('hidden');
    btnSync.textContent = `Обновить общую до ${formatSecMSS(segSumSec)}`;
    btnSync.classList.remove('hidden');
  }

  if (btnDistSync) {
    btnDistSync.classList.toggle('hidden', !distMismatch);
    if (distMismatch) {
      btnDistSync.textContent = isSwimSport(curSp)
        ? `Обновить дист. (${Math.round(segDistKm * 1000)} м)`
        : `Обновить дист. (${segDistKm.toFixed(2)} км)`;
    }
  }
}

function updateRpePreviewSummary(w) {
  const srpeEl = document.getElementById('rpe-preview-srpe');
  const weightedEl = document.getElementById('rpe-preview-weighted');
  const segHintEl = document.getElementById('rpe-overall-seg-hint');
  updateSegmentsDurationBalance(w);

  const effMode = getEffectiveRpeMode();
  let sum = 0;
  let durRated = 0;
  let effStr = '—';
  if (effMode === 'segments' && AppState.draftSegments.length > 0) {
    for (const s of AppState.draftSegments) {
      if (s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe)) {
        const d = getSegMinutes(s);
        sum += d * Number(s.rpe);
        durRated += d;
      }
    }
    srpeEl.textContent = durRated > 0 ? `${Math.round(sum)}` : '—';
    effStr = durRated > 0 ? (sum / durRated).toFixed(1) : '—';
    weightedEl.textContent = `Взвешенный RPE: ${effStr} / 10`;
  } else if (AppState.selectedRpeValue === null || AppState.selectedRpeValue === undefined) {
    srpeEl.textContent = '—';
    weightedEl.textContent = 'Единый RPE: —';
  } else {
    const total = Math.round((getWorkoutSec(w) / 60) * AppState.selectedRpeValue);
    srpeEl.textContent = `${total}`;
    weightedEl.textContent = `Единый RPE: ${AppState.selectedRpeValue} / 10`;
  }

  if (segHintEl) {
    if (AppState.rpeModalMode === 'overall' && effMode === 'segments' && durRated > 0) {
      segHintEl.textContent = `Сейчас расчёт идёт по отсечкам (взвешенный RPE ${effStr}). Выберите балл ниже, чтобы переключиться на единую оценку.`;
      segHintEl.classList.remove('hidden');
    } else {
      segHintEl.textContent = '';
      segHintEl.classList.add('hidden');
    }
  }

  const statusBadge = document.getElementById('rpe-modal-status-badge');
  if (statusBadge) {
    statusBadge.classList.remove('hidden');
    if (effMode === 'segments' && AppState.draftSegments.length > 0) {
      const ratedCount = AppState.draftSegments.filter(s => s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe)).length;
      const totalCount = AppState.draftSegments.length;
      if (ratedCount === 0) {
        statusBadge.textContent = 'Ожидает оценки';
        statusBadge.className = 'inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 bg-amber-100 text-amber-800';
      } else if (ratedCount < totalCount) {
        statusBadge.textContent = `Отсечки: ${ratedCount}/${totalCount}`;
        statusBadge.className = 'inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 bg-amber-100 text-amber-800';
      } else {
        const effVal = durRated > 0 ? (sum / durRated).toFixed(1) : '';
        statusBadge.textContent = effVal ? `✓ Оценена · ${effVal}` : '✓ Оценена';
        statusBadge.className = 'inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 bg-emerald-100 text-emerald-800';
      }
    } else if (AppState.selectedRpeValue !== null && AppState.selectedRpeValue !== undefined && !isNaN(AppState.selectedRpeValue)) {
      statusBadge.textContent = `✓ Оценена · ${AppState.selectedRpeValue}`;
      statusBadge.className = 'inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 bg-emerald-100 text-emerald-800';
    } else {
      statusBadge.textContent = 'Ожидает оценки';
      statusBadge.className = 'inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 bg-amber-100 text-amber-800';
    }
  }

  const saveBtn = document.getElementById('btn-save-rpe');
  if (saveBtn) {
    if (!AppState.isNewRpeWorkout) {
      saveBtn.textContent = 'Сохранить';
    } else {
      const hasAnyRpe = (effMode === 'segments' && AppState.draftSegments.length > 0)
        ? hasRatedDraftSegments()
        : (AppState.selectedRpeValue !== null && AppState.selectedRpeValue !== undefined);
      saveBtn.textContent = hasAnyRpe ? 'Сохранить оценку' : 'Сохранить без RPE';
    }
  }
}

function closeRpeModal() {
  const rpeModal = document.getElementById('modal-rpe');
  if (rpeModal) {
    rpeModal.querySelectorAll('.overflow-y-auto').forEach(el => { el.scrollTop = 0; });
    rpeModal.classList.add('hidden');
  }
  AppState.activeRpeWorkoutId = null;
  AppState.isNewRpeWorkout = false;
  AppState.draftSegments = [];
  AppState.selectedRpeValue = null;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Event Listeners
