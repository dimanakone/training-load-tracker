# PROJECT CONTEXT — «Трекер нагрузки»

## 1. Обзор и деплой
- **Актуальная версия:** `v0.37.0` (кэш Service Worker: `treker-nagruzki-v0.37.0`).
- **Последний релиз (`v0.37.0`):**
  - **Недельные цели:** в Личном кабинете появился блок «Недельные цели» (время, дистанция, `sRPE`, `HR TRIMP`). Полоски прогресса на вкладке «Нагрузка» заполняются по целям с подсказкой о проценте выполнения; если цель не задана — прежнее сравнение с прошлой неделей (`profile.weeklyGoal*`, `js/views-load.js`).
  - **CSV-экспорт:** кнопка «Экспорт тренировок (CSV)» выгружает журнал с `;`-разделителем, BOM для Excel, экранированием кавычек/переносов и колонками RPE, `sRPE`, `HR TRIMP` (`js/events-cabinet.js`).
  - **PWA-полировка:** сгенерированы PNG-иконки (`icons/`, генератор `tools/generate-icons.js`), манифест дополнен `id`/`scope`/`lang`/`display_override`/`maskable`, добавлен `apple-touch-icon`, своя кнопка «Установить приложение» через `beforeinstallprompt`.
  - **Напоминания:** переключатель «Напоминания» в блоке «Режимы»; локальное уведомление один раз в день после 08:00, если утренний чек-ин не заполнен (`js/app.js`, `getTodayCheckinMissing()`), плюс обработчики `push`/`notificationclick` в `sw.js` как основа для серверного Web Push.
  - **Тесты:** добавлены проверки экранирования CSV и логики недельных целей (`tests/metrics.test.js`, 22 теста).
- **Название:** «Трекер нагрузки — контроль тренировок и восстановления» (закрыт от индексации: `robots.txt` + `noindex, nofollow`).
- **Продакшн-домен:** `https://trload.vercel.app` (Vercel, репозиторий `dimanakone/training-load-tracker`).
- **Стек:** модульный zero-build PWA (HTML + Tailwind + Chart.js + Lucide + 17 JS-модулей + Service Worker, библиотеки локально в `vendor/`) + серверные функции Vercel (`/api/*`) + Supabase (Auth + PostgreSQL JSONB + RLS).
- **Supabase:** `https://xfjkddggepfgjtlceuvj.supabase.co`. Основные таблицы:
  - `public.workouts` — отдельная таблица тренировок (по строке на тренировку, индекс по `(user_id, date desc)`, точечный `upsert`/`delete` без конфликтов между устройствами; при «Очистить журнал» удаляются все строки пользователя и legacy-ключ `trimp_workouts_v2` в `user_data`).
  - `public.user_data` — прочие личные данные пользователя (`hrv`, `hooper`, `weight`, `profile`, `dayTags`, `morningRhr`, `skippedHrv`).
  - `public.coach_links` — связи «спортсмен → тренер» с доступом тренера только на чтение (`SELECT`) данных подключённых учеников.
  - `public.user_integrations` — токены / API-ключи внешних сервисов (управляются серверными функциями Vercel через `SUPABASE_SERVICE_ROLE_KEY`).

