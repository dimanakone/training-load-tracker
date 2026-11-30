# Трекер нагрузки

Модульное веб-приложение для контроля тренировочной нагрузки и восстановления (`sRPE`, `Banister HR TRIMP`, `HRV`, `Индекс Хупера`, `ACWR`, `TSB`, вес и состав тела).

## Структура проекта

- `index.html` — основная разметка интерфейса
- `css/styles.css` — стили светлой/тёмной темы, печати и адаптива
- `js/store.js` — `DataStore`, `SyncAdapter` (точка входа для Strava / Intervals.icu), константы и состояние
- `js/utils.js` — форматирование дат, времени (`мм:сс`), дистанции, темпа и демо-данные
- `js/metrics.js` — расчёты `sRPE`, `Banister HR TRIMP` и зон ЧСС
- `js/parsers.js` — бинарный `.fit`-парсер (со склейкой автокругов и авторазметкой интервалов), `.tcx`, `.gpx`, `.csv`
- `js/health.js` — метрики формы (`computeMetrics`), `HRV`, `Индекс Хупера`, `Вес`, Web Bluetooth
- `js/views.js` — рендер вкладок, журналов, графиков, календаря нагрузки и PDF-сводки
- `js/rpe-modal.js` — окно редактирования тренировки, отсечек и шкалы RPE
- `js/app.js` — инициализация, обработчики событий и Service Worker
- `manifest.json` и `sw.js` — PWA-манифест и офлайн-кэш

## Быстрый деплой (Vercel / Cloudflare Pages)

1. Загрузите содержимое этой папки в репозиторий GitHub.
2. Подключите репозиторий в **Vercel** или **Cloudflare Pages** (сборка не требуется — `Build command` пустой, `Output directory`: `.`).
3. Для будущей синхронизации со **Strava API v3** или **Intervals.icu** добавьте серверную функцию в `/api/` (Vercel) или `/functions/` (Cloudflare) и передавайте полученные данные в `window.TrainingTrackerSync.mergeWorkouts(...)` и `window.TrainingTrackerSync.mergeWellness(...)`.
