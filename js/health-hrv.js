// === health-hrv.js: HRV (RMSSD из R-R), таблица и график HRV, Web Bluetooth (датчик ЧСС) ===

function getInitialSampleHrv() {
  return [
    { id: 'h001', date: isoDaysAgo(29), rmssd: 60, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h002', date: isoDaysAgo(28), rmssd: 63, score: 64, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h003', date: isoDaysAgo(27), rmssd: 66, score: 65, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h004', date: isoDaysAgo(26), rmssd: 59, score: 62, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h005', date: isoDaysAgo(25), rmssd: 57, score: 62, hrRest: 59, source: 'Датчик ЧСС' },
    { id: 'h006', date: isoDaysAgo(24), rmssd: 64, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h007', date: isoDaysAgo(23), rmssd: 68, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h008', date: isoDaysAgo(22), rmssd: 62, score: 63, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h009', date: isoDaysAgo(21), rmssd: 56, score: 61, hrRest: 60, source: 'Датчик ЧСС' },
    { id: 'h010', date: isoDaysAgo(20), rmssd: 61, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h011', date: isoDaysAgo(19), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h012', date: isoDaysAgo(18), rmssd: 60, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h013', date: isoDaysAgo(17), rmssd: 67, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h014', date: isoDaysAgo(16), rmssd: 70, score: 66, hrRest: 54, source: 'Датчик ЧСС' },
    { id: 'h015', date: isoDaysAgo(15), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h016', date: isoDaysAgo(14), rmssd: 62, score: 63, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h01', date: isoDaysAgo(13), rmssd: 64, score: 64, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h02', date: isoDaysAgo(12), rmssd: 58, score: 62, hrRest: 59, source: 'Датчик ЧСС' },
    { id: 'h03', date: isoDaysAgo(11), rmssd: 61, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h04', date: isoDaysAgo(10), rmssd: 67, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h05', date: isoDaysAgo(9), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h06', date: isoDaysAgo(8), rmssd: 69, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h1', date: isoDaysAgo(7), rmssd: 66, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h2', date: isoDaysAgo(6), rmssd: 62, score: 63, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h3', date: isoDaysAgo(5), rmssd: 68, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h4', date: isoDaysAgo(4), rmssd: 59, score: 62, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h5', date: isoDaysAgo(3), rmssd: 54, score: 61, hrRest: 60, source: 'Датчик ЧСС' },
    { id: 'h6', date: isoDaysAgo(2), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h7', date: isoDaysAgo(1), rmssd: 69, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h8', date: isoDaysAgo(0), rmssd: 63, score: 64, hrRest: 57, source: 'Датчик ЧСС' }
  ];
}

function rmssdToScore(rmssd) {
  if (!rmssd || rmssd <= 1) return 1;
  return Math.min(100, Math.max(1, Math.round((Math.log(rmssd) / 6.5) * 100)));
}

function computeRmssdFromRr(rrList, trimInitialWarmup = false) {
  // Filter physiological R-R intervals (300..2000 ms) and artifacts (>25% jump)
  let clean = rrList.filter(x => x >= 300 && x <= 2000);
  if (trimInitialWarmup && clean.length > 90) {
    // Trim first ~10 seconds of stabilization in longer imported files
    let accMs = 0;
    let startIdx = 0;
    while (startIdx < clean.length - 30 && accMs < 10000) {
      accMs += clean[startIdx++];
    }
    clean = clean.slice(startIdx);
  }
  if (clean.length < 10) return null;
  const diffsSq = [];
  for (let i = 1; i < clean.length; i++) {
    const ratio = Math.abs(clean[i] - clean[i - 1]) / clean[i - 1];
    if (ratio <= 0.25) {
      const d = clean[i] - clean[i - 1];
      diffsSq.push(d * d);
    }
  }
  if (diffsSq.length < 5) return null;
  const meanSq = diffsSq.reduce((a, b) => a + b, 0) / diffsSq.length;
  const rmssd = Math.round(Math.sqrt(meanSq) * 10) / 10;
  const meanRr = clean.reduce((a, b) => a + b, 0) / clean.length;
  const hrRest = Math.round(60000 / meanRr);
  return { rmssd, score: rmssdToScore(rmssd), hrRest };
}

function upsertHrvLog(entry) {
  AppState.hrvLogs = AppState.hrvLogs.filter(h => h.date !== entry.date);
  AppState.hrvLogs.push(entry);
  AppState.hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
  saveState();
  renderAll();
}

function renderHrvHistoryTable(sortedAsc) {
  const tbody = document.getElementById('hrv-history-tbody');
  const mobList = document.getElementById('hrv-history-mobile');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (mobList) mobList.innerHTML = '';
  const paused = !!AppState.profile.hrvPaused;
  const colRmssd = document.getElementById('hrv-col-rmssd');
  if (colRmssd) colRmssd.classList.toggle('hidden', paused);

  const sourceList = sortedAsc;

  const desc = [...filterByPeriod(sourceList, AppState.hrvPeriod)].reverse();
  const moreWrap = document.getElementById('hrv-more-wrap');
  const moreBtn = document.getElementById('btn-hrv-more');
  if (desc.length === 0) {
    if (moreWrap) moreWrap.classList.add('hidden');
    const emptyMsg = paused ? 'Замеров утреннего ЧСС за выбранный период нет' : 'Замеров HRV за выбранный период нет';
    tbody.innerHTML = `<tr><td colspan="${paused ? 3 : 4}" class="py-4 text-center text-slate-400">${emptyMsg}</td></tr>`;
    if (mobList) mobList.innerHTML = `<div class="py-4 px-3 text-center text-xs text-slate-400">${emptyMsg}</div>`;
    return;
  }
  const visible = desc.slice(0, AppState.hrvVisibleLimit);
  const rem = desc.length - visible.length;
  if (moreWrap && moreBtn) {
    moreWrap.classList.toggle('hidden', rem <= 0);
    const stepHrv = parseInt(AppState.hrvPeriod, 10) || 14;
    moreBtn.textContent = `Показать дальше (+${Math.min(stepHrv, rem)} · осталось ${rem})`;
  }
  for (const h of visible) {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">${h.date}</td>
      ${paused ? '' : `<td class="py-2 px-3 font-bold ${h.rmssd !== null && h.rmssd !== undefined ? 'text-indigo-700' : 'text-slate-400'} whitespace-nowrap">${h.rmssd !== null && h.rmssd !== undefined ? `${h.rmssd} мс` : '—'}</td>`}
      <td class="py-2 px-3 ${paused ? 'font-bold text-sky-700' : 'text-slate-700'}">${h.hrRest ? `${h.hrRest} уд/м` : '—'}</td>
      <td class="py-2 px-3 text-right whitespace-nowrap">
        <button type="button" data-edit-hrv-date="${h.date}" class="text-slate-700 hover:text-emerald-700 hover:underline font-medium mr-2">Изменить</button>
        <button type="button" data-del-hrv-date="${h.date}" class="text-rose-600 hover:underline font-medium">Удалить</button>
      </td>
    `;
    tbody.appendChild(tr);

    if (mobList) {
      const card = document.createElement('div');
      card.className = 'p-3 space-y-1.5 text-xs';
      card.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-slate-800">${h.date}</span>
          <div class="flex items-center gap-2.5 shrink-0">
            <button type="button" data-edit-hrv-date="${h.date}" class="text-slate-700 hover:text-emerald-700 font-medium">Изменить</button>
            <button type="button" data-del-hrv-date="${h.date}" class="text-rose-600 font-medium">Удалить</button>
          </div>
        </div>
        <div class="flex items-center gap-4 text-xs">
          ${paused ? '' : `<span><span class="text-slate-400">HRV:</span> <span class="font-bold ${h.rmssd !== null && h.rmssd !== undefined ? 'text-indigo-700' : 'text-slate-400'}">${h.rmssd !== null && h.rmssd !== undefined ? `${h.rmssd} мс` : '—'}</span></span>`}
          <span><span class="text-slate-400">Утр. ЧСС:</span> <span class="font-semibold ${paused ? 'text-sky-700' : 'text-slate-700'}">${h.hrRest ? `${h.hrRest} уд/м` : '—'}</span></span>
        </div>
      `;
      mobList.appendChild(card);
    }
  }
  const hrvScope = mobList ? [tbody, mobList] : [tbody];
  hrvScope.forEach(root => root.querySelectorAll('[data-edit-hrv-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dt = btn.getAttribute('data-edit-hrv-date');
      const item = AppState.hrvLogs.find(x => x.date === dt);
      document.getElementById('h-date').value = dt;
      document.getElementById('h-rmssd-wrap').classList.toggle('hidden', !!AppState.profile.hrvPaused);
      document.getElementById('hrv-ble-bar')?.classList.toggle('hidden', !!AppState.profile.hrvPaused);
      document.getElementById('hrv-no-hrv-hint').classList.toggle('hidden', !AppState.profile.hrvPaused);
      document.getElementById('hrv-modal-title').textContent = AppState.profile.hrvPaused ? 'Утренний пульс покоя (RHR)' : 'Утренний замер HRV и ЧСС';
      document.getElementById('h-rmssd').value = item ? item.rmssd : '';
      document.getElementById('h-hr').value = AppState.morningRhrMap[dt] || (item && item.hrRest) || '';
      const delHrvBtn = document.getElementById('btn-delete-hrv');
      if (delHrvBtn) delHrvBtn.classList.remove('hidden');
      document.getElementById('modal-hrv').classList.remove('hidden');
    });
  }));
  hrvScope.forEach(root => root.querySelectorAll('[data-del-hrv-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dt = btn.getAttribute('data-del-hrv-date');
      openConfirmModal(
        'Удалить утренний замер?',
        `Вы действительно хотите удалить замер за ${dt}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          delete AppState.morningRhrMap[dt];
          AppState.hrvLogs = AppState.hrvLogs.filter(x => x.date !== dt);
          if (typeof recordDeletedIcuHrvDate === 'function') recordDeletedIcuHrvDate(dt);
          saveState();
          renderAll();
          showToast('Утренний замер удалён');
        }
      );
    });
  }));
}

function renderHrvPanel(precomputedMetrics) {
  const allSorted = [...AppState.hrvLogs].sort((a, b) => a.date.localeCompare(b.date));
  const sorted = allSorted.filter(h => h.rmssd !== null && h.rmssd !== undefined);
  const latest = sorted[sorted.length - 1];
  const latestEl = document.getElementById('hrv-latest-rmssd');
  const scoreEl = document.getElementById('hrv-latest-score');
  const baseEl = document.getElementById('hrv-baseline-rmssd');
  const deltaEl = document.getElementById('hrv-delta-text');

  renderHrvHistoryTable(allSorted);
  const rhrSeriesCheck = getCombinedRhrSeries();
  if ((!latest && !AppState.profile.hrvPaused) || (AppState.profile.hrvPaused && rhrSeriesCheck.length === 0)) {
    if (latestEl) latestEl.textContent = '—';
    if (scoreEl) scoreEl.textContent = 'Утр. ЧСС: —';
    if (baseEl) baseEl.textContent = '—';
    if (deltaEl) deltaEl.textContent = 'Нет замеров';
    if (AppState.chartHrv) { AppState.chartHrv.destroy(); AppState.chartHrv = null; }
    return;
  }

  const todayRef = isoDaysAgo(0);
  const rhrSeries = getCombinedRhrSeries();
  const latestRhr = rhrSeries.length ? rhrSeries[rhrSeries.length - 1] : null;
  const recentRhrPool = rhrSeries.filter(x => x.date !== todayRef && daysBetweenDates(x.date, todayRef) <= 21).slice(-7);
  const isRhrCalibrating = recentRhrPool.length < 2;
  const rhrBaseline = !isRhrCalibrating
    ? (recentRhrPool.reduce((a, b) => a + b.hrRest, 0) / recentRhrPool.length)
    : (latestRhr ? latestRhr.hrRest : (AppState.profile.hrRest || 58));

  // 21-day recency window for HRV baseline (handles 1-month gap & re-calibration cleanly)
  const recentHrvPrev = latest ? sorted.filter(h => h.date !== latest.date && daysBetweenDates(h.date, latest.date) <= 21).slice(-7) : [];
  const isHrvCalibrating = !AppState.profile.hrvPaused && latest && recentHrvPrev.length < 2;
  const baseline = recentHrvPrev.length >= 2
    ? (recentHrvPrev.reduce((a, b) => a + b.rmssd, 0) / recentHrvPrev.length)
    : (latest ? latest.rmssd : 0);
  const deltaPct = (!isHrvCalibrating && baseline > 0) ? ((latest.rmssd - baseline) / baseline) * 100 : 0;

  const c1Lbl = document.getElementById('hrv-card1-label');
  const c1Unit = document.getElementById('hrv-card1-unit');
  const c2Lbl = document.getElementById('hrv-card2-label');
  const c2Unit = document.getElementById('hrv-card2-unit');

  const c1Tip = document.getElementById('hrv-card1-tip');
  if (AppState.profile.hrvPaused) {
    if (c1Lbl) c1Lbl.textContent = 'Последний утр. ЧСС';
    if (c1Tip) c1Tip.setAttribute('data-tip', 'Утренний пульс покоя сразу после пробуждения. Рост относительно вашей 7-дневной базы может быть связан с нагрузкой, недосыпом, стрессом или недомоганием. Оценивайте его вместе с самочувствием.');
    if (c1Unit) c1Unit.textContent = 'уд/м';
    if (c2Lbl) c2Lbl.textContent = 'База ЧСС (7 дн.)';
    if (c2Unit) c2Unit.textContent = 'уд/м';
    latestEl.textContent = latestRhr ? latestRhr.hrRest : '—';
    scoreEl.textContent = latestRhr ? `Замер от ${latestRhr.date}` : 'Нет замеров ЧСС';
    baseEl.textContent = isRhrCalibrating ? 'Калибр.' : rhrBaseline.toFixed(1);
    const rDiff = (!isRhrCalibrating && latestRhr) ? (latestRhr.hrRest - rhrBaseline) : 0;
    deltaEl.textContent = !latestRhr
      ? '—'
      : (isRhrCalibrating
        ? `Калибровка базы ЧСС (${recentRhrPool.length + 1}/3 замеров)`
        : 'Отклонение от 7-дневной базы');
    const dPill = document.getElementById('hrv-delta-pill');
    if (dPill) {
      if (latestRhr && isRhrCalibrating) {
        dPill.textContent = `${recentRhrPool.length + 1}/3`;
        dPill.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800';
      } else if (latestRhr) {
        dPill.textContent = `${rDiff >= 0 ? '+' : ''}${rDiff.toFixed(1)} уд/м`;
        dPill.className = `text-[11px] font-semibold px-2 py-0.5 rounded-full ${rDiff >= 6.5 ? 'bg-rose-100 text-rose-800' : rDiff >= 3.5 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`;
      } else {
        dPill.classList.add('hidden');
      }
    }
  } else {
    if (c1Lbl) c1Lbl.textContent = 'Последний HRV';
    if (c1Tip) c1Tip.setAttribute('data-tip', 'Вариабельность сердечного ритма (RMSSD, мс). Сравнивайте показатель с вашей 7-дневной базой: отдельное повышение или снижение само по себе не определяет готовность. Учитывайте также сон, самочувствие и пульс покоя.');
    if (c1Unit) c1Unit.textContent = 'мс';
    if (c2Lbl) c2Lbl.textContent = 'База (7 дн. ср.)';
    if (c2Unit) c2Unit.textContent = 'мс';
    latestEl.textContent = latest.rmssd.toFixed(1);
    const ageRef = getAgeRmssdRef(getProfileAge(AppState.profile));
    scoreEl.textContent = `${latest.hrRest ? `Утр. ЧСС: ${latest.hrRest} уд/м` : 'Утр. ЧСС: —'}${ageRef ? ` · Норма: ${ageRef}` : ''}`;
    baseEl.textContent = isHrvCalibrating ? 'Калибр.' : baseline.toFixed(1);
    deltaEl.textContent = isHrvCalibrating
      ? `Калибровка базы после паузы (${recentHrvPrev.length + 1}/3 замеров)`
      : 'Отклонение от 7-дневной нормы';
    const dPill = document.getElementById('hrv-delta-pill');
    if (dPill) {
      if (isHrvCalibrating) {
        dPill.textContent = `${recentHrvPrev.length + 1}/3`;
        dPill.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800';
      } else {
        dPill.textContent = `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%`;
        dPill.className = `text-[11px] font-semibold px-2 py-0.5 rounded-full ${deltaPct <= -12 ? 'bg-rose-100 text-rose-800' : deltaPct < -5 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`;
      }
    }
  }

  const { tsb } = precomputedMetrics || computeMetrics();
  const hpSorted = [...AppState.hooperLogs].sort((a, b) => a.date.localeCompare(b.date));
  const latestHooper = hpSorted.length ? hpSorted[hpSorted.length - 1] : null;
  const hpPrev7 = hpSorted.slice(-8, -1);
  const hpBasePool = hpPrev7.length >= 2 ? hpPrev7 : hpSorted;
  const hpBase = hpBasePool.length ? hpBasePool.reduce((a, b) => a + b.total, 0) / hpBasePool.length : null;
  const hpDelta = (latestHooper && hpBase !== null) ? (latestHooper.total - hpBase) : 0;
  const hpPeak = latestHooper ? Math.max(latestHooper.sleep, latestHooper.fatigue, latestHooper.stress, latestHooper.soreness) : 0;

  const isHighHooper = latestHooper && (latestHooper.total >= 18 || hpDelta >= 5);
  const isModHooper = latestHooper && (latestHooper.total >= 13 || hpDelta >= 3 || hpPeak >= 5);


  // Autonomic Nervous System (Sympathetic vs Parasympathetic) status badge inline right after '?'
  const ansBadge = document.getElementById('hrv-ans-badge');
  if (ansBadge) {
    const ansBaseCls = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight';
    if (AppState.profile.hrvPaused) {
      ansBadge.classList.add('hidden');
    } else if (!latest || !baseline) {
      ansBadge.textContent = 'Нет данных';
      ansBadge.setAttribute('data-tip', 'Внесите утренний замер HRV, чтобы отслеживать восстановление и вегетативный баланс.');
      ansBadge.className = `${ansBaseCls} bg-slate-100 text-slate-600`;
    } else if (isHrvCalibrating) {
      ansBadge.textContent = 'Калибровка';
      ansBadge.setAttribute('data-tip', 'Для первичной калибровки нужно минимум 3 утренних замера HRV за 21 день. База помогает сравнивать ваши значения между собой, но не определяет готовность сама по себе.');
      ansBadge.className = `${ansBaseCls} bg-sky-100 text-sky-800`;
    } else {
      const rhrSeriesAns = getCombinedRhrSeries();
      const lastRhrObj = rhrSeriesAns.length ? rhrSeriesAns[rhrSeriesAns.length - 1] : null;
      const prevRhrPool = rhrSeriesAns.slice(-8, -1);
      const rhrBaseAns = prevRhrPool.length >= 2 ? (prevRhrPool.reduce((a, b) => a + b.hrRest, 0) / prevRhrPool.length) : null;
      const rhrDiffAns = (lastRhrObj && rhrBaseAns !== null) ? (lastRhrObj.hrRest - rhrBaseAns) : 0;

      if (deltaPct <= -10 || (deltaPct <= -5 && rhrDiffAns >= 4)) {
        ansBadge.textContent = 'Симпатика';
        ansBadge.setAttribute('data-tip', 'HRV ниже вашей 7-дневной базы. Такое отклонение иногда связывают с усилением симпатической активности, но HRV не измеряет её напрямую. На показатель также влияют нагрузка, сон и стресс; учитывайте самочувствие, пульс покоя и другие признаки восстановления.');
        ansBadge.className = `${ansBaseCls} ${deltaPct <= -12 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`;
      } else if (deltaPct >= 15 && (isHighHooper || isModHooper || (tsb !== null && tsb < -15))) {
        ansBadge.textContent = 'Парасимпатика';
        ansBadge.setAttribute('data-tip', 'HRV выше вашей базы, и одновременно есть признаки усталости. Иногда такую реакцию описывают как парасимпатический сдвиг, но по HRV нельзя установить причину или диагностировать перегрузку. Учитывайте сон, самочувствие, пульс покоя и динамику показателей.');
        ansBadge.className = `${ansBaseCls} bg-amber-100 text-amber-800`;
      } else if (deltaPct >= 7) {
        ansBadge.textContent = 'Парасимпатика';
        ansBadge.setAttribute('data-tip', 'HRV выше вашей базы. Это может быть индивидуальным колебанием или совпадать с восстановлением; иногда такой уровень связывают с парасимпатической активностью, но HRV не измеряет её напрямую и не подтверждает готовность к интенсивной работе. Учитывайте самочувствие и другие показатели.');
        ansBadge.className = `${ansBaseCls} bg-slate-100 text-slate-700`;
      } else {
        ansBadge.textContent = 'Норма';
        ansBadge.setAttribute('data-tip', 'По текущим порогам HRV не отмечено заметного отклонения от вашей 7-дневной базы — в приложении это обозначено как «Норма». Это не вывод о точном балансе симпатической и парасимпатической систем; учитывайте самочувствие, сон и пульс покоя.');
        ansBadge.className = `${ansBaseCls} bg-emerald-50 text-emerald-700 border border-emerald-200`;
      }
    }
  }


  // Render HRV Chart lazily only when Recovery tab is visible
  if (activeTab !== 'recovery') return;
  if (AppState.chartHrv) AppState.chartHrv.destroy();
  if (AppState.profile.hrvPaused) {
    const last14Rhr = rhrSeries.slice(-14);
    AppState.chartHrv = new Chart(document.getElementById('chart-hrv-trend'), {
      type: 'line',
      data: {
        labels: last14Rhr.map(x => `${x.date.slice(8)}.${x.date.slice(5, 7)}`),
        datasets: [
          { label: 'Утренний ЧСС покоя (уд/мин)', data: last14Rhr.map(x => x.hrRest), borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.12)', pointBackgroundColor: '#0284c7', pointBorderColor: '#0284c7', fill: true, tension: 0.3, pointRadius: 3.5, pointHoverRadius: 5.5 },
          { label: '7-дн. база ЧСС', data: last14Rhr.map(() => Math.round(rhrBaseline * 10) / 10), borderColor: '#94a3b8', backgroundColor: '#94a3b8', pointBackgroundColor: '#94a3b8', borderDash: [5, 5], pointRadius: 0, fill: false }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: buildSolidCircleLegend() }, scales: { y: { beginAtZero: false } } }
    });
  } else {
    const last14 = sorted.slice(-14);
    const hrvLabels = last14.map(h => h.date.slice(5));
    const hrvVals = last14.map(h => h.rmssd);
    const baseLineArr = last14.map(() => Math.round(baseline * 10) / 10);
    AppState.chartHrv = new Chart(document.getElementById('chart-hrv-trend'), {
      type: 'line',
      data: {
        labels: hrvLabels,
        datasets: [
          { label: 'HRV (мс)', data: hrvVals, borderColor: '#4f46e5', backgroundColor: 'rgba(79, 70, 229, 0.12)', pointBackgroundColor: '#4f46e5', pointBorderColor: '#4f46e5', fill: true, tension: 0.3, pointRadius: 3.5, pointHoverRadius: 5.5 },
          { label: '7-дн. база', data: baseLineArr, borderColor: '#94a3b8', backgroundColor: '#94a3b8', pointBackgroundColor: '#94a3b8', borderDash: [5, 5], pointRadius: 0, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: { y: { beginAtZero: false } }
      }
    });
  }
}

const BLE_STABILIZE_SEC = 15;
const BLE_MEASURE_SEC = 60;

function openBleModal() {
  const modal = document.getElementById('modal-ble-hrv');
  if (modal) {
    modal.classList.remove('hidden');
    updateBleTimerUI();
    refreshIcons();
  }
}

function closeBleModal() {
  const modal = document.getElementById('modal-ble-hrv');
  if (modal) modal.classList.add('hidden');
}

function stopBleSession() {
  if (AppState.bleTimerInterval) {
    clearInterval(AppState.bleTimerInterval);
    AppState.bleTimerInterval = null;
  }
  AppState.blePhase = 'idle';
  if (AppState.bleDevice && AppState.bleDevice.gatt && AppState.bleDevice.gatt.connected) {
    try { AppState.bleDevice.gatt.disconnect(); } catch (e) {}
  }
  closeBleModal();
}

function finishAndSaveBleReading() {
  const res = computeRmssdFromRr(AppState.bleRrBuffer, false);
  if (!res) {
    showToast('Нужно минимум 10 чистых R-R интервалов (дождитесь фазы замера)', 'error');
    return;
  }
  upsertHrvLog({
    id: 'ble_' + Date.now(),
    date: isoDaysAgo(0),
    rmssd: res.rmssd,
    hrRest: res.hrRest,
    source: 'Датчик ЧСС BLE (60с)'
  });
  stopBleSession();
  showToast(`Замер с датчика ЧСС сохранён: HRV ${res.rmssd} мс`, 'success');
}

function updateBleTimerUI() {
  const badge = document.getElementById('ble-phase-badge');
  const status = document.getElementById('ble-status-text');
  const bar = document.getElementById('ble-progress-bar');
  if (!badge || !status || !bar) return;
  const hrStr = AppState.bleLastHr ? `ЧСС ${AppState.bleLastHr} уд/мин · ` : '';
  if (AppState.blePhase === 'stabilize') {
    badge.textContent = `Стабилизация · ${AppState.bleSecondsLeft}с`;
    badge.className = 'inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold mr-1.5';
    status.textContent = `${hrStr}успокойте дыхание, сидите спокойно…`;
    bar.style.width = `${Math.round(((BLE_STABILIZE_SEC - AppState.bleSecondsLeft) / BLE_STABILIZE_SEC) * 100)}%`;
    bar.className = 'h-full bg-amber-500 transition-all duration-300';
  } else if (AppState.blePhase === 'measure') {
    badge.textContent = `Замер HRV · ${AppState.bleSecondsLeft}с`;
    badge.className = 'inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold mr-1.5';
    status.textContent = `${hrStr}собрано ${AppState.bleRrBuffer.length} R-R интервалов`;
    bar.style.width = `${Math.round(((BLE_MEASURE_SEC - AppState.bleSecondsLeft) / BLE_MEASURE_SEC) * 100)}%`;
    bar.className = 'h-full bg-emerald-600 transition-all duration-300';
  }
}

async function connectHrSensorBle() {
  if (!navigator.bluetooth) {
    showToast('Web Bluetooth не поддерживается этим браузером. Используйте ручной ввод.', 'error');
    return;
  }
  try {
    stopBleSession();
    AppState.bleRrBuffer = [];
    AppState.bleLastHr = null;
    AppState.bleDevice = await navigator.bluetooth.requestDevice({
      filters: [{ services: ['heart_rate'] }]
    });
    AppState.bleDevice.addEventListener('gattserverdisconnected', () => {
      if (AppState.bleTimerInterval) { clearInterval(AppState.bleTimerInterval); AppState.bleTimerInterval = null; }
      AppState.blePhase = 'idle';
      closeBleModal();
      showToast('Датчик ЧСС отключён', 'info');
    });
    const server = await AppState.bleDevice.gatt.connect();
    const service = await server.getPrimaryService('heart_rate');
    const char = await service.getCharacteristic('heart_rate_measurement');
    // Start 15s stabilization -> 60s measurement countdown
    AppState.blePhase = 'stabilize';
    AppState.bleSecondsLeft = BLE_STABILIZE_SEC;
    openBleModal();
    AppState.bleTimerInterval = setInterval(() => {
      AppState.bleSecondsLeft--;
      if (AppState.blePhase === 'stabilize' && AppState.bleSecondsLeft <= 0) {
        AppState.blePhase = 'measure';
        AppState.bleRrBuffer = [];
        AppState.bleSecondsLeft = BLE_MEASURE_SEC;
        showToast('Стабилизация завершена — начался 60-секундный замер HRV', 'info');
      } else if (AppState.blePhase === 'measure' && AppState.bleSecondsLeft <= 0) {
        clearInterval(AppState.bleTimerInterval);
        AppState.bleTimerInterval = null;
        finishAndSaveBleReading();
        return;
      }
      updateBleTimerUI();
    }, 1000);

    await char.startNotifications();
    char.addEventListener('characteristicvaluechanged', (ev) => {
      const dv = ev.target.value;
      const flags = dv.getUint8(0);
      const hr16 = (flags & 0x01) !== 0;
      let offset = hr16 ? 3 : 2;
      AppState.bleLastHr = hr16 ? dv.getUint16(1, true) : dv.getUint8(1);
      if ((flags & 0x08) !== 0) offset += 2;
      if (AppState.blePhase === 'measure' && (flags & 0x10) !== 0) {
        while (offset + 1 < dv.byteLength) {
          const rrRaw = dv.getUint16(offset, true);
          if (rrRaw > 0) {
            const rrMs = Math.round((rrRaw / 1024) * 1000);
            if (rrMs >= 300 && rrMs <= 2000) AppState.bleRrBuffer.push(rrMs);
          }
          offset += 2;
        }
      }
      updateBleTimerUI();
    });
  } catch (err) {
    stopBleSession();
    showToast('Подключение датчика ЧСС отменено или недоступно', 'error');
  }
}
