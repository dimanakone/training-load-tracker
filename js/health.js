// === health.js: Метрики формы (computeMetrics), HRV, Индекс Хупера, Вес, Web Bluetooth (ЧСС и весы) ===

function computeMetrics() {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  const getDailyLoadMap = (daysWindow) => {
    const map = {};
    for (let i = 0; i < daysWindow; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      map[toLocalDateStr(d)] = 0;
    }
    const loadWorkouts = getFilteredLoadWorkouts();
    for (const w of loadWorkouts) {
      const srpe = calcSessionRpe(w);
      if (srpe !== null && Object.prototype.hasOwnProperty.call(map, w.date)) {
        map[w.date] += srpe;
      }
    }
    return map;
  };

  const map7 = getDailyLoadMap(7);
  const map28 = getDailyLoadMap(28);
  const daily7 = Object.values(map7);
  const daily28 = Object.values(map28);

  const weeklyLoad = daily7.reduce((a, b) => a + b, 0);
  const chronicWeeklyAvg = daily28.reduce((a, b) => a + b, 0) / 4;
  const acwr = chronicWeeklyAvg > 0 ? weeklyLoad / chronicWeeklyAvg : null;

  const mean7 = weeklyLoad / 7;
  const variance7 = daily7.reduce((acc, v) => acc + Math.pow(v - mean7, 2), 0) / 7;
  const sd7 = Math.sqrt(variance7);
  const monotony = sd7 > 0 ? mean7 / sd7 : null;
  const strain = monotony !== null ? Math.round(weeklyLoad * monotony) : 0;

  const cutoff7 = isoDaysAgo(6);
  const sessions7 = getFilteredLoadWorkouts().filter(w => w.date >= cutoff7 && calcSessionRpe(w) !== null).length;

  // EWMA CTL (42d) and ATL (7d) over last 60 days using daily sRPE
  const dailyMap60 = {};
  const dates60 = [];
  for (let i = 59; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const ds = toLocalDateStr(d);
    dates60.push(ds);
    dailyMap60[ds] = 0;
  }
  for (const w of getFilteredLoadWorkouts()) {
    const srpe = calcSessionRpe(w);
    if (srpe !== null && Object.prototype.hasOwnProperty.call(dailyMap60, w.date)) {
      dailyMap60[w.date] += srpe;
    }
  }
  const alphaCtl = 2 / (42 + 1);
  const alphaAtl = 2 / (7 + 1);
  let ctl = 0;
  let atl = 0;
  for (const ds of dates60) {
    const load = dailyMap60[ds];
    ctl = load * alphaCtl + ctl * (1 - alphaCtl);
    atl = load * alphaAtl + atl * (1 - alphaAtl);
  }
  const tsb = Math.round(ctl - atl);

  // sRPE / HR TRIMP ratio (latest vs 14-day average)
  const paired = [...getFilteredLoadWorkouts()]
    .filter(w => {
      const sVal = calcSessionRpe(w);
      const hVal = calcBanisterTrimp(w);
      return sVal !== null && hVal !== null && hVal > 0;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  let effortRatio = null;
  let effortBase = null;
  if (paired.length > 0) {
    const lastW = paired[paired.length - 1];
    effortRatio = calcSessionRpe(lastW) / calcBanisterTrimp(lastW);
    const basePool = paired.slice(-8, -1);
    const pool = basePool.length >= 2 ? basePool : paired;
    effortBase = pool.reduce((acc, w) => acc + calcSessionRpe(w) / calcBanisterTrimp(w), 0) / pool.length;
  }

  const prev7Start = isoDaysAgo(13);
  const prev7End = isoDaysAgo(7);
  const fltW = getFilteredLoadWorkouts();
  const prevWeeklyLoad = fltW
    .filter(w => w.date >= prev7Start && w.date <= prev7End && calcSessionRpe(w) !== null)
    .reduce((acc, w) => acc + calcSessionRpe(w), 0);

  const curr7All = fltW.filter(w => w.date >= cutoff7);
  const prev7All = fltW.filter(w => w.date >= prev7Start && w.date <= prev7End);
  const weeklyTimeMin = curr7All.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0);
  const prevWeeklyTimeMin = prev7All.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0);
  const weeklyDistKm = Math.round(curr7All.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
  const prevWeeklyDistKm = Math.round(prev7All.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
  const totalSessions7 = curr7All.length;
  const distSessions7 = curr7All.filter(w => (Number(w.distanceKm) || 0) > 0).length;
  const weeklyTrimp = Math.round(curr7All.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
  const prevWeeklyTrimp = Math.round(prev7All.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
  const trimpSessions7 = curr7All.filter(w => calcBanisterTrimp(w) !== null).length;

  const dailySeries7 = [];
  const dailyMap7 = {};
  for (let i = 6; i >= 0; i--) {
    const dStr = isoDaysAgo(i);
    const row = { date: dStr, timeMin: 0, distKm: 0, srpe: 0, trimp: 0 };
    dailySeries7.push(row);
    dailyMap7[dStr] = row;
  }
  curr7All.forEach(w => {
    const row = dailyMap7[w.date];
    if (!row) return;
    row.timeMin += Number(w.durationMin) || 0;
    row.distKm += Number(w.distanceKm) || 0;
    row.srpe += calcSessionRpe(w) || 0;
    row.trimp += calcBanisterTrimp(w) || 0;
  });
  const activeDays7 = dailySeries7.filter(d => d.timeMin > 0).length;

  return { weeklyLoad, prevWeeklyLoad, weeklyTrimp, prevWeeklyTrimp, trimpSessions7, sessions7, totalSessions7, weeklyTimeMin, prevWeeklyTimeMin, weeklyDistKm, prevWeeklyDistKm, distSessions7, dailySeries7, activeDays7, acwr, monotony, strain, ctl: Math.round(ctl), atl: Math.round(atl), tsb, effortRatio, effortBase };
}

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
  hrvLogs = hrvLogs.filter(h => h.date !== entry.date);
  hrvLogs.push(entry);
  hrvLogs.sort((a, b) => a.date.localeCompare(b.date));
  saveState();
  renderAll();
}

function calcReadinessScore(hrvDeltaPct, acwr, hooperTotal, hooperDelta, tsb, isHigh, isMod, hrvMode = 'full', rhrDelta = null, opts = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const {
    ctl = null,
    daysSinceLastWorkout = null,
    hooperMode = undefined,
    noMorningData = false
  } = opts || {};

  const resolvedHrvMode = hrvMode === true ? 'full' : (hrvMode === false ? 'none' : (hrvMode || 'none'));
  const resolvedHooperMode = hooperMode !== undefined
    ? hooperMode
    : ((hooperTotal !== null && hooperTotal !== undefined) ? 'full' : 'none');

  const hpSub = (resolvedHooperMode !== 'none' && hooperTotal !== null && hooperTotal !== undefined)
    ? clamp(100 - (hooperTotal - 4) * 3.5 - Math.max(0, hooperDelta || 0) * 5, 15, 100)
    : null;

  let acwrSub = 85;
  if (acwr !== null && acwr !== undefined) {
    const lt = getLevelThresholds();
    if (acwr >= 0.8 && acwr <= lt.acwrOptMax) acwrSub = 95;
    else if (acwr > lt.acwrOptMax && acwr <= lt.acwrHigh) acwrSub = 65;
    else if (acwr > lt.acwrHigh) acwrSub = 35;
    else {
      // Tapering / supercompensation (1-7 days rest with solid chronic base CTL >= 25): do not penalize low ACWR
      const isTapering = (ctl !== null && ctl >= 25) && (
        (tsb !== null && tsb > 2) ||
        (daysSinceLastWorkout !== null && daysSinceLastWorkout >= 1 && daysSinceLastWorkout <= 7)
      );
      acwrSub = isTapering ? 92 : 70;
    }
  }

  // TSB > +25 indicates transition / loss of sharpness rather than higher peak
  const tsbSub = (tsb !== null && tsb !== undefined && tsb > 25)
    ? 80
    : clamp(80 + (tsb || 0), 30, 100);

  const isParasympatheticOverload = resolvedHrvMode !== 'none' && (hrvDeltaPct || 0) >= 15 && (
    (resolvedHooperMode !== 'none' && hooperTotal !== null && hooperTotal !== undefined && (hooperTotal >= 13 || (hooperDelta || 0) >= 3)) ||
    (tsb !== null && tsb !== undefined && tsb < -15)
  );
  const hrvSub = isParasympatheticOverload
    ? 65
    : clamp(85 + (hrvDeltaPct || 0) * 2.5, 20, 100);
  const rhrSub = rhrDelta !== null ? clamp(90 - Math.max(0, rhrDelta) * 6, 25, 100) : null;

  const wHrv = resolvedHrvMode === 'full' ? 0.40 : (resolvedHrvMode === 'recent' ? 0.20 : 0);
  const wHp = hpSub !== null ? (resolvedHooperMode === 'full' ? 0.30 : (resolvedHooperMode === 'recent' ? 0.15 : 0)) : 0;
  const wRhr = (rhrSub !== null && resolvedHrvMode !== 'full') ? (resolvedHrvMode === 'none' ? 0.20 : 0.15) : 0;
  const wAcwr = 0.20;
  const wTsb = 0.10;

  let weightedSum = acwrSub * wAcwr + tsbSub * wTsb;
  let totalWeight = wAcwr + wTsb;
  if (wHrv > 0) { weightedSum += hrvSub * wHrv; totalWeight += wHrv; }
  if (wHp > 0) { weightedSum += hpSub * wHp; totalWeight += wHp; }
  if (wRhr > 0) { weightedSum += rhrSub * wRhr; totalWeight += wRhr; }

  let score = Math.round(totalWeight > 0 ? (weightedSum / totalWeight) : 75);
  if (isHigh) score = Math.min(score, 54);
  else if (isMod || isParasympatheticOverload) score = Math.min(score, 69);

  // Without fresh morning confirmation (HRV/RHR/Hooper <= 2d) or after >=8d pause / TSB > +25, cap below Peak (85%)
  const isPauseReturn = (daysSinceLastWorkout !== null && daysSinceLastWorkout >= 8) || (tsb !== null && tsb > 25);
  if (noMorningData || isPauseReturn) score = Math.min(score, 84);

  return clamp(score, 10, 100);
}

function renderHrvHistoryTable(sortedAsc) {
  const tbody = document.getElementById('hrv-history-tbody');
  const mobList = document.getElementById('hrv-history-mobile');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (mobList) mobList.innerHTML = '';
  const paused = !!profile.hrvPaused;
  const colRmssd = document.getElementById('hrv-col-rmssd');
  if (colRmssd) colRmssd.classList.toggle('hidden', paused);

  const sourceList = sortedAsc;

  const desc = [...filterByPeriod(sourceList, hrvPeriod)].reverse();
  const moreWrap = document.getElementById('hrv-more-wrap');
  const moreBtn = document.getElementById('btn-hrv-more');
  if (desc.length === 0) {
    if (moreWrap) moreWrap.classList.add('hidden');
    const emptyMsg = paused ? 'Замеров утреннего ЧСС за выбранный период нет' : 'Замеров HRV за выбранный период нет';
    tbody.innerHTML = `<tr><td colspan="${paused ? 3 : 4}" class="py-4 text-center text-slate-400">${emptyMsg}</td></tr>`;
    if (mobList) mobList.innerHTML = `<div class="py-4 px-3 text-center text-xs text-slate-400">${emptyMsg}</div>`;
    return;
  }
  const visible = desc.slice(0, hrvVisibleLimit);
  const rem = desc.length - visible.length;
  if (moreWrap && moreBtn) {
    moreWrap.classList.toggle('hidden', rem <= 0);
    const stepHrv = parseInt(hrvPeriod, 10) || 14;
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
      const item = hrvLogs.find(x => x.date === dt);
      document.getElementById('h-date').value = dt;
      document.getElementById('h-rmssd-wrap').classList.toggle('hidden', !!profile.hrvPaused);
    document.getElementById('hrv-ble-bar')?.classList.toggle('hidden', !!profile.hrvPaused);
    document.getElementById('hrv-no-hrv-hint').classList.toggle('hidden', !profile.hrvPaused);
      document.getElementById('hrv-modal-title').textContent = profile.hrvPaused ? 'Утренний пульс покоя (RHR)' : 'Утренний замер HRV и ЧСС';
      document.getElementById('h-rmssd').value = item ? item.rmssd : '';
      document.getElementById('h-hr').value = morningRhrMap[dt] || (item && item.hrRest) || '';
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
          delete morningRhrMap[dt];
          hrvLogs = hrvLogs.filter(x => x.date !== dt);
          saveState();
          renderAll();
          showToast('Утренний замер удалён');
        }
      );
    });
  }));
}

