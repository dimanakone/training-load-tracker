const zlib = require('zlib');

async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await fetch(url, ctrl ? { ...options, signal: ctrl.signal } : options);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildServiceHeaders(serviceKey, extra = {}) {
  const h = { apikey: serviceKey, ...extra };
  if (!String(serviceKey).startsWith('sb_secret_')) {
    h.Authorization = `Bearer ${serviceKey}`;
  }
  return h;
}

function mapIntervalsSport(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('run')) return 'Бег';
  if (t.includes('ride') || t.includes('cycling')) return 'Велосипед';
  if (t.includes('walk') || t.includes('hike')) return 'Ходьба';
  if (t.includes('swim')) return 'Плавание';
  if (t.includes('weight') || t.includes('strength') || t.includes('crossfit')) return 'Силовая';
  if (t.includes('elliptical')) return 'Эллипс';
  return 'Другое';
}

function mapIntervalType(iv, idx, total) {
  const t = String(iv.type || iv.label || '').toUpperCase();
  if (t.includes('WARMUP')) return 'warmup';
  if (t.includes('COOLDOWN')) return 'cooldown';
  if (t.includes('RECOVERY') || t.includes('REST')) return 'recovery';
  if (t.includes('WORK')) return 'interval';
  if (idx === 0 && total >= 3) return 'warmup';
  if (idx === total - 1 && total >= 3) return 'cooldown';
  return 'steady';
}

function buildAuthHeader(storedToken) {
  if (String(storedToken).startsWith('apikey:')) {
    const rawKey = storedToken.slice('apikey:'.length);
    return 'Basic ' + Buffer.from(`API_KEY:${rawKey}`).toString('base64');
  }
  return `Bearer ${storedToken}`;
}

async function refreshIntervalsOAuth(integration, userId, supabaseUrl, serviceKey) {
  const refreshToken = String(integration && integration.refresh_token || '').trim();
  const clientId = process.env.INTERVALS_CLIENT_ID;
  const clientSecret = process.env.INTERVALS_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) return null;

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: refreshToken
  });
  const resp = await fetch('https://intervals.icu/api/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  if (!resp.ok) return null;
  const tokenData = await resp.json().catch(() => null);
  if (!tokenData || !tokenData.access_token) return null;

  const expiresIn = Number(tokenData.expires_in);
  const expiresAt = Number.isFinite(expiresIn) && expiresIn > 0
    ? Math.floor(Date.now() / 1000) + Math.floor(expiresIn)
    : (tokenData.expires_at ? Number(tokenData.expires_at) : 0);
  const nextRefreshToken = String(tokenData.refresh_token || refreshToken);
  const saveResp = await fetch(
    `${supabaseUrl}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(userId)}&provider=eq.intervals`,
    {
      method: 'PATCH',
      headers: buildServiceHeaders(serviceKey, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        access_token: tokenData.access_token,
        refresh_token: nextRefreshToken,
        expires_at: expiresAt,
        updated_at: new Date().toISOString()
      })
    }
  );
  if (!saveResp.ok) return null;
  return {
    ...integration,
    access_token: tokenData.access_token,
    refresh_token: nextRefreshToken,
    expires_at: expiresAt
  };
}

async function getSupabaseUser(accessToken, supabaseUrl, serviceKey) {
  if (!accessToken || !supabaseUrl || !serviceKey) return null;
  const resp = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: serviceKey
    }
  });
  if (!resp.ok) return null;
  return await resp.json();
}

