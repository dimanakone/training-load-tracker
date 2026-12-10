// === demo-data.js: Демо-данные для пустого состояния (выборки тренировок, HRV, Хупера, веса) ===
// Генераторы используются только lifecycle-функциями store.js:
// hasDemoRecords / clearDemoRecordsKeepReal / loadSampleDemoData.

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

function getInitialSampleHrv() {
  return [
    { id: 'h001', date: isoDaysAgo(29), rmssd: 60, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h002', date: isoDaysAgo(28), rmssd: 63, score: 64, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h003', date: isoDaysAgo(27), rmssd: 66, score: 65, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h004', date: isoDaysAgo(26), rmssd: 59, score: 62, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h005', date: isoDaysAgo(25), rmssd: 57, score: 62, hrRest: 59, source: 'Датчик ЧСС' },
    { id: 'h006', date: isoDaysAgo(24), rmssd: 64, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h007', date: isoDaysAgo(23), rmssd: 68, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h008', date: isoDaysAgo(22), rmssd: 62, score: 63, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h009', date: isoDaysAgo(21), rmssd: 56, score: 61, hrRest: 60, source: 'Датчик ЧСС' },
    { id: 'h010', date: isoDaysAgo(20), rmssd: 61, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h011', date: isoDaysAgo(19), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h012', date: isoDaysAgo(18), rmssd: 60, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h013', date: isoDaysAgo(17), rmssd: 67, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h014', date: isoDaysAgo(16), rmssd: 70, score: 66, hrRest: 54, source: 'Датчик ЧСС' },
    { id: 'h015', date: isoDaysAgo(15), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h016', date: isoDaysAgo(14), rmssd: 62, score: 63, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h01', date: isoDaysAgo(13), rmssd: 64, score: 64, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h02', date: isoDaysAgo(12), rmssd: 58, score: 62, hrRest: 59, source: 'Датчик ЧСС' },
    { id: 'h03', date: isoDaysAgo(11), rmssd: 61, score: 63, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h04', date: isoDaysAgo(10), rmssd: 67, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h05', date: isoDaysAgo(9), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h06', date: isoDaysAgo(8), rmssd: 69, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h1', date: isoDaysAgo(7), rmssd: 66, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h2', date: isoDaysAgo(6), rmssd: 62, score: 63, hrRest: 57, source: 'Датчик ЧСС' },
    { id: 'h3', date: isoDaysAgo(5), rmssd: 68, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h4', date: isoDaysAgo(4), rmssd: 59, score: 62, hrRest: 58, source: 'Датчик ЧСС' },
    { id: 'h5', date: isoDaysAgo(3), rmssd: 54, score: 61, hrRest: 60, source: 'Датчик ЧСС' },
    { id: 'h6', date: isoDaysAgo(2), rmssd: 65, score: 64, hrRest: 56, source: 'Датчик ЧСС' },
    { id: 'h7', date: isoDaysAgo(1), rmssd: 69, score: 65, hrRest: 55, source: 'Датчик ЧСС' },
    { id: 'h8', date: isoDaysAgo(0), rmssd: 63, score: 64, hrRest: 57, source: 'Датчик ЧСС' }
  ];
}

function getInitialSampleHooper() {
  return [
    { id: 'hp001', date: isoDaysAgo(29), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp002', date: isoDaysAgo(28), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp003', date: isoDaysAgo(27), sleep: 3, fatigue: 3, stress: 2, soreness: 3, total: 11 },
    { id: 'hp004', date: isoDaysAgo(26), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp005', date: isoDaysAgo(25), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp006', date: isoDaysAgo(24), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp007', date: isoDaysAgo(23), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp008', date: isoDaysAgo(22), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp009', date: isoDaysAgo(21), sleep: 3, fatigue: 4, stress: 2, soreness: 3, total: 12 },
    { id: 'hp010', date: isoDaysAgo(20), sleep: 2, fatigue: 3, stress: 2, soreness: 2, total: 9 },
    { id: 'hp011', date: isoDaysAgo(19), sleep: 2, fatigue: 3, stress: 3, soreness: 3, total: 11 },
    { id: 'hp012', date: isoDaysAgo(18), sleep: 3, fatigue: 3, stress: 2, soreness: 3, total: 11 },
    { id: 'hp013', date: isoDaysAgo(17), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp014', date: isoDaysAgo(16), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp015', date: isoDaysAgo(15), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp016', date: isoDaysAgo(14), sleep: 2, fatigue: 2, stress: 2, soreness: 3, total: 9 },
    { id: 'hp01', date: isoDaysAgo(13), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp02', date: isoDaysAgo(12), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp03', date: isoDaysAgo(11), sleep: 3, fatigue: 4, stress: 2, soreness: 4, total: 13 },
    { id: 'hp04', date: isoDaysAgo(10), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp05', date: isoDaysAgo(9), sleep: 2, fatigue: 3, stress: 3, soreness: 3, total: 11 },
    { id: 'hp06', date: isoDaysAgo(8), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp07', date: isoDaysAgo(7), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp1', date: isoDaysAgo(6), sleep: 2, fatigue: 3, stress: 2, soreness: 2, total: 9 },
    { id: 'hp2', date: isoDaysAgo(5), sleep: 2, fatigue: 2, stress: 2, soreness: 3, total: 9 },
    { id: 'hp3', date: isoDaysAgo(4), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp4', date: isoDaysAgo(3), sleep: 4, fatigue: 5, stress: 3, soreness: 5, total: 17 },
    { id: 'hp5', date: isoDaysAgo(2), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp6', date: isoDaysAgo(1), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp7', date: isoDaysAgo(0), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 }
  ];
}

function getInitialSampleWeight() {
  const sample = [
    [29, 74.4, 16.0], [28, 74.3, 16.0], [26, 74.1, 15.9], [25, 74.2, 15.9],
    [24, 74.0, 15.8], [22, 73.8, 15.7], [21, 74.1, 15.7], [19, 73.7, 15.6],
    [18, 73.6, 15.5], [17, 73.8, 15.5], [15, 73.5, 15.4], [14, 73.4, 15.3],
    [13, 73.2, 15.2], [12, 73.3, 15.2], [11, 73.0, 15.1], [10, 72.9, 15.0],
    [9, 73.1, 15.0], [8, 72.8, 14.9], [7, 72.7, 14.8], [6, 72.5, 14.7],
    [5, 72.6, 14.7], [4, 72.4, 14.6], [3, 72.2, 14.5], [2, 72.1, 14.4],
    [1, 71.9, 14.3]
  ];
  return sample.map(([d, w, bf], idx) => ({
    id: 'wlog_demo_' + idx,
    date: isoDaysAgo(d),
    weight: w,
    bodyFat: bf,
    source: 'Демо'
  }));
}
