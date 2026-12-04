// === readiness.js: Метрики формы (computeMetrics), расчёт готовности (calcReadinessScore, computeReadinessState) ===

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
