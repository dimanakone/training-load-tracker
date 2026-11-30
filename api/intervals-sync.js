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

module.exports = async (req, res) => {
  const supabaseUrl = process.env.SUPABASE_URL || 'https://xfjkddggepfgjtlceuvj.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    return res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const user = await getSupabaseUser(token, supabaseUrl, serviceKey);
  if (!user || !user.id) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const intResp = await fetch(
      `${supabaseUrl}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(user.id)}&provider=eq.intervals&select=*`,
      {
        headers: buildServiceHeaders(serviceKey)
      }
    );
    const rows = await intResp.json();
    const integration = Array.isArray(rows) ? rows[0] : null;
    if (!integration) {
      return res.status(200).json({ connected: false, workouts: [], wellness: [] });
    }
    if (req.query.status === '1') {
      return res.status(200).json({ connected: true, athleteId: integration.athlete_id });
    }

    const icuAuth = buildAuthHeader(integration.access_token);
    const parsedDays = parseInt(req.query.days ?? '30', 10);
    const days = isNaN(parsedDays) ? 30 : Math.min(365, Math.max(0, parsedDays));
    const newest = new Date().toISOString().slice(0, 10);
    const oldest = req.query.oldest || new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

    const [actResp, wellResp] = await Promise.all([
      fetch(`https://intervals.icu/api/v1/athlete/0/activities?oldest=${oldest}&newest=${newest}`, {
        headers: { Authorization: icuAuth }
      }),
      fetch(`https://intervals.icu/api/v1/athlete/0/wellness?oldest=${oldest}&newest=${newest}`, {
        headers: { Authorization: icuAuth }
      })
    ]);

    if (actResp.status === 401 || actResp.status === 403) {
      return res.status(401).json({ connected: false, error: 'Intervals.icu authorization expired or revoked' });
    }

    const activities = actResp.ok ? await actResp.json() : [];
    const wellnessRaw = wellResp.ok ? await wellResp.json() : [];

    const mergeAutoLaps = (segs) => {
      if (!Array.isArray(segs) || segs.length <= 1) return segs || [];
      const isAutoKm = (s) => s.type === 'steady' && s.distanceKm >= 0.95 && s.distanceKm <= 1.05;
      const out = [];
      for (const seg of segs) {
        const prev = out[out.length - 1];
        if (
          prev &&
          isAutoKm(prev) &&
          isAutoKm(seg) &&
          (!prev.hrAvg || !seg.hrAvg || Math.abs(prev.hrAvg - seg.hrAvg) <= 8)
        ) {
          const totalSec = (prev.durationSec || 0) + (seg.durationSec || 0);
          const w1 = prev.durationSec || 1;
          const w2 = seg.durationSec || 1;
          prev.durationSec = totalSec;
          prev.durationMin = Math.max(1, Math.round(totalSec / 60));
          prev.distanceKm = Math.round(((prev.distanceKm || 0) + (seg.distanceKm || 0)) * 100) / 100;
          if (prev.hrAvg && seg.hrAvg) {
            prev.hrAvg = Math.round((prev.hrAvg * w1 + seg.hrAvg * w2) / (w1 + w2));
          }
          prev.name = 'Основная часть';
        } else {
          out.push({ ...seg });
        }
      }
      return out.length > 1 ? out : [];
    };

    const validActs = Array.isArray(activities) ? activities.filter(a => a && a.id) : [];
    const mappedWorkouts = [];
    const batchSize = 6;
    for (let start = 0; start < validActs.length; start += batchSize) {
      const slice = validActs.slice(start, start + batchSize);
      const batchResults = await Promise.all(slice.map(async (a, offset) => {
        const idxGlobal = start + offset;
        const dtLocal = String(a.start_date_local || '').slice(0, 10);
        const timeLocal = String(a.start_date_local || '').slice(11, 16);
        const durSec = Math.round(Number(a.moving_time || a.elapsed_time || 0));
        const durMin = Math.max(1, Math.round(durSec / 60));
        const distKm = a.distance ? Math.round((Number(a.distance) / 1000) * 100) / 100 : 0;

        let segments = [];
        if (idxGlobal < 30 && a.id) {
          try {
            const ivResp = await fetch(`https://intervals.icu/api/v1/activity/${a.id}/intervals`, {
              headers: { Authorization: icuAuth }
            });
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
                segments = mergeAutoLaps(rawSegs);
              }
            }
          } catch (e) {}
        }

        return {
          id: `icu_${a.id}`,
          date: dtLocal,
          startTime: timeLocal || '08:00',
          sport: mapIntervalsSport(a.type),
          durationSec: durSec,
          durationMin: durMin,
          distanceKm: distKm,
          hrAvg: a.average_heartrate ? Math.round(a.average_heartrate) : null,
          hrMax: a.max_heartrate ? Math.round(a.max_heartrate) : null,
          rpe: null,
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
    return res.status(500).json({ error: err.message || 'Intervals.icu sync error' });
  }
};
