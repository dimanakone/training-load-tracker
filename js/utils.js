// === utils.js: Утилиты форматирования дат, времени (мм:сс), дистанции, темпа и демо-тренировок ===

function toLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalTimeStr(d) {
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function normalizeTimeInput(raw, fallback = '08:00') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 3) return fallback;
  const padded = digits.length === 3 ? '0' + digits : digits.slice(0, 4);
  const hh = Math.min(23, Math.max(0, parseInt(padded.slice(0, 2), 10) || 0));
  const mm = Math.min(59, Math.max(0, parseInt(padded.slice(2, 4), 10) || 0));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function bindTimeMaskInput(inputId) {
  const el = document.getElementById(inputId);
  if (!el || el.dataset.maskBound) return;
  el.dataset.maskBound = '1';
  el.addEventListener('input', () => {
    const digits = el.value.replace(/\D/g, '').slice(0, 4);
    el.value = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
  });
  el.addEventListener('blur', () => {
    el.value = normalizeTimeInput(el.value, '08:00');
  });
}

function setTimeMaskInput(inputId, timeStr) {
  bindTimeMaskInput(inputId);
  const el = document.getElementById(inputId);
  if (el) el.value = normalizeTimeInput(timeStr, '08:00');
}

function getAgeFromBirthDate(birthDateStr) {
  if (!birthDateStr || typeof birthDateStr !== 'string') return null;
  const m = birthDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const by = parseInt(m[1], 10), bm = parseInt(m[2], 10) - 1, bd = parseInt(m[3], 10);
  const now = new Date();
  let age = now.getFullYear() - by;
  if (now.getMonth() < bm || (now.getMonth() === bm && now.getDate() < bd)) age--;
  return (age >= 12 && age <= 99) ? age : null;
}

function getProfileAge(p = AppState.profile) {
  const fromDob = getAgeFromBirthDate(p && p.birthDate);
  if (fromDob !== null) return fromDob;
  const a = p && Number(p.age);
  return (!isNaN(a) && a >= 12 && a <= 99) ? Math.round(a) : null;
}

function formatAgeLabel(age) {
  if (age === null || age === undefined) return '';
  const m10 = age % 10, m100 = age % 100;
  const word = (m10 === 1 && m100 !== 11) ? 'год' : ([2, 3, 4].includes(m10) && ![12, 13, 14].includes(m100) ? 'года' : 'лет');
  return `${age} ${word}`;
}

function formatPluralRu(n, one, few, many) {
  const num = Math.abs(Math.round(Number(n) || 0));
  const m10 = num % 10;
  const m100 = num % 100;
  if (m10 === 1 && m100 !== 11) return `${num} ${one}`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${num} ${few}`;
  return `${num} ${many}`;
}

function formatDateDMY(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

function formatDurationHM(mins) {
  const m = Math.round(Number(mins) || 0);
  if (m <= 0) return '0 мин';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h} ч ${String(rem).padStart(2, '0')} мин` : `${rem} мин`;
}

let _iconsRafId = 0;
function refreshIcons() {
  if (!window.lucide || _iconsRafId) return;
  _iconsRafId = requestAnimationFrame(() => {
    _iconsRafId = 0;
    window.lucide.createIcons();
  });
}

function buildSolidCircleLegend() {
  return {
    position: 'bottom',
    align: 'start',
    labels: {
      usePointStyle: true,
      pointStyle: 'circle',
      boxWidth: 8,
      boxHeight: 8,
      padding: 12,
      font: { size: 11 },
      generateLabels(chart) {
        const orig = Chart.defaults.plugins.legend.labels.generateLabels(chart);
        return orig.map(item => {
          const ds = chart.data.datasets[item.datasetIndex];
          if (ds) {
            const solid = ds.pointBackgroundColor || ds.borderColor || (Array.isArray(ds.backgroundColor) ? '#10b981' : ds.backgroundColor);
            if (solid && typeof solid === 'string') {
              item.fillStyle = solid;
              item.strokeStyle = solid;
            }
          }
          return item;
        });
      }
    },
    onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
    onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
  };
}

function extractStartTime(w) {
  if (w && typeof w.startTime === 'string' && /^\d{2}:\d{2}$/.test(w.startTime)) {
    return w.startTime;
  }
  if (w && w.startedAt) {
    const dt = new Date(w.startedAt);
    if (!isNaN(dt.getTime())) return toLocalTimeStr(dt);
  }
  return '08:00';
}

function buildStartedAt(dateStr, timeStr) {
  const t = (typeof timeStr === 'string' && /^\d{2}:\d{2}$/.test(timeStr)) ? timeStr : '08:00';
  const dt = new Date(`${dateStr}T${t}:00`);
  return !isNaN(dt.getTime()) ? dt.toISOString() : null;
}

