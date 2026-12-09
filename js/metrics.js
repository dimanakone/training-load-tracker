// === metrics.js: Расчёты sRPE, Banister HR TRIMP, зон ЧСС и уведомлений ===

function getSegMinutes(s) {
  if (s && s.durationSec !== null && s.durationSec !== undefined && Number(s.durationSec) > 0) {
    return Number(s.durationSec) / 60;
  }
  return Number(s && s.durationMin) || 0;
}

function formatSegDuration(s) {
  const sec = (s && s.durationSec !== null && s.durationSec !== undefined && Number(s.durationSec) > 0)
    ? Math.round(Number(s.durationSec))
    : Math.round((Number(s && s.durationMin) || 0) * 60);
  if (sec > 0 && sec % 60 !== 0 && sec < 600) {
    const m = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }
  return `${Math.max(1, Math.round(sec / 60))} мин`;
}

// Auto-collapse consecutive short interval pairs (work + recovery <= 150s / 2:30, >= 2 consecutive pairs)
// Also absorbs a single trailing short work interval (5..90s) before cooldown/end
function collapseShortIntervalRuns(rawSegs) {
  if (!Array.isArray(rawSegs) || rawSegs.length < 4) return rawSegs;
  const getSec = (s) => s.durationSec || Math.round((Number(s.durationMin) || 0) * 60);
  const getSpd = (s) => {
    const sec = getSec(s);
    const dM = (Number(s.distanceKm) || 0) * 1000;
    return (sec >= 5 && dM >= 15) ? (dM / sec) : null;
  };
  const isWorkRecoveryPair = (a, b) => {
    const sa = getSec(a), sb = getSec(b);
    if (sa < 5 || sb < 5 || (sa + sb) > 150) return false;
    if (a.type === 'warmup' || a.type === 'cooldown' || b.type === 'warmup' || b.type === 'cooldown') return false;
    if (a.type === 'interval' && (b.type === 'recovery' || b.type === 'steady')) return true;
    const va = getSpd(a), vb = getSpd(b);
    if (va !== null && vb !== null && vb > 0 && (va / vb) >= 1.15) return true;
    if (a.hrAvg && b.hrAvg && (Number(a.hrAvg) - Number(b.hrAvg)) >= 6) return true;
    return false;
  };
  const isTrailingWorkInterval = (seg, workSegs) => {
    if (!seg || seg.type === 'warmup' || seg.type === 'cooldown' || seg.type === 'recovery') return false;
    const sec = getSec(seg);
    if (sec < 5 || sec > 90) return false;
    if (seg.type === 'interval') return true;
    const v = getSpd(seg);
    const workSpds = workSegs.map(getSpd).filter(x => x !== null);
    if (v !== null && workSpds.length) {
      const avgWorkSpd = workSpds.reduce((a, b) => a + b, 0) / workSpds.length;
      if (v >= avgWorkSpd * 0.85) return true;
    }
    const workHrs = workSegs.map(s => Number(s.hrAvg)).filter(h => !isNaN(h) && h > 0);
    if (seg.hrAvg && workHrs.length) {
      const avgWorkHr = workHrs.reduce((a, b) => a + b, 0) / workHrs.length;
      if (Number(seg.hrAvg) >= avgWorkHr - 10) return true;
    }
    return false;
  };

  const out = [];
  let i = 0;
  while (i < rawSegs.length) {
    if (i + 3 < rawSegs.length && isWorkRecoveryPair(rawSegs[i], rawSegs[i + 1])) {
      let pairs = 0;
      let j = i;
      const workSegs = [];
      while (j + 1 < rawSegs.length && isWorkRecoveryPair(rawSegs[j], rawSegs[j + 1])) {
        workSegs.push(rawSegs[j]);
        pairs++;
        j += 2;
      }
      if (pairs >= 2) {
        let hasTrailing = false;
        if (j < rawSegs.length && isTrailingWorkInterval(rawSegs[j], workSegs)) {
          j++;
          hasTrailing = true;
        }
        const run = rawSegs.slice(i, j);
        let runTotalSec = 0, totalDist = 0, hrWeightedSum = 0, hrSecSum = 0;
        for (const s of run) {
          const sSec = getSec(s);
          runTotalSec += sSec;
          totalDist += Number(s.distanceKm) || 0;
          if (s.hrAvg) { hrWeightedSum += Number(s.hrAvg) * sSec; hrSecSum += sSec; }
        }
        const repLabel = hasTrailing ? `${pairs}×+1` : `${pairs}×`;
        out.push({
          id: `seg_blk_${Date.now()}_${i}`,
          name: `Интервальный блок (${repLabel} · ${run.length} отс.)`,
          type: 'interval_block',
          durationSec: runTotalSec,
          durationMin: Math.max(1, Math.round((runTotalSec / 60) * 10) / 10),
          distanceKm: Math.round(totalDist * 100) / 100,
          hrAvg: hrSecSum > 0 ? Math.round(hrWeightedSum / hrSecSum) : null,
          rpe: null
        });
        i = j;
        continue;
      }
    }
    out.push(rawSegs[i]);
    i++;
  }
  return out;
}

