// === parsers-fit.js: Бинарный парсер FIT (сессии, круги/отсечки, пульсовые записи в секунду) ===

window.parseFIT = function (arrayBuffer, fileName) {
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
    const typeSizes = { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 7: 1, 8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8 };
    const elemSize = typeSizes[bt] || 1;
    if (bt === 7) return null;
    if (size < elemSize || size > elemSize) return null;
    if (pos + elemSize > dataEnd) return null;
    switch (bt) {
    case 0: case 2: { const v = view.getUint8(pos); return v === 0xFF ? null : v; }
    case 1: { const v = view.getInt8(pos); return v === 0x7F ? null : v; }
    case 3: { const v = view.getUint16(pos, littleEndian !== false); return v === 0xFFFF ? null : v; }
    case 4: { const v = view.getInt16(pos, littleEndian !== false); return v === 0x7FFF ? null : v; }
    case 5: { const v = view.getUint32(pos, littleEndian !== false); return v === 0xFFFFFFFF ? null : v; }
    case 6: { const v = view.getInt32(pos, littleEndian !== false); return v === 0x7FFFFFFF ? null : v; }
    case 8: { const v = view.getUint32(pos, littleEndian !== false); return v === 0xFFFFFFFF ? null : v * 1000; }
    case 9: { const v = view.getFloat64(pos, littleEndian !== false); return isNaN(v) ? null : v; }
    case 10: { const v = view.getUint8(pos); return v === 0xFF ? null : v; }
    case 11: { const v = view.getInt16(pos, littleEndian !== false); return v === 0x7FFF ? null : v; }
    case 12: { const v = view.getUint32(pos, littleEndian !== false); return v === 0xFFFFFFFF ? null : v; }
    case 13: { const v = view.getUint8(pos); return v === 0xFF ? null : v; }
    case 14: { const v = view.getFloat64(pos, littleEndian !== false); return isNaN(v) ? null : v * 1000; }
    case 15: { const v = view.getFloat32(pos, littleEndian !== false); return isNaN(v) ? null : v * 1000; }
    default: return null;
    }
  };

  const fitTsToDate = (ts) => {
    if (!ts && ts !== 0) return null;
    return new Date(FIT_EPOCH_MS + ts * 1000);
  };

  while (offset < dataEnd) {
    const hdr = bytes[offset++];
    const isCompressedTs = (hdr & 0x80) !== 0;

    if (!isCompressedTs && (hdr & 0x40) !== 0) {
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

  const fitSportMap = { 1: 'Бег', 2: 'Велосипед', 5: 'Плавание', 10: 'Силовая', 11: 'Ходьба', 17: 'Ходьба', 41: 'Бег' };
  const fitIntensityMap = { 0: null, 1: { type: 'steady', label: 'Активно' }, 2: { type: 'warmup', label: 'Разминка' }, 3: { type: 'cooldown', label: 'Заминка' }, 4: { type: 'recovery', label: 'Восстановление' }, 5: { type: 'interval', label: 'Интервал' } };

  const allHrs = records
    .map((r) => r[3])
    .filter((v) => v !== undefined && v > 30 && v < 230);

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
        .filter((r) => r[253] >= lapStart && r[253] <= lapEnd && r[3] > 30 && r[3] < 230)
        .map((r) => r[3]);
      if (lHrs.length) lapHr = Math.round(lHrs.reduce((a, b) => a + b, 0) / lHrs.length);
    }

    extractedLaps.push({
      tSec,
      dMeters,
      hrAvg: lapHr,
      intensity: lap[23],
      trigger: lap[24]
    });
  });

  // 2. Merge auto-laps (distance=2 / time=1) into surrounding manual/structured segments
  const hasTriggerMeta = extractedLaps.some((l) => l.trigger !== undefined && l.trigger !== null);
  const isApproxFixedAutoDist = (dM) => (
    (dM >= 980 && dM <= 1020) ||
    (dM >= 1590 && dM <= 1630)
  );
  const allNonLastLookAuto = !hasTriggerMeta && extractedLaps.length >= 2 &&
    extractedLaps.slice(0, -1).every((l) => isApproxFixedAutoDist(l.dMeters) && (!l.intensity || l.intensity === 0));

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
    if (!isAutoLap(l) || idx === extractedLaps.length - 1) {
      flushBucket();
    }
  });

  // 3. Auto-classify manual segments (Интервал vs Восстановление) by pace & HR contrast
  const nMerged = mergedLaps.length;
  const speeds = mergedLaps.map((l) => (l.dMeters >= 50 && l.tSec >= 10) ? (l.dMeters / l.tSec) : null);
  const validSpeeds = speeds.filter((v) => v !== null);
  const validHrs = mergedLaps.map((l) => l.hrAvg).filter((v) => v !== null);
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
    const firstT = records.find((r) => r[253])?.[253];
    const lastT = [...records].reverse().find((r) => r[253])?.[253];
    if (firstT && lastT && lastT > firstT) totalSec = lastT - firstT;
  }
  if (totalSec <= 0) return [];

  let totalDistM = ((sess[9] || 0) / 100) || lapsTotalDistM;
  if (totalDistM <= 0 && records.length) {
    const lastDist = [...records].reverse().find((r) => r[5] !== undefined)?.[5];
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
};
