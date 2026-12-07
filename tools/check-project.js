// Проверка целостности проекта без внешних зависимостей.
// Запуск: node tools/check-project.js
// Проверяет: битые локальные ссылки, дубликаты id, синхронизацию sw.js с index.html,
// забытые console.log в продакшн-коде и соответствие версии в sw.js и PROJECT_CONTEXT.md.

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const errors = [];
const warnings = [];

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

const html = read('index.html');
const sw = read('sw.js');

// 1. Локальные ссылки из index.html должны существовать
const localRefs = [...new Set([...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1]))];
for (const ref of localRefs) {
  const rel = ref.slice(2);
  if (!exists(rel)) errors.push(`index.html ссылается на отсутствующий файл: ${ref}`);
}

// 2. Дубликаты id в разметке
const idCounts = new Map();
for (const m of html.matchAll(/\sid="([^"]+)"/g)) {
  idCounts.set(m[1], (idCounts.get(m[1]) || 0) + 1);
}
for (const [id, count] of idCounts) {
  if (count > 1) errors.push(`Дубликат id="${id}" встречается ${count} раза`);
}

// 3. Скрипты из index.html должны попадать в кэш Service Worker
const htmlScripts = [...html.matchAll(/<script[^>]+src="\.\/(js\/[^"]+)"/g)].map(m => `./${m[1]}`);
const swAssets = new Set([...sw.matchAll(/'(\.\/[^']+)'/g)].map(m => m[1]));
for (const script of htmlScripts) {
  if (!swAssets.has(script)) errors.push(`js-модуль не кэшируется Service Worker: ${script}`);
}

// 4. Ассеты Service Worker должны существовать
for (const asset of swAssets) {
  if (asset === './') continue;
  if (!exists(asset.slice(2))) errors.push(`Service Worker кэширует отсутствующий файл: ${asset}`);
}

// 5. Версия в sw.js и PROJECT_CONTEXT.md должна совпадать
const cacheVersion = (sw.match(/CACHE_NAME\s*=\s*'treker-nagruzki-v([\d.]+)'/) || [])[1];
const contextVersion = (read('PROJECT_CONTEXT.md').match(/Актуальная версия:\*\*\s*`v([\d.]+)`/) || [])[1];
if (!cacheVersion) errors.push('Не найдена версия CACHE_NAME в sw.js');
if (!contextVersion) errors.push('Не найдена актуальная версия в PROJECT_CONTEXT.md');
if (cacheVersion && contextVersion && cacheVersion !== contextVersion) {
  errors.push(`Версии расходятся: sw.js v${cacheVersion} ≠ PROJECT_CONTEXT.md v${contextVersion}`);
}

// 6. console.log не должен попадать в продакшн-код (тесты и tools — можно)
const prodFiles = [
  ...fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => `js/${f}`),
  ...fs.readdirSync(path.join(root, 'api')).filter(f => f.endsWith('.js')).map(f => `api/${f}`),
  'sw.js'
];
for (const rel of prodFiles) {
  const lines = read(rel).split('\n');
  lines.forEach((line, idx) => {
    if (/^\s*\/\//.test(line)) return;
    if (/\bconsole\.log\s*\(/.test(line)) {
      warnings.push(`${rel}:${idx + 1} — console.log в продакшн-коде`);
    }
  });
}

// 7. Манифест: иконки должны существовать
const manifest = JSON.parse(read('manifest.json'));
for (const icon of manifest.icons || []) {
  if (String(icon.src).startsWith('data:')) continue;
  const rel = String(icon.src).replace(/^\.\//, '');
  if (!exists(rel)) errors.push(`manifest.json ссылается на отсутствующую иконку: ${icon.src}`);
}

// 8. Обязательные атрибуты доступности у модальных окон
for (const m of html.matchAll(/<div id="(modal-[^"]+)"[^>]*>/g)) {
  if (!/role="dialog"/.test(m[0])) warnings.push(`У модального окна #${m[1]} нет role="dialog"`);
}

const report = [];
if (errors.length) report.push(`Ошибки (${errors.length}):\n  - ${errors.join('\n  - ')}`);
if (warnings.length) report.push(`Предупреждения (${warnings.length}):\n  - ${warnings.join('\n  - ')}`);
if (!errors.length) report.push('Проверка структуры проекта пройдена.');
console.log(report.join('\n\n'));
if (errors.length) process.exit(1);
