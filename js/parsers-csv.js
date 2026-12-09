// === parsers-csv.js: Парсер CSV тренировок ===

window.parseWorkoutCSV = function (csvText, fileName) {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(sep).map((h) => h.trim().toLowerCase().replace(/"/g, ''));

  const findCol = (keys) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
  const idxDate = findCol(['date', 'start', 'time', 'дата']);
  const idxSport = findCol(['type', 'sport', 'activity', 'тип']);
  const idxDur = findCol(['sporttime', 'duration', 'time', 'длительн']);
  const idxDist = findCol(['distance', 'дистанц']);
  const idxHrAvg = findCol(['avghr', 'avg_hr', 'heart', 'пульс']);

  const results = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/"/g, ''));
    if (cols.length < 2) continue;

    let dateStr = isoDaysAgo(0);
    let startTimeStr = '08:00';
    if (idxDate >= 0 && cols[idxDate]) {
      const m = cols[idxDate].match(/\d{4}-\d{2}-\d{2}/);
      if (m) dateStr = m[0];
      const tm = cols[idxDate].match(/(\d{2}:\d{2})/);
      if (tm) startTimeStr = tm[1];
    }
    let durRaw = idxDur >= 0 ? parseFloat(cols[idxDur]) : 40;
    if (isNaN(durRaw) || durRaw <= 0) durRaw = 40;
    const durationMin = durRaw > 300 ? Math.round(durRaw / 60) : Math.round(durRaw);

    let distRaw = idxDist >= 0 ? parseFloat(cols[idxDist]) : 0;
    if (isNaN(distRaw)) distRaw = 0;
    const distanceKm = distRaw > 200 ? Math.round((distRaw / 1000) * 100) / 100 : Math.round(distRaw * 100) / 100;

    const hrAvgVal = idxHrAvg >= 0 ? parseInt(cols[idxHrAvg], 10) : NaN;
    const hrAvg = !isNaN(hrAvgVal) && hrAvgVal > 30 ? hrAvgVal : null;
    const sport = normalizeSportType(idxSport >= 0 && cols[idxSport] ? cols[idxSport] : 'Другое');

    results.push({
      id: 'csv_' + Date.now() + '_' + i,
      date: dateStr,
      startTime: startTimeStr,
      startedAt: buildStartedAt(dateStr, startTimeStr),
      sport,
      durationMin,
      distanceKm,
      hrAvg,
      hrMax: hrAvg ? Math.min(AppState.profile.hrMax, hrAvg + 18) : null,
      rpe: null,
      note: '',
      source: fileName,
      segments: []
    });
  }
  return results;
};
