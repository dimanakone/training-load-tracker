// === views-load.js: KPI нагрузки, календарь 28 дней, зоны ЧСС и PDF-сводка ===

function renderKpis(precomputedMetrics) {
  const m = precomputedMetrics || computeMetrics();

  // Calendar Week ("За эту неделю", Monday -> Today vs Previous Monday -> Sunday)
  const nowDt = new Date();
  const dowMon = (nowDt.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const currMonStr = isoDaysAgo(dowMon);
  const currSunDt = new Date(nowDt);
  currSunDt.setDate(currSunDt.getDate() + (6 - dowMon));
  const currSunStr = toLocalDateStr(currSunDt);
  const prevMonStr = isoDaysAgo(dowMon + 7);
  const prevSunStr = isoDaysAgo(dowMon + 1);
  const rangeEl = document.getElementById('load-week-range-pill');
  if (rangeEl) rangeEl.textContent = `${currMonStr.slice(8)}.${currMonStr.slice(5, 7)}–${currSunStr.slice(8)}.${currSunStr.slice(5, 7)}`;

  const fltLoadW = getFilteredLoadWorkouts();
  const thisWkW = fltLoadW.filter(w => w.date >= currMonStr && w.date <= currSunStr);
  const prevWkW = fltLoadW.filter(w => w.date >= prevMonStr && w.date <= prevSunStr);

  const wkTimeMin = Math.round(thisWkW.reduce((a, w) => a + (Number(w.durationMin) || 0), 0));
  const prevTimeMin = Math.round(prevWkW.reduce((a, w) => a + (Number(w.durationMin) || 0), 0));
  const wkDistKm = Math.round(thisWkW.reduce((a, w) => a + (Number(w.distanceKm) || 0), 0) * 10) / 10;
  const prevDistKm = Math.round(prevWkW.reduce((a, w) => a + (Number(w.distanceKm) || 0), 0) * 10) / 10;
  const wkSrpe = Math.round(thisWkW.filter(w => calcSessionRpe(w) !== null).reduce((a, w) => a + calcSessionRpe(w), 0));
  const prevSrpe = Math.round(prevWkW.filter(w => calcSessionRpe(w) !== null).reduce((a, w) => a + calcSessionRpe(w), 0));
  const wkTrimp = Math.round(thisWkW.reduce((a, w) => a + (calcBanisterTrimp(w) || 0), 0));
  const prevTrimp = Math.round(prevWkW.reduce((a, w) => a + (calcBanisterTrimp(w) || 0), 0));

  const setWeekDelta = (elId, currVal, prevVal, fmtVal) => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (prevVal > 0) {
      const pct = Math.round(((currVal - prevVal) / prevVal) * 100);
      const pctStr = pct > 0 ? `+${pct}%` : (pct < 0 ? `${pct}%` : '0%');
      const direction = pct > 0 ? '↑' : (pct < 0 ? '↓' : '→');
      el.textContent = `${direction} ${pctStr}`;
      el.setAttribute('data-tip', `Изменение к прошлой неделе (${pctStr}): сейчас ${fmtVal(currVal)}, на прошлой неделе было ${fmtVal(prevVal)}. Текущая неделя ещё продолжается.`);
      el.className = 'tip-trigger cursor-help inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-slate-100 text-slate-600 border border-slate-200';
      el.setAttribute('aria-label', `Изменение к прошлой неделе: ${pctStr}.`);
    } else if (currVal > 0) {
      el.textContent = '↑ впервые';
      el.setAttribute('data-tip', `На прошлой неделе нагрузки не было, сейчас ${fmtVal(currVal)}. Текущая неделя ещё продолжается.`);
      el.className = 'tip-trigger cursor-help inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-slate-100 text-slate-600 border border-slate-200';
      el.setAttribute('aria-label', 'Нагрузка появилась впервые по сравнению с прошлой неделей.');
    } else {
      el.textContent = '';
      el.removeAttribute('data-tip');
      el.removeAttribute('aria-label');
      el.className = 'hidden';
    }
  };

  const setProgressBar = (wrapId, barId, currVal, targetVal, goalLabel) => {
    const bar = document.getElementById(barId);
    if (!bar) return;
    const wrap = document.getElementById(wrapId);
    if (targetVal > 0) {
      const pct = Math.round((currVal / targetVal) * 100);
      bar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
      bar.className = `h-full rounded-full transition-all ${pct >= 100 ? 'bg-emerald-600' : (pct >= 70 ? 'bg-emerald-500' : 'bg-emerald-400')}`;
      if (wrap) {
        wrap.setAttribute('data-tip', `${goalLabel}: выполнено ${pct}% от цели ${Math.round(targetVal)}.`);
        wrap.classList.add('tip-trigger', 'cursor-help');
      }
    } else {
      bar.style.width = '0%';
      if (wrap) {
        wrap.removeAttribute('data-tip');
        wrap.classList.remove('tip-trigger', 'cursor-help');
      }
    }
  };

  const goals = AppState.profile || {};
  const goalTime = Number(goals.weeklyGoalTimeMin) || 0;
  const goalDist = Number(goals.weeklyGoalDistKm) || 0;
  const goalSrpe = Number(goals.weeklyGoalSrpe) || 0;
  const goalTrimp = Number(goals.weeklyGoalTrimp) || 0;

  const wkTimeEl = document.getElementById('load-thiswk-time');
  const wkDistEl = document.getElementById('load-thiswk-dist');
  const wkLoadEl = document.getElementById('load-thiswk-load');
  const wkTrimpEl = document.getElementById('load-thiswk-trimp');
  if (wkTimeEl) wkTimeEl.textContent = formatDurationHM(wkTimeMin);
  if (wkDistEl) wkDistEl.textContent = wkDistKm.toFixed(1);
  if (wkLoadEl) wkLoadEl.textContent = wkSrpe.toLocaleString('ru-RU');
  if (wkTrimpEl) wkTrimpEl.textContent = wkTrimp.toLocaleString('ru-RU');

  setWeekDelta('load-thiswk-time-delta', wkTimeMin, prevTimeMin, v => formatDurationHM(v));
  setWeekDelta('load-thiswk-dist-delta', wkDistKm, prevDistKm, v => `${v.toFixed(1)} км`);
  setWeekDelta('load-thiswk-load-delta', wkSrpe, prevSrpe, v => `${v.toLocaleString('ru-RU')} sRPE`);
  setWeekDelta('load-thiswk-trimp-delta', wkTrimp, prevTrimp, v => `${v.toLocaleString('ru-RU')} TRIMP`);

  setProgressBar('load-thiswk-time-goal-wrap', 'load-thiswk-time-goal-bar', wkTimeMin, goalTime || prevTimeMin, 'Цель по времени');
  setProgressBar('load-thiswk-dist-goal-wrap', 'load-thiswk-dist-goal-bar', wkDistKm, goalDist || prevDistKm, 'Цель по дистанции');
  setProgressBar('load-thiswk-load-bar-wrap', 'load-thiswk-load-bar', wkSrpe, goalSrpe || prevSrpe, 'Цель по sRPE');
  setProgressBar('load-thiswk-trimp-bar-wrap', 'load-thiswk-trimp-bar', wkTrimp, goalTrimp || prevTrimp, 'Цель по HR TRIMP');

  // Rolling Last 7 Days
  const render7dStrip = (elId, values, dates, tone, fmtVal) => {
    const el = document.getElementById(elId);
    if (!el) return;
    const maxVal = Math.max(...values, 0);
    const palette = tone === 'sky'
      ? ['bg-slate-200/80', 'bg-sky-200', 'bg-sky-400', 'bg-sky-500']
      : ['bg-slate-200/80', 'bg-emerald-200', 'bg-emerald-400', 'bg-emerald-500'];
    el.innerHTML = values.map((v, idx) => {
      let cls = palette[0];
      if (v > 0 && maxVal > 0) {
        const ratio = v / maxVal;
        cls = ratio < 0.45 ? palette[1] : (ratio < 0.78 ? palette[2] : palette[3]);
      }
      const tip = `${formatDateDMY(dates[idx])}: ${v > 0 ? fmtVal(v) : 'отдых'}`;
      return `<span title="${tip}" class="h-full rounded-full ${cls} transition-colors"></span>`;
    }).join('');
  };

  const d7Dates = m.dailySeries7.map(d => d.date);
  const d7Time = m.dailySeries7.map(d => d.timeMin);
  const d7Dist = m.dailySeries7.map(d => Math.round(d.distKm * 10) / 10);
  const d7Srpe = m.dailySeries7.map(d => Math.round(d.srpe));
  const d7Trimp = m.dailySeries7.map(d => Math.round(d.trimp));

  const timeEl = document.getElementById('kpi-weekly-time');
  const distEl = document.getElementById('kpi-weekly-dist');
  const loadEl = document.getElementById('kpi-weekly-load');
  const trimpEl = document.getElementById('kpi-weekly-trimp');
  if (timeEl) timeEl.textContent = formatDurationHM(m.weeklyTimeMin);
  if (distEl) distEl.textContent = m.weeklyDistKm.toFixed(1);
  if (loadEl) loadEl.textContent = m.weeklyLoad.toLocaleString('ru-RU');
  if (trimpEl) trimpEl.textContent = m.weeklyTrimp.toLocaleString('ru-RU');

  render7dStrip('kpi-time-7d-strip', d7Time, d7Dates, 'emerald', v => formatDurationHM(v));
  render7dStrip('kpi-dist-7d-strip', d7Dist, d7Dates, 'emerald', v => `${v.toFixed(1)} км`);
  render7dStrip('kpi-load-7d-strip', d7Srpe, d7Dates, 'emerald', v => `${v.toLocaleString('ru-RU')}`);
  render7dStrip('kpi-trimp-7d-strip', d7Trimp, d7Dates, 'sky', v => `${v.toLocaleString('ru-RU')}`);

  // Form & Risk Indices
  const setBadgeTip = (el, text, toneCls, tip) => {
    if (!el) return;
    el.textContent = text;
    el.setAttribute('data-tip', tip);
    el.className = `tip-trigger cursor-help text-[10px] sm:text-xs font-medium px-1.5 sm:px-2 py-0.5 rounded-full whitespace-nowrap ${toneCls}`;
  };

  const acwrEl = document.getElementById('kpi-acwr');
  const zoneEl = document.getElementById('kpi-acwr-zone');
  if (m.acwr !== null) {
    acwrEl.textContent = m.acwr.toFixed(2);
    const lt = getLevelThresholds();
    if (m.acwr < 0.8) {
      setBadgeTip(zoneEl, 'Ниже диапазона', 'bg-sky-100 text-sky-800', 'ACWR ниже 0.80 — недельная нагрузка заметно ниже вашей 4-недельной базы; это может соответствовать разгрузочной неделе или паузе.');
    } else if (m.acwr <= lt.acwrOptMax) {
      setBadgeTip(zoneEl, 'В диапазоне', 'bg-emerald-100 text-emerald-800', 'ACWR находится в диапазоне, выбранном для вашего уровня. Это ориентир для сравнения нагрузки с недавней базой, а не гарантия отсутствия перегрузки или травмы.');
    } else if (m.acwr <= lt.acwrHigh) {
      setBadgeTip(zoneEl, 'Повышенная', 'bg-amber-100 text-amber-800', 'Нагрузка за неделю выросла быстрее обычного. Обратите внимание на восстановление и оцените, нужно ли корректировать план.');
    } else {
      setBadgeTip(zoneEl, 'Выше диапазона', 'bg-rose-100 text-rose-800', 'Недельная нагрузка заметно выше 4-недельной базы. Оцените самочувствие и недавние изменения плана: ACWR сам по себе не прогнозирует травму или перетренированность.');
    }
  } else {
    acwrEl.textContent = '—';
    setBadgeTip(zoneEl, 'Нет данных', 'bg-slate-100 text-slate-600', 'Нужны тренировки с оценкой RPE за последние 1–4 недели для расчёта ACWR.');
  }

  document.getElementById('kpi-monotony').textContent = m.monotony !== null ? m.monotony.toFixed(2) : '—';
  const monoZoneEl = document.getElementById('kpi-monotony-zone');
  if (monoZoneEl) {
    if (m.monotony === null) {
      setBadgeTip(monoZoneEl, 'Нет данных', 'bg-slate-100 text-slate-600', 'Нужно несколько тренировок за последние 7 дней для оценки монотонности нагрузки.');
    } else if (m.monotony > 2.0) {
      setBadgeTip(monoZoneEl, 'Высокая (> 2.0)', 'bg-rose-100 text-rose-800', 'Монотонность выше 2.0 — слишком много одинаковых дней подряд, повышен риск переутомления. Вставьте день отдыха.');
    } else if (m.monotony >= 1.5) {
      setBadgeTip(monoZoneEl, 'Умеренная', 'bg-amber-100 text-amber-800', 'Монотонность 1.5–2.0 — нагрузка становится однообразной, полезно добавить более выраженный лёгкий день.');
    } else {
      setBadgeTip(monoZoneEl, 'В норме', 'bg-emerald-100 text-emerald-800', 'Монотонность < 1.5 — тяжёлые, лёгкие дни и отдых хорошо чередуются.');
    }
  }

  const tsbEl = document.getElementById('kpi-tsb');
  const tsbZone = document.getElementById('kpi-tsb-zone');
  tsbEl.textContent = (m.tsb > 0 ? '+' : '') + m.tsb;
  if (m.tsb > 25) {
    setBadgeTip(tsbZone, 'Переходный', 'bg-sky-100 text-sky-800', 'TSB > +25 — длительная пауза или переходный период: усталости нет, но тонус снизился — возвращайтесь к нагрузкам через спокойный объём в Z1–Z2.');
  } else if (m.tsb > 5) {
    setBadgeTip(tsbZone, 'Пик свежести', 'bg-emerald-100 text-emerald-800', 'TSB от +6 до +25 — усталость минимальна, вы свежи и готовы к старту, тесту или ключевой скоростной работе.');
  } else if (m.tsb >= -10) {
    setBadgeTip(tsbZone, 'Баланс', 'bg-sky-100 text-sky-800', 'TSB от -10 до +5 — сбалансированное состояние между формой и усталостью, комфортный рабочий режим.');
  } else if (m.tsb >= getLevelThresholds().tsbFatigue) {
    setBadgeTip(tsbZone, 'Набор формы', 'bg-amber-100 text-amber-800', 'Умеренный минус по TSB — идёт продуктивный тренировочный блок с накоплением рабочей усталости.');
  } else {
    setBadgeTip(tsbZone, 'Усталость', 'bg-rose-100 text-rose-800', 'Глубокий минус по TSB — накопилась значительная усталость, пора запланировать разгрузочные дни или отдых.');
  }

  const efEl = document.getElementById('kpi-effort-ratio');
  const efBadge = document.getElementById('kpi-effort-badge');
  if (m.effortRatio !== null) {
    efEl.textContent = m.effortRatio.toFixed(2);
    const diffPct = m.effortBase > 0 ? ((m.effortRatio - m.effortBase) / m.effortBase) * 100 : 0;
    if (diffPct >= 20) {
      setBadgeTip(efBadge, 'Тяжелее нормы', 'bg-rose-100 text-rose-800', 'Отношение sRPE / HR TRIMP выше вашей нормы на 20%+ — при том же пульсе тренировка даётся заметно тяжелее, возможна скрытая усталость.');
    } else if (diffPct <= -15) {
      setBadgeTip(efBadge, 'Хорошая форма', 'bg-emerald-100 text-emerald-800', 'Отношение sRPE / HR TRIMP ниже вашей нормы на 15%+ — тренировка ощущается легче обычного при том же пульсе.');
    } else {
      setBadgeTip(efBadge, 'В норме', 'bg-sky-100 text-sky-800', 'Субъективная тяжесть (sRPE) соответствует физиологической работе сердца (HR TRIMP) — адекватный отклик на нагрузку.');
    }
  } else {
    efEl.textContent = '—';
    setBadgeTip(efBadge, 'Нет данных', 'bg-slate-100 text-slate-600', 'Нужны тренировки, где заполнены одновременно оценка RPE и пульс.');
  }
}


