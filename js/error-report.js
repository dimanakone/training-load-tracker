// === error-report.js: сбор клиентских ошибок и отправка в /api/log ===
// Работает без сторонних сервисов: ошибки попадают в логи Vercel.
// Ограничения: не более 10 отправок за сессию, одинаковые сообщения дедуплицируются.

(function () {
  const ENDPOINT = '/api/log';
  const MAX_REPORTS = 10;
  const seen = new Set();
  let sent = 0;

  function releaseTag() {
    try {
      const swVersion = document.querySelector('meta[name="app-version"]');
      return swVersion ? swVersion.getAttribute('content') : '';
    } catch (e) {
      return '';
    }
  }

  function safePageUrl() {
    try {
      return `${location.origin}${location.pathname}`;
    } catch (e) {
      return '';
    }
  }

  function report(payload) {
    if (sent >= MAX_REPORTS) return;
    const message = String(payload.message || '').slice(0, 500);
    if (!message) return;
    const dedupeKey = `${message}|${payload.source || ''}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    sent += 1;
    const body = JSON.stringify({
      message,
      stack: String(payload.stack || '').slice(0, 2000),
      source: String(payload.source || '').slice(0, 200),
      url: safePageUrl().slice(0, 500),
      release: releaseTag(),
      ts: new Date().toISOString()
    });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
      } else {
        fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true
        }).catch(() => {});
      }
    } catch (e) {}
  }

  window.addEventListener('error', (event) => {
    if (!event) return;
    report({
      message: event.message || 'Ошибка скрипта',
      stack: event.error && event.error.stack ? event.error.stack : '',
      source: event.filename ? `${event.filename}:${event.lineno || 0}` : ''
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event && event.reason;
    report({
      message: reason && reason.message ? reason.message : String(reason || 'Необработанный promise'),
      stack: reason && reason.stack ? reason.stack : '',
      source: 'unhandledrejection'
    });
  });

  window.reportClientError = report;
})();
