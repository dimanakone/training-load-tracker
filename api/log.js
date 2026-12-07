// Приём клиентских ошибок из браузера.
// Ничего не пишет в БД: складывает структурированную запись в логи Vercel,
// чтобы падения на устройствах пользователей были видны без внешних сервисов.

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 20;
const MAX_BODY_BYTES = 8 * 1024;
const MAX_FIELD_LEN = 2000;

const rateBuckets = new Map();

function getClientIp(req) {
  const headers = (req && req.headers) || {};
  const xff = String(headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (xff) return xff;
  const realIp = String(headers['x-real-ip'] || '').trim();
  if (realIp) return realIp;
  return String((req.socket && req.socket.remoteAddress) || 'unknown');
}

function isRateLimited(key, now = Date.now()) {
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.start > RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(key, { start: now, count: 1 });
    if (rateBuckets.size > 5000) {
      for (const [k, b] of rateBuckets) {
        if (now - b.start > RATE_LIMIT_WINDOW_MS) rateBuckets.delete(k);
      }
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

function clean(value) {
  if (value === null || value === undefined) return '';
  return String(value).slice(0, MAX_FIELD_LEN);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawBody = typeof req.body === 'string'
    ? req.body
    : (req.body && typeof req.body === 'object' ? JSON.stringify(req.body) : '');
  if (!rawBody) return res.status(400).json({ error: 'Пустой запрос' });
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Слишком большой запрос' });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch (e) {
    return res.status(400).json({ error: 'Некорректный формат JSON' });
  }
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'Некорректный формат JSON' });
  }

  const message = clean(payload.message).trim();
  if (!message) return res.status(400).json({ error: 'message обязателен' });

  if (isRateLimited(getClientIp(req))) {
    res.setHeader('Retry-After', String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
    return res.status(429).json({ error: 'Слишком много запросов' });
  }

  console.error('[client-error]', JSON.stringify({
    message,
    stack: clean(payload.stack),
    source: clean(payload.source),
    url: clean(payload.url),
    release: clean(payload.release),
    userAgent: clean(req.headers && req.headers['user-agent']),
    ts: clean(payload.ts) || new Date().toISOString()
  }));

  return res.status(204).end();
};

module.exports.isRateLimited = isRateLimited;
module.exports.RATE_LIMIT_MAX = RATE_LIMIT_MAX;
