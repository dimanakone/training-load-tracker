# PROJECT CONTEXT — «Трекер нагрузки»

## 1. Обзор и деплой
- **Актуальная версия:** `v0.34.3` (кэш Service Worker: `treker-nagruzki-v0.34.3`).
- **Последний релиз (`v0.34.3`):**
  - **Умные подсказки готовности (`js/readiness.js`, `js/health-wellness.js`):** вместо жёсткого `if/else` внедрён динамический конструктор причин `buildFatigueReasons()` (HRV с % и симпатическим сдвигом, ЧСС покоя, Хупер с указанием просевшего пункта при `hpPeak >= 5`, высокий ACWR); логика бейджа Хупера на вкладке «Здоровье» синхронизирована с Главной.
  - **Единая `buildBaselineNote()` (`js/readiness.js`):** убраны 4 копии расчёта; при равных счётчиках выводится `сейчас по N за 21 дн.`, при разных — `сейчас за 21 дн.: HRV — N1, Хупер — N2`.
  - **Защита от воскрешения удалённых веса и HRV (`js/store.js`, `js/cloud.js`, `js/health-wellness.js`, `js/health-hrv.js`, `js/events-health.js`):** удалённые даты запоминаются в `profile.deletedIcuWeightDates` и `profile.deletedIcuHrvDates` (снимаются при ручном добавлении за ту же дату или переподключении Intervals.icu).
  - **Тесты (`tests/metrics.test.js`):** добавлена проверка динамического вывода причины HRV в рекомендации и формата `baselineNote`.
- **Название:** «Трекер нагрузки — контроль тренировок и восстановления» (закрыт от индексации: `robots.txt` + `noindex, nofollow`).
- **Продакшн-домен:** `https://trload.vercel.app` (Vercel, репозиторий `dimanakone/training-load-tracker`).
- **Стек:** модульный zero-build PWA (HTML + Tailwind CDN + Chart.js + Lucide + 17 JS-модулей + Service Worker) + серверные функции Vercel (`/api/*`) + Supabase (Auth + PostgreSQL JSONB + RLS).
- **Supabase:** `https://xfjkddggepfgjtlceuvj.supabase.co`. Основные таблицы:
  - `public.workouts` — отдельная таблица тренировок (по строке на тренировку, индекс по `(user_id, date desc)`, точечный `upsert`/`delete` без конфликтов между устройствами; при «Очистить журнал» удаляются все строки пользователя и legacy-ключ `trimp_workouts_v2` в `user_data`).
  - `public.user_data` — прочие личные данные пользователя (`hrv`, `hooper`, `weight`, `profile`, `dayTags`, `morningRhr`, `skippedHrv`).
  - `public.coach_links` — связи «спортсмен → тренер» с доступом тренера только на чтение (`SELECT`) данных подключённых учеников.
  - `public.user_integrations` — токены / API-ключи внешних сервисов (управляются серверными функциями Vercel через `SUPABASE_SERVICE_ROLE_KEY`).

