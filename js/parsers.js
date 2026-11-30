// === parsers.js: Парсеры файлов тренировок: бинарный FIT (с автокругами и интервалами), TCX, GPX, CSV ===

// Parse TCX / GPX / CSV (including <Lap> / <trkseg> segments)
async function handleFiles(fileList) {
  const mMan = document.getElementById('modal-manual');
  if (mMan) mMan.classList.add('hidden');
  const files = Array.from(fileList);
  if (!files.length) return;
  let importedCount = 0;
  let skippedDups = 0;
  let firstNewId = null;

  for (const file of files) {
    const ext = file.name.split('.').pop().toLowerCase();
    let parsed = [];

    if (ext === 'fit') {
      const buf = await file.arrayBuffer();
      parsed = parseFIT(buf, file.name);
    } else {
      const text = await file.text();
      if (ext === 'tcx' || (ext === 'xml' && text.includes('TrainingCenterDatabase'))) {
        parsed = parseTCX(text, file.name);
      } else if (ext === 'gpx' || text.includes('<gpx')) {
        parsed = parseGPX(text, file.name);
      } else if (ext === 'csv') {
        parsed = parseWorkoutCSV(text, file.name);
      }
    }

    if (parsed.length > 0) {
      for (const item of parsed) {
        const isDup = workouts.some(existing => {
          if (item.externalId && existing.externalId && item.externalId === existing.externalId) return true;
          if (item.startedAt && existing.startedAt) {
            const t1 = Date.parse(item.startedAt);
            const t2 = Date.parse(existing.startedAt);
            if (!isNaN(t1) && !isNaN(t2) && Math.abs(t1 - t2) <= 120000) return true;
            return false; // different start times on same day -> NOT a duplicate
          }
          return existing.date === item.date &&
            (existing.sport || '').toLowerCase() === (item.sport || '').toLowerCase() &&
            Math.abs((existing.durationMin || 0) - (item.durationMin || 0)) <= 1;
        });
        if (isDup) {
          skippedDups++;
          continue;
        }
        workouts.unshift(item);
        if (!firstNewId && calcSessionRpe(item) === null) firstNewId = item.id;
        importedCount++;
      }
    } else {
      showToast(`Не удалось распознать тренировки в файле ${file.name}`, 'error');
    }
  }

  if (importedCount > 0) {
    sortWorkoutsChrono(workouts);
    saveState();
    renderAll();
    showToast(`Импортировано тренировок: ${importedCount}${skippedDups ? ` (пропущено дублей: ${skippedDups})` : ''}. Заполните RPE!`, 'success');
    if (firstNewId) openRpeModal(firstNewId, { isNew: true });
  } else if (skippedDups > 0) {
    showToast(`Все тренировки из файла уже есть в журнале (пропущено дублей: ${skippedDups})`, 'info');
  }
}

