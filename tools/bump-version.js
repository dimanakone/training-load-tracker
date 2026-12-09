const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkgPath = path.join(root, 'package.json');
const swPath = path.join(root, 'sw.js');
const manifestPath = path.join(root, 'manifest.json');
const contextPath = path.join(root, 'PROJECT_CONTEXT.md');

const validBumpTypes = ['patch', 'minor', 'major'];
const args = process.argv.slice(2);
const bumpType = args.find(arg => validBumpTypes.includes(arg)) || 'patch';
const includeAllChanges = args.includes('--all');
const unknownArgs = args.filter(arg => !validBumpTypes.includes(arg) && arg !== '--all');

if (unknownArgs.length) {
  console.error(`Invalid argument "${unknownArgs[0]}". Use patch, minor, major, or --all.`);
  process.exit(1);
}

function bumpVersion(version, type) {
  const [major, minor, patch] = version.split('.').map(Number);
  if (type === 'major') return `${major + 1}.0.0`;
  if (type === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const oldVersion = pkg.version;
const newVersion = bumpVersion(oldVersion, bumpType);

console.log(`Bumping version: ${oldVersion} -> ${newVersion} (${bumpType})`);
if (includeAllChanges) console.log('All non-ignored working tree changes will be included in the commit.');

let sw = fs.readFileSync(swPath, 'utf8');
const updatedSw = sw.replace(
  /const CACHE_NAME = 'treker-nagruzki-v[^']+';/,
  `const CACHE_NAME = 'treker-nagruzki-v${newVersion}';`
);
if (updatedSw === sw) {
  console.error('Could not find CACHE_NAME in sw.js.');
  process.exit(1);
}

const context = fs.readFileSync(contextPath, 'utf8');
const contextVersionLine = context.match(
  /^(- \*\*Актуальная версия:\*\* `v)[\d.]+(` \(кэш Service Worker: `treker-nagruzki-v)[\d.]+(`\)\.)$/m
);
if (!contextVersionLine) {
  console.error('Could not find the current version and Service Worker cache version in PROJECT_CONTEXT.md.');
  process.exit(1);
}
const updatedContext = context.replace(
  contextVersionLine[0],
  `${contextVersionLine[1]}${newVersion}${contextVersionLine[2]}${newVersion}${contextVersionLine[3]}`
);

pkg.version = newVersion;
sw = updatedSw;

if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.version = newVersion;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
fs.writeFileSync(swPath, sw);
fs.writeFileSync(contextPath, updatedContext);

console.log('Files updated. Creating git tag...');
try {
  const stageCommand = includeAllChanges
    ? 'git add -A'
    : 'git add package.json sw.js manifest.json PROJECT_CONTEXT.md tools/bump-version.js';
  execSync(stageCommand, { cwd: root, stdio: 'inherit' });
  execSync(
    `git commit -m "chore: bump version to ${newVersion}" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`,
    { cwd: root, stdio: 'inherit' }
  );
  execSync(`git tag v${newVersion}`, { cwd: root, stdio: 'inherit' });
  console.log(`Done! Tag v${newVersion} created.`);
} catch (e) {
  console.error('Git operations failed:', e.message);
  process.exit(1);
}