function renderHooperHistoryTable(sortedAsc) {
  const tbody = document.getElementById('hooper-history-tbody');
  const mobList = document.getElementById('hooper-history-mobile');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (mobList) mobList.innerHTML = '';
  const desc = [...filterByPeriod(sortedAsc, hooperPeriod)].reverse();
  const moreWrap = document.getElementById('hooper-more-wrap');
  const moreBtn = document.getElementById('btn-hooper-more');
  if (desc.length === 0) {
    if (moreWrap) moreWrap.classList.add('hidden');
    tbody.innerHTML = '<tr><td colspan="7" class="py-4 text-center text-slate-400">Оценок Индекса Хупера за выбранный период нет</td></tr>';
    if (mobList) mobList.innerHTML = '<div class="py-4 px-3 text-center text-xs text-slate-400">Оценок Индекса Хупера за выбранный период нет</div>';
    return;
  }
  const visible = desc.slice(0, hooperVisibleLimit);
  const rem = desc.length - visible.length;
  if (moreWrap && moreBtn) {
    moreWrap.classList.toggle('hidden', rem <= 0);
    const stepHp = parseInt(hooperPeriod, 10) || 14;
    moreBtn.textContent = `Показать дальше (+${Math.min(stepHp, rem)} · осталось ${rem})`;
  }
  for (const hp of visible) {
    const tagsHtml = (dayTagsMap[hp.date] && dayTagsMap[hp.date].length)
      ? `<div class="flex flex-wrap gap-1 mt-0.5">${dayTagsMap[hp.date].map(t => `<span class="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px]">${escapeHtml(t)}</span>`).join('')}</div>`
      : '';
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">${hp.date}${tagsHtml}</td>
      <td class="py-2 px-3 text-slate-700">${hp.sleep}</td>
      <td class="py-2 px-3 text-slate-700">${hp.fatigue}</td>
      <td class="py-2 px-3 text-slate-700">${hp.stress}</td>
      <td class="py-2 px-3 text-slate-700">${hp.soreness}</td>
      <td class="py-2 px-3 font-bold text-amber-700 whitespace-nowrap">${hp.total} / 28</td>
      <td class="py-2 px-3 text-right whitespace-nowrap">
        <button type="button" data-edit-hp="${hp.id}" class="text-slate-700 hover:text-emerald-700 hover:underline font-medium mr-2">Изменить</button>
        <button type="button" data-del-hp="${hp.id}" class="text-rose-600 hover:underline font-medium">Удалить</button>
      </td>
    `;
    tbody.appendChild(tr);

    if (mobList) {
      const card = document.createElement('div');
      card.className = 'p-3 space-y-2 text-xs';
      card.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="font-medium text-slate-800">${hp.date}</span>
            ${tagsHtml}
          </div>
          <span class="font-bold text-amber-700 whitespace-nowrap">${hp.total} / 28</span>
        </div>
        <div class="grid grid-cols-4 gap-1.5 text-[11px]">
          <div><span class="text-slate-400">Сон:</span> <span class="font-semibold text-slate-700">${hp.sleep}</span></div>
          <div><span class="text-slate-400">Устал.:</span> <span class="font-semibold text-slate-700">${hp.fatigue}</span></div>
          <div><span class="text-slate-400">Стресс:</span> <span class="font-semibold text-slate-700">${hp.stress}</span></div>
          <div><span class="text-slate-400">Мышцы:</span> <span class="font-semibold text-slate-700">${hp.soreness}</span></div>
        </div>
        <div class="flex items-center justify-end gap-3 pt-0.5">
          <button type="button" data-edit-hp="${hp.id}" class="text-slate-700 hover:text-emerald-700 font-medium">Изменить</button>
          <button type="button" data-del-hp="${hp.id}" class="text-rose-600 font-medium">Удалить</button>
        </div>
      `;
      mobList.appendChild(card);
    }
  }
  const hpScope = mobList ? [tbody, mobList] : [tbody];
  hpScope.forEach(root => root.querySelectorAll('[data-edit-hp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = hooperLogs.find(x => x.id === btn.getAttribute('data-edit-hp'));
      if (!item) return;
      document.getElementById('hp-date').value = item.date;
      document.getElementById('hp-sleep').value = item.sleep;
      document.getElementById('hp-fatigue').value = item.fatigue;
      document.getElementById('hp-stress').value = item.stress;
      document.getElementById('hp-soreness').value = item.soreness;
      document.getElementById('hp-sleep').dispatchEvent(new Event('input'));
      selectedHooperTags = [...(dayTagsMap[item.date] || [])];
      renderHooperTagsGrid();
      const delHpBtn = document.getElementById('btn-delete-hooper');
      if (delHpBtn) delHpBtn.classList.remove('hidden');
      document.getElementById('modal-hooper').classList.remove('hidden');
    });
  }));
  hpScope.forEach(root => root.querySelectorAll('[data-del-hp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-hp');
      const item = hooperLogs.find(x => x.id === id);
      const dtLabel = item ? item.date : '';
      openConfirmModal(
        'Удалить оценку Индекса Хупера?',
        `Вы действительно хотите удалить оценку Индекса Хупера${dtLabel ? ` за ${dtLabel}` : ''}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          hooperLogs = hooperLogs.filter(x => x.id !== id);
          saveState();
          renderAll();
          showToast('Оценка Индекса Хупера удалена');
        }
      );
    });
  }));
}

function daysBetweenDates(dateStrA, dateStrB) {
  const a = new Date(dateStrA + 'T00:00:00');
  const b = new Date(dateStrB + 'T00:00:00');
  return Math.round(Math.abs(b - a) / 86400000);
}

function getCombinedRhrSeries() {
  return hrvLogs
    .filter(h => h.hrRest && h.hrRest > 0)
    .map(h => ({ date: h.date, hrRest: h.hrRest }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function computeReadinessState(precomputedMetrics) {
  const allSorted = [...hrvLogs].sort((a, b) => a.date.localeCompare(b.date));
  const sorted = allSorted.filter(h => h.rmssd !== null && h.rmssd !== undefined);
  const latest = sorted[sorted.length - 1];
  const rhrSeries = getCombinedRhrSeries();
  const hpSorted = [...hooperLogs].sort((a, b) => a.date.localeCompare(b.date));
  const latestHooper = hpSorted.length ? hpSorted[hpSorted.length - 1] : null;
  const todayStr = isoDaysAgo(0);
  const pastWorkouts = workouts.filter(w => w.date && w.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));

  if (pastWorkouts.length === 0 && !latest && rhrSeries.length === 0 && !latestHooper) {
    return {
      scoreText: '—%',
      badgeText: 'Нет данных',
      badgeClass: 'px-2 py-0.5 text-xs font-bold rounded-full bg-slate-200 text-slate-800',
      bannerClass: 'p-4 sm:p-5 rounded-2xl border bg-slate-50 border-slate-200 shadow-sm',
      adviceText: 'Добавьте утренний замер с датчика ЧСС (BLE), пройдите чек-ин или внесите тренировку.',
      noMorningData: false
    };
  }

  const lastWorkoutDate = pastWorkouts.length ? pastWorkouts[pastWorkouts.length - 1].date : null;
  const daysSinceLastWorkout = lastWorkoutDate ? daysBetweenDates(lastWorkoutDate, todayStr) : null;
  const hadExtremeWorkoutSince = (logDate) => pastWorkouts.some(
    w => w.date >= logDate && w.date <= todayStr && (calcSessionRpe(w) || 0) > 600
  );

  const latestRhr = rhrSeries.length ? rhrSeries[rhrSeries.length - 1] : null;
  const recentRhrPool = rhrSeries.filter(x => x.date !== todayStr && daysBetweenDates(x.date, todayStr) <= 21).slice(-7);
  const isRhrCalibrating = recentRhrPool.length < 2;
  const rhrBaseline = !isRhrCalibrating
    ? (recentRhrPool.reduce((a, b) => a + b.hrRest, 0) / recentRhrPool.length)
    : (latestRhr ? latestRhr.hrRest : (profile.hrRest || 58));

  const recentHrvPrev = latest ? sorted.filter(h => h.date !== latest.date && daysBetweenDates(h.date, latest.date) <= 21).slice(-7) : [];
  const isHrvCalibrating = !profile.hrvPaused && latest && recentHrvPrev.length < 2;
  const baseline = recentHrvPrev.length >= 2
    ? (recentHrvPrev.reduce((a, b) => a + b.rmssd, 0) / recentHrvPrev.length)
    : (latest ? latest.rmssd : 0);
  const deltaPct = (!isHrvCalibrating && baseline > 0) ? ((latest.rmssd - baseline) / baseline) * 100 : 0;

  const { acwr, tsb, ctl } = precomputedMetrics || computeMetrics();

  // Unified freshness window for Hooper (0d = full, 1-2d without extreme workout = recent, 3+d = stale/ignored)
  const hpAgeDays = latestHooper ? daysBetweenDates(latestHooper.date, todayStr) : 999;
  const hooperMode = !latestHooper
    ? 'none'
    : (hpAgeDays === 0 ? 'full' : (hpAgeDays <= 2 && !hadExtremeWorkoutSince(latestHooper.date) ? 'recent' : 'none'));
  const activeHooper = hooperMode !== 'none' ? latestHooper : null;
  const hpPrev7 = hpSorted.slice(-8, -1);
  const hpBasePool = hpPrev7.length >= 2 ? hpPrev7 : hpSorted;
  const hpBase = hpBasePool.length ? hpBasePool.reduce((a, b) => a + b.total, 0) / hpBasePool.length : null;
  const hpDelta = (activeHooper && hpBase !== null) ? (activeHooper.total - hpBase) : 0;
  const hpPeak = activeHooper ? Math.max(activeHooper.sleep, activeHooper.fatigue, activeHooper.stress, activeHooper.soreness) : 0;

  const isHighHooper = Boolean(activeHooper && (activeHooper.total >= 18 || hpDelta >= 5));
  const isModHooper = Boolean(activeHooper && !isHighHooper && (activeHooper.total >= 13 || hpDelta >= 3 || hpPeak >= 5));

  // Unified freshness window for HRV
  const hasFreshHrv = !profile.hrvPaused && !isHrvCalibrating && !skippedHrvDates.includes(todayStr) && latest && latest.date === todayStr;
  const recentHrv = (!hasFreshHrv && !profile.hrvPaused && !isHrvCalibrating)
    ? sorted.filter(h => {
        const diff = daysBetweenDates(h.date, todayStr);
        return diff >= 1 && diff <= 2 && !hadExtremeWorkoutSince(h.date);
      })
    : [];
  const hasRecentHrv = recentHrv.length > 0 && baseline > 0;
  const recentAvg = hasRecentHrv ? (recentHrv.reduce((a, b) => a + b.rmssd, 0) / recentHrv.length) : 0;
  const recentDeltaPct = hasRecentHrv ? ((recentAvg - baseline) / baseline) * 100 : 0;
  const activeHrvDelta = hasFreshHrv ? deltaPct : (hasRecentHrv ? recentDeltaPct : 0);
  const hrvMode = hasFreshHrv ? 'full' : (hasRecentHrv ? 'recent' : 'none');

  // Unified freshness window for morning RHR
  const todayAllRow = allSorted.find(h => h.date === todayStr);
  const rhrTodayVal = morningRhrMap[todayStr] || (todayAllRow && todayAllRow.hrRest ? todayAllRow.hrRest : null);
  const hasFreshRhr = !isRhrCalibrating && rhrTodayVal !== null;
  const recentRhr12 = (!isRhrCalibrating && !hasFreshRhr && rhrSeries.length)
    ? rhrSeries.filter(x => {
        const diff = daysBetweenDates(x.date, todayStr);
        return diff >= 1 && diff <= 2 && !hadExtremeWorkoutSince(x.date);
      })
    : [];
  const rhrMode = hasFreshRhr ? 'full' : (recentRhr12.length ? 'recent' : 'none');
  const rhrEvalVal = hasFreshRhr ? rhrTodayVal : (recentRhr12.length ? (recentRhr12.reduce((a, b) => a + b.hrRest, 0) / recentRhr12.length) : null);
  const rhrDelta = (!isRhrCalibrating && !hasFreshHrv && rhrEvalVal && rhrBaseline) ? Math.round((rhrEvalVal - rhrBaseline) * 10) / 10 : null;
  const isHighRhr = hasFreshRhr && rhrDelta !== null && rhrDelta >= 6.5;
  const isModRhr = !isHighRhr && rhrDelta !== null && rhrDelta >= 3.5;

  const noMorningData = hrvMode === 'none' && rhrMode === 'none' && hooperMode === 'none';

  const lt = getLevelThresholds();
  const isHighHrv = hasFreshHrv && (activeHrvDelta <= lt.hrvHigh || (activeHrvDelta <= (lt.hrvMod - 2) && acwr !== null && acwr > lt.acwrOptMax));
  const isModHrv = (hasFreshHrv && !isHighHrv && activeHrvDelta < lt.hrvMod) || (hasRecentHrv && activeHrvDelta < lt.hrvMod);

  const isHighAll = isHighHrv || isHighHooper || isHighRhr;
  const isModAll = !isHighAll && (isModHrv || (acwr !== null && acwr > lt.acwrOptMax + 0.05) || isModHooper || isModRhr);
  const rScore = calcReadinessScore(
    activeHrvDelta,
    acwr,
    activeHooper ? activeHooper.total : null,
    hpDelta,
    tsb,
    isHighAll,
    isModAll,
    hrvMode,
    rhrDelta,
    { ctl, daysSinceLastWorkout, hooperMode, noMorningData }
  );

  // Pause / tapering classification based on days since last workout & TSB
  const isLongPause = daysSinceLastWorkout !== null && daysSinceLastWorkout >= 15;
  const isMedPause = !isLongPause && ((daysSinceLastWorkout !== null && daysSinceLastWorkout >= 8) || (tsb !== null && tsb > 25));
  const isShortRest = !isLongPause && !isMedPause && daysSinceLastWorkout !== null && daysSinceLastWorkout >= 5 && daysSinceLastWorkout <= 7;

  const calParts = [];
  if (isHrvCalibrating && !profile.hrvPaused) calParts.push('базы HRV');
  if (isRhrCalibrating && rhrTodayVal !== null) calParts.push('базы ЧСС покоя');
  let contextNote = '';
  if (noMorningData) {
    // Shown cleanly in the dedicated #home-readiness-pending-note banner without duplicating inside adviceText
    contextNote = '';
  } else if (calParts.length > 0) {
    contextNote = ` (идёт калибровка ${calParts.join(' и ')} — оценка по Хуперу и нагрузке)`;
  } else if (hasRecentHrv) {
    contextNote = ' (сегодня без замера HRV: учтён недавний фон за 1–2 дн., Хупер и нагрузка)';
  } else if (!hasFreshHrv) {
    contextNote = ` (расчёт без HRV: по ${activeHooper ? 'Хуперу' : ''}${activeHooper && rhrDelta !== null ? ', ' : ''}${rhrDelta !== null ? 'ЧСС покоя' : ''}${(activeHooper || rhrDelta !== null) ? ' и ' : ''}нагрузке)`;
  }

  // Tier 1: High fatigue (< 55% or critical signal)
  if (isHighAll || rScore < 55) {
    const win21 = isoDaysAgo(20);
    const hp21 = hpSorted.filter(h => (h.date || '') >= win21);
    const hrv21 = sorted.filter(h => (h.date || '') >= win21);
    const rhr21 = rhrSeries.filter(x => (x.date || '') >= win21);
    const physCount = profile.hrvPaused ? rhr21.length : Math.max(hrv21.length, rhr21.length);
    const physLabel = profile.hrvPaused ? 'утреннего ЧСС' : (hrv21.length > 0 ? 'HRV' : 'утреннего ЧСС');
    const hpCount = hp21.length;
    let baselineNote = '';
    if (!noMorningData) {
      const nP = (profile.hrvPaused ? rhr21.length > 0 : (hrv21.length > 0 || rhr21.length > 0)) && physCount < 7;
      const nH = hpSorted.length > 0 && hpCount < 7;
      if (nP && nH) baselineNote = `Оценка актуальна по текущим данным; для более точной индивидуальной базы полезно набрать около 7 дней отметок ${physLabel} и Хупера.`;
      else if (nP) baselineNote = `Оценка актуальна по текущим данным; для более точной индивидуальной базы полезно набрать около 7 дней замеров ${physLabel}.`;
      else if (nH) baselineNote = `Оценка актуальна по текущим данным; для более точной индивидуальной базы полезно набрать около 7 дней отметок Хупера.`;
    }
    return {
      scoreText: `${rScore}%`,
      badgeText: 'Высокое утомление',
      noMorningData,
      baselineNote,
      badgeClass: 'px-2 py-0.5 text-xs font-bold rounded-full bg-rose-100 text-rose-800',
      bannerClass: 'p-4 sm:p-5 rounded-2xl border bg-rose-50/70 border-rose-200 shadow-sm',
      adviceText: isHighHooper
        ? `Рекомендация на сегодня: день отдыха или лёгкая прогулка 20–30 мин (RPE 2–3) — самочувствие по Хуперу (${activeHooper.total}/28) указывает на накопленную усталость${contextNote}.`
        : isHighRhr
          ? `Рекомендация на сегодня: отдых или спокойная восстановительная сессия в Z1 — утренний пульс покоя выше нормы на +${rhrDelta} уд/мин${contextNote}.`
          : `Рекомендация на сегодня: день отдыха или лёгкая восстановительная активность в Z1 (RPE 2–3) — выраженное утомление${contextNote}.`
    };
  }

  // Tier 2: Moderate fatigue (55–69% or moderate warning)
  if (isModAll || rScore < 70) {
    const win21_2 = isoDaysAgo(20);
    const hp21_2 = hpSorted.filter(h => (h.date || '') >= win21_2);
    const hrv21_2 = sorted.filter(h => (h.date || '') >= win21_2);
    const rhr21_2 = rhrSeries.filter(x => (x.date || '') >= win21_2);
    const physCount2 = profile.hrvPaused ? rhr21_2.length : Math.max(hrv21_2.length, rhr21_2.length);
    const physLabel2 = profile.hrvPaused ? 'утреннего ЧСС' : (hrv21_2.length > 0 ? 'HRV' : 'утреннего ЧСС');
    const hpCount2 = hp21_2.length;
    let baselineNote2 = '';
    if (!noMorningData) {
      const nP2 = (profile.hrvPaused ? rhr21_2.length > 0 : (hrv21_2.length > 0 || rhr21_2.length > 0)) && physCount2 < 7;
      const nH2 = hpSorted.length > 0 && hpCount2 < 7;
      if (nP2 && nH2) baselineNote2 = `Оценка актуальна по текущим данным; для более точной индивидуальной базы полезно набрать около 7 дней отметок ${physLabel2} и Хупера.`;
      else if (nP2) baselineNote2 = `Оценка актуальна по текущим данным; для более точной индивидуальной базы полезно набрать около 7 дней замеров ${physLabel2}.`;
      else if (nH2) baselineNote2 = `Оценка актуальна по текущим данным; для более точной индивидуальной базы полезно набрать около 7 дней отметок Хупера.`;
    }
    return {
      scoreText: `${rScore}%`,
      badgeText: 'Умеренное утомление',
      noMorningData,
      baselineNote: baselineNote2,
      badgeClass: 'px-2 py-0.5 text-xs font-bold rounded-full bg-amber-100 text-amber-800',
      bannerClass: 'p-4 sm:p-5 rounded-2xl border bg-amber-50/70 border-amber-200 shadow-sm',
      adviceText: isModHooper
        ? `Рекомендация на сегодня: спокойная аэробная тренировка в Z1–Z2 без интервалов — субъективное восстановление снижено (Хупер ${activeHooper.total}/28)${contextNote}.`
        : isModRhr
          ? `Рекомендация на сегодня: ровный аэробный объём в Z1–Z2 без ускорений — утренний пульс покоя выше нормы на +${rhrDelta} уд/мин${contextNote}.`
          : `Рекомендация на сегодня: ровная аэробная работа в Z1–Z2 без предельных интервалов — умеренная просадка восстановления или повышенный темп роста нагрузки${contextNote}.`
    };
  }

  // Tier 4: Peak readiness (85–100%, confirmed by morning data, not returning from >7d pause)
  if (rScore >= 85 && !noMorningData && !isLongPause && !isMedPause) {
    const restHint = isShortRest
      ? ' После нескольких дней отдыха начните с плавной разминки — тонус вернётся за 1–2 тренировки.'
      : '';
    const win21_4 = isoDaysAgo(20);
    const hp21_4 = hpSorted.filter(h => (h.date || '') >= win21_4);
    const hrv21_4 = sorted.filter(h => (h.date || '') >= win21_4);
    const rhr21_4 = rhrSeries.filter(x => (x.date || '') >= win21_4);
    const physCount4 = profile.hrvPaused ? rhr21_4.length : Math.max(hrv21_4.length, rhr21_4.length);
    const physLabel4 = profile.hrvPaused ? 'утреннего ЧСС' : (hrv21_4.length > 0 ? 'HRV' : 'утреннего ЧСС');
    const hpCount4 = hp21_4.length;
    let baselineNote4 = '';
    if (!noMorningData) {
      const nP4 = (profile.hrvPaused ? rhr21_4.length > 0 : (hrv21_4.length > 0 || rhr21_4.length > 0)) && physCount4 < 7;
      const nH4 = hpSorted.length > 0 && hpCount4 < 7;
      if (nP4 && nH4) baselineNote4 = `Текущий процент опирается на доступные замеры; для более устойчивой индивидуальной базы полезно набрать около 7 дней отметок ${physLabel4} и Хупера.`;
      else if (nP4) baselineNote4 = `Текущий процент опирается на доступные замеры; для более устойчивой индивидуальной базы полезно набрать около 7 дней замеров ${physLabel4}.`;
      else if (nH4) baselineNote4 = `Текущий процент опирается на доступные замеры; для более устойчивой индивидуальной базы полезно набрать около 7 дней отметок Хупера.`;
    }
    return {
      scoreText: `${rScore}%`,
      badgeText: 'Пик готовности',
      noMorningData,
      baselineNote: baselineNote4,
      badgeClass: 'px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-200 text-emerald-900',
      bannerClass: 'p-4 sm:p-5 rounded-2xl border bg-emerald-50 border-emerald-300 shadow-sm',
      adviceText: `Рекомендация на сегодня: пиковая свежесть — отличный день для старта, контрольной или ключевой скоростной / силовой работы${contextNote}.${restHint}`
    };
  }

  // Tier 3: Ready for training (70–84%, or returning from pause / load-only estimate)
  let readyAdvice = `Рекомендация на сегодня: можно спокойно тренироваться по плану — восстановление и баланс нагрузки в норме${contextNote}.`;
  if (isLongPause) {
    readyAdvice = `Пауза без тренировок более двух недель (${daysSinceLastWorkout} дн.) — начните втягивающую неделю со спокойного объёма в Z1–Z2 и плавно возвращайте нагрузку, чтобы избежать резкого скачка ACWR${contextNote}.`;
  } else if (isMedPause) {
    const pauseLbl = daysSinceLastWorkout !== null && daysSinceLastWorkout >= 8
      ? `Пауза без тренировок ${daysSinceLastWorkout} дн.`
      : 'Высокий запас свежести (TSB > +25)';
    readyAdvice = `${pauseLbl} — вернитесь к нагрузкам через спокойный аэробный объём в Z1–Z2 без резких интервалов${contextNote}.`;
  } else if (isShortRest) {
    readyAdvice = `После ${daysSinceLastWorkout} дн. отдыха организм свеж — начните с плавной разминки, рабочий тонус вернётся за 1–2 тренировки${contextNote}.`;
  }
  // Compute gentle, non-contradictory baseline context note for athletes building/re-establishing morning data
  const win21 = isoDaysAgo(20);
  const hp21 = hpSorted.filter(h => (h.date || '') >= win21);
  const hrv21 = sorted.filter(h => (h.date || '') >= win21);
  const rhr21 = rhrSeries.filter(x => (x.date || '') >= win21);

  const hasHpHistory = hp21.length > 0;
  const hasPhysHistory = profile.hrvPaused ? (rhr21.length > 0) : (hrv21.length > 0 || rhr21.length > 0);
  const hasAnyHistory = pastWorkouts.length > 0 || hpSorted.length > 0 || sorted.length > 0 || rhrSeries.length > 0;

  let baselineNote = '';
  if (hasAnyHistory && !noMorningData) {
    const physCount = profile.hrvPaused ? rhr21.length : Math.max(hrv21.length, rhr21.length);
    const physLabel = profile.hrvPaused ? 'утреннего ЧСС' : (hrv21.length > 0 ? 'HRV' : 'утреннего ЧСС');
    const hpCount = hp21.length;

    const needsPhysWeek = hasPhysHistory && physCount < 7;
    const needsHpWeek = hasHpHistory && hpCount < 7;

    if (needsPhysWeek && needsHpWeek) {
      baselineNote = `Текущий процент рассчитан по доступным данным: для более точной опоры на вашу базу полезно набрать около 7 дней отметок ${physLabel} и Хупера (сейчас ${physCount} и ${hpCount} за 21 дн.).`;
    } else if (needsPhysWeek) {
      baselineNote = `Текущий процент рассчитан по доступным данным: для более точной опоры на вашу базу полезно набрать около 7 дней замеров ${physLabel} (сейчас ${physCount} за 21 дн.).`;
    } else if (needsHpWeek) {
      baselineNote = `Текущий процент рассчитан по доступным данным: для более точной опоры на вашу базу полезно набрать около 7 дней отметок Хупера (сейчас ${hpCount} за 21 дн.).`;
    } else if (hasPhysHistory && hpCount === 0 && !hasHpHistory) {
      baselineNote = `Текущий процент рассчитан по доступным данным: при желании можно подключить и отметки Хупера для более полного учёта самочувствия.`;
    } else if (hasHpHistory && physCount === 0 && !hasPhysHistory) {
      baselineNote = `Текущий процент рассчитан по доступным данным: расчёт идёт по Хуперу и нагрузке — при наличии датчика или утреннего пульса покоя точность можно дополнить.`;
    }
  }

  return {
    scoreText: `${rScore}%`,
    badgeText: 'Готов к нагрузке',
    noMorningData,
    baselineNote,
    badgeClass: 'px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-100 text-emerald-800',
    bannerClass: 'p-4 sm:p-5 rounded-2xl border bg-emerald-50/70 border-emerald-200 shadow-sm',
    adviceText: readyAdvice
  };
}

function renderHrvPanel(precomputedMetrics) {
  const allSorted = [...hrvLogs].sort((a, b) => a.date.localeCompare(b.date));
  const sorted = allSorted.filter(h => h.rmssd !== null && h.rmssd !== undefined);
  const latest = sorted[sorted.length - 1];
  const latestEl = document.getElementById('hrv-latest-rmssd');
  const scoreEl = document.getElementById('hrv-latest-score');
  const baseEl = document.getElementById('hrv-baseline-rmssd');
  const deltaEl = document.getElementById('hrv-delta-text');

  renderHrvHistoryTable(allSorted);
  const rhrSeriesCheck = getCombinedRhrSeries();
  if ((!latest && !profile.hrvPaused) || (profile.hrvPaused && rhrSeriesCheck.length === 0)) {
    if (latestEl) latestEl.textContent = '—';
    if (scoreEl) scoreEl.textContent = 'Утр. ЧСС: —';
    if (baseEl) baseEl.textContent = '—';
    if (deltaEl) deltaEl.textContent = 'Нет замеров';
    if (chartHrv) { chartHrv.destroy(); chartHrv = null; }
    return;
  }

  const todayRef = isoDaysAgo(0);
  const rhrSeries = getCombinedRhrSeries();
  const latestRhr = rhrSeries.length ? rhrSeries[rhrSeries.length - 1] : null;
  const recentRhrPool = rhrSeries.filter(x => x.date !== todayRef && daysBetweenDates(x.date, todayRef) <= 21).slice(-7);
  const isRhrCalibrating = recentRhrPool.length < 2;
  const rhrBaseline = !isRhrCalibrating
    ? (recentRhrPool.reduce((a, b) => a + b.hrRest, 0) / recentRhrPool.length)
    : (latestRhr ? latestRhr.hrRest : (profile.hrRest || 58));

  // 21-day recency window for HRV baseline (handles 1-month gap & re-calibration cleanly)
  const recentHrvPrev = latest ? sorted.filter(h => h.date !== latest.date && daysBetweenDates(h.date, latest.date) <= 21).slice(-7) : [];
  const isHrvCalibrating = !profile.hrvPaused && latest && recentHrvPrev.length < 2;
  const baseline = recentHrvPrev.length >= 2
    ? (recentHrvPrev.reduce((a, b) => a + b.rmssd, 0) / recentHrvPrev.length)
    : (latest ? latest.rmssd : 0);
  const deltaPct = (!isHrvCalibrating && baseline > 0) ? ((latest.rmssd - baseline) / baseline) * 100 : 0;

  const c1Lbl = document.getElementById('hrv-card1-label');
  const c1Unit = document.getElementById('hrv-card1-unit');
  const c2Lbl = document.getElementById('hrv-card2-label');
  const c2Unit = document.getElementById('hrv-card2-unit');

  const c1Tip = document.getElementById('hrv-card1-tip');
  if (profile.hrvPaused) {
    if (c1Lbl) c1Lbl.textContent = 'Последний утр. ЧСС';
    if (c1Tip) c1Tip.setAttribute('data-tip', 'Утренний пульс покоя сразу после пробуждения. Рост на +5 и более уд/мин выше вашей 7-дневной нормы указывает на утомление или начало болезни.');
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
        : `Отклонение от 7-дневной базы`);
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
    if (c1Tip) c1Tip.setAttribute('data-tip', 'Вариабельность сердечного ритма (показатель RMSSD в миллисекундах). Чем выше относительно вашей 7-дневной нормы, тем лучше восстановлена нервная система.');
    if (c1Unit) c1Unit.textContent = 'мс';
    if (c2Lbl) c2Lbl.textContent = 'База (7 дн. ср.)';
    if (c2Unit) c2Unit.textContent = 'мс';
    latestEl.textContent = latest.rmssd.toFixed(1);
    const ageRef = getAgeRmssdRef(getProfileAge(profile));
    scoreEl.textContent = `${latest.hrRest ? `Утр. ЧСС: ${latest.hrRest} уд/м` : 'Утр. ЧСС: —'}${ageRef ? ` · Норма: ${ageRef}` : ''}`;
    baseEl.textContent = isHrvCalibrating ? 'Калибр.' : baseline.toFixed(1);
    deltaEl.textContent = isHrvCalibrating
      ? `Калибровка базы после паузы (${recentHrvPrev.length + 1}/3 замеров)`
      : `Отклонение от 7-дневной нормы`;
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

  const { acwr, tsb } = precomputedMetrics || computeMetrics();
  const hpSorted = [...hooperLogs].sort((a, b) => a.date.localeCompare(b.date));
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
    if (profile.hrvPaused) {
      ansBadge.classList.add('hidden');
    } else if (!latest || !baseline) {
      ansBadge.textContent = 'Нет данных';
      ansBadge.setAttribute('data-tip', 'Внесите утренний замер HRV, чтобы отслеживать восстановление и вегетативный баланс.');
      ansBadge.className = `${ansBaseCls} bg-slate-100 text-slate-600`;
    } else if (isHrvCalibrating) {
      ansBadge.textContent = 'Калибровка';
      ansBadge.setAttribute('data-tip', 'Калибровка базы: нужно минимум 3 утренних замера HRV за 21 день, чтобы определить ваш индивидуальный вегетативный баланс.');
      ansBadge.className = `${ansBaseCls} bg-sky-100 text-sky-800`;
    } else {
      const rhrSeriesAns = getCombinedRhrSeries();
      const lastRhrObj = rhrSeriesAns.length ? rhrSeriesAns[rhrSeriesAns.length - 1] : null;
      const prevRhrPool = rhrSeriesAns.slice(-8, -1);
      const rhrBaseAns = prevRhrPool.length >= 2 ? (prevRhrPool.reduce((a, b) => a + b.hrRest, 0) / prevRhrPool.length) : null;
      const rhrDiffAns = (lastRhrObj && rhrBaseAns !== null) ? (lastRhrObj.hrRest - rhrBaseAns) : 0;

      if (deltaPct <= -10 || (deltaPct <= -5 && rhrDiffAns >= 4)) {
        ansBadge.textContent = 'Симпатика';
        ansBadge.setAttribute('data-tip', 'Симпатический сдвиг (стресс, напряжение или недовосстановление). HRV ниже вашей нормы — лучше снизить интенсивность.');
        ansBadge.className = `${ansBaseCls} ${deltaPct <= -12 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`;
      } else if (deltaPct >= 15 && (isHighHooper || isModHooper || (tsb !== null && tsb < -15))) {
        ansBadge.textContent = 'Перегрузка';
        ansBadge.setAttribute('data-tip', 'Парасимпатическая перегрузка: HRV аномально выше нормы на фоне усталости (Хупер или накопленный минус по форме) — организм включает защитное торможение для восстановления.');
        ansBadge.className = `${ansBaseCls} bg-amber-100 text-amber-800`;
      } else if (deltaPct >= 7) {
        ansBadge.textContent = 'Свежесть';
        ansBadge.setAttribute('data-tip', 'Парасимпатика (свежесть): преобладает парасимпатический тонус при хорошем самочувствии — нервная система отлично восстановлена и готова к работе.');
        ansBadge.className = `${ansBaseCls} bg-emerald-100 text-emerald-800`;
      } else {
        ansBadge.textContent = 'Баланс';
        ansBadge.setAttribute('data-tip', 'Вегетативный баланс: HRV в пределах вашего индивидуального коридора нормы — симпатическая и парасимпатическая системы в равновесии.');
        ansBadge.className = `${ansBaseCls} bg-emerald-50 text-emerald-700 border border-emerald-200`;
      }
    }
  }


  // Render HRV Chart lazily only when Recovery tab is visible
  if (activeTab !== 'recovery') return;
  if (chartHrv) chartHrv.destroy();
  if (profile.hrvPaused) {
    const last14Rhr = rhrSeries.slice(-14);
    chartHrv = new Chart(document.getElementById('chart-hrv-trend'), {
      type: 'line',
      data: {
        labels: last14Rhr.map(x => x.date.slice(5)),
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
    chartHrv = new Chart(document.getElementById('chart-hrv-trend'), {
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
  if (bleTimerInterval) {
    clearInterval(bleTimerInterval);
    bleTimerInterval = null;
  }
  blePhase = 'idle';
  if (bleDevice && bleDevice.gatt && bleDevice.gatt.connected) {
    try { bleDevice.gatt.disconnect(); } catch (e) {}
  }
  closeBleModal();
}

function finishAndSaveBleReading() {
  const res = computeRmssdFromRr(bleRrBuffer, false);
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
  const hrStr = bleLastHr ? `ЧСС ${bleLastHr} уд/мин · ` : '';
  if (blePhase === 'stabilize') {
    badge.textContent = `Стабилизация · ${bleSecondsLeft}с`;
    badge.className = 'inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold mr-1.5';
    status.textContent = `${hrStr}успокойте дыхание, сидите спокойно…`;
    bar.style.width = `${Math.round(((10 - bleSecondsLeft) / 10) * 100)}%`;
    bar.className = 'h-full bg-amber-500 transition-all duration-300';
  } else if (blePhase === 'measure') {
    badge.textContent = `Замер HRV · ${bleSecondsLeft}с`;
    badge.className = 'inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold mr-1.5';
    status.textContent = `${hrStr}собрано ${bleRrBuffer.length} R-R интервалов`;
    bar.style.width = `${Math.round(((60 - bleSecondsLeft) / 60) * 100)}%`;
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
    bleRrBuffer = [];
    bleLastHr = null;
    bleDevice = await navigator.bluetooth.requestDevice({
      filters: [{ services: ['heart_rate'] }]
    });
    bleDevice.addEventListener('gattserverdisconnected', () => {
      if (bleTimerInterval) { clearInterval(bleTimerInterval); bleTimerInterval = null; }
      blePhase = 'idle';
      closeBleModal();
      showToast('Датчик ЧСС отключён', 'info');
    });
    const server = await bleDevice.gatt.connect();
    const service = await server.getPrimaryService('heart_rate');
    const char = await service.getCharacteristic('heart_rate_measurement');
    // Start 15s stabilization -> 60s measurement countdown
    blePhase = 'stabilize';
    bleSecondsLeft = BLE_STABILIZE_SEC;
    openBleModal();
    bleTimerInterval = setInterval(() => {
      bleSecondsLeft--;
      if (blePhase === 'stabilize' && bleSecondsLeft <= 0) {
        blePhase = 'measure';
        bleRrBuffer = [];
        bleSecondsLeft = 60;
        showToast('Стабилизация завершена — начался 60-секундный замер HRV', 'info');
      } else if (blePhase === 'measure' && bleSecondsLeft <= 0) {
        clearInterval(bleTimerInterval);
        bleTimerInterval = null;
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
      bleLastHr = hr16 ? dv.getUint16(1, true) : dv.getUint8(1);
      if ((flags & 0x08) !== 0) offset += 2;
      if (blePhase === 'measure' && (flags & 0x10) !== 0) {
        while (offset + 1 < dv.byteLength) {
          const rrRaw = dv.getUint16(offset, true);
          if (rrRaw > 0) {
            const rrMs = Math.round((rrRaw / 1024) * 1000);
            if (rrMs >= 300 && rrMs <= 2000) bleRrBuffer.push(rrMs);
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

function getInitialSampleWeight() {
  const sample = [
    [29, 74.4, 16.0], [28, 74.3, 16.0], [26, 74.1, 15.9], [25, 74.2, 15.9],
    [24, 74.0, 15.8], [22, 73.8, 15.7], [21, 74.1, 15.7], [19, 73.7, 15.6],
    [18, 73.6, 15.5], [17, 73.8, 15.5], [15, 73.5, 15.4], [14, 73.4, 15.3],
    [13, 73.2, 15.2], [12, 73.3, 15.2], [11, 73.0, 15.1], [10, 72.9, 15.0],
    [9, 73.1, 15.0], [8, 72.8, 14.9], [7, 72.7, 14.8], [6, 72.5, 14.7],
    [5, 72.6, 14.7], [4, 72.4, 14.6], [3, 72.2, 14.5], [2, 72.1, 14.4],
    [1, 71.9, 14.3]
  ];
  return sample.map(([d, w, bf], idx) => ({
    id: 'wlog_demo_' + idx,
    date: isoDaysAgo(d),
    weight: w,
    bodyFat: bf,
    source: 'Демо'
  }));
}

function computeWeightTrendStatus(sortedAsc) {
  const c7 = isoDaysAgo(6);
  const c14 = isoDaysAgo(13);
  const withW = sortedAsc.filter(x => x.weight !== null && x.weight !== undefined && !isNaN(x.weight));
  const recentW = withW.filter(x => x.date >= c14);

  let weightStatus = withW.length === 0
    ? { label: 'Нет данных', cls: 'bg-slate-100 text-slate-600', tip: 'Внесите утренний вес, чтобы отслеживать динамику и состав тела.' }
    : { label: 'Нужен 2-й замер', cls: 'bg-slate-100 text-slate-600', tip: 'Для расчёта тренда нужно минимум 2 замера веса за последние 14 дней — добавьте ещё один замер.' };

  if (recentW.length >= 2) {
    const last7 = recentW.filter(x => x.date >= c7);
    const prev7 = recentW.filter(x => x.date < c7);
    let kgPerWeek = 0;
    let baseW = 0;
    if (last7.length > 0 && prev7.length > 0) {
      const avgCurr = last7.reduce((a, b) => a + b.weight, 0) / last7.length;
      const avgPrev = prev7.reduce((a, b) => a + b.weight, 0) / prev7.length;
      kgPerWeek = avgCurr - avgPrev;
      baseW = avgPrev;
    } else {
      const first = recentW[0];
      const last = recentW[recentW.length - 1];
      const daysDiff = Math.max(1, (new Date(last.date) - new Date(first.date)) / 86400000);
      kgPerWeek = ((last.weight - first.weight) / daysDiff) * 7;
      baseW = first.weight;
    }
    const pctPerWeek = baseW > 0 ? (kgPerWeek / baseW) * 100 : 0;
    const signKg = kgPerWeek >= 0 ? '+' : '';
    const signPct = pctPerWeek >= 0 ? '+' : '';
    const wDetail = `Вес: ${signKg}${kgPerWeek.toFixed(2)} кг/нед. (${signPct}${pctPerWeek.toFixed(1)}%)`;

    if (pctPerWeek <= -1.0) {
      weightStatus = { label: 'Резко вниз', cls: 'bg-rose-100 text-rose-800', tip: wDetail + ' — резкое снижение веса, следите за питанием и восстановлением' };
    } else if (pctPerWeek <= -0.5) {
      weightStatus = { label: 'Плавно вниз', cls: 'bg-sky-100 text-sky-800', tip: wDetail + ' — комфортный темп снижения веса' };
    } else if (pctPerWeek >= 1.0) {
      weightStatus = { label: 'Резко вверх', cls: 'bg-amber-100 text-amber-800', tip: wDetail + ' — резкий набор веса (возможна задержка воды после нагрузок или профицит)' };
    } else if (pctPerWeek >= 0.5) {
      weightStatus = { label: 'Плавно вверх', cls: 'bg-sky-100 text-sky-800', tip: wDetail + ' — умеренный прирост массы' };
    } else {
      weightStatus = { label: 'Стабилен', cls: 'bg-emerald-100 text-emerald-800', tip: wDetail + ' — вес стабилен (в пределах ±0.5%/нед.)' };
    }
  }

  // Independent body-fat badge (shown only when >= 2 body-fat entries exist in the last 14 days)
  const withBf = sortedAsc.filter(x => x.bodyFat !== null && x.bodyFat !== undefined && !isNaN(x.bodyFat) && x.date >= c14);
  let fatStatus = null;
  if (withBf.length >= 2) {
    const bfDelta = withBf[withBf.length - 1].bodyFat - withBf[0].bodyFat;
    const signBf = bfDelta >= 0 ? '+' : '';
    const fDetail = `% жира за 14 дн.: ${signBf}${bfDelta.toFixed(1)}%`;
    if (bfDelta <= -0.3) {
      fatStatus = { label: 'Жир ↓', cls: 'bg-emerald-100 text-emerald-800', tip: fDetail + ' — процент жира снижается' };
    } else if (bfDelta >= 0.4) {
      fatStatus = { label: 'Жир ↑', cls: 'bg-amber-100 text-amber-800', tip: fDetail + ' — процент жира растёт' };
    } else {
      fatStatus = { label: 'Жир =', cls: 'bg-slate-100 text-slate-700', tip: fDetail + ' — процент жира стабилен' };
    }
  }

  return { weight: weightStatus, fat: fatStatus };
}

function updateWeightStatusBadges(sortedAsc) {
  const st = computeWeightTrendStatus(sortedAsc);
  ['weight-status-badge', 'weight-load-status-badge'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = st.weight.label;
    el.removeAttribute('title');
    el.setAttribute('data-tip', st.weight.tip);
    el.className = `tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight ${st.weight.cls}`;
  });
  ['weight-fat-status-badge', 'weight-load-fat-badge'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (st.fat) {
      el.textContent = st.fat.label;
      el.removeAttribute('title');
      el.setAttribute('data-tip', st.fat.tip);
      el.className = `tip-trigger cursor-help inline-flex items-center align-middle ml-1 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight ${st.fat.cls}`;
    } else {
      el.classList.add('hidden');
    }
  });
}

function upsertWeightLog(entry) {
  weightLogs = weightLogs.filter(x => x.date !== entry.date);
  weightLogs.push(entry);
  weightLogs.sort((a, b) => a.date.localeCompare(b.date));
  saveState();
}

function renderWeightHistoryTable(sortedAsc) {
  const tbody = document.getElementById('weight-history-tbody');
  const mobList = document.getElementById('weight-history-mobile');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (mobList) mobList.innerHTML = '';
  const desc = [...filterByPeriod(sortedAsc, weightHistoryPeriod)].reverse();
  const moreWrap = document.getElementById('weight-more-wrap');
  const moreBtn = document.getElementById('btn-weight-more');
  const totalCount = desc.length;
  const visible = desc.slice(0, weightVisibleLimit);
  const rem = totalCount - visible.length;
  if (moreWrap && moreBtn) {
    const stepW = parseInt(weightHistoryPeriod, 10) || 14;
    moreWrap.classList.toggle('hidden', rem <= 0);
    if (rem > 0) moreBtn.textContent = `Показать дальше (+${Math.min(stepW, rem)} · осталось ${rem})`;
  }
  if (visible.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="py-4 text-center text-slate-400">Замеров за выбранный период нет</td></tr>';
    if (mobList) mobList.innerHTML = '<div class="py-4 px-3 text-center text-xs text-slate-400">Замеров за выбранный период нет</div>';
    return;
  }
  for (const row of visible) {
    const lean = (row.weight && row.bodyFat) ? (row.weight * (1 - row.bodyFat / 100)).toFixed(1) : null;
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">${row.date}</td>
      <td class="py-2 px-3 font-bold ${row.weight !== null && row.weight !== undefined ? 'text-sky-700' : 'text-slate-400'}">${row.weight !== null && row.weight !== undefined ? `${row.weight} кг` : '—'}</td>
      <td class="py-2 px-3 text-slate-700">${row.bodyFat !== null && row.bodyFat !== undefined ? `${row.bodyFat}%` : '—'}</td>
      <td class="py-2 px-3 text-slate-600">${lean ? `${lean} кг` : '—'}</td>
      <td class="py-2 px-3 text-right whitespace-nowrap">
        <button type="button" data-edit-weight="${row.date}" class="text-slate-700 hover:text-emerald-700 hover:underline font-medium mr-2">Изменить</button>
        <button type="button" data-del-weight="${row.id}" class="text-rose-600 hover:underline font-medium">Удалить</button>
      </td>
    `;
    tbody.appendChild(tr);

    if (mobList) {
      const card = document.createElement('div');
      card.className = 'p-3 space-y-1.5 text-xs';
      card.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-slate-800">${row.date}</span>
          <div class="flex items-center gap-2.5 shrink-0">
            <button type="button" data-edit-weight="${row.date}" class="text-slate-700 hover:text-emerald-700 font-medium">Изменить</button>
            <button type="button" data-del-weight="${row.id}" class="text-rose-600 font-medium">Удалить</button>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-xs">
          <div><span class="text-slate-400">Вес:</span> <span class="font-bold ${row.weight !== null && row.weight !== undefined ? 'text-sky-700' : 'text-slate-400'}">${row.weight !== null && row.weight !== undefined ? `${row.weight} кг` : '—'}</span></div>
          <div><span class="text-slate-400">Жир:</span> <span class="font-semibold text-slate-700">${row.bodyFat !== null && row.bodyFat !== undefined ? `${row.bodyFat}%` : '—'}</span></div>
          <div><span class="text-slate-400">Сухая:</span> <span class="font-semibold text-slate-600">${lean ? `${lean} кг` : '—'}</span></div>
        </div>
      `;
      mobList.appendChild(card);
    }
  }
  const wScope = mobList ? [tbody, mobList] : [tbody];
  wScope.forEach(root => root.querySelectorAll('[data-edit-weight]').forEach(btn => {
    btn.addEventListener('click', () => openWeightModal(btn.getAttribute('data-edit-weight')));
  }));
  wScope.forEach(root => root.querySelectorAll('[data-del-weight]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-weight');
      const item = weightLogs.find(x => x.id === id);
      const dtLabel = item ? item.date : '';
      openConfirmModal(
        'Удалить замер веса?',
        `Вы действительно хотите удалить замер веса${dtLabel ? ` за ${dtLabel}` : ''}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          weightLogs = weightLogs.filter(x => x.id !== id);
          saveState();
          renderWeightPanel();
          showToast('Замер веса удалён');
        }
      );
    });
  }));
}