// Binary Garmin/ANT+ FIT parser (sessions, laps/segments, and per-second HR records)
function parseFIT(arrayBuffer, fileName) {
  if (!arrayBuffer || arrayBuffer.byteLength < 14) return [];
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const headerSize = bytes[0];
  if (headerSize < 12 || headerSize > bytes.length) return [];
  const magic = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (magic !== '.FIT') return [];

  const dataSize = view.getUint32(4, true);
  const dataEnd = Math.min(bytes.length, headerSize + dataSize);
  let offset = headerSize;

  const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);
  const defs = {};
  const sessions = [];
  const laps = [];
  const records = [];
  let lastTimestamp = 0;

  const readFieldVal = (pos, size, baseType, littleEndian) => {
    const bt = baseType & 0x1F;
    // Multi-element array fields: only decode single scalar fields we need
    const typeSizes = { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 7: 1, 8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8 };
    const elemSize = typeSizes[bt] || 1;
    if (bt === 7) return null; // string (not needed for numeric metrics)
    if (size < elemSize || size > elemSize) return null;
    if (pos + elemSize > dataEnd) return null;
    switch (bt) {
      case 0: case 2: { const v = view.getUint8(pos); return v === 0xFF ? null : v; }
      case 1: { const v = view.getInt8(pos); return v === 0x7F ? null : v; }
      case 3: { const v = view.getInt16(pos, littleEndian); return v === 0x7FFF ? null : v; }
      case 4: { const v = view.getUint16(pos, littleEndian); return v === 0xFFFF ? null : v; }
      case 5: { const v = view.getInt32(pos, littleEndian); return v === 0x7FFFFFFF ? null : v; }
      case 6: { const v = view.getUint32(pos, littleEndian); return v === 0xFFFFFFFF ? null : v; }
      case 8: { const v = view.getFloat32(pos, littleEndian); return isNaN(v) ? null : v; }
      case 9: { const v = view.getFloat64(pos, littleEndian); return isNaN(v) ? null : v; }
      case 10: { const v = view.getUint8(pos); return v === 0 ? null : v; }
      case 11: { const v = view.getUint16(pos, littleEndian); return v === 0 ? null : v; }
      case 12: { const v = view.getUint32(pos, littleEndian); return v === 0 ? null : v; }
      default: return null;
    }
  };

  while (offset < dataEnd) {
    const hdr = bytes[offset++];
    const isCompressedTs = (hdr & 0x80) !== 0;

    if (!isCompressedTs && (hdr & 0x40) !== 0) {
      // Definition message
      const localMsgType = hdr & 0x0F;
      const hasDevFields = (hdr & 0x20) !== 0;
      if (offset + 5 > dataEnd) break;
      offset += 1; // reserved
      const arch = bytes[offset++]; // 0 = LE, 1 = BE
      const littleEndian = arch === 0;
      const globalMsgNum = view.getUint16(offset, littleEndian);
      offset += 2;
      const numFields = bytes[offset++];
      if (offset + numFields * 3 > dataEnd) break;
      const fields = [];
      for (let i = 0; i < numFields; i++) {
        fields.push({
          num: bytes[offset],
          size: bytes[offset + 1],
          baseType: bytes[offset + 2]
        });
        offset += 3;
      }
      let devBytes = 0;
      if (hasDevFields) {
        if (offset >= dataEnd) break;
        const numDev = bytes[offset++];
        if (offset + numDev * 3 > dataEnd) break;
        for (let i = 0; i < numDev; i++) {
          devBytes += bytes[offset + 1];
          offset += 3;
        }
      }
      defs[localMsgType] = { globalMsgNum, littleEndian, fields, devBytes };
    } else {
      // Data message (normal or compressed timestamp)
      const localMsgType = isCompressedTs ? ((hdr >> 5) & 0x03) : (hdr & 0x0F);
      const def = defs[localMsgType];
      if (!def) break;

      const row = {};
      if (isCompressedTs) {
        const timeOffset = hdr & 0x1F;
        const low5 = lastTimestamp & 0x1F;
        lastTimestamp = (lastTimestamp & ~0x1F) + timeOffset + (timeOffset < low5 ? 32 : 0);
        row[253] = lastTimestamp;
      }

      const needDecode = (def.globalMsgNum === 18 || def.globalMsgNum === 19 || def.globalMsgNum === 20);
      for (const f of def.fields) {
        if (offset + f.size > dataEnd) { offset = dataEnd; break; }
        if (needDecode || f.num === 253) {
          const val = readFieldVal(offset, f.size, f.baseType, def.littleEndian);
          if (val !== null) {
            row[f.num] = val;
            if (f.num === 253) lastTimestamp = val;
          }
        }
        offset += f.size;
      }
      offset += def.devBytes;

      if (def.globalMsgNum === 18) sessions.push(row);
      else if (def.globalMsgNum === 19) laps.push(row);
      else if (def.globalMsgNum === 20) records.push(row);
    }
  }

  const fitTsToDate = (ts) => (ts && ts > 0) ? new Date(FIT_EPOCH_MS + ts * 1000) : null;
  const fitSportMap = {
    1: 'Бег',
    2: 'Велосипед',
    5: 'Плавание',
    10: 'Силовая',
    11: 'Ходьба',
    17: 'Ходьба',
    41: 'Бег'
  };
  const fitIntensityMap = {
    0: { type: 'interval', label: 'Интервал' },
    1: { type: 'recovery', label: 'Восстановление' },
    2: { type: 'warmup', label: 'Разминка' },
    3: { type: 'cooldown', label: 'Заминка' },
    4: { type: 'recovery', label: 'Восстановление' },
    5: { type: 'interval', label: 'Интервал' }
  };

  const allHrs = records
    .map(r => r[3])
    .filter(v => v !== undefined && v > 30 && v < 230);

  const sess = sessions[0] || {};
  const rawFitRpe = sess[193];
  let fitRpe = null;
  if (rawFitRpe !== undefined && rawFitRpe !== null && !isNaN(Number(rawFitRpe))) {
    const numRpe = Number(rawFitRpe);
    const scaled = numRpe > 10 ? numRpe / 10 : numRpe;
    const rounded = Math.round(scaled);
    if (rounded >= 1 && rounded <= 10) fitRpe = rounded;
  }
  const startTs = sess[2] || (laps[0] && laps[0][2]) || (records[0] && records[0][253]) || null;
  const startDate = fitTsToDate(startTs);
  const startedAt = (startDate && !isNaN(startDate.getTime())) ? startDate.toISOString() : null;
  const dateStr = startedAt ? toLocalDateStr(startDate) : isoDaysAgo(0);
  const startTimeStr = startedAt ? toLocalTimeStr(startDate) : '08:00';
  const sport = sess[6] === 15 ? 'Эллипс' : normalizeSportType(fitSportMap[sess[5]] || 'Бег');

  // 1. Extract raw FIT Lap messages (msg 19) with trigger & intensity metadata
  const extractedLaps = [];
  let lapsTotalSec = 0;
  let lapsTotalDistM = 0;
  laps.forEach((lap) => {
    const tSec = ((lap[8] || lap[7] || 0) / 1000);
    const dMeters = (lap[9] || 0) / 100;
    if (tSec <= 0) return;
    lapsTotalSec += tSec;
    lapsTotalDistM += dMeters;

    let lapHr = (lap[15] && lap[15] > 30 && lap[15] < 230) ? lap[15] : null;
    if (lapHr === null && lap[2] && records.length) {
      const lapStart = lap[2];
      const lapEnd = lapStart + Math.round(tSec);
      const lHrs = records
        .filter(r => r[253] >= lapStart && r[253] <= lapEnd && r[3] > 30 && r[3] < 230)
        .map(r => r[3]);
      if (lHrs.length) lapHr = Math.round(lHrs.reduce((a, b) => a + b, 0) / lHrs.length);
    }

    extractedLaps.push({
      tSec,
      dMeters,
      hrAvg: lapHr,
      intensity: lap[23], // 0=active, 1=rest, 2=warmup, 3=cooldown, 4=recovery, 5=interval
      trigger: lap[24]    // 0=manual, 1=time, 2=distance, 7=session_end
    });
  });

  // 2. Merge auto-laps (distance=2 / time=1) into surrounding manual/structured segments
  const hasTriggerMeta = extractedLaps.some(l => l.trigger !== undefined && l.trigger !== null);
  const isApproxFixedAutoDist = (dM) => (
    (dM >= 980 && dM <= 1020) ||   // 1 km auto-lap
    (dM >= 1590 && dM <= 1630)     // 1 mile auto-lap
  );
  const allNonLastLookAuto = !hasTriggerMeta && extractedLaps.length >= 2 &&
    extractedLaps.slice(0, -1).every(l => isApproxFixedAutoDist(l.dMeters) && (!l.intensity || l.intensity === 0));

  const isAutoLap = (l) => {
    const hasStructuredIntensity = (l.intensity !== undefined && l.intensity !== null && l.intensity !== 0);
    if (hasStructuredIntensity) return false;
    if (hasTriggerMeta) return l.trigger === 2 || l.trigger === 1;
    return allNonLastLookAuto;
  };

  const mergedLaps = [];
  let bucket = null;
  const flushBucket = () => {
    if (!bucket) return;
    mergedLaps.push({
      tSec: bucket.tSec,
      dMeters: bucket.dMeters,
      hrAvg: bucket.hrDur > 0 ? Math.round(bucket.hrWeighted / bucket.hrDur) : null,
      intensity: bucket.intensity
    });
    bucket = null;
  };

  extractedLaps.forEach((l, idx) => {
    if (!bucket) {
      bucket = { tSec: 0, dMeters: 0, hrWeighted: 0, hrDur: 0, intensity: l.intensity };
    }
    bucket.tSec += l.tSec;
    bucket.dMeters += l.dMeters;
    if (l.hrAvg !== null) {
      bucket.hrWeighted += l.hrAvg * l.tSec;
      bucket.hrDur += l.tSec;
    }
    if (l.intensity !== undefined && l.intensity !== null && l.intensity !== 0) {
      bucket.intensity = l.intensity;
    }
    // Flush on manual/structured boundary or on the final lap
    if (!isAutoLap(l) || idx === extractedLaps.length - 1) {
      flushBucket();
    }
  });

  // 3. Auto-classify manual segments (Интервал vs Восстановление) by pace & HR contrast
  const nMerged = mergedLaps.length;
  const speeds = mergedLaps.map(l => (l.dMeters >= 50 && l.tSec >= 10) ? (l.dMeters / l.tSec) : null);
  const validSpeeds = speeds.filter(v => v !== null);
  const validHrs = mergedLaps.map(l => l.hrAvg).filter(v => v !== null);
  const hasSpeedContrast = validSpeeds.length >= 2 && (Math.max(...validSpeeds) / Math.min(...validSpeeds) >= 1.22);
  const speedThreshold = hasSpeedContrast ? (Math.max(...validSpeeds) * 0.55 + Math.min(...validSpeeds) * 0.45) : null;
  const hasHrContrast = !hasSpeedContrast && validHrs.length >= 2 && (Math.max(...validHrs) - Math.min(...validHrs) >= 14);
  const hrThreshold = hasHrContrast ? ((Math.max(...validHrs) + Math.min(...validHrs)) / 2) : null;

  let intervalCounter = 0;
  let recoveryCounter = 0;
  const rawSegments = mergedLaps.map((lap, idx) => {
    const intInfo = fitIntensityMap[lap.intensity];
    let segType = 'steady';
    let segName = `Отсечка ${idx + 1}`;

    if (nMerged > 1) {
      if (intInfo && lap.intensity !== 0) {
        segType = intInfo.type;
        if (segType === 'interval') { intervalCounter++; segName = `Интервал ${intervalCounter}`; }
        else if (segType === 'recovery') { recoveryCounter++; segName = `Восстановление ${recoveryCounter}`; }
        else if (segType === 'warmup') segName = 'Разминка';
        else if (segType === 'cooldown') segName = 'Заминка';
        else segName = `${intInfo.label} ${idx + 1}`;
      } else if (hasSpeedContrast || hasHrContrast) {
        const isFast = hasSpeedContrast
          ? (speeds[idx] !== null && speeds[idx] >= speedThreshold)
          : (lap.hrAvg !== null && lap.hrAvg >= hrThreshold);
        if (idx === 0 && !isFast && nMerged >= 3) {
          segType = 'warmup';
          segName = 'Разминка';
        } else if (idx === nMerged - 1 && !isFast && nMerged >= 3) {
          segType = 'cooldown';
          segName = 'Заминка';
        } else if (isFast) {
          segType = 'interval';
          intervalCounter++;
          segName = `Интервал ${intervalCounter}`;
        } else {
          segType = 'recovery';
          recoveryCounter++;
          segName = `Восстановление ${recoveryCounter}`;
        }
      } else if (idx === 0 && nMerged >= 3) {
        segType = 'warmup';
        segName = 'Разминка';
      } else if (idx === nMerged - 1 && nMerged >= 3) {
        segType = 'cooldown';
        segName = 'Заминка';
      } else {
        segType = 'steady';
        segName = `Отсечка ${idx + 1}`;
      }
    }

    return {
      id: `fitseg_${Date.now()}_${idx}`,
      name: segName,
      type: segType,
      durationSec: Math.round(lap.tSec),
      durationMin: Math.round((lap.tSec / 60) * 10) / 10,
      distanceKm: Math.round((lap.dMeters / 1000) * 100) / 100,
      hrAvg: lap.hrAvg,
      rpe: null
    };
  });

  const finalSegments = collapseShortIntervalRuns(rawSegments);

  let totalSec = ((sess[8] || sess[7] || 0) / 1000) || lapsTotalSec;
  if (totalSec <= 0 && records.length >= 2) {
    const firstT = records.find(r => r[253])?.[253];
    const lastT = [...records].reverse().find(r => r[253])?.[253];
    if (firstT && lastT && lastT > firstT) totalSec = lastT - firstT;
  }
  if (totalSec <= 0) return [];

  let totalDistM = ((sess[9] || 0) / 100) || lapsTotalDistM;
  if (totalDistM <= 0 && records.length) {
    const lastDist = [...records].reverse().find(r => r[5] !== undefined)?.[5];
    if (lastDist) totalDistM = lastDist / 100;
  }

  const durM = Math.max(1, Math.round(totalSec / 60));
  const sessHrAvg = (sess[16] && sess[16] > 30 && sess[16] < 230) ? sess[16] : null;
  const sessHrMax = (sess[17] && sess[17] > 30 && sess[17] < 230) ? sess[17] : null;
  const hrAvg = sessHrAvg || (allHrs.length ? Math.round(allHrs.reduce((a, b) => a + b, 0) / allHrs.length) : null);
  const hrMax = sessHrMax || (allHrs.length ? Math.max(...allHrs) : null);
  const hrZones = calcHrZonesFromSamples(allHrs, durM);

  return [{
    id: 'fit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    externalId: startedAt ? `fit:${startedAt}` : null,
    startedAt: startedAt || buildStartedAt(dateStr, startTimeStr),
    date: dateStr,
    startTime: startTimeStr,
    sport,
    durationSec: Math.round(totalSec),
    durationMin: durM,
    distanceKm: Math.round((totalDistM / 1000) * 100) / 100,
    hrAvg,
    hrMax,
    rpe: fitRpe,
    rpeMode: fitRpe !== null ? 'overall' : undefined,
    note: '',
    source: fileName,
    hrZones,
    segments: finalSegments.length > 1 ? finalSegments : []
  }];
}

