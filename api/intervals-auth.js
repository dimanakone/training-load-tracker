function buildServiceHeaders(serviceKey, extra = {}) {
  const h = { apikey: serviceKey, ...extra };
  if (!String(serviceKey).startsWith('sb_secret_')) {
    h.Authorization = `Bearer ${serviceKey}`;
  }
  return h;
}

const crypto = require('crypto');

function signState(userId, secret) {
  const sig = crypto.createHmac('sha256', secret).update(userId).digest('hex').slice(0, 24);
  return `${userId}.${sig}`;
}

function verifyState(state, secret) {
  const raw = String(state || '');
  if (!/^[^.]+\.[a-f0-9]{24}$/i.test(raw)) return null;
  const [userId, sig] = raw.split('.');
  const expected = crypto.createHmac('sha256', secret).update(userId).digest('hex').slice(0, 24);
  const sigBuf = Buffer.from(sig.toLowerCase(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? userId : null;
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
  const clientId = process.env.INTERVALS_CLIENT_ID;
  const clientSecret = process.env.INTERVALS_CLIENT_SECRET;
  const supabaseUrl = process.env.SUPABASE_URL || 'https://xfjkddggepfgjtlceuvj.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceKey) {
    return res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on Vercel' });
  }

  const defaultOrigin = (process.env.APP_ORIGIN || 'https://trload.vercel.app').replace(/\/+$/, '');
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const isAllowedLocal = /^localhost(?::\d+)?$/.test(rawHost) || /^127\.0\.0\.1(?::\d+)?$/.test(rawHost);
  const isAllowedProd = rawHost === 'trload.vercel.app' || rawHost === new URL(defaultOrigin).host.toLowerCase();
  const origin = isAllowedLocal ? `http://${rawHost}` : (isAllowedProd ? `https://${rawHost}` : defaultOrigin);
  const action = req.query.action || (req.query.code ? 'callback' : 'login');

  // 1. Check OAuth availability
  if (action === 'mode') {
    return res.status(200).json({ oauthConfigured: Boolean(clientId && clientSecret) });
  }

  // 2. Save Personal API Key (works immediately without waiting for OAuth app approval)
  if (action === 'save_key' && req.method === 'POST') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const user = await getSupabaseUser(token, supabaseUrl, serviceKey);
    if (!user || !user.id) return res.status(401).json({ error: 'Unauthorized' });

    let body = {};
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body || '{}');
      } catch (e) {
        return res.status(400).json({ error: 'Некорректный формат JSON' });
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body;
    }
    const apiKey = String(body.apiKey || '').trim();
    if (!apiKey || apiKey.length > 256) return res.status(400).json({ error: 'API ключ не указан или слишком длинный' });

    const basic = Buffer.from(`API_KEY:${apiKey}`).toString('base64');
    const testResp = await fetch('https://intervals.icu/api/v1/athlete/0', {
      headers: { Authorization: `Basic ${basic}` }
    });
    if (!testResp.ok) {
      return res.status(400).json({ error: 'Неверный API ключ Intervals.icu' });
    }
    const ath = await testResp.json();

    const saveResp = await fetch(`${supabaseUrl}/rest/v1/user_integrations?on_conflict=user_id,provider`, {
      method: 'POST',
      headers: buildServiceHeaders(serviceKey, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        user_id: user.id,
        provider: 'intervals',
        athlete_id: ath && ath.id ? String(ath.id) : '0',
        access_token: `apikey:${apiKey}`,
        refresh_token: '',
        expires_at: 0,
        updated_at: new Date().toISOString()
      })
    });
    if (!saveResp.ok) {
      const errTxt = await saveResp.text().catch(() => '');
      return res.status(500).json({ error: `Ошибка сохранения в Supabase: ${errTxt || saveResp.status}` });
    }
    return res.status(200).json({ ok: true, athleteId: ath && ath.id ? String(ath.id) : '0' });
  }

  // 3. Disconnect Intervals.icu
  if (action === 'disconnect') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const user = await getSupabaseUser(token, supabaseUrl, serviceKey);
    if (!user || !user.id) return res.status(401).json({ error: 'Unauthorized' });

    const delResp = await fetch(`${supabaseUrl}/rest/v1/user_integrations?user_id=eq.${encodeURIComponent(user.id)}&provider=eq.intervals`, {
      method: 'DELETE',
      headers: buildServiceHeaders(serviceKey)
    });
    if (!delResp.ok) {
      const errTxt = await delResp.text().catch(() => '');
      console.error('Intervals.icu disconnect error:', delResp.status, errTxt);
      return res.status(500).json({ error: 'Не удалось отключить Intervals.icu' });
    }
    return res.status(200).json({ ok: true });
  }

  // 4. Start OAuth2 flow
  if (action === 'login') {
    if (!clientId || !clientSecret) {
      return res.redirect(`${origin}/?intervals=need_key`);
    }
    const token = req.query.token || '';
    const user = await getSupabaseUser(token, supabaseUrl, serviceKey);
    if (!user || !user.id) {
      return res.redirect(`${origin}/?intervals=auth_required`);
    }
    const state = signState(user.id, clientSecret);
    const redirectUri = `${origin}/api/intervals-auth`;
    const authUrl = new URL('https://intervals.icu/oauth/authorize');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'ACTIVITY:READ,WELLNESS:READ');
    authUrl.searchParams.set('state', state);
    return res.redirect(authUrl.toString());
  }

  // 5. OAuth2 Callback
  if (req.query.error) {
    return res.redirect(`${origin}/?intervals=denied`);
  }
  const code = req.query.code;
  const userId = clientSecret ? verifyState(req.query.state, clientSecret) : null;
  if (!code || !userId) {
    return res.redirect(`${origin}/?intervals=invalid_state`);
  }

  try {
    const redirectUri = `${origin}/api/intervals-auth`;
    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    });
    const tokenResp = await fetch('https://intervals.icu/api/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });
    const tokenData = await tokenResp.json();
    if (!tokenResp.ok || !tokenData.access_token) {
      return res.redirect(`${origin}/?intervals=token_error`);
    }
    const expiresIn = Number(tokenData.expires_in);
    const expiresAt = Number.isFinite(expiresIn) && expiresIn > 0
      ? Math.floor(Date.now() / 1000) + Math.floor(expiresIn)
      : (tokenData.expires_at ? Number(tokenData.expires_at) : 0);

    const saveResp = await fetch(`${supabaseUrl}/rest/v1/user_integrations?on_conflict=user_id,provider`, {
      method: 'POST',
      headers: buildServiceHeaders(serviceKey, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        user_id: userId,
        provider: 'intervals',
        athlete_id: tokenData.athlete && tokenData.athlete.id ? String(tokenData.athlete.id) : '0',
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token || '',
        expires_at: expiresAt,
        updated_at: new Date().toISOString()
      })
    });
    if (!saveResp.ok) return res.redirect(`${origin}/?intervals=db_error`);
    return res.redirect(`${origin}/?intervals=connected`);
  } catch (err) {
    return res.redirect(`${origin}/?intervals=error`);
  }
};