// Auto-collapse consecutive short interval pairs (work + recovery <= 150s / 2:30, >= 2 consecutive pairs)
// Also absorbs a single trailing short work interval (5..90s) before cooldown/end
function collapseShortIntervalPairsServer(rawSegs, actId) {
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
          id: `icu_segblk_${actId}_${i + 1}`,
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

function extractFitSegmentsFromBuffer(rawBuf, actId, zoneThresholds = [94, 113, 132, 150, 169]) {
  if (!rawBuf || rawBuf.length < 14) return null;
  let buf = rawBuf;
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try { buf = zlib.gunzipSync(buf); } catch (e) { return null; }
  }
  if (buf.length < 14) return null;
  const headerSize = buf[0];
  if (headerSize < 12 || headerSize > buf.length) return null;
  if (buf.slice(8, 12).toString('ascii') !== '.FIT') return null;

  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const view = new DataView(ab);
  const bytes = new Uint8Array(ab);
  const dataSize = view.getUint32(4, true);
  const dataEnd = Math.min(bytes.length, headerSize + dataSize);
  let offset = headerSize;

  const defs = {};
  const sessions = [];
  const laps = [];
  const records = [];
  let lastTimestamp = 0;

  const readFieldVal = (pos, size, baseType, littleEndian) => {
    const bt = baseType & 0x1F;
    const typeSizes = { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 7: 1, 8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8 };
    const elemSize = typeSizes[bt] || 1;
    if (bt === 7 || size < elemSize || size > elemSize || pos + elemSize > dataEnd) return null;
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
      const localMsgType = hdr & 0x0F;
      const hasDevFields = (hdr & 0x20) !== 0;
      if (offset + 5 > dataEnd) break;
      offset += 1;
      const littleEndian = bytes[offset++] === 0;
      const globalMsgNum = view.getUint16(offset, littleEndian);
      offset += 2;
      const numFields = bytes[offset++];
      if (offset + numFields * 3 > dataEnd) break;
      const fields = [];
      for (let i = 0; i < numFields; i++) {
        fields.push({ num: bytes[offset], size: bytes[offset + 1], baseType: bytes[offset + 2] });
        offset += 3;
      }
      let devBytes = 0;
      if (hasDevFields) {
        if (offset >= dataEnd) break;
        const numDev = bytes[offset++];
        if (offset + numDev * 3 > dataEnd) break;
        for (let i = 0; i < numDev; i++) { devBytes += bytes[offset + 1]; offset += 3; }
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

  const sess = sessions[0] || {};
  const rawFitRpe = sess[193];
  let fitRpe = null;
  if (rawFitRpe !== undefined && rawFitRpe !== null && !isNaN(Number(rawFitRpe))) {
    const numRpe = Number(rawFitRpe);
    const scaled = numRpe > 10 ? numRpe / 10 : numRpe;
    const rounded = Math.round(scaled);
    if (rounded >= 1 && rounded <= 10) fitRpe = rounded;
  }
  const allHrs = records.map(r => r[3]).filter(v => v !== undefined && v > 30 && v < 230);
  const fitHrAvg = (sess[16] && sess[16] > 30 && sess[16] < 230)
    ? Math.round(sess[16])
    : (allHrs.length ? Math.round(allHrs.reduce((a, b) => a + b, 0) / allHrs.length) : null);
  const fitHrMax = (sess[17] && sess[17] > 30 && sess[17] < 230)
    ? Math.round(sess[17])
    : (allHrs.length ? Math.max(...allHrs) : null);

  const calcZones = (durMinVal) => {
    if (!allHrs.length || !durMinVal) return null;
    const z = Array.isArray(zoneThresholds) && zoneThresholds.length === 5 ? zoneThresholds : [94, 113, 132, 150, 169];
    const counts = [0, 0, 0, 0, 0];
    for (const hr of allHrs) {
      if (hr >= z[4]) counts[4]++;
      else if (hr >= z[3]) counts[3]++;
      else if (hr >= z[2]) counts[2]++;
      else if (hr >= z[1]) counts[1]++;
      else if (hr >= z[0]) counts[0]++;
    }
    return counts.map(c => Math.round((c / allHrs.length) * durMinVal * 10) / 10);
  };

  const sessTimerSec = Math.round((sess[8] || 0) / 1000);
  const sessElapsedSec = Math.round((sess[7] || 0) / 1000);
  const sessDurationSec = sessTimerSec > 0 ? sessTimerSec : sessElapsedSec;
  const sessDistKm = Math.round(((sess[9] || 0) / 100000) * 100) / 100;

  if (!laps.length) {
    const sMin = sessDurationSec > 0 ? Math.max(1, Math.round(sessDurationSec / 60)) : 0;
    return {
      segments: [],
      fitDurationSec: sessDurationSec,
      fitDistanceKm: sessDistKm,
      fitHrAvg,
      fitHrMax,
      fitHrZones: calcZones(sMin),
      fitRpe
    };
  }

  const extractedLaps = [];
  laps.forEach((lap) => {
    const tSec = ((lap[8] || lap[7] || 0) / 1000);
    const dMeters = (lap[9] || 0) / 100;
    if (tSec <= 0) return;
    let lapHr = (lap[15] && lap[15] > 30 && lap[15] < 230) ? lap[15] : null;
    if (lapHr === null && lap[2] && records.length) {
      const lapStart = lap[2];
      const lapEnd = lapStart + Math.round(tSec);
      const lHrs = records.filter(r => r[253] >= lapStart && r[253] <= lapEnd && r[3] > 30 && r[3] < 230).map(r => r[3]);
      if (lHrs.length) lapHr = Math.round(lHrs.reduce((a, b) => a + b, 0) / lHrs.length);
    }
    extractedLaps.push({ tSec, dMeters, hrAvg: lapHr, intensity: lap[23], trigger: lap[24] });
  });

  const lapsSumSec = Math.round(extractedLaps.reduce((s, l) => s + l.tSec, 0));
  const fitDurationSec = sessDurationSec > 0 ? sessDurationSec : lapsSumSec;
  const fitDistanceKm = Math.round((extractedLaps.reduce((s, l) => s + l.dMeters, 0) / 1000) * 100) / 100;
  const fitHrZones = calcZones(Math.max(1, Math.round(fitDurationSec / 60)));
  if (extractedLaps.length <= 1) return { segments: [], fitDurationSec, fitDistanceKm, fitHrAvg, fitHrMax, fitHrZones, fitRpe };

  const hasTriggerMeta = extractedLaps.some(l => l.trigger !== undefined && l.trigger !== null);
  const isApproxFixedAutoDist = (dM) => (dM >= 980 && dM <= 1020) || (dM >= 1590 && dM <= 1630);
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
    if (!bucket) bucket = { tSec: 0, dMeters: 0, hrWeighted: 0, hrDur: 0, intensity: l.intensity };
    bucket.tSec += l.tSec;
    bucket.dMeters += l.dMeters;
    if (l.hrAvg !== null) {
      bucket.hrWeighted += l.hrAvg * l.tSec;
      bucket.hrDur += l.tSec;
    }
    if (l.intensity !== undefined && l.intensity !== null && l.intensity !== 0) bucket.intensity = l.intensity;
    if (!isAutoLap(l) || idx === extractedLaps.length - 1) flushBucket();
  });

  if (mergedLaps.length <= 1) return { segments: [], fitDurationSec, fitDistanceKm, fitHrAvg, fitHrMax, fitHrZones, fitRpe };

  const fitIntensityMap = {
    0: { type: 'interval', label: 'Интервал' },
    1: { type: 'recovery', label: 'Восстановление' },
    2: { type: 'warmup', label: 'Разминка' },
    3: { type: 'cooldown', label: 'Заминка' },
    4: { type: 'recovery', label: 'Восстановление' },
    5: { type: 'interval', label: 'Интервал' }
  };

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
  const segments = mergedLaps.map((lap, idx) => {
    const intInfo = fitIntensityMap[lap.intensity];
    let segType = 'steady';
    let segName = `Отсечка ${idx + 1}`;
    if (intInfo && lap.intensity !== 0) {
      segType = intInfo.type;
      if (segType === 'interval') { intervalCounter++; segName = `Интервал ${intervalCounter}`; }
      else if (segType === 'recovery') { recoveryCounter++; segName = `Восстановление ${recoveryCounter}`; }
      else if (segType === 'warmup') segName = 'Разминка';
      else if (segType === 'cooldown') segName = 'Заминка';
      else segName = `${intInfo.label} ${idx + 1}`;
    } else if (hasSpeedContrast || hasHrContrast) {
      const isFast = hasSpeedContrast ? (speeds[idx] !== null && speeds[idx] >= speedThreshold) : (lap.hrAvg !== null && lap.hrAvg >= hrThreshold);
      if (idx === 0 && !isFast && nMerged >= 3) { segType = 'warmup'; segName = 'Разминка'; }
      else if (idx === nMerged - 1 && !isFast && nMerged >= 3) { segType = 'cooldown'; segName = 'Заминка'; }
      else if (isFast) { segType = 'interval'; intervalCounter++; segName = `Интервал ${intervalCounter}`; }
      else { segType = 'recovery'; recoveryCounter++; segName = `Восстановление ${recoveryCounter}`; }
    } else if (idx === 0 && nMerged >= 3) { segType = 'warmup'; segName = 'Разминка'; }
    else if (idx === nMerged - 1 && nMerged >= 3) { segType = 'cooldown'; segName = 'Заминка'; }

    return {
      id: `icu_fitseg_${actId}_${idx + 1}`,
      name: segName,
      type: segType,
      durationSec: Math.round(lap.tSec),
      durationMin: Math.round((lap.tSec / 60) * 10) / 10,
      distanceKm: Math.round((lap.dMeters / 1000) * 100) / 100,
      hrAvg: lap.hrAvg,
      rpe: null
    };
  });
  const finalSegments = collapseShortIntervalPairsServer(segments, actId);
  return { segments: finalSegments, fitDurationSec, fitDistanceKm, fitHrAvg, fitHrMax, fitHrZones, fitRpe };
}

