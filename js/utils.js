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

function getTags(node, localName) {
  return Array.from(node.getElementsByTagNameNS('*', localName));
}

function getInitialSampleWorkouts() {
  return [
    // Week 1 (rest day: 28)
    { id: 'w001', date: isoDaysAgo(29), startTime: '07:30', sport: 'Бег', durationMin: 46, distanceKm: 7.4, hrAvg: 145, hrMax: 166, rpe: 5, note: 'Аэробный кросс', source: 'Спортивные часы', hrZones: [5, 25, 13, 3, 0], segments: [] },
    { id: 'w01', date: isoDaysAgo(27), startTime: '07:45', sport: 'Бег', durationMin: 40, distanceKm: 6.5, hrAvg: 144, hrMax: 164, rpe: 5, note: 'Базовый кросс', source: 'Спортивные часы', hrZones: [4, 24, 10, 2, 0], segments: [] },
    {
      id: 'w003', date: isoDaysAgo(26), startTime: '08:00', sport: 'Бег', durationMin: 48, distanceKm: 8.6, hrAvg: 157, hrMax: 180, rpe: 6.4, note: 'Фартлек 4×4 мин', source: 'Strava',
      hrZones: [5, 14, 13, 12, 4],
      segments: [
        { id: 's003_1', name: 'Разминка', type: 'warmup', durationMin: 12, distanceKm: 1.9, hrAvg: 132, rpe: 3 },
        { id: 's003_2', name: 'Ускорение 1', type: 'interval', durationMin: 4, distanceKm: 1.0, hrAvg: 171, rpe: 8 },
        { id: 's003_3', name: 'Трусца', type: 'recovery', durationMin: 4, distanceKm: 0.5, hrAvg: 140, rpe: 3 },
        { id: 's003_4', name: 'Ускорение 2', type: 'interval', durationMin: 4, distanceKm: 1.0, hrAvg: 175, rpe: 8 },
        { id: 's003_5', name: 'Заминка', type: 'cooldown', durationMin: 24, distanceKm: 4.2, hrAvg: 148, rpe: 5 }
      ]
    },
    { id: 'w02', date: isoDaysAgo(25), startTime: '18:30', sport: 'Силовая', durationMin: 50, distanceKm: 0, hrAvg: 122, hrMax: 148, rpe: 6, note: 'Ноги и кор', source: 'Спортивные часы', segments: [] },
    { id: 'w03', date: isoDaysAgo(24), startTime: '07:20', sport: 'Велосипед', durationMin: 70, distanceKm: 26.0, hrAvg: 136, hrMax: 158, rpe: 4, note: 'Аэробный объём', source: 'Спортивные часы', hrZones: [10, 42, 16, 2, 0], segments: [] },
    { id: 'w030', date: isoDaysAgo(24), startTime: '19:00', sport: 'Ходьба', durationMin: 35, distanceKm: 3.1, hrAvg: 105, hrMax: 118, rpe: 2, note: 'Вечерняя разгрузка', source: 'Спортивные часы', segments: [] },
    { id: 'w004', date: isoDaysAgo(23), startTime: '09:00', sport: 'Ориентирование', durationMin: 58, distanceKm: 7.2, hrAvg: 151, hrMax: 174, rpe: 6, note: 'Лесная дистанция', source: 'Спортивные часы', hrZones: [6, 20, 19, 11, 2], segments: [] },
    { id: 'w04', date: isoDaysAgo(22), startTime: '08:30', sport: 'Бег', durationMin: 60, distanceKm: 10.2, hrAvg: 154, hrMax: 176, rpe: 7, note: 'Прогрессивный бег', source: 'Спортивные часы', hrZones: [5, 22, 21, 10, 2], segments: [] },

    // Week 2 (rest day: 21)
    { id: 'w05', date: isoDaysAgo(20), startTime: '07:30', sport: 'Плавание', durationMin: 45, distanceKm: 1.8, hrAvg: 134, hrMax: 154, rpe: 5, note: 'Техника + 100м', source: 'Спортивные часы', segments: [] },
    {
      id: 'w006', date: isoDaysAgo(19), startTime: '07:15', sport: 'Велосипед', durationMin: 60, distanceKm: 23.5, hrAvg: 147, hrMax: 170, rpe: 5.8, note: 'Темповые отрезки 2×12 мин', source: 'Спортивные часы',
      hrZones: [6, 24, 18, 10, 2],
      segments: [
        { id: 's006_1', name: 'Раскатка', type: 'warmup', durationMin: 15, distanceKm: 5.0, hrAvg: 128, rpe: 3 },
        { id: 's006_2', name: 'Темп 1', type: 'interval', durationMin: 12, distanceKm: 5.5, hrAvg: 161, rpe: 7 },
        { id: 's006_3', name: 'Темп 2', type: 'interval', durationMin: 12, distanceKm: 5.5, hrAvg: 164, rpe: 7 },
        { id: 's006_4', name: 'Закатка', type: 'cooldown', durationMin: 21, distanceKm: 7.5, hrAvg: 131, rpe: 3 }
      ]
    },
    { id: 'w031', date: isoDaysAgo(19), startTime: '18:45', sport: 'Силовая', durationMin: 35, distanceKm: 0, hrAvg: 118, hrMax: 140, rpe: 5, note: 'Кор и мобильность', source: 'Спортивные часы', segments: [] },
    { id: 'w1', date: isoDaysAgo(18), startTime: '07:40', sport: 'Бег', durationMin: 44, distanceKm: 7.2, hrAvg: 146, hrMax: 168, rpe: 5, note: 'Ровный кросс', source: 'Спортивные часы', hrZones: [4, 26, 11, 3, 0], segments: [] },
    { id: 'w007', date: isoDaysAgo(17), startTime: '08:00', sport: 'Бег', durationMin: 38, distanceKm: 6.1, hrAvg: 141, hrMax: 160, rpe: 4, note: 'Лёгкий кросс', source: 'Спортивные часы', hrZones: [6, 25, 7, 0, 0], segments: [] },
    { id: 'w06', date: isoDaysAgo(16), startTime: '18:20', sport: 'Силовая', durationMin: 50, distanceKm: 0, hrAvg: 126, hrMax: 150, rpe: 6, note: 'Верх + становая', source: 'Спортивные часы', segments: [] },
    { id: 'w2', date: isoDaysAgo(15), startTime: '09:00', sport: 'Велосипед', durationMin: 75, distanceKm: 28.5, hrAvg: 139, hrMax: 162, rpe: 5, note: 'Длинный объём', source: 'Спортивные часы', hrZones: [10, 44, 18, 3, 0], segments: [] },

    // Week 3 (rest day: 14)
    { id: 'w032', date: isoDaysAgo(13), startTime: '07:30', sport: 'Бег', durationMin: 42, distanceKm: 6.9, hrAvg: 142, hrMax: 161, rpe: 4, note: 'Восстановительный кросс', source: 'Спортивные часы', hrZones: [6, 26, 10, 0, 0], segments: [] },
    {
      id: 'w3', date: isoDaysAgo(12), startTime: '07:30', sport: 'Бег', durationMin: 50, distanceKm: 9.2, hrAvg: 160, hrMax: 183, rpe: 6.2, note: 'Порог 3×8 мин', source: 'Strava',
      hrZones: [4, 12, 14, 15, 5],
      segments: [
        { id: 's3_1', name: 'Разминка', type: 'warmup', durationMin: 12, distanceKm: 2.0, hrAvg: 134, rpe: 3 },
        { id: 's3_2', name: 'Интервал 1', type: 'interval', durationMin: 8, distanceKm: 1.8, hrAvg: 174, rpe: 8 },
        { id: 's3_3', name: 'Трусца 1', type: 'recovery', durationMin: 3, distanceKm: 0.4, hrAvg: 142, rpe: 3 },
        { id: 's3_4', name: 'Интервал 2', type: 'interval', durationMin: 8, distanceKm: 1.8, hrAvg: 177, rpe: 8 },
        { id: 's3_5', name: 'Трусца 2', type: 'recovery', durationMin: 3, distanceKm: 0.4, hrAvg: 145, rpe: 4 },
        { id: 's3_6', name: 'Интервал 3', type: 'interval', durationMin: 8, distanceKm: 1.8, hrAvg: 180, rpe: 9 },
        { id: 's3_7', name: 'Заминка', type: 'cooldown', durationMin: 8, distanceKm: 1.0, hrAvg: 132, rpe: 2 }
      ]
    },
    { id: 'w033', date: isoDaysAgo(12), startTime: '19:15', sport: 'Плавание', durationMin: 35, distanceKm: 1.4, hrAvg: 126, hrMax: 142, rpe: 3, note: 'Лёгкое заминочное плавание', source: 'Спортивные часы', segments: [] },
    { id: 'w034', date: isoDaysAgo(11), startTime: '08:00', sport: 'Ориентирование', durationMin: 54, distanceKm: 6.8, hrAvg: 149, hrMax: 172, rpe: 6, note: 'Парковая карта', source: 'Спортивные часы', hrZones: [5, 22, 17, 9, 1], segments: [] },
    { id: 'w07', date: isoDaysAgo(10), startTime: '07:45', sport: 'Велосипед', durationMin: 75, distanceKm: 29.0, hrAvg: 142, hrMax: 165, rpe: 5, note: 'Шоссе', source: 'Спортивные часы', hrZones: [9, 42, 20, 4, 0], segments: [] },
    { id: 'w4', date: isoDaysAgo(9), startTime: '18:30', sport: 'Силовая', durationMin: 55, distanceKm: 0, hrAvg: 124, hrMax: 152, rpe: 6, note: 'База + кор', source: 'Спортивные часы', segments: [] },
    { id: 'w035', date: isoDaysAgo(8), startTime: '08:30', sport: 'Бег', durationMin: 68, distanceKm: 12.1, hrAvg: 152, hrMax: 174, rpe: 7, note: 'Длительный кросс', source: 'Спортивные часы', hrZones: [6, 36, 19, 7, 0], segments: [] },

    // Week 4 (rest day: 7)
    {
      id: 'w5', date: isoDaysAgo(6), startTime: '07:30', sport: 'Бег', durationSec: 2700, durationMin: 45, distanceKm: 8.4, hrAvg: 151, hrMax: 184, rpe: 5.0, note: 'МПК 20×(30с / 30с)', source: 'Strava',
      hrZones: [6, 12, 7, 11, 9],
      segments: [
        { id: 's5_1', name: 'Разминка', type: 'warmup', durationSec: 900, durationMin: 15, distanceKm: 2.4, hrAvg: 134, rpe: 3 },
        { id: 's5_2', name: 'Интервальный блок (40 отс.)', type: 'interval_block', durationSec: 1200, durationMin: 20, distanceKm: 4.4, hrAvg: 169, rpe: 8 },
        { id: 's5_3', name: 'Заминка', type: 'cooldown', durationSec: 600, durationMin: 10, distanceKm: 1.6, hrAvg: 130, rpe: 2 }
      ]
    },
    { id: 'w036', date: isoDaysAgo(6), startTime: '18:40', sport: 'Силовая', durationMin: 40, distanceKm: 0, hrAvg: 120, hrMax: 142, rpe: 5, note: 'Стабилизация и кор', source: 'Спортивные часы', segments: [] },
    { id: 'w037', date: isoDaysAgo(5), startTime: '07:45', sport: 'Бег', durationMin: 46, distanceKm: 7.5, hrAvg: 143, hrMax: 163, rpe: 4, note: 'Спокойный аэробный бег', source: 'Спортивные часы', hrZones: [6, 30, 9, 1, 0], segments: [] },
    { id: 'w6', date: isoDaysAgo(4), startTime: '08:15', sport: 'Бег', durationMin: 62, distanceKm: 11.2, hrAvg: 158, hrMax: 179, rpe: 7, note: 'Длительная', source: 'Спортивные часы', hrZones: [3, 18, 27, 12, 2], segments: [] },
    { id: 'w08', date: isoDaysAgo(3), startTime: '07:30', sport: 'Плавание', durationMin: 40, distanceKm: 1.6, hrAvg: 130, hrMax: 149, rpe: 4, note: 'Восстановительное плавание', source: 'Спортивные часы', segments: [] },
    { id: 'w038', date: isoDaysAgo(3), startTime: '18:30', sport: 'Ходьба', durationMin: 35, distanceKm: 3.3, hrAvg: 104, hrMax: 118, rpe: 2, note: 'Лёгкая прогулка вечером', source: 'Спортивные часы', segments: [] },
    { id: 'w7', date: isoDaysAgo(2), startTime: '08:00', sport: 'Бег', durationMin: 40, distanceKm: 6.6, hrAvg: 140, hrMax: 159, rpe: 4, note: 'Лёгкий тонус', source: 'Спортивные часы', hrZones: [7, 26, 7, 0, 0], segments: [] },
    { id: 'w09', date: isoDaysAgo(1), startTime: '07:30', sport: 'Велосипед', durationMin: 55, distanceKm: 21.0, hrAvg: 140, hrMax: 160, rpe: 5, note: 'Каденс 90+', source: 'Спортивные часы', hrZones: [8, 31, 14, 2, 0], segments: [] },
    { id: 'w039', date: isoDaysAgo(1), startTime: '18:50', sport: 'Силовая', durationMin: 35, distanceKm: 0, hrAvg: 118, hrMax: 139, rpe: 4, note: 'Мобильность и растяжка', source: 'Спортивные часы', segments: [] },
    {
      id: 'w8', date: isoDaysAgo(0), startTime: '07:45', sport: 'Бег', durationMin: 44, distanceKm: 7.9, hrAvg: 155, hrMax: 181, rpe: null, note: '', source: 'Спортивные часы',
      hrZones: [5, 11, 10, 13, 5],
      segments: [
        { id: 's8_1', name: 'Разминка', type: 'warmup', durationMin: 10, distanceKm: 1.6, hrAvg: 132, rpe: null },
        { id: 's8_2', name: 'Интервал 1 (1000 м)', type: 'interval', durationMin: 4, distanceKm: 1.0, hrAvg: 173, rpe: null },
        { id: 's8_3', name: 'Восстановление 1', type: 'recovery', durationMin: 3, distanceKm: 0.4, hrAvg: 141, rpe: null },
        { id: 's8_4', name: 'Интервал 2 (1000 м)', type: 'interval', durationMin: 4, distanceKm: 1.0, hrAvg: 176, rpe: null },
        { id: 's8_5', name: 'Восстановление 2', type: 'recovery', durationMin: 3, distanceKm: 0.4, hrAvg: 144, rpe: null },
        { id: 's8_6', name: 'Интервал 3 (1000 м)', type: 'interval', durationMin: 4, distanceKm: 1.0, hrAvg: 179, rpe: null },
        { id: 's8_7', name: 'Темповый отрезок', type: 'steady', durationMin: 8, distanceKm: 1.5, hrAvg: 162, rpe: null },
        { id: 's8_8', name: 'Заминка', type: 'cooldown', durationMin: 8, distanceKm: 1.0, hrAvg: 129, rpe: null }
      ]
    }
  ];
}