function hasRatedSegments(w) {
  return Array.isArray(w.segments) && w.segments.length > 0 && w.segments.some(s => s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe));
}

function isWorkoutPending(w) {
  if (w.rpeMode === 'overall') {
    return w.rpe === null || w.rpe === undefined || isNaN(w.rpe);
  }
  return calcSessionRpe(w) === null || (Array.isArray(w.segments) && w.segments.length > 0 && !areAllSegmentsRated(w));
}

function areAllSegmentsRated(w) {
  return Array.isArray(w.segments) && w.segments.length > 0 && w.segments.every(s => s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe));
}

function calcSessionRpe(w) {
  if (w.rpeMode !== 'overall' && hasRatedSegments(w)) {
    let sum = 0;
    for (const s of w.segments) {
      if (s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe)) {
        sum += getSegMinutes(s) * Number(s.rpe);
      }
    }
    return Math.round(sum);
  }
  if (w.rpe === null || w.rpe === undefined || isNaN(w.rpe)) return null;
  return Math.round(w.durationMin * w.rpe);
}

function calcEffectiveRpe(w) {
  if (w.rpeMode !== 'overall' && hasRatedSegments(w)) {
    let load = 0;
    let dur = 0;
    for (const s of w.segments) {
      if (s.rpe !== null && s.rpe !== undefined && !isNaN(s.rpe)) {
        const d = getSegMinutes(s);
        load += d * Number(s.rpe);
        dur += d;
      }
    }
    return dur > 0 ? Math.round((load / dur) * 10) / 10 : null;
  }
  return w.rpe !== null && w.rpe !== undefined ? Number(w.rpe) : null;
}

function banisterFormula(durationMin, hrAvg) {
  if (!hrAvg || hrAvg <= AppState.profile.hrRest || AppState.profile.hrMax <= AppState.profile.hrRest) return 0;
  const hrr = Math.min(1, Math.max(0, (hrAvg - AppState.profile.hrRest) / (AppState.profile.hrMax - AppState.profile.hrRest)));
  const a = AppState.profile.sex === 'female' ? 0.86 : 0.64;
  const b = AppState.profile.sex === 'female' ? 1.67 : 1.92;
  return durationMin * hrr * a * Math.exp(b * hrr);
}

function getZoneThresholds() {
  if (Array.isArray(AppState.profile.zoneThresholds) && AppState.profile.zoneThresholds.length === 5) {
    return AppState.profile.zoneThresholds.map(Number);
  }
  const m = AppState.profile.hrMax || 188;
  return [Math.round(m * 0.5), Math.round(m * 0.6), Math.round(m * 0.7), Math.round(m * 0.8), Math.round(m * 0.9)];
}

function getHrZoneNumber(hr) {
  if (!hr) return 0;
  const z = getZoneThresholds();
  if (hr >= z[4]) return 5;
  if (hr >= z[3]) return 4;
  if (hr >= z[2]) return 3;
  if (hr >= z[1]) return 2;
  if (hr >= z[0]) return 1;
  return 0;
}

function calcHrZonesFromSamples(hrSamples, totalDurationMin) {
  if (!Array.isArray(hrSamples) || hrSamples.length === 0) return null;
  const counts = [0, 0, 0, 0, 0];
  for (const hr of hrSamples) {
    const z = getHrZoneNumber(hr);
    if (z >= 1 && z <= 5) counts[z - 1]++;
  }
  const totalSamples = hrSamples.length;
  return counts.map(c => Math.round((c / totalSamples) * totalDurationMin * 10) / 10);
}

function getFilteredLoadWorkouts() {
  if (AppState.loadSportFilter === 'all') return AppState.workouts;
  return AppState.workouts.filter(w => (w.sport || '').toLowerCase().includes(AppState.loadSportFilter.toLowerCase()));
}

function populateSportFilterOptions() {
  const sel = document.getElementById('load-sport-filter');
  if (!sel) return;
  const baseSports = ['Бег', 'Велосипед', 'Ходьба', 'Силовая', 'Плавание'];
  const found = new Set(baseSports);
  AppState.workouts.forEach(w => {
    const sp = (w.sport || '').split(/[\s(·]/)[0].trim();
    if (sp) found.add(sp);
  });
  const current = AppState.loadSportFilter;
  sel.innerHTML = '<option value="all">Все виды спорта</option>' +
    Array.from(found).map(sp => `<option value="${escapeHtml(sp)}" ${current === sp ? 'selected' : ''}>${escapeHtml(sp)}</option>`).join('');
}

function calcBanisterTrimp(w) {
  if (Array.isArray(w.segments) && w.segments.length > 0 && w.segments.some(s => s.hrAvg)) {
    let total = 0;
    for (const s of w.segments) {
      total += banisterFormula(getSegMinutes(s), s.hrAvg || w.hrAvg);
    }
    return total > 0 ? Math.round(total) : null;
  }
  const val = banisterFormula(w.durationMin, w.hrAvg);
  return val > 0 ? Math.round(val) : null;
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const colors = type === 'success'
    ? 'bg-emerald-700 text-white'
    : type === 'error'
      ? 'bg-rose-700 text-white'
      : 'bg-slate-900 text-white';
  el.className = `${colors} px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium transition-opacity duration-300`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}