## 2. Структура файлов (40 файлов)
- `index.html` — разметка всех вкладок (`home`, `workouts`, `recovery`, `load`, `coach`, `profile`) и модальных окон; подключение локальных библиотек из `vendor/`, `apple-touch-icon`, кнопка установки PWA.
- `css/styles.css` — тёмная тема, печатный лист отчёта, мобильная адаптация (`touch-action`, `overflow-x: clip`, `#inline-rpe-popover`, увеличенный правый отступ у `select`).
- `vendor/` — локальные версии библиотек (`tailwind-3.4.17.js`, `chart-4.4.1.min.js`, `lucide-0.460.0.min.js`, `supabase-js-2.120.0.min.js`) для офлайна и защиты от подмены CDN.
- `icons/` — PNG-иконки PWA (`icon-192`, `icon-512`, `icon-maskable-512`, `apple-touch-icon-180`), генератор `tools/generate-icons.js` без зависимостей.
- `vercel.json` — security-заголовки (CSP, HSTS, `X-Frame-Options`, `Permissions-Policy`), `no-store` для `/api/*` и ревалидация `sw.js`.
- `js/store.js` — `DataStore` (локальный кэш с уведомлением при ошибке записи в `localStorage` + отложенная синхронизация в Supabase), `SyncAdapter` (`mergeWorkouts` без затирания ручных RPE), merge-хелперы для wellness-данных (`mergeLogsByDate` / `mergeDayTagsMap` / `mergeMorningRhrMap` / `mergeDateList` / `mergeCloudValue`), tombstone-хелперы (`normalizeTombstones` / `tombstoneSet` / `addTombstone` / `removeTombstone`) с TTL 180 дней для удалённых ID из Intervals.icu (`profile.deletedIcuIds`, `deletedIcuWeightDates`, `deletedIcuHrvDates`).
- `js/cloud.js` — `CloudSync`: Auth (`signIn`/`signUp`/`signOut` с защитой локальных данных при случайном `SIGNED_OUT`), `pullAll` (слияние wellness-данных по датам с защитой отложенных `pendingValues` и очереди `dirtyKeys` в `localStorage`), `pushKey`/`flushPendingPushes` (с автоповтором при сбое сети), управление `coach_links`, автосинхронизация **Intervals.icu** (API Key + OAuth2 fallback, глубина истории 0–90 дней, фильтрация `profile.workoutsClearedAt` и `profile.deletedIcuIds`, сброс этих фильтров при переподключении, слияние wellness-метрик без перезаписи ручных записей, тост при добавлении новых тренировок), pull при возврате к окну (`focus` / `visibilitychange`) и индикатор последней синхронизации облака.
- `js/utils.js`, `js/metrics.js`, `js/parsers.js` — форматирование дат (`ДД-ММ-ГГГГ`) и времени (`мм:сс`), `sRPE`, **Banister HR TRIMP**, зоны ЧСС (Z1–Z5), бинарный `.fit`-парсер (приоритет `total_timer_time` без пауз, `lap_trigger` для склейки автокругов и сохранения ручных отсечек, автоподхват RPE из поля 193), `.tcx`/`.gpx`/`.csv`.
- `js/readiness.js`, `js/health-hrv.js`, `js/health-wellness.js` — `computeMetrics` (`ACWR`, `CTL/ATL/TSB`, `Monotony`, `Strain`), 4-уровневая модель готовности (`Пик готовности` 85–100%, `Готов к нагрузке` 70–84%, `Умеренное утомление` 55–69%, `Высокое утомление` < 55%) с единым сроком свежести чек-ина (0 дн. — полный вес, 1–2 дн. без `sRPE > 600` — сниженный, 3+ дн. — исключение и потолок 84%) и порогами пауз/подводки (`daysSinceLastWorkout`, `CTL ≥ 25`, `TSB > +25`), HRV (автономный баланс), калибровка базы утреннего ЧСС покоя (минимум 2 предыдущих замера за 21 день), мягкая подсказка о наборе недельной базы (`baselineNote`, ~7 отметок за 21 день по ведущимся метрикам), Индекс Хупера, вес (тренд строго при ≥ 2 замерах за 14 дн.), Web Bluetooth (датчик ЧСС).
- `js/views-core.js` — навигация по вкладкам, Главная (`renderHome`, карточки «На сегодня» одинаковой высоты), `renderAll`, модалка дня и общие хелперы рендера.
- `js/views-cabinet.js` — авторизация, Личный кабинет (упрощённый авторасчёт 5 зон ЧСС, недельные цели, переключатели режимов), статус синхронизации облака и панель тренера.
- `js/views-workouts.js` — журнал тренировок с раскрывающейся таблицей отсечек и быстрая оценка RPE (`#inline-rpe-popover`).
- `js/views-load.js` — KPI нагрузки, календарь 28 дней, зоны ЧСС, прогресс к недельным целям, 4 раскрываемых графика (`lg:h-[336px]`, сворачиваются при уходе со вкладки) и PDF-сводка.
- `js/rpe-modal.js` — модальное окно редактирования и оценки тренировки (`#modal-rpe`), предупреждение при частичной оценке отсечек или расхождении длительности.
- `js/app.js`, `js/events-workouts.js`, `js/events-health.js`, `js/events-cabinet.js` — инициализация, события UI, формы, импорт/экспорт JSON и CSV, напоминания об утреннем чек-ине, установка PWA (`beforeinstallprompt`), сброс `trimp_icu_last_sync_v1` и установка `workoutsClearedAt` при очистке журнала, автоотключение Intervals.icu при «Начать с чистого листа».
- `api/intervals-auth.js`, `api/intervals-sync.js` — серверные функции Vercel для Intervals.icu: подписанный `state` с TTL 15 минут (`verifyState()` через `timingSafeEqual`), rate limit на `save_key`, валидация `JSON.parse` / `apiKey` / `oldest` (400) и безопасные ответы `500/502` при сбоях сети, загрузка тренировок напрямую из оригинального `.fit`-файла (приоритет `recording_time` / `sess[8]` / `lap[8]` без пауз, ручные отсечки по `lap_trigger`, `hrAvg`/`hrMax`, зоны Z1–Z5 по границам пользователя, `icu_rpe` / поле 193) + утренние wellness-данные; возврат `502` при частичном или полном сбое upstream Intervals.icu без ложного `200`.
- `tests/metrics.test.js`, `tests/cloud.test.js`, `tests/sync-api.test.js`, `tests/parsers.test.js`, `.github/workflows/tests.yml` — автономные unit-тесты формул, облачной синхронизации (включая слияние wellness-логов между устройствами), API и парсеров с автозапуском в GitHub Actions при каждом `push` в `main`.
- `manifest.json`, `sw.js`, `robots.txt`, `vercel.json`, `tools/generate-icons.js`, `README.md`, `PROJECT_CONTEXT.md`.