function renderWeightPanel() {
  const sorted = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date));
  updateWeightStatusBadges(sorted);
  renderWeightHistoryTable(sorted);
  const todayW = weightLogs.find(x => x.date === isoDaysAgo(0));
  const addWLbl = document.getElementById('btn-add-weight-lbl');
  if (addWLbl) addWLbl.textContent = todayW ? 'Изменить вес' : 'Внести вес';

  const wValEl = document.getElementById('weight-latest-val');
  const wDeltaEl = document.getElementById('weight-delta-text');
  const bfValEl = document.getElementById('bodyfat-latest-val');
  const bfDeltaEl = document.getElementById('bodyfat-delta-text');
  const leanValEl = document.getElementById('leanmass-latest-val');
  const leanSubEl = document.getElementById('leanmass-sub-text');

  const withW = sorted.filter(x => x.weight !== null && x.weight !== undefined);
  const withBf = sorted.filter(x => x.bodyFat !== null && x.bodyFat !== undefined);
  const latestW = withW[withW.length - 1] || null;
  const latestBf = withBf[withBf.length - 1] || null;

  if (wValEl && wDeltaEl) {
    if (!latestW) {
      wValEl.textContent = '—';
      wDeltaEl.textContent = 'Нет замеров';
    } else {
      wValEl.textContent = `${latestW.weight.toFixed(1)} кг`;
      const prevW = withW.slice(-8, -1);
      if (prevW.length > 0) {
        const avgW = prevW.reduce((s, x) => s + x.weight, 0) / prevW.length;
        const dW = Math.round((latestW.weight - avgW) * 10) / 10;
        wDeltaEl.textContent = `${dW >= 0 ? '+' : ''}${dW.toFixed(1)} кг от 7-дн.`;
        wDeltaEl.className = 'text-xs font-medium text-slate-600';
      } else {
        wDeltaEl.textContent = latestW.date;
      }
    }
  }

  if (bfValEl && bfDeltaEl) {
    if (!latestBf) {
      bfValEl.textContent = '—';
      bfDeltaEl.textContent = 'Нет замеров';
    } else {
      bfValEl.textContent = `${latestBf.bodyFat.toFixed(1)}%`;
      const prevBf = withBf.slice(-8, -1);
      if (prevBf.length > 0) {
        const avgBf = prevBf.reduce((s, x) => s + x.bodyFat, 0) / prevBf.length;
        const dBf = Math.round((latestBf.bodyFat - avgBf) * 10) / 10;
        bfDeltaEl.textContent = `${dBf >= 0 ? '+' : ''}${dBf.toFixed(1)}% от 7-дн.`;
        bfDeltaEl.className = 'text-xs font-medium text-slate-600';
      } else {
        bfDeltaEl.textContent = latestBf.date;
      }
    }
  }

  if (leanValEl && leanSubEl) {
    if (latestW && latestBf) {
      const leanKg = Math.round(latestW.weight * (1 - latestBf.bodyFat / 100) * 10) / 10;
      const fatKg = Math.round((latestW.weight - leanKg) * 10) / 10;
      leanValEl.textContent = `${leanKg.toFixed(1)} кг`;
      leanSubEl.textContent = `Жировая масса: ${fatKg.toFixed(1)} кг`;
    } else {
      leanValEl.textContent = '—';
      leanSubEl.textContent = 'Нужны вес и % жира';
    }
  }

  if (activeTab !== 'recovery') return;
  const canvas = document.getElementById('chart-weight-trend');
  if (!canvas) return;
  if (chartWeight) chartWeight.destroy();

  const sliced = filterByPeriod(sorted, String(weightChartDays));
  const labels = sliced.map(x => x.date.slice(5));
  const wData = sliced.map(x => (x.weight !== null && x.weight !== undefined) ? x.weight : null);
  const bfData = sliced.map(x => (x.bodyFat !== null && x.bodyFat !== undefined) ? x.bodyFat : null);

  const movingAvg = (arr) => arr.map((val, idx) => {
    const win = arr.slice(Math.max(0, idx - 6), idx + 1).filter(v => v !== null);
    return win.length ? Math.round((win.reduce((a, b) => a + b, 0) / win.length) * 10) / 10 : null;
  });

  if (weightChartMode === 'ratio') {
    chartWeight = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Вес (кг)', data: wData, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.12)', pointBackgroundColor: '#0284c7', pointBorderColor: '#0284c7', tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5, yAxisID: 'y' },
          { label: '% жира', data: bfData, borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.12)', pointBackgroundColor: '#f59e0b', pointBorderColor: '#f59e0b', tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5, yAxisID: 'y1' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: {
          y: { position: 'left', title: { display: true, text: 'кг', font: { size: 10 } } },
          y1: { position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: '% жира', font: { size: 10 } } }
        }
      }
    });
  } else if (weightChartMode === 'bodyfat') {
    chartWeight = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: '% жира', data: bfData, borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.14)', pointBackgroundColor: '#f59e0b', pointBorderColor: '#f59e0b', fill: true, tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5 },
          { label: '7-дн. тренд', data: movingAvg(bfData), borderColor: '#94a3b8', backgroundColor: '#94a3b8', pointBackgroundColor: '#94a3b8', borderDash: [5, 5], pointRadius: 0, spanGaps: true, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: { y: { title: { display: true, text: '%', font: { size: 10 } } } }
      }
    });
  } else {
    chartWeight = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Вес (кг)', data: wData, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.14)', pointBackgroundColor: '#0284c7', pointBorderColor: '#0284c7', fill: true, tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5 },
          { label: '7-дн. тренд', data: movingAvg(wData), borderColor: '#94a3b8', backgroundColor: '#94a3b8', pointBackgroundColor: '#94a3b8', borderDash: [5, 5], pointRadius: 0, spanGaps: true, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: { y: { title: { display: true, text: 'кг', font: { size: 10 } } } }
      }
    });
  }
}