function sortWorkoutsChrono(arr) {
  return arr.sort((a, b) => {
    const ka = `${a.date || ''} ${extractStartTime(a)}`;
    const kb = `${b.date || ''} ${extractStartTime(b)}`;
    return kb.localeCompare(ka);
  });
}

const SPORT_TYPES = ['Бег', 'Ориентирование', 'Велосипед', 'Ходьба', 'Силовая', 'Плавание', 'Эллипс', 'Другое'];
const DISTANCE_SPORTS = new Set(['Бег', 'Ориентирование', 'Велосипед', 'Ходьба', 'Плавание']);
function normalizeSportType(raw) {
  const val = String(raw || '').trim();
  if (SPORT_TYPES.includes(val)) return val;
  const low = val.toLowerCase();
  if (low.includes('ориентир') || low.includes('orient')) return 'Ориентирование';
  if (low.includes('эллип') || low.includes('ellipt')) return 'Эллипс';
  if (low.includes('бег') || low.includes('run') || low.includes('trail') || low.includes('jog')) return 'Бег';
  if (low.includes('вело') || low.includes('bik') || low.includes('cycl')) return 'Велосипед';
  if (low.includes('ходьб') || low.includes('walk') || low.includes('hik')) return 'Ходьба';
  if (low.includes('силов') || low.includes('gym') || low.includes('strength') || low.includes('weight')) return 'Силовая';
  if (low.includes('плав') || low.includes('swim')) return 'Плавание';
  return 'Другое';
}
function isDistanceSport(sport) {
  return DISTANCE_SPORTS.has(normalizeSportType(sport));
}
function isSwimSport(sport) {
  return normalizeSportType(sport) === 'Плавание';
}
function getWorkoutSec(w) {
  if (w && Number(w.durationSec) > 0) return Math.round(Number(w.durationSec));
  return Math.max(0, Math.round((Number(w && w.durationMin) || 0) * 60));
}
function getSegSec(s) {
  if (s && Number(s.durationSec) > 0) return Math.round(Number(s.durationSec));
  return Math.max(0, Math.round((Number(s && s.durationMin) || 0) * 60));
}
function formatSecMSS(totalSec) {
  const sec = Math.max(0, Math.round(Number(totalSec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
function parseDurationSec(raw, fallbackSec = 0) {
  const str = String(raw ?? '').trim().replace(',', '.');
  if (!str) return fallbackSec;
  if (str.includes(':')) {
    const parts = str.split(':').map(p => parseInt(p.trim(), 10));
    if (parts.some(n => isNaN(n) || n < 0)) return fallbackSec;
    let sec = 0;
    if (parts.length === 2) sec = parts[0] * 60 + Math.min(59, parts[1]);
    else if (parts.length === 3) sec = parts[0] * 3600 + Math.min(59, parts[1]) * 60 + Math.min(59, parts[2]);
    else return fallbackSec;
    return sec > 0 ? Math.min(86400, sec) : fallbackSec;
  }
  const num = parseFloat(str);
  if (isNaN(num) || num <= 0) return fallbackSec;
  return Math.min(86400, Math.max(10, Math.round(num * 60)));
}
function formatDistForInput(distKm, sport) {
  const d = Number(distKm) || 0;
  if (d <= 0) return '';
  if (isSwimSport(sport)) return String(Math.round(d * 1000));
  return String(Math.round(d * 100) / 100);
}
function parseDistFromInput(raw, sport) {
  const val = parseFloat(String(raw ?? '').replace(',', '.'));
  if (isNaN(val) || val <= 0) return 0;
  if (isSwimSport(sport)) return Math.round((val / 1000) * 1000) / 1000;
  return Math.round(val * 100) / 100;
}
function formatSegmentPace(sec, distKm, sport) {
  if (!isDistanceSport(sport) || sec <= 0 || !distKm || distKm <= 0.01) return '';
  const sp = normalizeSportType(sport);
  if (sp === 'Велосипед') {
    const kmh = distKm / (sec / 3600);
    return (kmh > 0 && kmh < 120) ? `${kmh.toFixed(1)} км/ч` : '';
  }
  if (sp === 'Плавание') {
    const per100 = Math.round(sec / (distKm * 10));
    return (per100 > 20 && per100 < 900) ? `${formatSecMSS(per100)} /100м` : '';
  }
  const perKm = Math.round(sec / distKm);
  return (perKm > 90 && perKm < 1800) ? `${formatSecMSS(perKm)} /км` : '';
}

function isoDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDateStr(d);
}

// Текущая локальная дата в формате YYYY-MM-DD (без сдвига временной зоны)
function todayDateStr() {
  return toLocalDateStr(new Date());
}

// Сдвинуть строку даты YYYY-MM-DD на `days` дней (локальная дата, без сдвига временной зоны)
function shiftDateStr(dateStr, days) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
}

function getTags(node, localName) {
  return Array.from(node.getElementsByTagNameNS('*', localName));
}