## 2. Структура файлов (31 файл)
- `index.html` — разметка всех вкладок (`home`, `workouts`, `recovery`, `load`, `coach`, `profile`) и модальных окон.
- `css/styles.css` — тёмная тема, печатный лист отчёта, мобильная адаптация (`touch-action`, `overflow-x: clip`, `#inline-rpe-popover`, увеличенный правый отступ у `select`).
- `js/store.js` — `DataStore` (локальный кэш с уведомлением при ошибке записи в `localStorage` + отложенная синхронизация в Supabase), `SyncAdapter` (`mergeWorkouts` без затирания ручных RPE), `recordDeletedIcuWorkout` (фиксация удалённых ID из Intervals.icu в `profile.deletedIcuIds`).
- `js/cloud.js` — `CloudSync`: Auth (`signIn`/`signUp`/`signOut` с защитой локальных данных при случайном `SIGNED_OUT`), `pullAll` (с защитой отложенных `pendingValues` и очереди `dirtyKeys` в `localStorage`), `pushKey`/`flushPendingPushes` (с автоповтором при сбое сети), управление `coach_links`, автосинхронизация **Intervals.icu** (API Key + OAuth2 fallback, глубина истории 0–90 дней, фильтрация `profile.workoutsClearedAt` и `profile.deletedIcuIds`, сброс этих фильтров при переподключении, слияние wellness-метрик без перезаписи ручных записей, тост при добавлении новых тренировок).
- `js/utils.js`, `js/metrics.js`, `js/parsers.js` — форматирование дат (`ДД-ММ-ГГГГ`) и времени (`мм:сс`), `sRPE`, **Banister HR TRIMP**, зоны ЧСС (Z1–Z5), бинарный `.fit`-парсер (приоритет `total_timer_time` без пауз, `lap_trigger` для склейки автокругов и сохранения ручных отсечек, автоподхват RPE из поля 193), `.tcx`/`.gpx`/`.csv`.
- `js/readiness.js`, `js/health-hrv.js`, `js/health-wellness.js` — `computeMetrics` (`ACWR`, `CTL/ATL/TSB`, `Monotony`, `Strain`), 4-уровневая модель готовности (`Пик готовности` 85–100%, `Готов к нагрузке` 70–84%, `Умеренное утомление` 55–69%, `Высокое утомление` < 55%) с единым сроком свежести чек-ина (0 дн. — полный вес, 1–2 дн. без `sRPE > 600` — сниженный, 3+ дн. — исключение и потолок 84%) и порогами пауз/подводки (`daysSinceLastWorkout`, `CTL ≥ 25`, `TSB > +25`), HRV (автономный баланс), калибровка базы утреннего ЧСС покоя (минимум 2 предыдущих замера за 21 день), мягкая подсказка о наборе недельной базы (`baselineNote`, ~7 отметок за 21 день по ведущимся метрикам), Индекс Хупера, вес (тренд строго при ≥ 2 замерах за 14 дн.), Web Bluetooth (датчик ЧСС).
- `js/views-core.js` — навигация по вкладкам, Главная (`renderHome`, карточки «На сегодня» одинаковой высоты), `renderAll`, модалка дня и общие хелперы рендера.
- `js/views-cabinet.js` — авторизация, Личный кабинет (упрощённый авторасчёт 5 зон ЧСС) и панель тренера.
- `js/views-workouts.js` — журнал тренировок с раскрывающейся таблицей отсечек и быстрая оценка RPE (`#inline-rpe-popover`).
- `js/views-load.js` — KPI нагрузки, календарь 28 дней, зоны ЧСС, 4 раскрываемых графика (`lg:h-[336px]`, сворачиваются при уходе со вкладки) и PDF-сводка.
- `js/rpe-modal.js` — модальное окно редактирования и оценки тренировки (`#modal-rpe`), предупреждение при частичной оценке отсечек или расхождении длительности.
- `js/app.js`, `js/events-workouts.js`, `js/events-health.js`, `js/events-cabinet.js` — инициализация, события UI, формы, импорт/экспорт JSON, сброс `trimp_icu_last_sync_v1` и установка `workoutsClearedAt` при очистке журнала, автоотключение Intervals.icu при «Начать с чистого листа».
- `api/intervals-auth.js`, `api/intervals-sync.js` — серверные функции Vercel для Intervals.icu: безопасная проверка `state` в `verifyState()`, валидация `JSON.parse` / `apiKey` / `oldest` (400) и безопасные ответы `500`, загрузка тренировок напрямую из оригинального `.fit`-файла (приоритет `recording_time` / `sess[8]` / `lap[8]` без пауз, ручные отсечки по `lap_trigger`, `hrAvg`/`hrMax`, зоны Z1–Z5 по границам пользователя, `icu_rpe` / поле 193) + утренние wellness-данные; возврат `502` при частичном или полном сбое upstream Intervals.icu без ложного `200`.
- `tests/metrics.test.js`, `tests/cloud.test.js`, `tests/sync-api.test.js`, `tests/parsers.test.js`, `.github/workflows/tests.yml` — автономные unit-тесты формул, облачной синхронизации, API и парсеров с автозапуском в GitHub Actions при каждом `push` в `main`.
- `manifest.json`, `sw.js`, `robots.txt`, `README.md`, `PROJECT_CONTEXT.md`.

## 3. Ключевые правила продукта
- **Без сторонних брендов** в UI (только нейтральные термины; примеры часов допустимы только в модалке инструкции).
- **Единая терминология:** `sRPE`, `HRV`, `Banister HR TRIMP`, `мин`, `ДД-ММ-ГГГГ`, `мм:сс`.
- **Чистый старт и режимы:** для новых аккаунтов дополнительные режимы («Без HRV», «Режим тренера») по умолчанию выключены.
- **Единый аккаунт:** жёсткого разделения ролей нет; тумблер **«Режим тренера»** в блоке «Режимы» открывает вкладку «Тренер» на том же e-mail.
- **Синхронизация:** основной активный сервис — **Intervals.icu** (автосинхронизация + время последней синхронизации и кнопка «Обновить» в Личном кабинете), **Strava** и **Health Connect / Apple Health** отображаются со статусом «Скоро / Доступно позже».

## 4. Процесс работы и деплоя
- **Сборка только по команде:** ассистент собирает и выдаёт `.zip`-архив **только после явной команды пользователя** (до команды просто копит и согласовывает список правок).
- **Всегда полный архив:** при сборке ассистент передаёт **полный `.zip`-архив всего проекта целиком** (все файлы репозитория с правильной структурой `api/`, `css/`, `js/`, `tests/`), а не частичные патчи.
- **Версионирование:** ассистент ведёт версионирование по SemVer (`v0.34.0`, `v0.34.1`, `v0.35.0` и т. д.), обновляет `CACHE_NAME` в `sw.js` и фиксирует в `PROJECT_CONTEXT.md` (внутри архива) только актуальную версию и последний релиз, удаляя старые записи. Отдельным файлом в чат `PROJECT_CONTEXT.md` при сборке не прикладывается (только по запросу).
- **Работа с телефона (Termux):** ассистент выдаёт полный `.zip`-архив + готовую команду для консоли Termux (`cd ~/training-load-tracker && git pull origin main && unzip -o /storage/emulated/0/Download/<имя_архива>.zip -d . && git add -A && git commit -m "..." && git push origin main`).
- **Работа с компьютера (GitHub Desktop):** ассистент выдаёт полный `.zip`-архив + короткий заголовок коммита (1 строка).
- **Смена устройства (ПК ↔ телефон):** если пользователь переходит с одного устройства на другое, ассистент обязательно напоминает сначала подтянуть свежие коммиты из ветки `main` (`Fetch origin → Pull origin` в GitHub Desktop или `git pull origin main` в Termux) до распаковки архива.
