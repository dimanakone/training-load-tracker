// === views-load.js: KPI нагрузки, календарь 28 дней, зоны ЧСС, графики и PDF-сводка ===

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

  const goals = profile || {};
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

    const isVolMode = calendarMetric === 'vol';
    const hasActivity = isVolMode ? (dayTime > 0 || dayDist > 0) : (dayLoad > 0 || dayTrimp > 0);

    let cls = 'bg-slate-100 text-slate-500 border-slate-200';
    if (hasActivity) {
      if (isVolMode) {
        if (dayTime >= 110 || dayDist >= 18) cls = 'bg-indigo-600 text-white border-indigo-700';
        else if (dayTime >= 75 || dayDist >= 11) cls = 'bg-amber-400 text-amber-950 border-amber-500';
        else if (dayTime >= 45 || dayDist >= 6) cls = 'bg-emerald-400 text-emerald-950 border-emerald-500';
        else cls = 'bg-emerald-200 text-emerald-900 border-emerald-300';
      } else {
        if (dayLoad > 700 || dayTrimp > 220) cls = 'bg-indigo-600 text-white border-indigo-700';
        else if (dayLoad >= 450 || dayTrimp >= 140) cls = 'bg-amber-400 text-amber-950 border-amber-500';
        else if (dayLoad >= 250 || dayTrimp >= 80) cls = 'bg-emerald-400 text-emerald-950 border-emerald-500';
        else cls = 'bg-emerald-200 text-emerald-900 border-emerald-300';
      }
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

  const cutoff = isoDaysAgo(zoneSummaryDays - 1);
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
  if (barView) barView.classList.toggle('hidden', zonesViewMode !== 'bar');
  if (chartView) chartView.classList.toggle('hidden', zonesViewMode !== 'chart');

  if (totalMin <= 0) {
    barEl.innerHTML = '<div class="w-full h-full bg-slate-200/70"></div>';
    legEl.innerHTML = '';
    if (chartZonesDoughnut) { chartZonesDoughnut.destroy(); chartZonesDoughnut = null; }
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
  if (doughnutCanvas && zonesViewMode === 'chart') {
    chartZonesDoughnut = upsertChart(chartZonesDoughnut, doughnutCanvas, {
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

function setChartEmptyState(canvas, chart, message) {
  if (!canvas?.parentElement) return chart;
  const wrapper = canvas.parentElement;
  let state = wrapper.querySelector('[data-chart-empty-state]');

  if (!message) {
    canvas.classList.remove('hidden');
    state?.remove();
    return chart;
  }

  if (chart) chart.destroy();
  canvas.classList.add('hidden');
  if (!state) {
    state = document.createElement('div');
    state.setAttribute('data-chart-empty-state', '');
    state.setAttribute('role', 'status');
    state.className = 'absolute inset-0 flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-sm text-slate-500';
    wrapper.appendChild(state);
  }
  state.textContent = message;
  return null;
}

function renderWeightLoadChart() {
  updateWeightStatusBadges([...weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  const canvas = document.getElementById('chart-weight-load');
  if (!canvas) return;
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  const dates = [];
  for (let i = weightLoadDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateStr(d));
  }

  const loadSeries = dates.map(ds => {
    const dayW = filteredW.filter(w => w.date === ds);
    return dayW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
  });
  const weightSeries = dates.map(ds => {
    const item = weightLogs.find(x => x.date === ds);
    return (item && item.weight !== null && item.weight !== undefined) ? item.weight : null;
  });
  const fatSeries = dates.map(ds => {
    const item = weightLogs.find(x => x.date === ds);
    return (item && item.bodyFat !== null && item.bodyFat !== undefined) ? item.bodyFat : null;
  });

  const maxWLoad = Math.max(...loadSeries, 10);
  const yWLoadMax = Math.ceil((maxWLoad * 1.15) / 10) * 10;
  const validW = weightSeries.filter(v => v !== null && !isNaN(v));
  const wMin = validW.length ? Math.floor((Math.min(...validW) - 0.8) * 2) / 2 : 65;
  const wMax = validW.length ? Math.ceil((Math.max(...validW) + 0.8) * 2) / 2 : 80;
  const validF = fatSeries.filter(v => v !== null && !isNaN(v));
  const fMin = validF.length ? Math.max(0, Math.floor(Math.min(...validF) - 1)) : 8;
  const fMax = validF.length ? Math.ceil(Math.max(...validF) + 1) : 25;
  const hasData = validW.length > 0 || validF.length > 0 || loadSeries.some(value => value > 0);
  chartWeightLoad = setChartEmptyState(
    canvas,
    chartWeightLoad,
    hasData ? '' : 'За выбранный период нет замеров веса и тренировок с оценкой RPE.'
  );
  if (!hasData) return;

  chartWeightLoad = upsertChart(chartWeightLoad, canvas, {
    type: 'bar',
    data: {
      labels: dates.map(ds => `${ds.slice(8)}.${ds.slice(5, 7)}`),
      datasets: [
        {
          label: 'Нагрузка sRPE',
          data: loadSeries,
          backgroundColor: 'rgba(16, 185, 129, 0.35)',
          borderRadius: 4,
          yAxisID: 'y',
          order: 3
        },
        {
          label: 'Вес (кг)',
          data: weightSeries,
          type: 'line',
          borderColor: '#0284c7',
          backgroundColor: 'rgba(2, 132, 199, 0.12)',
          pointBackgroundColor: '#0284c7',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y1',
          order: 1
        },
        {
          label: '% жира',
          data: fatSeries,
          type: 'line',
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.1)',
          pointBackgroundColor: '#6366f1',
          borderWidth: 2,
          borderDash: [4, 4],
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3,
          yAxisID: 'y2',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      transitions: {
        hide: { animations: { y: { duration: 0 }, base: { duration: 0 } } },
        show: { animations: { y: { duration: 180 }, base: { duration: 0 } } }
      },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        }
      },
      scales: {
        y: { min: 0, max: yWLoadMax, position: 'left', title: { display: true, text: 'sRPE' } },
        y1: {
          position: 'right',
          min: wMin,
          max: wMax,
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Вес (кг)' }
        },
        y2: {
          display: false,
          min: fMin,
          max: fMax
        }
      }
    }
  });
}

function renderLoadResponseChart() {
  const canvas = document.getElementById('chart-load-response');
  if (!canvas) return;
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  const dates = [];
  for (let i = responseChartDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateStr(d));
  }

  const loadMetaMap = {
    srpe:  { label: 'Нагрузка sRPE', axis: 'sRPE', color: 'rgba(16, 185, 129, 0.72)' },
    trimp: { label: 'HR TRIMP', axis: 'TRIMP', color: 'rgba(2, 132, 199, 0.72)' },
    dist:  { label: 'Объём (км)', axis: 'км', color: 'rgba(14, 165, 233, 0.72)' },
    time:  { label: 'Время (мин)', axis: 'мин', color: 'rgba(13, 148, 136, 0.72)' }
  };
  const lm = loadMetaMap[responseLoadMetric] || loadMetaMap.srpe;
  const loadSeries = dates.map(ds => {
    const dayW = filteredW.filter(w => w.date === ds);
    if (responseLoadMetric === 'trimp') {
      return Math.round(dayW.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    }
    if (responseLoadMetric === 'dist') {
      return Math.round(dayW.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    }
    if (responseLoadMetric === 'time') {
      return Math.round(dayW.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));
    }
    return dayW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
  });
  const isRhrMode = !!profile.hrvPaused;
  const rhrList = isRhrMode ? getCombinedRhrSeries() : [];

  const physSeries = dates.map(ds => {
    if (isRhrMode) {
      const item = rhrList.find(x => x.date === ds);
      return item ? item.hrRest : null;
    }
    const item = hrvLogs.find(h => h.date === ds);
    return item ? item.rmssd : null;
  });
  const hooperSeries = dates.map(ds => {
    const item = hooperLogs.find(h => h.date === ds);
    return item ? item.total : null;
  });
  const hasLoadData = loadSeries.some(value => value > 0);
  const hasResponseData = [...physSeries, ...hooperSeries].some(value =>
    value !== null && value !== undefined && Number.isFinite(Number(value))
  );
  const hasData = hasLoadData || hasResponseData;
  chartLoadResponse = setChartEmptyState(
    canvas,
    chartLoadResponse,
    hasData ? '' : 'За выбранный период нет тренировок и утренних отметок для сравнения.'
  );
  if (!hasData) return;

  const maxRespLoad = Math.max(...loadSeries, 5);
  const yRespMax = maxRespLoad <= 50 ? Math.ceil((maxRespLoad * 1.15) / 5) * 5 : Math.ceil((maxRespLoad * 1.15) / 10) * 10;
  const validPhys = physSeries.filter(v => v !== null && !isNaN(v));
  const physMin = validPhys.length ? Math.max(0, Math.floor(Math.min(...validPhys) - 4)) : 40;
  const physMax = validPhys.length ? Math.ceil(Math.max(...validPhys) + 4) : 90;

  chartLoadResponse = upsertChart(chartLoadResponse, canvas, {
    type: 'bar',
    data: {
      labels: dates.map(ds => `${ds.slice(8)}.${ds.slice(5, 7)}`),
      datasets: [
        {
          label: lm.label,
          data: loadSeries,
          backgroundColor: lm.color,
          borderRadius: 5,
          yAxisID: 'y',
          order: 3
        },
        {
          label: isRhrMode ? 'ЧСС покоя (уд/м)' : 'HRV (мс)',
          data: physSeries,
          type: 'line',
          borderColor: isRhrMode ? '#0284c7' : '#4f46e5',
          backgroundColor: isRhrMode ? 'rgba(2, 132, 199, 0.12)' : 'rgba(79, 70, 229, 0.12)',
          pointBackgroundColor: isRhrMode ? '#0284c7' : '#4f46e5',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y1',
          order: 1
        },
        {
          label: 'Индекс Хупера',
          data: hooperSeries,
          type: 'line',
          borderColor: '#d97706',
          backgroundColor: 'rgba(217, 119, 6, 0.12)',
          pointBackgroundColor: '#d97706',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y2',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      transitions: {
        hide: { animations: { y: { duration: 0 }, base: { duration: 0 } } },
        show: { animations: { y: { duration: 180 }, base: { duration: 0 } } }
      },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        },
        tooltip: {
          callbacks: {
            afterBody(items) {
              if (!items || !items.length) return '';
              const ds = dates[items[0].dataIndex];
              const tags = dayTagsMap[ds];
              return (tags && tags.length) ? `Теги дня: ${tags.join(', ')}` : '';
            }
          }
        }
      },
      scales: {
        y: { min: 0, max: yRespMax, position: 'left', title: { display: true, text: lm.axis } },
        y1: {
          display: true,
          position: 'right',
          min: physMin,
          max: physMax,
          grid: { drawOnChartArea: false },
          title: { display: true, text: isRhrMode ? 'ЧСС покоя (уд/м)' : 'HRV (мс)' }
        },
        y2: {
          display: false,
          min: 0,
          max: 28
        }
      }
    }
  });
}


function buildWeeklyReportHtml() {
  const m = computeMetrics();
  const cutoff7 = isoDaysAgo(6);
  const weekWorkouts = workouts.filter(w => w.date >= cutoff7).sort((a, b) => a.date.localeCompare(b.date));
  const weekHrv = hrvLogs.filter(h => h.date >= cutoff7 && h.rmssd !== null && h.rmssd !== undefined);
  const avgRmssd = weekHrv.length ? (weekHrv.reduce((a, b) => a + b.rmssd, 0) / weekHrv.length).toFixed(1) : '—';
  const weekRhr = getCombinedRhrSeries().filter(x => x.date >= cutoff7);
  const avgRhr = weekRhr.length ? (weekRhr.reduce((a, b) => a + b.hrRest, 0) / weekRhr.length).toFixed(1) : '—';
  const weekHp = hooperLogs.filter(h => h.date >= cutoff7);
  const avgHp = weekHp.length ? (weekHp.reduce((a, b) => a + b.total, 0) / weekHp.length).toFixed(1) : '—';

  const recentTags = [];
  for (let i = 6; i >= 0; i--) {
    const ds = isoDaysAgo(i);
    if (dayTagsMap[ds] && dayTagsMap[ds].length) recentTags.push(`${ds.slice(5)}: ${dayTagsMap[ds].join(', ')}`);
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
          <p class="text-xs text-slate-500">${escapeHtml(currentUser.name)} · Период: ${cutoff7} — ${isoDaysAgo(0)}</p>
        </div>
        <div class="text-right text-xs text-slate-500">ЧСС покоя / макс: <strong>${profile.hrRest} / ${profile.hrMax}</strong></div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">Нагрузка 7 дн.</div><div class="text-lg font-bold">${m.weeklyLoad}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">ACWR / TSB</div><div class="text-lg font-bold">${m.acwr ? m.acwr.toFixed(2) : '—'} / ${m.tsb > 0 ? '+' + m.tsb : m.tsb}</div></div>
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><div class="text-slate-500">${profile.hrvPaused ? 'Средний утр. ЧСС' : 'Средний HRV'}</div><div class="text-lg font-bold">${profile.hrvPaused ? `${avgRhr} уд/м` : `${avgRmssd} мс`}</div></div>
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

function renderLoadComparisonChart() {
  const rated = [...getFilteredLoadWorkouts()]
    .filter(w => calcSessionRpe(w) !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12);

  const labels1 = rated.map(w => `${w.date.slice(5)} (${w.sport.slice(0, 3)})`);
  const dataSrpe = rated.map(w => calcSessionRpe(w));
  const dataHrTrimp = rated.map(w => calcBanisterTrimp(w) || 0);
  const canvas = document.getElementById('chart-trimp-compare');
  if (!canvas) return;
  chartCompare = setChartEmptyState(
    canvas,
    chartCompare,
    rated.length ? '' : 'Добавьте тренировку с оценкой RPE, чтобы увидеть сравнение sRPE и HR TRIMP.'
  );

  const chartConfig = {
    type: 'line',
    data: {
      labels: labels1,
      datasets: [
        { label: 'sRPE', data: dataSrpe, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.12)', tension: 0.3, fill: false, pointRadius: 4, pointBackgroundColor: '#10b981', borderWidth: 2.5 },
        { label: 'HR TRIMP (Banister)', data: dataHrTrimp, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.12)', tension: 0.3, fill: false, pointRadius: 4, pointBackgroundColor: '#0284c7', borderWidth: 2.5 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 8 } },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        },
        tooltip: {
          callbacks: {
            afterLabel(ctx) {
              const w = rated[ctx.dataIndex];
              if (!w) return '';
              if (ctx.datasetIndex === 0) {
                const eff = calcEffectiveRpe(w);
                return eff !== null ? `Взвешенный RPE: ${eff} / 10` : '';
              }
              return '';
            }
          }
        }
      },
      scales: { y: { beginAtZero: true } }
    }
  };
  if (rated.length) chartCompare = upsertChart(chartCompare, canvas, chartConfig);

  const wkBody = document.getElementById('weekly-chart-body');
  if (wkBody && !wkBody.classList.contains('hidden')) renderWeeklyChart();
}

function renderWeeklyChart() {
  const today = new Date();
  const weekLabels = [];
  const weekSums = [];
  const weekTrimp = [];
  const weekDists = [];
  const weekTimes = [];
  const filteredAll = getFilteredLoadWorkouts();
  for (let wIdx = weeklyChartCount - 1; wIdx >= 0; wIdx--) {
    const end = new Date(today);
    end.setDate(end.getDate() - wIdx * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const sStr = toLocalDateStr(start);
    const eStr = toLocalDateStr(end);
    const wkW = filteredAll.filter(w => w.date >= sStr && w.date <= eStr);
    const sum = wkW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
    const trimpSum = Math.round(wkW.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    const distSum = Math.round(wkW.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    const timeSum = Math.round(wkW.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));
    weekLabels.push(weeklyChartCount > 4 ? `${sStr.slice(8)}.${sStr.slice(5, 7)}` : `${sStr.slice(8)}.${sStr.slice(5, 7)}–${eStr.slice(8)}.${eStr.slice(5, 7)}`);
    weekSums.push(sum);
    weekTrimp.push(trimpSum);
    weekDists.push(distSum);
    weekTimes.push(timeSum);
  }

  const wkCfgMap = {
    time:  { label: 'Время (мин)', data: weekTimes, color: '#0d9488', fill: 'rgba(13, 148, 136, 0.18)', axis: 'мин' },
    dist:  { label: 'Объём (км)',  data: weekDists, color: '#0284c7', fill: 'rgba(2, 132, 199, 0.18)',  axis: 'км' },
    srpe:  { label: 'Нагрузка sRPE', data: weekSums, color: '#10b981', fill: 'rgba(16, 185, 129, 0.18)', axis: 'sRPE' },
    trimp: { label: 'HR TRIMP', data: weekTrimp, color: '#2563eb', fill: 'rgba(37, 99, 235, 0.18)', axis: 'HR TRIMP' }
  };
  const wkCfg = wkCfgMap[weeklyChartMode] || wkCfgMap.time;
  const canvas = document.getElementById('chart-weekly-load');
  if (!canvas) return;
  const hasData = wkCfg.data.some(value => value > 0);
  chartWeekly = setChartEmptyState(
    canvas,
    chartWeekly,
    hasData ? '' : 'За выбранный период нет данных для этого показателя.'
  );
  if (!hasData) return;

  chartWeekly = upsertChart(chartWeekly, canvas, {
    type: 'line',
    data: {
      labels: weekLabels,
      datasets: [{
        label: wkCfg.label,
        data: wkCfg.data,
        borderColor: wkCfg.color,
        backgroundColor: wkCfg.fill,
        pointBackgroundColor: wkCfg.color,
        borderWidth: 2.5,
        pointRadius: 4,
        pointHoverRadius: 6,
        tension: 0.35,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label(ctx) {
              const val = ctx.parsed.y || 0;
              if (weeklyChartMode === 'time') {
                const h = Math.floor(val / 60), r = val % 60;
                return `Время: ${h > 0 ? `${h} ч ${String(r).padStart(2, '0')} мин` : `${r} мин`} (${val} мин)`;
              }
              if (weeklyChartMode === 'dist') return `Объём: ${val} км`;
              if (weeklyChartMode === 'trimp') return `HR TRIMP: ${val}`;
              return `sRPE: ${val}`;
            }
          }
        }
      },
      scales: { y: { beginAtZero: true, title: { display: true, text: wkCfg.axis, font: { size: 10 } } } }
    }
  });
}

// RPE Modal Logic (Segments + Overall)