function parseTCX(xmlText, fileName) {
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
        .map(n => parseInt(getTags(n, 'Value')[0]?.textContent || '', 10))
        .filter(v => !isNaN(v) && v > 30 && v < 230);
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
      const times = getTags(act, 'Time').map(n => Date.parse(n.textContent)).filter(t => !isNaN(t));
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
}

function parseGPX(xmlText, fileName) {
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
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseWorkoutCSV(csvText, fileName) {
  const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(sep).map(h => h.trim().toLowerCase().replace(/"/g, ''));

  const findCol = (keys) => headers.findIndex(h => keys.some(k => h.includes(k)));
  const idxDate = findCol(['date', 'start', 'time', 'дата']);
  const idxSport = findCol(['type', 'sport', 'activity', 'тип']);
  const idxDur = findCol(['sporttime', 'duration', 'time', 'длительн']);
  const idxDist = findCol(['distance', 'дистанц']);
  const idxHrAvg = findCol(['avghr', 'avg_hr', 'heart', 'пульс']);

  const results = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map(c => c.trim().replace(/"/g, ''));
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
      hrMax: hrAvg ? Math.min(profile.hrMax, hrAvg + 18) : null,
      rpe: null,
      note: '',
      source: fileName,
      segments: []
    });
  }
  return results;
}

// Analytics Calculations