module.exports = async (req, res) => {
  const supabaseUrl = process.env.SUPABASE_URL || 'https://xfjkddggepfgjtlceuvj.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' });

  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const user = await getSupabaseUser(token, supabaseUrl, serviceKey);
  if (!user || !user.id) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const intResp = await fetch(
      `${supabaseUrl}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(user.id)}&provider=eq.intervals&select=*`,
      { headers: buildServiceHeaders(serviceKey) }
    );
    const rows = await intResp.json();
    const integration = Array.isArray(rows) ? rows[0] : null;
    if (!integration) return res.status(200).json({ connected: false, workouts: [], wellness: [] });
    if (req.query.status === '1') return res.status(200).json({ connected: true, athleteId: integration.athlete_id });

    let activeIntegration = integration;
    const expiresAt = Number(integration.expires_at || 0);
    if (
      !String(integration.access_token || '').startsWith('apikey:') &&
      expiresAt > 0 &&
      expiresAt * 1000 <= Date.now() + 5 * 60 * 1000
    ) {
      const refreshed = await refreshIntervalsOAuth(integration, user.id, supabaseUrl, serviceKey);
      if (refreshed) activeIntegration = refreshed;
    }
    let icuAuth = buildAuthHeader(activeIntegration.access_token);
    const parsedDays = parseInt(req.query.days ?? '30', 10);
    const days = isNaN(parsedDays) ? 30 : Math.min(365, Math.max(0, parsedDays));
    const zonesRaw = String(req.query.zones || '').split(',').map(v => parseInt(v, 10)).filter(n => !isNaN(n) && n > 30 && n < 230);
    const zoneThresholds = zonesRaw.length === 5 ? zonesRaw : [94, 113, 132, 150, 169];
    const newest = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    let oldest = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    if (req.query.oldest !== undefined && req.query.oldest !== '') {
      const rawOldest = String(req.query.oldest).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawOldest) || isNaN(Date.parse(rawOldest + 'T00:00:00Z'))) {
        return res.status(400).json({ error: 'Invalid oldest date format (expected YYYY-MM-DD)' });
      }
      oldest = rawOldest;
    }
    const knownSet = new Set(
      String(req.query.known || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    );

    // Обогащение FIT/интервалами по каждой активности не должно превышать
    // лимит времени serverless-функции, иначе весь запрос умрёт по таймауту
    const syncDeadline = Date.now() + 8000;

    let [actResp, wellResp] = await Promise.all([
      fetchWithTimeout(`https://intervals.icu/api/v1/athlete/0/activities?oldest=${oldest}&newest=${newest}`, { headers: { Authorization: icuAuth } }, 5000),
      fetchWithTimeout(`https://intervals.icu/api/v1/athlete/0/wellness?oldest=${oldest}&newest=${newest}`, { headers: { Authorization: icuAuth } }, 5000)
    ]);
    if (actResp.status === 401 || actResp.status === 403 || wellResp.status === 401 || wellResp.status === 403) {
      const refreshed = await refreshIntervalsOAuth(activeIntegration, user.id, supabaseUrl, serviceKey);
      if (refreshed) {
        activeIntegration = refreshed;
        icuAuth = buildAuthHeader(activeIntegration.access_token);
        [actResp, wellResp] = await Promise.all([
          fetchWithTimeout(`https://intervals.icu/api/v1/athlete/0/activities?oldest=${oldest}&newest=${newest}`, { headers: { Authorization: icuAuth } }, 5000),
          fetchWithTimeout(`https://intervals.icu/api/v1/athlete/0/wellness?oldest=${oldest}&newest=${newest}`, { headers: { Authorization: icuAuth } }, 5000)
        ]);
      }
    }
    if (actResp.status === 401 || actResp.status === 403 || wellResp.status === 401 || wellResp.status === 403) {
      return res.status(401).json({ connected: false, error: 'Intervals.icu authorization expired or revoked' });
    }

    const failedParts = [];
    if (!actResp.ok) failedParts.push(`activities (${actResp.status})`);
    if (!wellResp.ok) failedParts.push(`wellness (${wellResp.status})`);
    if (failedParts.length > 0) {
      console.error('Intervals.icu upstream error:', failedParts.join(', '));
      return res.status(502).json({
        connected: true,
        error: `Ошибка загрузки из Intervals.icu: ${failedParts.join(', ')}`,
        failedParts
      });
    }

    const activities = await actResp.json();
    const wellnessRaw = await wellResp.json();

    const mergeAutoLaps = (segs) => {
      if (!Array.isArray(segs) || segs.length <= 1) return segs || [];
      const isAutoKm = (s) => s.type === 'steady' && s.distanceKm >= 0.95 && s.distanceKm <= 1.05;
      const out = [];
      for (const seg of segs) {
        const prev = out[out.length - 1];
        if (prev && isAutoKm(prev) && isAutoKm(seg) && (!prev.hrAvg || !seg.hrAvg || Math.abs(prev.hrAvg - seg.hrAvg) <= 8)) {
          const totalSec = (prev.durationSec || 0) + (seg.durationSec || 0);
          const w1 = prev.durationSec || 1;
          const w2 = seg.durationSec || 1;
          prev.durationSec = totalSec;
          prev.durationMin = Math.max(1, Math.round(totalSec / 60));
          prev.distanceKm = Math.round(((prev.distanceKm || 0) + (seg.distanceKm || 0)) * 100) / 100;
          if (prev.hrAvg && seg.hrAvg) prev.hrAvg = Math.round((prev.hrAvg * w1 + seg.hrAvg * w2) / (w1 + w2));
          prev.name = 'Основная часть';
        } else {
          out.push({ ...seg });
        }
      }
      return out.length > 1 ? out : [];
    };

    const validActs = Array.isArray(activities) ? activities.filter(a => a && a.id && !knownSet.has(String(a.id))) : [];
    const mappedWorkouts = [];
    const batchSize = 5;
    for (let start = 0; start < validActs.length; start += batchSize) {
      const slice = validActs.slice(start, start + batchSize);
      const batchResults = await Promise.all(slice.map(async (a, offset) => {
        const idxGlobal = start + offset;
        const dtLocal = String(a.start_date_local || '').slice(0, 10);
        const timeLocal = String(a.start_date_local || '').slice(11, 16);
        const durSec = Math.round(Number(a.recording_time || a.moving_time || a.elapsed_time || 0));
        const distKm = a.distance ? Math.round((Number(a.distance) / 1000) * 100) / 100 : 0;

        let segments = [];
        let fitParsed = null;
        if (idxGlobal < 25 && a.id && Date.now() < syncDeadline) {
          // 1) Prefer original FIT file so lap_trigger distinguishes manual laps vs auto-laps!
          try {
            const fileResp = await fetchWithTimeout(`https://intervals.icu/api/v1/activity/${a.id}/file`, { headers: { Authorization: icuAuth } }, 2500);
            if (fileResp.ok) {
              const rawBuf = Buffer.from(await fileResp.arrayBuffer());
              fitParsed = extractFitSegmentsFromBuffer(rawBuf, a.id, zoneThresholds);
            }
          } catch (e) {}

          if (fitParsed && Array.isArray(fitParsed.segments)) {
            segments = fitParsed.segments;
          } else {
            // 2) Fallback to Intervals.icu /intervals endpoint
            try {
              const ivResp = await fetchWithTimeout(`https://intervals.icu/api/v1/activity/${a.id}/intervals`, { headers: { Authorization: icuAuth } }, 2000);
              if (ivResp.ok) {
                const ivData = await ivResp.json();
                const ivList = Array.isArray(ivData) ? ivData : (ivData && Array.isArray(ivData.icu_intervals) ? ivData.icu_intervals : []);
                if (ivList.length > 1) {
                  const rawSegs = ivList.map((iv, idx) => {
                    const sSec = Math.round(Number(iv.moving_time || iv.elapsed_time || 0));
                    return {
                      id: `icu_seg_${a.id}_${idx + 1}`,
                      name: iv.label || `Отрезок ${idx + 1}`,
                      type: mapIntervalType(iv, idx, ivList.length),
                      durationSec: sSec,
                      durationMin: Math.max(1, Math.round(sSec / 60)),
                      distanceKm: iv.distance ? Math.round((Number(iv.distance) / 1000) * 100) / 100 : 0,
                      hrAvg: iv.average_heartrate ? Math.round(iv.average_heartrate) : null,
                      rpe: null
                    };
                  });
                  segments = collapseShortIntervalPairsServer(mergeAutoLaps(rawSegs), a.id);
                }
              }
            } catch (e) {}
          }
        }

        const finalDurSec = (fitParsed && fitParsed.fitDurationSec > 0) ? fitParsed.fitDurationSec : durSec;
        const finalDurMin = Math.max(1, Math.round(finalDurSec / 60));
        const finalDistKm = (fitParsed && fitParsed.fitDistanceKm > 0) ? fitParsed.fitDistanceKm : distKm;
        let resolvedRpe = null;
        if (a.icu_rpe !== undefined && a.icu_rpe !== null && !isNaN(Number(a.icu_rpe))) {
          const rVal = Math.round(Number(a.icu_rpe));
          if (rVal >= 1 && rVal <= 10) resolvedRpe = rVal;
        }
        if (resolvedRpe === null && fitParsed && fitParsed.fitRpe !== null && fitParsed.fitRpe !== undefined) {
          resolvedRpe = fitParsed.fitRpe;
        }
        let startedAtIso = null;
        if (a.start_date) {
          const parsedUtc = Date.parse(a.start_date);
          if (!isNaN(parsedUtc)) startedAtIso = new Date(parsedUtc).toISOString();
        }
        if (!startedAtIso && a.start_date_local) {
          const parsedLoc = Date.parse(a.start_date_local);
          if (!isNaN(parsedLoc)) startedAtIso = new Date(parsedLoc).toISOString();
        }
        return {
          id: `icu_${a.id}`,
          date: dtLocal,
          startTime: timeLocal || '08:00',
          startedAt: startedAtIso,
          sport: mapIntervalsSport(a.type),
          durationSec: finalDurSec,
          durationMin: finalDurMin,
          distanceKm: finalDistKm,
          hrAvg: (fitParsed && fitParsed.fitHrAvg) ? fitParsed.fitHrAvg : (a.average_heartrate ? Math.round(a.average_heartrate) : null),
          hrMax: (fitParsed && fitParsed.fitHrMax) ? fitParsed.fitHrMax : (a.max_heartrate ? Math.round(a.max_heartrate) : null),
          hrZones: (fitParsed && Array.isArray(fitParsed.fitHrZones)) ? fitParsed.fitHrZones : undefined,
          rpe: resolvedRpe,
          rpeMode: resolvedRpe !== null ? 'overall' : undefined,
          note: a.name || '',
          source: 'Intervals.icu',
          segments
        };
      }));
      mappedWorkouts.push(...batchResults);
    }

    const mappedWellness = Array.isArray(wellnessRaw)
      ? wellnessRaw
        .filter(w => w && w.id)
        .map(w => ({
          date: String(w.id).slice(0, 10),
          rmssd: typeof w.hrv === 'number' && w.hrv > 0 ? Math.round(w.hrv * 10) / 10 : null,
          hrRest: typeof w.restingHR === 'number' && w.restingHR >= 30 ? Math.round(w.restingHR) : null,
          weight: typeof w.weight === 'number' && w.weight > 20 ? Math.round(w.weight * 10) / 10 : null,
          bodyFat: typeof w.bodyFat === 'number' && w.bodyFat > 1 ? Math.round(w.bodyFat * 10) / 10 : null
        }))
      : [];

    return res.status(200).json({ connected: true, workouts: mappedWorkouts, wellness: mappedWellness });
  } catch (err) {
    console.error('Intervals.icu sync error:', err);
    return res.status(500).json({ error: 'Intervals.icu sync error' });
  }
};