## 3. Ключевые правила продукта
- **Без сторонних брендов** в UI (только нейтральные термины; примеры часов допустимы только в модалке инструкции).
- **Единая терминология:** `sRPE`, `HRV`, `Banister HR TRIMP`, `мин`, `ДД-ММ-ГГГГ`, `мм:сс`.
- **Чистый старт и режимы:** для новых аккаунтов дополнительные режимы («Без HRV», «Режим тренера») по умолчанию выключены.
- **Единый аккаунт:** жёсткого разделения ролей нет; тумблер **«Режим тренера»** в блоке «Режимы» открывает вкладку «Тренер» на том же e-mail.
- **Синхронизация:** основной активный сервис — **Intervals.icu** (автосинхронизация + время последней синхронизации и кнопка «Обновить» в Личном кабинете), **Strava** и **Health Connect / Apple Health** отображаются со статусом «Скоро / Доступно позже».
- **Уведомления:** напоминание об утреннем чек-ине локальное (один раз в день после 08:00, при открытом приложении), серверный Web Push потребует VAPID-ключей на Vercel; обработчики `push`/`notificationclick` в `sw.js` уже готовы.

## 4. Процесс работы и деплоя
- **Правки в репозитории:** ассистент вносит изменения прямо в файлы проекта и по завершении выдаёт **готовый текст коммита** (заголовок + описание). `.zip`-архивы не собираются.
- **Порядок работы:** до явной команды пользователя ассистент копит и согласовывает список правок; после согласования — правит файлы и выдаёт коммит.
- **Версионирование:** ассистент ведёт версионирование по SemVer (`v0.34.0`, `v0.34.1`, `v0.35.0` и т. д.), обновляет `CACHE_NAME` в `sw.js` и фиксирует в `PROJECT_CONTEXT.md` только актуальную версию и последний релиз, удаляя старые записи.
- **Работа с телефона (Termux):** ассистент выдаёт текст коммита и готовую команду для консоли Termux (`cd ~/training-load-tracker && git pull origin main && git add -A && git commit -m "..." && git push origin main`).
- **Работа с компьютера (GitHub Desktop):** ассистент выдаёт текст коммита; изменения коммитятся и пушатся через GitHub Desktop.
- **Смена устройства (ПК ↔ телефон):** если пользователь переходит с одного устройства на другое, ассистент обязательно напоминает сначала подтянуть свежие коммиты из ветки `main` (`Fetch origin → Pull origin` в GitHub Desktop или `git pull origin main` в Termux) до внесения новых правок.
