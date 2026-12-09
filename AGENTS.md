# training-load-tracker — Agent Context

## Project
- Zero-build PWA: HTML + Tailwind (compiled) + Chart.js + Lucide + vanilla JS modules
- Libraries in `vendor/`, Supabase + Vercel API backend
- Tests: `npm test` (metrics, cloud, store-core, sync-api, parsers)
- Lint: `npm run lint` (eslint)
- Structure check: `npm run check:structure`

## Versioning
- SemVer in `package.json` (currently 0.38.x)
- CACHE_NAME in `sw.js` must match version
- After completing work, agent MUST ask user: "Обновить версию? (patch/minor/major/нет)"
- Only bump via `npm run version:bump [patch|minor|major]`
- Never bump without explicit user consent
- Agent creates git tag and commit, but does NOT push automatically
- Version bump script: `tools/bump-version.js` — syncs package.json, sw.js, manifest.json

## Versioning Workflow
1. Agent completes work (code, styles, logic changes)
2. Agent asks user: "Обновить версию? (patch/minor/major/нет)"
3. If user agrees, agent runs `npm run version:bump [type]`
4. Script updates all files, creates commit + git tag
5. Agent shows diff and asks for push confirmation

## Key Files
- `js/store.js` — DataStore (IndexedDB via idb-keyval)
- `js/cloud-*.js` — Supabase sync modules
- `sw.js` — Service Worker (Cache-First + SWR)
- `tools/bump-version.js` — version bump script