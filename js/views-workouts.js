// === views-workouts.js: Журнал тренировок, отсечки и быстрая оценка RPE ===

let expandedWorkoutSegId = null;

function renderWorkoutsJournal() {
  const tbody = document.getElementById('workouts-tbody');
  const mobCards = document.getElementById('workouts-mobile-cards');
  tbody.innerHTML = '';
  if (mobCards) mobCards.innerHTML = '';

  const q = workoutsSearchQuery.trim().toLowerCase();
  const allMatched = [...workouts].sort((a, b) => {
    const dc = (b.date || '').localeCompare(a.date || '');
    if (dc !== 0) return dc;
    return extractStartTime(b).localeCompare(extractStartTime(a));
  }).filter(w => {
    if (workoutsSportFilter !== 'all' && w.sport !== workoutsSportFilter) return false;
    if (workoutsDateFrom && (w.date || '') < workoutsDateFrom) return false;
    if (workoutsDateTo && (w.date || '') > workoutsDateTo) return false;
    if (q) {
      const hay = `${w.date} ${w.sport || ''} ${w.note || ''} ${w.source || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const visible = allMatched.slice(0, workoutsVisibleLimit);
  const remaining = allMatched.length - visible.length;
  const moreWrap = document.getElementById('workouts-more-wrap');
  const moreBtn = document.getElementById('btn-workouts-more');
  const shownCountEl = document.getElementById('workouts-shown-count');
  if (moreWrap) moreWrap.classList.toggle('hidden', workouts.length === 0);
  const clearBtnEl = document.getElementById('btn-clear-all');
  if (clearBtnEl) clearBtnEl.classList.toggle('hidden', workouts.length === 0);
  if (shownCountEl) shownCountEl.textContent = `Показано ${visible.length} из ${allMatched.length}`;
  if (moreBtn) {
    moreBtn.classList.toggle('hidden', remaining <= 0);
    if (remaining > 0) moreBtn.textContent = `Показать ещё ${Math.min(15, remaining)}`;
  }

  if (visible.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-sm text-slate-400">Тренировки за выбранный период не найдены.</td></tr>`;
    if (mobCards) mobCards.innerHTML = `<div class="py-8 px-4 text-center text-sm text-slate-400">Тренировки за выбранный период не найдены.</div>`;
    return;
  }

  for (const w of visible) {
    const srpe = calcSessionRpe(w);
    const effRpe = calcEffectiveRpe(w);
    const hrTrimp = calcBanisterTrimp(w);
    const hasSegs = Array.isArray(w.segments) && w.segments.length > 0;
    const isPend = isWorkoutPending(w);
    const ratedSegs = hasSegs ? w.segments.filter(s => s.rpe !== null && s.rpe !== undefined && s.rpe !== '').length : 0;
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition';

    const rpeBadge = (!isPend && effRpe !== null)
      ? `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 whitespace-nowrap">${effRpe} / 10${hasSegs ? (w.rpeMode === 'overall' ? ' (общий)' : ' (взвеш.)') : ''}</span>`
      : `<button type="button" data-rpe-pick-workout="${escapeHtml(w.id)}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap text-rose-800 bg-rose-100 hover:bg-rose-200 border border-rose-200"><span>${hasSegs && ratedSegs > 0 ? `Дооценить (${ratedSegs}/${w.segments.length})` : 'Оценить RPE'}</span><i data-lucide="chevron-down" class="w-3 h-3 opacity-70"></i></button>`;

    const isExpanded = hasSegs && expandedWorkoutSegId === w.id;
    if (isExpanded) tr.className = 'bg-slate-50/80 transition';
    const showSegDist = isDistanceSport(w.sport);
    const segTableRowsHtml = hasSegs ? w.segments.map((s, idx) => {
      const st = SEGMENT_TYPES[s.type] || SEGMENT_TYPES.steady;
      const segSec = s.durationSec || Math.round((Number(s.durationMin) || 0) * 60);
      const segDist = (showSegDist && s.distanceKm)
        ? (isSwimSport(w.sport) ? `${Math.round(s.distanceKm * 1000)} м` : `${s.distanceKm} км`)
        : '—';
      const segPace = showSegDist ? (formatSegmentPace(segSec, s.distanceKm, w.sport) || '—') : '';
      return `
        <tr class="border-t border-slate-100 first:border-t-0">
          <td class="py-1.5 px-2.5 text-[11px] text-slate-400 font-medium w-7">${idx + 1}.</td>
          <td class="py-1.5 px-2 text-xs font-medium text-slate-800">${escapeHtml(s.name)}</td>
          <td class="py-1.5 px-2"><span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${st.badge}">${st.label}</span></td>
          <td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${formatSegDuration(s)}</td>
          ${showSegDist ? `<td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${segDist}</td><td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${segPace}</td>` : ''}
          <td class="py-1.5 px-2 text-xs text-slate-600 whitespace-nowrap">${s.hrAvg ? `${s.hrAvg}` : '—'}</td>
          <td class="py-1.5 px-2.5 text-xs font-semibold text-slate-800 text-right whitespace-nowrap">${isPend ? `<button type="button" data-rpe-pick-seg="${escapeHtml(w.id)}" data-seg-idx="${idx}" class="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md transition cursor-pointer ${s.rpe ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200' : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'}"><span>${s.rpe ? s.rpe : 'нет'}</span><i data-lucide="chevron-down" class="w-3 h-3 opacity-60"></i></button>` : (s.rpe ? `${s.rpe}` : '<span class="text-slate-400">—</span>')}</td>
        </tr>
      `;
    }).join('') : '';
    const allSegPillsHtml = hasSegs ? w.segments.map((s, idx) => {
      const st = SEGMENT_TYPES[s.type] || SEGMENT_TYPES.steady;
      const segSec = s.durationSec || Math.round((Number(s.durationMin) || 0) * 60);
      const segDist = (showSegDist && s.distanceKm)
        ? (isSwimSport(w.sport) ? `${Math.round(s.distanceKm * 1000)} м` : `${s.distanceKm} км`)
        : '';
      const segPace = showSegDist ? formatSegmentPace(segSec, s.distanceKm, w.sport) : '';
      const metaParts = [formatSegDuration(s), segDist, segPace, s.hrAvg ? `${s.hrAvg} уд/м` : ''].filter(Boolean).join(' · ');
      return `<div class="py-2 px-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] space-y-1">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-slate-400 font-medium">${idx + 1}.</span>
            <span class="font-medium text-slate-800 truncate">${escapeHtml(s.name)}</span>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-medium ${st.badge} shrink-0">${st.label}</span>
          </div>
          <div class="shrink-0">
            ${isPend ? `<button type="button" data-rpe-pick-seg="${escapeHtml(w.id)}" data-seg-idx="${idx}" class="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-semibold rounded-md border ${s.rpe ? 'bg-white text-slate-800 border-slate-200' : 'bg-rose-50 text-rose-700 border-rose-200'}"><span>${s.rpe ? `RPE ${s.rpe}` : 'RPE —'}</span><i data-lucide="chevron-down" class="w-2.5 h-2.5 opacity-60"></i></button>` : `<span class="font-semibold text-slate-800">${s.rpe ? `RPE ${s.rpe}` : '—'}</span>`}
          </div>
        </div>
        <div class="text-[11px] text-slate-500 pl-4">${metaParts}</div>
      </div>`;
    }).join('') : '';

    const wTime = extractStartTime(w);
    const wPace = formatSegmentPace(getWorkoutSec(w), w.distanceKm, w.sport);
    const wDistDisplay = (isDistanceSport(w.sport) && w.distanceKm)
      ? (isSwimSport(w.sport) ? `${Math.round(w.distanceKm * 1000)} м` : `${w.distanceKm} км`)
      : '—';
    tr.innerHTML = `
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap align-top">
        <div class="text-xs text-slate-500 font-medium">${formatDateDMY(w.date)}</div>
        <div class="text-[11px] text-slate-400">${wTime}</div>
      </td>
      <td class="py-3 px-2 lg:px-3 align-top overflow-hidden">
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" data-action="rate" data-id="${escapeHtml(w.id)}" class="font-medium text-slate-900 text-left cursor-pointer">${escapeHtml(w.sport)}</button>
          ${hasSegs ? `<button type="button" data-toggle-seg="${escapeHtml(w.id)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition cursor-pointer shrink-0" title="Показать отсечки">${w.segments.length} отсечек <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3 h-3"></i></button>` : ''}
        </div>
        ${w.note ? `<div class="text-xs text-slate-500 mt-0.5 break-words whitespace-normal">${escapeHtml(w.note)}</div>` : ''}
      </td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-700 align-top">${w.durationMin} мин</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-700 align-top">${wDistDisplay}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-600 text-xs align-top">${wPace || '—'}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-slate-700 align-top">${w.hrAvg ? `${w.hrAvg} / ${w.hrMax || '—'}` : '—'}</td>
      <td class="py-3 px-2 lg:px-3 align-top">${rpeBadge}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap font-bold align-top ${srpe !== null ? 'text-emerald-700' : 'text-slate-400'}">${srpe !== null ? `${srpe}` : '—'}</td>
      <td class="py-3 px-2 lg:px-3 whitespace-nowrap text-sky-700 font-medium align-top">${hrTrimp !== null ? `${hrTrimp}` : '—'}</td>
      <td class="py-3 px-2 lg:px-3 text-right align-top">
        <div class="inline-flex flex-wrap items-center justify-end gap-1">
          <button type="button" data-action="rate" data-id="${escapeHtml(w.id)}" class="text-xs font-medium text-slate-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-slate-100 transition">Редактировать</button>
          <button type="button" data-action="delete" data-id="${escapeHtml(w.id)}" class="text-xs font-medium text-rose-600 hover:text-rose-800 px-2 py-1 rounded hover:bg-rose-50 transition">Удалить</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
    if (isExpanded) {
      const segTr = document.createElement('tr');
      segTr.className = 'bg-slate-50/80';
      segTr.innerHTML = `
        <td colspan="10" class="px-4 pb-3 pt-1">
          <div class="rounded-xl border border-slate-200 bg-white overflow-hidden max-w-3xl shadow-2xs">
            <table class="w-full text-left border-collapse">
              <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th class="py-1.5 px-2.5 font-semibold">#</th>
                  <th class="py-1.5 px-2 font-semibold">Отсечка</th>
                  <th class="py-1.5 px-2 font-semibold">Тип</th>
                  <th class="py-1.5 px-2 font-semibold">Время</th>
                  ${showSegDist ? '<th class="py-1.5 px-2 font-semibold">Дистанция</th><th class="py-1.5 px-2 font-semibold">Темп</th>' : ''}
                  <th class="py-1.5 px-2 font-semibold">ЧСС</th>
                  <th class="py-1.5 px-2.5 font-semibold text-right">RPE</th>
                </tr>
              </thead>
              <tbody>${segTableRowsHtml}</tbody>
            </table>
          </div>
        </td>
      `;
      tbody.appendChild(segTr);
    }
    if (mobCards) {
      const pluralSegs = (n) => {
        const m10 = n % 10, m100 = n % 100;
        if (m10 === 1 && m100 !== 11) return `${n} отсечка`;
        if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} отсечки`;
        return `${n} отсечек`;
      };
      const mobStatusHtml = (isPend && hasSegs && ratedSegs > 0)
        ? `<span class="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">Отсечки: ${ratedSegs}/${w.segments.length}</span>`
        : '';

      const card = document.createElement('div');
      card.className = 'bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3.5 space-y-3';
      card.innerHTML = `
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <button type="button" data-action="rate" data-id="${escapeHtml(w.id)}" class="font-semibold text-[15px] text-slate-900 leading-snug text-left cursor-pointer">${escapeHtml(w.sport)}</button>
            ${w.note ? `<div class="text-xs text-slate-500 mt-0.5 line-clamp-2 break-words" title="${escapeHtml(w.note)}">${escapeHtml(w.note)}</div>` : ''}
          </div>
          <div class="text-right shrink-0 flex flex-col items-end gap-1">
            <div class="text-xs text-slate-400 whitespace-nowrap tabular-nums">${formatDateDMY(w.date)} · ${wTime}</div>
            ${mobStatusHtml}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-slate-700">
          <span class="inline-flex items-center gap-1.5"><i data-lucide="clock" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${w.durationMin} мин</span></span>
          ${(isDistanceSport(w.sport) && w.distanceKm) ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="route" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${wDistDisplay}</span></span>` : ''}
          ${wPace ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="gauge" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${wPace}</span></span>` : ''}
          ${w.hrAvg ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="heart-pulse" class="w-4 h-4 text-slate-400"></i><span class="font-medium">${w.hrAvg}${w.hrMax ? ` / ${w.hrMax}` : ''} уд</span></span>` : ''}
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div class="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2">
            <div class="text-[10px] font-medium text-emerald-700">sRPE</div>
            <div class="text-sm font-bold ${srpe !== null ? 'text-emerald-700' : 'text-slate-400'} mt-0.5">${srpe !== null ? srpe : '—'}</div>
          </div>
          ${isPend
            ? `<button type="button" data-rpe-pick-workout="${escapeHtml(w.id)}" class="text-left rounded-xl bg-rose-50/70 border-rose-200 border px-3 py-2 transition hover:border-rose-300">
                <div class="text-[10px] font-medium text-rose-600 flex items-center justify-between"><span>RPE</span><i data-lucide="chevron-down" class="w-3 h-3 opacity-70"></i></div>
                <div class="text-sm font-bold text-rose-700 mt-0.5">Оценить</div>
              </button>`
            : `<div class="rounded-xl bg-slate-50/80 border border-slate-200/80 px-3 py-2">
                <div class="text-[10px] font-medium text-slate-400">RPE</div>
                <div class="text-sm font-bold text-slate-800 mt-0.5">${effRpe !== null ? `${effRpe} / 10` : '—'}</div>
              </div>`}
          <div class="rounded-xl bg-sky-50/70 border border-sky-200/70 px-3 py-2">
            <div class="text-[10px] font-medium text-sky-700">HR TRIMP</div>
            <div class="text-sm font-bold ${hrTrimp !== null ? 'text-sky-700' : 'text-slate-400'} mt-0.5">${hrTrimp !== null ? hrTrimp : '—'}</div>
          </div>
        </div>
        ${isExpanded ? `<div class="space-y-1.5">${allSegPillsHtml}</div>` : ''}
        <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div>
            ${hasSegs ? `<button type="button" data-toggle-seg="${escapeHtml(w.id)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition">
              <span>${pluralSegs(w.segments.length)}</span>
              <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3.5 h-3.5"></i>
            </button>` : ''}
          </div>
          <div class="flex items-center gap-1 ml-auto">
            <button type="button" data-action="rate" data-id="${escapeHtml(w.id)}" class="${isPend ? 'px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg' : 'text-xs font-medium text-slate-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-slate-100'} transition">${isPend ? (hasSegs && ratedSegs > 0 ? 'Дооценить' : 'Оценить') : 'Редактировать'}</button>
            <button type="button" data-action="delete" data-id="${escapeHtml(w.id)}" class="text-xs font-medium text-rose-600 hover:text-rose-800 px-2 py-1 rounded hover:bg-rose-50 transition">Удалить</button>
          </div>
        </div>
      `;
      mobCards.appendChild(card);
    }
  }

  const bindSegToggles = (root) => {
    if (!root) return;
    root.querySelectorAll('[data-toggle-seg]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-seg');
        expandedWorkoutSegId = (expandedWorkoutSegId === id) ? null : id;
        renderWorkoutsJournal();
        refreshIcons();
      });
    });
  };
  const openInlineRpePopover = (triggerEl, currentVal, onSelect) => {
    const pop = document.getElementById('inline-rpe-popover');
    if (!pop) return;
    const hasVal = currentVal !== null && currentVal !== undefined && currentVal !== '';
    pop.innerHTML = `
      <div class="text-[11px] font-semibold text-slate-500 px-1.5 pb-1 border-b border-slate-100 flex items-center justify-between">
        <span>Выберите RPE (1–10)</span>
        ${hasVal ? '<button type="button" data-pop-rpe="" class="text-[11px] font-semibold text-rose-600 hover:underline">Сбросить</button>' : ''}
      </div>
      <div class="grid grid-cols-1 gap-1 max-h-64 overflow-y-auto pt-1">
        ${RPE_SCALE.map(r => {
          const isSel = hasVal && Math.round(Number(currentVal)) === r.val;
          return `<button type="button" data-pop-rpe="${r.val}" class="w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center gap-2 border transition ${isSel ? 'ring-2 ring-emerald-500 font-bold ' + r.color : 'border-transparent hover:bg-slate-50 text-slate-700'}">
            <span class="w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 border ${r.color}">${r.val}</span>
            <span class="truncate">${r.short}</span>
          </button>`;
        }).join('')}
      </div>
    `;
    pop.classList.remove('hidden');
    const rect = triggerEl.getBoundingClientRect();
    const popW = 256;
    const popH = Math.min(310, pop.offsetHeight || 290);
    let left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left));
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 6);
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    const openedAt = Date.now();
    const closePop = () => {
      pop.classList.add('hidden');
      document.removeEventListener('pointerdown', onDocPointerDown);
      document.removeEventListener('keydown', onEsc);
      window.removeEventListener('scroll', onScrollClose, true);
    };
    const onDocPointerDown = (ev) => {
      if (Date.now() - openedAt < 250) return;
      if (!pop.contains(ev.target) && !triggerEl.contains(ev.target)) closePop();
    };
    const onScrollClose = (ev) => {
      if (Date.now() - openedAt < 350) return;
      if (ev && ev.target && (pop.contains(ev.target) || ev.target === pop)) return;
      closePop();
    };
    const onEsc = (ev) => { if (ev.key === 'Escape') closePop(); };
    setTimeout(() => {
      document.addEventListener('pointerdown', onDocPointerDown);
      document.addEventListener('keydown', onEsc);
      window.addEventListener('scroll', onScrollClose, true);
    }, 0);

    pop.querySelectorAll('[data-pop-rpe]').forEach(btn => {
      btn.addEventListener('click', () => {
        const raw = btn.getAttribute('data-pop-rpe');
        const val = raw ? parseInt(raw, 10) : null;
        closePop();
        onSelect(val);
      });
    });
  };

  const bindInlineRpeSelects = (root) => {
    if (!root) return;
    root.querySelectorAll('[data-rpe-pick-workout]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-rpe-pick-workout');
        const w = workouts.find(x => x.id === id);
        if (!w) return;
        const hasSegs = Array.isArray(w.segments) && w.segments.length > 0;
        const curEff = calcEffectiveRpe(w);
        openInlineRpePopover(btn, isWorkoutPending(w) ? null : curEff, (val) => {
          if (hasSegs) {
            if (val !== null) {
              w.rpeMode = 'overall';
              w.rpe = val;
            } else {
              w.rpeMode = 'segments';
              w.rpe = null;
              w.segments.forEach(s => { s.rpe = null; });
            }
          } else {
            w.rpe = val;
          }
          saveState();
          renderAll();
          showToast(val ? `Общий RPE ${val} сохранён` : 'Оценка RPE сброшена', val ? 'success' : 'info');
        });
      });
    });
    root.querySelectorAll('[data-rpe-pick-seg]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-rpe-pick-seg');
        const segIdx = parseInt(btn.getAttribute('data-seg-idx'), 10);
        const w = workouts.find(x => x.id === id);
        if (!w || !Array.isArray(w.segments) || !w.segments[segIdx]) return;
        openInlineRpePopover(btn, w.segments[segIdx].rpe, (val) => {
          w.segments[segIdx].rpe = val;
          w.rpeMode = 'segments';
          const allRated = w.segments.every(s => s.rpe !== null && s.rpe !== undefined && s.rpe !== '');
          w.rpe = allRated ? calcEffectiveRpe(w) : null;
          expandedWorkoutSegId = w.id;
          saveState();
          renderAll();
          if (allRated) showToast('Все отсечки оценены — sRPE пересчитан', 'success');
        });
      });
    });
  };
  bindSegToggles(tbody);
  bindSegToggles(mobCards);
  bindInlineRpeSelects(tbody);
  bindInlineRpeSelects(mobCards);
  refreshIcons();

  tbody.querySelectorAll('[data-action="rate"]').forEach(btn => {
    btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-id')));
  });
  if (mobCards) {
    mobCards.querySelectorAll('[data-action="rate"]').forEach(btn => {
      btn.addEventListener('click', () => openRpeModal(btn.getAttribute('data-id')));
    });
    mobCards.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const wObj = workouts.find(w => w.id === id);
        const label = wObj ? `${wObj.sport} (${formatDateDMY(wObj.date)} · ${extractStartTime(wObj)})` : 'тренировку';
        openConfirmModal(
          'Удалить тренировку?',
          `Вы действительно хотите удалить тренировку «${label}»? Это действие нельзя отменить.`,
          'Да, удалить',
          () => {
            if (typeof recordDeletedIcuWorkout === 'function') recordDeletedIcuWorkout(wObj);
            workouts = workouts.filter(w => w.id !== id);
            saveState();
            renderAll();
            showToast('Тренировка удалена');
          }
        );
      });
    });
  }
  tbody.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const wObj = workouts.find(w => w.id === id);
      const label = wObj ? `${wObj.sport} (${formatDateDMY(wObj.date)} · ${extractStartTime(wObj)})` : 'тренировку';
      openConfirmModal(
        'Удалить тренировку?',
        `Вы действительно хотите удалить тренировку «${label}»? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          if (typeof recordDeletedIcuWorkout === 'function') recordDeletedIcuWorkout(wObj);
          workouts = workouts.filter(w => w.id !== id);
          saveState();
          renderAll();
          showToast('Тренировка удалена');
        }
      );
    });
  });
}