async function connectScaleBle(targetContext = 'panel') {
  if (!navigator.bluetooth) {
    showToast('Web Bluetooth не поддерживается этим браузером. Введите вес вручную.', 'error');
    return;
  }
  try {
    showToast('Поиск Bluetooth-весов (стандарт Weight Scale / Body Composition)...', 'info');
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: ['weight_scale'] }, { services: ['body_composition'] }, { namePrefix: 'MIBCS' }, { namePrefix: 'MI SCALE' }, { namePrefix: 'MI_SCALE' }],
      optionalServices: ['weight_scale', 'body_composition', 'battery_service']
    });
    const server = await device.gatt.connect();
    let readWeight = null;
    let readFat = null;

    const applyReading = (wKg, bfPct) => {
      if (wKg !== null) readWeight = Math.round(wKg * 10) / 10;
      if (bfPct !== null) readFat = Math.round(bfPct * 10) / 10;
      if (targetContext === 'checkin') {
        if (readWeight !== null) document.getElementById('ci-weight').value = readWeight;
        if (readFat !== null) document.getElementById('ci-bodyfat').value = readFat;
      } else {
        const modalW = document.getElementById('modal-weight');
        if (modalW && modalW.classList.contains('hidden')) {
          openWeightModal(isoDaysAgo(0));
        }
        if (readWeight !== null) document.getElementById('w-weight-kg').value = readWeight;
        if (readFat !== null) document.getElementById('w-bodyfat-pct').value = readFat;
      }
    };

    try {
      const wsSvc = await server.getPrimaryService('weight_scale');
      const wsChar = await wsSvc.getCharacteristic('weight_measurement');
      await wsChar.startNotifications();
      wsChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target.value;
        const flags = dv.getUint8(0);
        const isImperial = (flags & 0x01) !== 0;
        const raw = dv.getUint16(1, true);
        const kg = isImperial ? raw * 0.01 * 0.453592 : raw * 0.005;
        if (kg > 20 && kg < 300) {
          applyReading(kg, null);
          showToast(`Весы передали вес: ${kg.toFixed(1)} кг`, 'success');
        }
      });
    } catch (e) {}

    try {
      const bcSvc = await server.getPrimaryService('body_composition');
      const bcChar = await bcSvc.getCharacteristic('body_composition_measurement');
      await bcChar.startNotifications();
      bcChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target.value;
        const flags = dv.getUint16(0, true);
        const isImperial = (flags & 0x01) !== 0;
        const bfRaw = dv.getUint16(2, true);
        const bf = bfRaw * 0.1;
        let kg = null;
        if ((flags & 0x0400) && dv.byteLength >= 6) {
          const wRaw = dv.getUint16(dv.byteLength - 2, true);
          kg = isImperial ? wRaw * 0.01 * 0.453592 : wRaw * 0.005;
        }
        applyReading(kg && kg > 20 ? kg : null, bf > 2 && bf < 65 ? bf : null);
        showToast(`Данные состава тела получены${bf ? `: жир ${bf.toFixed(1)}%` : ''}`, 'success');
      });
    } catch (e) {}

    showToast(`Весы «${device.name || 'BLE'}» подключены — встаньте на весы для замера`, 'success');
  } catch (err) {
    if (err && err.name === 'NotFoundError') return;
    showToast('Не удалось считать данные с весов. Некоторые модели используют закрытый протокол — введите значения вручную.', 'error');
  }
}

