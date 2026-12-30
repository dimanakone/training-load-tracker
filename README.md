# Трекер нагрузки

Модульное PWA-приложение для контроля тренировочной нагрузки и восстановления (`sRPE`, `Banister HR TRIMP`, `HRV`, утренний ЧСС покоя, `Индекс Хупера`, `ACWR`, `CTL/ATL/TSB`, зоны ЧСС, вес и % жира).

Продакшн: `https://trload.vercel.app`

## Стек

- **Фронтенд:** zero-build PWA (HTML5, Tailwind, Chart.js, Lucide Icons, Service Worker, 35 модульных JS-файлов); библиотеки лежат локально в `vendor/` с зафиксированными версиями
- **Облако и авторизация:** Supabase (Auth + PostgreSQL + RLS)
- **Серверные функции:** Vercel Serverless Functions (`/api/*`) для синхронизации с **Intervals.icu**
- **Безопасность:** `vercel.json` с CSP/HSTS и security-заголовками, OAuth `state` с TTL, rate limit на сохранение API-ключа
- **Тестирование:** автономные unit-тесты на Node.js без сторонних зависимостей + GitHub Actions (`.github/workflows/tests.yml`)

## Структура проекта

- `index.html` — разметка вкладок (`Главная`, `Тренировки`, `Здоровье`, `Нагрузка`, `Тренер`, `Личный кабинет`) и модальных окон
- `css/styles.css` — светлая и тёмная тема, адаптив и печатная форма недельной сводки (PDF)
- `js/store.js` — `DataStore` (IndexedDB через idb-keyval), состояние приложения
- `js/state.js` — общий стейт и селекторы
- `js/cloud.js` — авторизация Supabase, облачная синхронизация, доступы тренера (`coach_links`)
- `js/cloud-auth.js`, `js/cloud-coach.js`, `js/cloud-core.js`, `js/cloud-intervals.js`, `js/cloud-pull.js`, `js/cloud-push.js` — модули облачной синхронизации по ответственности
- `js/utils.js` — форматирование дат (`ДД-ММ-ГГГГ`), времени (`мм:сс`), дистанции, темпа
- `js/demo-data.js` — демо-данные (выборки тренировок, HRV, Хупера, веса) для пустого состояния
- `js/metrics.js` — расчёты `sRPE`, `Banister HR TRIMP` и распределения по 5 зонам ЧСС
- `js/parsers.js` — бинарный `.fit`-парсер (автосклейка автокругов, ручные отсечки, подхват RPE), `.tcx`, `.gpx`, `.csv`
- `js/parsers-csv.js`, `js/parsers-fit.js`, `js/parsers-gpx.js`, `js/parsers-tcx.js` — раздели по форматам
- `js/readiness.js` — `computeMetrics` (`ACWR`, `CTL/ATL/TSB`, монотонность) и 4-уровневая модель готовности
- `js/health-hrv.js` — расчёт `RMSSD` из R-R интервалов, график и таблица HRV/RHR, Web Bluetooth (датчик ЧСС)
- `js/health-wellness.js` — Индекс Хупера, учёт веса и % жира (тренды и графики)
- `js/views-core.js` — навигация по вкладкам, Главная, статусы чек-ина и сводка дня
- `js/views-workouts.js` — журнал тренировок, отсечки и быстрая оценка RPE
- `js/views-load.js` — KPI нагрузки, календарь 28 дней, зоны ЧСС, графики и PDF-сводка
- `js/views-load-charts.js` — графики нагрузки
- `js/views-cabinet.js` — Личный кабинет и панель тренера
- `js/rpe-modal.js` — модальное окно редактирования тренировки, отсечек и шкалы RPE
- `js/error-report.js`, `js/ui-helpers.js` — отчёт об ошибках и UI-хелперы
- `js/app.js` — инициализация приложения, тема, регистрация Service Worker
- `js/events-workouts.js`, `js/events-workouts-import.js`, `js/events-workouts-journal.js`, `js/events-workouts-rpe.js` — обработчики событий тренировок
- `js/events-health.js`, `js/events-cabinet.js` — обработчики событий здоровья и кабинета
- `plan/` — модуль плана подготовки: `index.html` (главная плана), `cycle-1.html` (цикл 1), `app.js` (логика плана), `styles.css` (стили плана)
- `api/intervals-auth.js`, `api/intervals-sync.js` — серверные эндпоинты Intervals.icu (API Key / OAuth2, загрузка `.fit` и wellness-данных)
- `vendor/` — локальные библиотеки (Tailwind, Chart.js, Lucide, Supabase JS)
- `tests/metrics.test.js`, `tests/cloud.test.js`, `tests/sync-api.test.js`, `tests/parsers.test.js` — unit-тесты расчётов, облачной синхронизации, API и парсеров (`.fit`/`.csv`)
- `manifest.json`, `sw.js`, `robots.txt`, `vercel.json` — PWA-манифест, офлайн-кэш, уведомления, запрет индексации и security-заголовки
- `icons/`, `tools/generate-icons.js` — PNG-иконки PWA и их генератор без внешних зависимостей

## Локальная проверка тестов

```bash
for f in js/*.js api/*.js; do node --check "$f"; done
node tests/metrics.test.js
node tests/cloud.test.js
node tests/sync-api.test.js
node tests/parsers.test.js
```

Тесты также запускаются автоматически в GitHub Actions при каждом `push` и `pull_request` в ветку `main`.

## Деплой (Vercel)

1. Подключите репозиторий GitHub к **Vercel** (`Build command`: пусто, `Output directory`: `.`).
2. Добавьте переменные окружения в настройках проекта Vercel: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (и при использовании OAuth2 — `INTERVALS_CLIENT_ID`, `INTERVALS_CLIENT_SECRET`).
