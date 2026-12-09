// === parsers-gpx.js: Парсер GPX (XML треки) ===

window.parseGPX = function (xmlText, fileName) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const trksegs = getTags(doc, 'trkseg');
  const trkptsAll = getTags(doc, 'trkpt');
  if (trkptsAll.length < 2) return [];

  const segments = [];
  let totalDurMin = 0;
  let totalDistKm = 0;
  const allHrs = [];
  const allTimes = [];

  const segSources = trksegs.length > 1 ? trksegs : [doc];
  segSources.forEach((segNode, idx) => {
    const pts = getTags(segNode, 'trkpt');
    if (pts.length < 2) return;
    const times = [];
    const hrs = [];
    let distKm = 0;
    let prevLat = null, prevLon = null;

    for (const pt of pts) {
      const tNode = pt.getElementsByTagName('time')[0];
      if (tNode) {
        const ms = Date.parse(tNode.textContent);
        if (!isNaN(ms)) { times.push(ms); allTimes.push(ms); }
      }
      const allDesc = pt.getElementsByTagName('*');
      for (const el of allDesc) {
        if (el.localName === 'hr' || el.tagName.endsWith(':hr')) {
          const v = parseInt(el.textContent, 10);
          if (!isNaN(v) && v > 30 && v < 230) { hrs.push(v); allHrs.push(v); }
        }
      }
      const lat = parseFloat(pt.getAttribute('lat'));
      const lon = parseFloat(pt.getAttribute('lon'));
      if (!isNaN(lat) && !isNaN(lon)) {
        if (prevLat !== null) distKm += haversineKm(prevLat, prevLon, lat, lon);
        prevLat = lat; prevLon = lon;
      }
    }

    const segSec = times.length >= 2 ? Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 1000)) : 1800;
    totalDurMin += segSec / 60;
    totalDistKm += distKm;

    if (trksegs.length > 1) {
      segments.push({
        id: `gpxseg_${Date.now()}_${idx}`,
        name: idx === 0 ? 'Разминка / Участок 1' : `Участок ${idx + 1}`,
        type: idx === 0 ? 'warmup' : (idx === trksegs.length - 1 ? 'cooldown' : 'interval'),
        durationSec: segSec,
        durationMin: Math.round((segSec / 60) * 10) / 10,
        distanceKm: Math.round(distKm * 100) / 100,
        hrAvg: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null,
        rpe: null
      });
    }
  });
  const finalGpxSegs = collapseShortIntervalRuns(segments);

  const startedAt = allTimes.length ? new Date(Math.min(...allTimes)).toISOString() : null;
  const dateStr = startedAt ? toLocalDateStr(new Date(startedAt)) : isoDaysAgo(0);
  const startTimeStr = startedAt ? toLocalTimeStr(new Date(startedAt)) : '08:00';
  const nameNode = doc.getElementsByTagName('name')[0];
  const rawGpxName = nameNode && nameNode.textContent ? nameNode.textContent.trim() : '';
  const sport = normalizeSportType(rawGpxName || 'Бег');

  const finalSec = Math.max(60, Math.round((totalDurMin || 30) * 60));
  const gpxDur = Math.max(1, Math.round(finalSec / 60));
  const hrZones = calcHrZonesFromSamples(allHrs, gpxDur);
  return [{
    id: 'gpx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    externalId: startedAt ? `gpx:${startedAt}` : null,
    startedAt: startedAt || buildStartedAt(dateStr, startTimeStr),
    date: dateStr,
    startTime: startTimeStr,
    sport,
    durationSec: finalSec,
    durationMin: gpxDur,
    distanceKm: Math.round(totalDistKm * 100) / 100,
    hrAvg: allHrs.length ? Math.round(allHrs.reduce((a, b) => a + b, 0) / allHrs.length) : null,
    hrMax: allHrs.length ? Math.max(...allHrs) : null,
    rpe: null,
    note: '',
    source: fileName,
    hrZones,
    segments: finalGpxSegs.length > 1 ? finalGpxSegs : []
  }];
};