function renderLoadHeatmap() {
  const grid = document.getElementById('load-heatmap-grid');
  const mobWrap = document.getElementById('load-heatmap-mobile');
  if (!grid) return;
  grid.innerHTML = '';
  if (mobWrap) mobWrap.innerHTML = '';
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  let weekSrpe = 0, weekTrimp = 0, weekDist = 0, weekTime = 0;
  let dayInWeek = 0;
  let weekDaysBuf = [];

  for (let i = 27; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const ds = toLocalDateStr(d);
    const dayWorkouts = filteredW.filter(w => w.date === ds);
    const dayLoad = dayWorkouts
      .filter(w => calcSessionRpe(w) !== null)
      .reduce((acc, w) => acc + calcSessionRpe(w), 0);
    const dayTrimp = Math.round(dayWorkouts.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    const dayDist = Math.round(dayWorkouts.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    const dayTime = Math.round(dayWorkouts.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));

    weekSrpe += dayLoad;
    weekTrimp += dayTrimp;
    weekDist = Math.round((weekDist + dayDist) * 10) / 10;
    weekTime += dayTime;

    const isVolMode = AppState.calendarMetric === 'vol';
    const hasActivity = isVolMode ? (dayTime > 0 || dayDist > 0) : (dayLoad > 0 || dayTrimp > 0);

    let cls = 'bg-slate-100 text-slate-500 border-slate-200';
    if (hasActivity) {
      if (isVolMode) {
        if (dayTime >= 110 || dayDist >= 18) cls = 'bg-indigo-600 text-white border-indigo-700';
        else if (dayTime >= 75 || dayDist >= 11) cls = 'bg-amber-400 text-amber-950 border-amber-500';
        else if (dayTime >= 45 || dayDist >= 6) cls = 'bg-emerald-400 text-emerald-950 border-emerald-500';
        else cls = 'bg-emerald-200 text-emerald-900 border-emerald-300';
      } else if (dayLoad > 700 || dayTrimp > 220) cls = 'bg-indigo-600 text-white border-indigo-700';
      else if (dayLoad >= 450 || dayTrimp >= 140) cls = 'bg-amber-400 text-amber-950 border-amber-500';
      else if (dayLoad >= 250 || dayTrimp >= 80) cls = 'bg-emerald-400 text-emerald-950 border-emerald-500';
      else cls = 'bg-emerald-200 text-emerald-900 border-emerald-300';
    }

    const primaryValHtml = !hasActivity
      ? '—'
      : (isVolMode
        ? `${dayTime}<span class="font-normal opacity-80"> мин</span>`
        : `${dayLoad > 0 ? dayLoad : '—'}`);
    const secondaryValHtml = !hasActivity
      ? '&nbsp;'
      : (isVolMode
        ? (dayDist > 0 ? `${dayDist}<span class="font-normal opacity-80"> км</span>` : '—')
        : `${dayTrimp > 0 ? dayTrimp : '—'}`);

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `rounded-xl border py-1.5 px-1 sm:py-2 sm:px-2 text-center transition hover:brightness-95 active:opacity-90 cursor-pointer flex flex-col justify-center ${cls}`;
    cell.title = `${ds}: ${dayTime} мин · ${dayDist} км · sRPE ${dayLoad} · HR TRIMP ${dayTrimp} (нажмите для деталей)`;
    cell.addEventListener('click', () => openDayDetailModal(ds));
    cell.innerHTML = `
      <div class="text-[10px] sm:text-[11px] font-medium opacity-75 leading-tight mb-1">${ds.slice(8)}.${ds.slice(5, 7)}</div>
      <div class="text-[10px] sm:text-xs font-semibold tabular-nums leading-snug whitespace-nowrap truncate">${primaryValHtml}</div>
      <div class="text-[10px] sm:text-xs font-semibold tabular-nums leading-snug whitespace-nowrap truncate">${secondaryValHtml}</div>
    `;
    grid.appendChild(cell);
    weekDaysBuf.push({ ds, cls, hasActivity, dayTime, dayDist, dayLoad, dayTrimp });

    dayInWeek++;
    if (dayInWeek === 7) {
      const sumCell = document.createElement('div');
      sumCell.className = 'rounded-xl border border-emerald-200 bg-emerald-50/70 py-1.5 px-1 sm:py-2 sm:px-2 text-center flex flex-col justify-center';
      const sumLine1 = isVolMode
        ? `${weekTime}<span class="font-normal text-emerald-700"> мин</span>`
        : `${weekSrpe}`;
      const sumLine2 = isVolMode
        ? `${weekDist.toFixed(1)}<span class="font-normal text-emerald-700"> км</span>`
        : `${weekTrimp}`;
      sumCell.title = `Итог за неделю: ${weekTime} мин · ${weekDist.toFixed(1)} км · sRPE ${weekSrpe} · HR TRIMP ${weekTrimp}`;
      sumCell.innerHTML = `
        <div class="text-[10px] sm:text-[11px] font-medium text-emerald-700 leading-tight mb-1">Итого</div>
        <div class="text-[10px] sm:text-xs font-bold text-emerald-900 tabular-nums leading-snug whitespace-nowrap truncate">${sumLine1}</div>
        <div class="text-[10px] sm:text-xs font-bold text-emerald-900 tabular-nums leading-snug whitespace-nowrap truncate">${sumLine2}</div>
      `;
      grid.appendChild(sumCell);

      if (mobWrap && weekDaysBuf.length === 7) {
        const wStart = `${weekDaysBuf[0].ds.slice(8)}.${weekDaysBuf[0].ds.slice(5, 7)}`;
        const wEnd = `${weekDaysBuf[6].ds.slice(8)}.${weekDaysBuf[6].ds.slice(5, 7)}`;
        const mobSumText = isVolMode
          ? `${weekTime} мин · ${weekDist.toFixed(1)} км`
          : `sRPE ${weekSrpe} · TRIMP ${weekTrimp}`;
        const wkCard = document.createElement('div');
        wkCard.className = 'rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5';
        const hdr = document.createElement('div');
        hdr.className = 'flex items-center justify-between gap-2 text-[11px] px-0.5';
        hdr.innerHTML = `
          <span class="font-medium text-slate-500">${wStart} – ${wEnd}</span>
          <span class="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full text-[10px] tabular-nums">${mobSumText}</span>
        `;
        const rowGrid = document.createElement('div');
        rowGrid.className = 'grid grid-cols-7 gap-1';
        weekDaysBuf.forEach(item => {
          const mBtn = document.createElement('button');
          mBtn.type = 'button';
          mBtn.className = `rounded-lg border py-1.5 px-0.5 text-center flex flex-col justify-center active:opacity-85 ${item.cls}`;
          mBtn.addEventListener('click', () => openDayDetailModal(item.ds));
          const mVal1 = !item.hasActivity ? '—' : (isVolMode ? `${item.dayTime}` : `${item.dayLoad > 0 ? item.dayLoad : '—'}`);
          const mVal2 = !item.hasActivity ? '&nbsp;' : (isVolMode ? (item.dayDist > 0 ? `${item.dayDist}` : '—') : `${item.dayTrimp > 0 ? item.dayTrimp : '—'}`);
          mBtn.innerHTML = `
            <div class="text-[9px] font-medium opacity-75 leading-tight mb-0.5">${item.ds.slice(8)}.${item.ds.slice(5, 7)}</div>
            <div class="text-[10px] font-semibold tabular-nums leading-tight truncate">${mVal1}</div>
            <div class="text-[10px] font-semibold tabular-nums leading-tight truncate">${mVal2}</div>
          `;
          rowGrid.appendChild(mBtn);
        });
        wkCard.appendChild(hdr);
        wkCard.appendChild(rowGrid);
        mobWrap.appendChild(wkCard);
      }

      weekSrpe = 0; weekTrimp = 0; weekDist = 0; weekTime = 0;
      dayInWeek = 0;
      weekDaysBuf = [];
    }
  }
  refreshIcons();
}


function renderZonesSummary() {
  const barEl = document.getElementById('zones-summary-bar');
  const legEl = document.getElementById('zones-summary-legend');
  const polEl = document.getElementById('zones-summary-polar');
  const badgeEl = document.getElementById('zones-summary-badge');
  if (!barEl || !legEl || !polEl) return;

  const cutoff = isoDaysAgo(AppState.zoneSummaryDays - 1);
  const filteredW = getFilteredLoadWorkouts().filter(w => w.date >= cutoff);
  const totals = [0, 0, 0, 0, 0];
  filteredW.forEach(w => {
    const dist = getWorkoutZoneDistribution(w);
    if (Array.isArray(dist) && dist.length === 5) {
      for (let i = 0; i < 5; i++) totals[i] += (Number(dist[i]) || 0);
    }
  });
  const totalMin = totals.reduce((a, b) => a + b, 0);
  const colors = ['bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-500'];
  const dotColors = ['bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-500'];

  const barView = document.getElementById('zones-bar-view');
  const chartView = document.getElementById('zones-chart-view');
  if (barView) barView.classList.toggle('hidden', AppState.zonesViewMode !== 'bar');
  if (chartView) chartView.classList.toggle('hidden', AppState.zonesViewMode !== 'chart');

  if (totalMin <= 0) {
    barEl.innerHTML = '<div class="w-full h-full bg-slate-200/70"></div>';
    legEl.innerHTML = '';
    if (AppState.chartZonesDoughnut) { AppState.chartZonesDoughnut.destroy(); AppState.chartZonesDoughnut = null; }
    polEl.innerHTML = '<span class="text-slate-400">Нет данных с пульсом за выбранный период</span>';
    if (badgeEl) {
      badgeEl.textContent = 'Нет данных';
      badgeEl.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500';
    }
    return;
  }

  const pcts = totals.map(v => Math.round((v / totalMin) * 100));
  barEl.innerHTML = totals.map((v, i) => v > 0
    ? `<div class="${colors[i]} h-full transition-all" style="width:${(v / totalMin) * 100}%" title="Z${i + 1}: ${Math.round(v)} мин (${pcts[i]}%)"></div>`
    : ''
  ).join('');

  legEl.innerHTML = totals.map((v, i) => `
    <div class="px-1 py-1.5 sm:p-1.5 rounded-lg bg-slate-50 border border-slate-200/80">
      <div class="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600"><span class="w-2 h-2 rounded-full ${dotColors[i]} shrink-0"></span>Z${i + 1}</div>
      <div class="text-xs font-bold text-slate-900 mt-0.5">${pcts[i]}%</div>
      <div class="text-[9.5px] sm:text-[10px] text-slate-500 whitespace-nowrap">${Math.round(v)} мин</div>
    </div>
  `).join('');

  const easyPct = Math.round(((totals[0] + totals[1]) / totalMin) * 100);
  const modPct = Math.round((totals[2] / totalMin) * 100);
  const hardPct = Math.max(0, 100 - easyPct - modPct);

  let statusLabel = 'Хороший баланс 80/20';
  let statusCls = 'bg-emerald-100 text-emerald-800';
  if (modPct >= 35) {
    statusLabel = 'Много «серой зоны» Z3';
    statusCls = 'bg-amber-100 text-amber-800';
  } else if (hardPct >= 30) {
    statusLabel = 'Высокая доля интенсивности';
    statusCls = 'bg-rose-100 text-rose-800';
  } else if (easyPct < 60) {
    statusLabel = 'Мало лёгкого объёма Z1–Z2';
    statusCls = 'bg-amber-100 text-amber-800';
  }
  if (badgeEl) {
    badgeEl.textContent = statusLabel;
    badgeEl.className = `text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusCls}`;
  }
  polEl.innerHTML = `
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span><strong class="text-emerald-700">Лёгкая (Z1–Z2):</strong> ${easyPct}%</span>
      <span><strong class="text-amber-700">Умеренная (Z3):</strong> ${modPct}%</span>
      <span><strong class="text-rose-700">Тяжёлая (Z4–Z5):</strong> ${hardPct}%</span>
    </div>
  `;

  const doughnutCanvas = document.getElementById('chart-zones-doughnut');
  if (doughnutCanvas && AppState.zonesViewMode === 'chart') {
    AppState.chartZonesDoughnut = upsertChart(AppState.chartZonesDoughnut, doughnutCanvas, {
      type: 'doughnut',
      data: {
        labels: totals.map((v, i) => `Z${i + 1} (${pcts[i]}%)`),
        datasets: [{
          data: totals.map(v => Math.round(v)),
          backgroundColor: ['#38bdf8', '#10b981', '#fbbf24', '#f97316', '#f43f5e'],
          borderWidth: 2,
          borderColor: document.documentElement.classList.contains('dark') ? '#162032' : '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '58%',
        animation: { duration: 220 },
        plugins: {
          legend: {
            position: 'right',
            labels: { boxWidth: 10, padding: 10, font: { size: 11 } }
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const idx = ctx.dataIndex;
                return `Z${idx + 1}: ${Math.round(totals[idx])} мин (${pcts[idx]}%)`;
              }
            }
          }
        }
      }
    });
  }
}


function buildWeeklyReportHtml() {
  const m = computeMetrics();
  const cutoff7 = isoDaysAgo(6);
  const weekWorkouts = AppState.workouts.filter(w => w.date >= cutoff7).sort((a, b) => a.date.localeCompare(b.date));
  const weekHrv = AppState.hrvLogs.filter(h => h.date >= cutoff7 && h.rmssd !== null && h.rmssd !== undefined);
  const avgRmssd = weekHrv.length ? (weekHrv.reduce((a, b) => a + b.rmssd, 0) / weekHrv.length).toFixed(1) : '—';
  const weekRhr = getCombinedRhrSeries().filter(x => x.date >= cutoff7);
  const avgRhr = weekRhr.length ? (weekRhr.reduce((a, b) => a + b.hrRest, 0) / weekRhr.length).toFixed(1) : '—';
  const weekHp = AppState.hooperLogs.filter(h => h.date >= cutoff7);
  const avgHp = weekHp.length ? (weekHp.reduce((a, b) => a + b.total, 0) / weekHp.length).toFixed(1) : '—';

  const recentTags = [];
  for (let i = 6; i >= 0; i--) {
    const ds = isoDaysAgo(i);
    if (AppState.dayTagsMap[ds] && AppState.dayTagsMap[ds].length) recentTags.push(`${ds.slice(5)}: ${AppState.dayTagsMap[ds].join(', ')}`);
  }

  const rowsHtml = weekWorkouts.length
    ? weekWorkouts.map(w => `
        <tr class="border-b border-slate-200">
          <td class="py-1.5 pr-3 font-medium">${w.date}</td>
          <td class="py-1.5 pr-3">${escapeHtml(w.sport)}${w.segments && w.segments.length ? ` (${w.segments.length} отс.)` : ''}</td>
          <td class="py-1.5 pr-3">${w.durationMin} мин</td>
          <td class="py-1.5 pr-3">${w.hrAvg || '—'}</td>
          <td class="py-1.5 pr-3">${calcEffectiveRpe(w) ?? '—'}</td>
          <td class="py-1.5 font-bold">${calcSessionRpe(w) !== null ? `${calcSessionRpe(w)}` : '—'}</td>
        </tr>`).join('')
    : '<tr><td colspan="6" class="py-3 text-slate-400">Тренировок за последние 7 дней нет</td></tr>';

  return `
    <div class="space-y-4">
      <div class="flex items-start justify-between border-b border-slate-200 pb-3">
        <div>
          <h2 class="text-lg font-bold text-slate-900">Недельный отчёт спортсмена</h2>
          <p class="text-xs text-slate-500">${escapeHtml(AppState.currentUser.name)} · Период: ${cutoff7} — ${isoDaysAgo(0)}</p>
        </div>
        <div class="text-right text-xs text-slate-500">ЧСС покоя / макс: <strong>${AppState.profile.hrRest} / ${AppState.profile.hrMax}</strong></div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">Нагрузка 7 дн.</div><div class="text-lg font-bold">${m.weeklyLoad}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">ACWR / TSB</div><div class="text-lg font-bold">${m.acwr ? m.acwr.toFixed(2) : '—'} / ${m.tsb > 0 ? '+' + m.tsb : m.tsb}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">${AppState.profile.hrvPaused ? 'Средний утр. ЧСС' : 'Средний HRV'}</div><div class="text-lg font-bold">${AppState.profile.hrvPaused ? `${avgRhr} уд/м` : `${avgRmssd} мс`}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">Средний Хупер</div><div class="text-lg font-bold">${avgHp} / 28</div></div>
      </div>

      <div>
        <h4 class="text-xs font-bold uppercase text-slate-600 mb-2">Тренировки за неделю (${weekWorkouts.length})</h4>
        <div class="overflow-x-auto -mx-1 px-1">
          <table class="w-full text-left border-collapse text-xs">
            <thead><tr class="border-b-2 border-slate-300 text-slate-500 whitespace-nowrap"><th class="py-1.5 pr-3">Дата</th><th class="py-1.5 pr-3">Активность</th><th class="py-1.5 pr-3">Длит.</th><th class="py-1.5 pr-3">Ср. ЧСС</th><th class="py-1.5 pr-3">RPE</th><th class="py-1.5">sRPE</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>

      ${recentTags.length ? `<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs"><strong>Отмеченные факторы недели:</strong> ${escapeHtml(recentTags.join(' · '))}</div>` : ''}
    </div>
  `;
}