function getInitialSampleHooper() {
  return [
    { id: 'hp001', date: isoDaysAgo(29), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp002', date: isoDaysAgo(28), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp003', date: isoDaysAgo(27), sleep: 3, fatigue: 3, stress: 2, soreness: 3, total: 11 },
    { id: 'hp004', date: isoDaysAgo(26), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp005', date: isoDaysAgo(25), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp006', date: isoDaysAgo(24), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp007', date: isoDaysAgo(23), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp008', date: isoDaysAgo(22), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp009', date: isoDaysAgo(21), sleep: 3, fatigue: 4, stress: 2, soreness: 3, total: 12 },
    { id: 'hp010', date: isoDaysAgo(20), sleep: 2, fatigue: 3, stress: 2, soreness: 2, total: 9 },
    { id: 'hp011', date: isoDaysAgo(19), sleep: 2, fatigue: 3, stress: 3, soreness: 3, total: 11 },
    { id: 'hp012', date: isoDaysAgo(18), sleep: 3, fatigue: 3, stress: 2, soreness: 3, total: 11 },
    { id: 'hp013', date: isoDaysAgo(17), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp014', date: isoDaysAgo(16), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp015', date: isoDaysAgo(15), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp016', date: isoDaysAgo(14), sleep: 2, fatigue: 2, stress: 2, soreness: 3, total: 9 },
    { id: 'hp01', date: isoDaysAgo(13), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp02', date: isoDaysAgo(12), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp03', date: isoDaysAgo(11), sleep: 3, fatigue: 4, stress: 2, soreness: 4, total: 13 },
    { id: 'hp04', date: isoDaysAgo(10), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp05', date: isoDaysAgo(9), sleep: 2, fatigue: 3, stress: 3, soreness: 3, total: 11 },
    { id: 'hp06', date: isoDaysAgo(8), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp07', date: isoDaysAgo(7), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp1', date: isoDaysAgo(6), sleep: 2, fatigue: 3, stress: 2, soreness: 2, total: 9 },
    { id: 'hp2', date: isoDaysAgo(5), sleep: 2, fatigue: 2, stress: 2, soreness: 3, total: 9 },
    { id: 'hp3', date: isoDaysAgo(4), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp4', date: isoDaysAgo(3), sleep: 4, fatigue: 5, stress: 3, soreness: 5, total: 17 },
    { id: 'hp5', date: isoDaysAgo(2), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp6', date: isoDaysAgo(1), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp7', date: isoDaysAgo(0), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 }
  ];
}

const HOOPER_SCALE_LABELS = {
  sleep: {
    1: 'Отлично выспался',
    2: 'Хороший сон',
    3: 'Нормально, слегка не хватило',
    4: 'Средне, просыпался',
    5: 'Плохой сон',
    6: 'Очень плохо спал',
    7: 'Почти не спал'
  },
  fatigue: {
    1: 'Полная свежесть',
    2: 'Бодрое состояние',
    3: 'Лёгкая усталость',
    4: 'Умеренная усталость',
    5: 'Заметная усталость',
    6: 'Сильная усталость',
    7: 'Крайнее истощение'
  },
  stress: {
    1: 'Полное спокойствие',
    2: 'Спокойно',
    3: 'Небольшое напряжение',
    4: 'Умеренный стресс',
    5: 'Повышенный стресс',
    6: 'Сильный стресс',
    7: 'Предельный стресс'
  },
  soreness: {
    1: 'Мышцы свежие, боли нет',
    2: 'Почти не ощущается',
    3: 'Лёгкая забитость',
    4: 'Умеренная крепатура',
    5: 'Заметная боль в мышцах',
    6: 'Сильная боль, скованность',
    7: 'Очень сильная боль'
  }
};

function formatHooperScaleLabel(metric, val) {
  const n = Math.min(7, Math.max(1, parseInt(val, 10) || 4));
  const desc = (HOOPER_SCALE_LABELS[metric] && HOOPER_SCALE_LABELS[metric][n]) || '';
  return desc ? `${n} · ${desc}` : String(n);
}

function upsertHooperLog(entry) {
  hooperLogs = hooperLogs.filter(x => x.date !== entry.date);
  hooperLogs.push(entry);
  hooperLogs.sort((a, b) => a.date.localeCompare(b.date));
  saveState();
  renderAll();
}

function renderHooperPanel() {
  const sorted = [...hooperLogs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const totalEl = document.getElementById('hooper-latest-total');
  const badgeEl = document.getElementById('hooper-status-badge');

  renderHooperHistoryTable(sorted);
  if (!latest) {
    totalEl.textContent = '—';
    document.getElementById('hooper-baseline-text').textContent = '7-дн. база: —';
    document.getElementById('hooper-val-sleep').textContent = '—';
    document.getElementById('hooper-val-fatigue').textContent = '—';
    document.getElementById('hooper-val-stress').textContent = '—';
    document.getElementById('hooper-val-soreness').textContent = '—';
    badgeEl.textContent = 'Нет данных';
    badgeEl.setAttribute('data-tip', 'Внесите утреннюю оценку сна, усталости, стресса и мышц (от 4 до 28), чтобы видеть статус самочувствия.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-slate-100 text-slate-600';
    if (chartHooper) { chartHooper.destroy(); chartHooper = null; }
    return;
  }

  const prev7 = sorted.slice(-8, -1);
  const basePool = prev7.length >= 2 ? prev7 : sorted;
  const baseVal = basePool.reduce((a, b) => a + b.total, 0) / basePool.length;
  const delta = latest.total - baseVal;

  totalEl.textContent = latest.total;
  document.getElementById('hooper-baseline-text').textContent = `7-дн. база: ${baseVal.toFixed(1)} (${delta >= 0 ? '+' : ''}${delta.toFixed(1)})`;
  document.getElementById('hooper-val-sleep').textContent = `${latest.sleep} / 7`;
  document.getElementById('hooper-val-fatigue').textContent = `${latest.fatigue} / 7`;
  document.getElementById('hooper-val-stress').textContent = `${latest.stress} / 7`;
  document.getElementById('hooper-val-soreness').textContent = `${latest.soreness} / 7`;

  if (latest.total <= 12 && delta < 3) {
    badgeEl.textContent = 'Отличное';
    badgeEl.setAttribute('data-tip', 'Низкий Индекс Хупера (≤ 12) без скачка от 7-дневной базы — отличное самочувствие и восстановление.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-emerald-100 text-emerald-800';
  } else if (latest.total <= 17 && delta < 5) {
    badgeEl.textContent = 'Умеренное';
    badgeEl.setAttribute('data-tip', 'Умеренный уровень усталости или лёгкий рост балла относительно 7-дневной базы — тренируйтесь по самочувствию.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-amber-100 text-amber-800';
  } else {
    badgeEl.textContent = 'Высокое утомление';
    badgeEl.setAttribute('data-tip', 'Высокий Индекс Хупера (≥ 18) или резкий скачок от базы — выраженное утомление, лучше выбрать лёгкую тренировку или отдых.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-rose-100 text-rose-800';
  }

  const last14 = sorted.slice(-14);
  if (activeTab !== 'recovery') return;
  if (chartHooper) chartHooper.destroy();
  chartHooper = new Chart(document.getElementById('chart-hooper-trend'), {
    type: 'bar',
    data: {
      labels: last14.map(h => h.date.slice(5)),
      datasets: [
        {
          label: 'Индекс Хупера (4–28)',
          data: last14.map(h => h.total),
          backgroundColor: last14.map(h => h.total <= 12 ? '#10b981' : (h.total <= 17 ? '#f59e0b' : '#ef4444')),
          borderRadius: 6
        },
        {
          label: '7-дн. база',
          data: last14.map(() => Math.round(baseVal * 10) / 10),
          type: 'line',
          borderColor: '#64748b',
          backgroundColor: '#64748b',
          pointBackgroundColor: '#64748b',
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: buildSolidCircleLegend() },
      scales: { y: { beginAtZero: true, max: 28 } }
    }
  });
}
