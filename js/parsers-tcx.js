// === parsers-tcx.js: Парсер TCX (Garmin XML) ===

window.parseTCX = function (xmlText, fileName) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const activities = getTags(doc, 'Activity');
  const results = [];

  for (const act of activities) {
    const sportRaw = act.getAttribute('Sport') || 'Тренировка';
    const sportMap = { Running: 'Бег', Orienteering: 'Ориентирование', Biking: 'Велосипед', Cycling: 'Велосипед', Walking: 'Ходьба', Other: 'Другое' };
    const sport = normalizeSportType(sportMap[sportRaw] || sportRaw);

    const idNode = getTags(act, 'Id')[0];
    const startedAt = idNode ? idNode.textContent.trim() : null;
    const parsedStart = startedAt ? new Date(startedAt) : null;
    const dateStr = (parsedStart && !isNaN(parsedStart.getTime())) ? toLocalDateStr(parsedStart) : isoDaysAgo(0);
    const startTimeStr = (parsedStart && !isNaN(parsedStart.getTime())) ? toLocalTimeStr(parsedStart) : '08:00';

    const laps = getTags(act, 'Lap');
    let totalSec = 0;
    let totalDistM = 0;
    const allHrs = [];
    const segments = [];

    laps.forEach((lap, idx) => {
      const t = parseFloat(getTags(lap, 'TotalTimeSeconds')[0]?.textContent || '0') || 0;
      const d = parseFloat(getTags(lap, 'DistanceMeters')[0]?.textContent || '0') || 0;
      totalSec += t;
      totalDistM += d;

      const lapHrAvgNode = getTags(lap, 'AverageHeartRateBpm')[0];
      let lapHrAvg = lapHrAvgNode ? parseInt(getTags(lapHrAvgNode, 'Value')[0]?.textContent || '', 10) : NaN;

      const lapHrNodes = getTags(lap, 'HeartRateBpm');
      const lapHrs = lapHrNodes
        .map((n) => parseInt(getTags(n, 'Value')[0]?.textContent || '', 10))
        .filter((v) => !isNaN(v) && v > 30 && v < 230);
      allHrs.push(...lapHrs);

      if (isNaN(lapHrAvg) && lapHrs.length) {
        lapHrAvg = Math.round(lapHrs.reduce((a, b) => a + b, 0) / lapHrs.length);
      }

      const intensity = getTags(lap, 'Intensity')[0]?.textContent || 'Active';
      let segType = 'steady';
      let segName = `Отсечка ${idx + 1}`;
      if (laps.length > 1) {
        if (intensity === 'Resting') {
          segType = 'recovery';
          segName = `Восстановление ${idx + 1}`;
        } else if (idx === 0) {
          segType = 'warmup';
          segName = 'Разминка (круг 1)';
        } else if (idx === laps.length - 1) {
          segType = 'cooldown';
          segName = `Заминка (круг ${idx + 1})`;
        } else {
          segType = 'interval';
          segName = `Интервал ${idx}`;
        }
      }

      if (t > 0) {
        segments.push({
          id: `seg_${Date.now()}_${idx}`,
          name: segName,
          type: segType,
          durationSec: Math.round(t),
          durationMin: Math.round((t / 60) * 10) / 10,
          distanceKm: Math.round((d / 1000) * 100) / 100,
          hrAvg: !isNaN(lapHrAvg) ? lapHrAvg : null,
          rpe: null
        });
      }
    });
    const finalSegments = collapseShortIntervalRuns(segments);

    if (totalSec === 0) {
      const times = getTags(act, 'Time').map((n) => Date.parse(n.textContent)).filter((t) => !isNaN(t));
      if (times.length >= 2) totalSec = (Math.max(...times) - Math.min(...times)) / 1000;
    }

    if (totalSec > 0) {
      const durM = Math.max(1, Math.round(totalSec / 60));
      const hrZones = calcHrZonesFromSamples(allHrs, durM);
      results.push({
        id: 'tcx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        externalId: startedAt ? `tcx:${startedAt}` : null,
        startedAt: startedAt || buildStartedAt(dateStr, startTimeStr),
        date: dateStr,
        startTime: startTimeStr,
        sport,
        durationSec: Math.round(totalSec),
        durationMin: Math.max(1, Math.round(totalSec / 60)),
        distanceKm: Math.round((totalDistM / 1000) * 100) / 100,
        hrAvg: allHrs.length ? Math.round(allHrs.reduce((a, b) => a + b, 0) / allHrs.length) : null,
        hrMax: allHrs.length ? Math.max(...allHrs) : null,
        rpe: null,
        note: '',
        source: fileName,
        hrZones,
        segments: finalSegments.length > 1 ? finalSegments : []
      });
    }
  }
  return results;
};
