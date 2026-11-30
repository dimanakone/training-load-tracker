# PROJECT CONTEXT — «Трекер нагрузки»

## 1. Обзор и деплой
- **Обновления v0.33:** автоподхват RPE из Intervals.icu (`icu_rpe`) и `.fit` (поле 193), удаление импорта HRV из `.txt`/`.csv`, переименование «Недельный план (цель)» с тостом, единое расположение стикеров и кнопок навигации, увеличенный правый отступ у `select` и тост при добавлении новых тренировок из Intervals.icu в активном окне.
- **Версия:** `v0.33`.
- **Название:** «Трекер нагрузки — контроль тренировок и восстановления» (закрыт от индексации: `robots.txt` + `noindex, nofollow`).
- **Продакшн-домен:** `https://trload.vercel.app` (Vercel, репозиторий `dimanakone/training-load-tracker`).
- **Стек:** модульный zero-build PWA (HTML + Tailwind CDN + Chart.js + Lucide + 9 JS-модулей + Service Worker) + серверные функции Vercel (`/api/*`) + Supabase (Auth + PostgreSQL JSONB + RLS).
- **Supabase:** `https://xfjkddggepfgjtlceuvj.supabase.co`. Схема и права RLS хранятся в `supabase_setup.sql`:
  - `public.workouts` — отдельная таблица тренировок (по строке на тренировку, индекс по `(user_id, date desc)`, точечный `upsert`/`delete` без конфликтов между устройствами + автоматическая миграция из `user_data`).
  - `public.user_data` — прочие личные данные пользователя (`hrv`, `hooper`, `weight`, `profile`, `dayTags`, `morningRhr`, `skippedHrv`).
  - `public.coach_links` — связи «спортсмен → тренер» с доступом тренера только на чтение (`SELECT`) данных подключённых учеников.
  - `public.user_integrations` — токены / API-ключи внешних сервисов (управляются серверными функциями Vercel через `SUPABASE_SERVICE_ROLE_KEY`).

## 2. Структура файлов
- `index.html` — разметка всех вкладок (`home`, `workouts`, `recovery`, `load`, `coach`, `profile`) и модальных окон.
- `css/styles.css` — тёмная тема, печатный лист отчёта, мобильная адаптация (`touch-action`, `overflow-x: clip`, `#inline-rpe-popover`).
- `js/store.js` — `DataStore` (локальный кэш + отложенная синхронизация в Supabase), `SyncAdapter` (`mergeWorkouts` без затирания ручных RPE).
- `js/cloud.js` — `CloudSync`: Auth (`signIn`/`signUp`/`signOut`), `pullAll`/`pushKey`/`flushPendingPushes`, управление `coach_links`, автосинхронизация **Intervals.icu** (API Key + готовый OAuth2 fallback, выбор глубины истории 0–90 дней, слияние wellness-метрик без перезаписи ручных записей).
- `js/utils.js`, `js/metrics.js`, `js/parsers.js` — форматирование дат (`ДД-ММ-ГГГГ`) и времени (`мм:сс`), `sRPE`, **Banister HR TRIMP**, зоны ЧСС (Z1–Z5), бинарный `.fit`-парсер (с `lap_trigger` для склейки автокругов и сохранения ручных отсечек), `.tcx`/`.gpx`/`.csv`.
- `js/health.js` — `computeMetrics` (`ACWR`, `CTL/ATL/TSB`, `Monotony`, `Strain`), HRV (автономный баланс), Индекс Хупера, вес, Web Bluetooth (датчики ЧСС и весы).
- `js/views.js` — рендер всех экранов, журнал тренировок с раскрывающейся таблицей отсечек (колонки Дистанция и Темп для циклических видов), «чистый гибрид» быстрой оценки RPE (`#inline-rpe-popover` для неоценённых тренировок/отсечек, статичные бейджи после оценки), кабинет и панель тренера.
- `js/rpe-modal.js` — модальное окно редактирования и оценки тренировки (`#modal-rpe`), подсказка расхождения времени/дистанции отсечек показывается только при наличии расхождения.
- `js/app.js` — инициализация, события UI, формы, импорт/экспорт JSON.
- `api/intervals-auth.js`, `api/intervals-sync.js` — серверные функции Vercel для Intervals.icu: хранение API-ключа / OAuth2-токена и загрузка тренировок напрямую из оригинального `.fit`-файла (время, дистанция, ручные отсечки по `lap_trigger`, `hrAvg`/`hrMax`, зоны Z1–Z5 по границам пользователя) + утренние wellness-данные.
- `manifest.json`, `sw.js`, `robots.txt`, `supabase_setup.sql`, `README.md`.

## 3. Ключевые правила продукта
- **Без сторонних брендов** в UI (только нейтральные термины; примеры часов допустимы только в модалке инструкции).
- **Единая терминология:** `sRPE`, `HRV`, `Banister HR TRIMP`, `мин`, `ДД-ММ-ГГГГ`, `мм:сс`.
- **Чистый старт и режимы:** для новых аккаунтов все дополнительные режимы (недельный ориентир, «Без HRV», «Режим тренера») по умолчанию выключены.
- **Единый аккаунт:** жёсткого разделения ролей нет; тумблер **«Режим тренера»** в блоке «Режимы» открывает вкладку «Тренер» на том же e-mail.
- **Синхронизация:** основной активный сервис — **Intervals.icu** (автосинхронизация без ручной кнопки), **Strava** и **Health Connect / Apple Health** отображаются со статусом «Скоро / Доступно позже».
