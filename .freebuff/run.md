# Enroute — Run Doc

## Reproduce artifacts / environment

- **Deps**: `client/` → `npm install`; `server/` → use the existing `server/.venv` (FastAPI + Uvicorn). No `.env` files are used; config defaults live in `server/app/config.py`.
- **Stitch reference folder** (`stitch_enroute_driver_logistics_app (7)/`) is design-only — never modify or run it.

## Run the servers (Windows, detached)

1. **Backend** (FastAPI, port 8000):
   ```powershell
   powershell -NoProfile -Command "(Start-Process -FilePath 'C:\Users\adity\Documents\enroute\server\.venv\Scripts\python.exe' -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000' -WorkingDirectory 'C:\Users\adity\Documents\enroute\server' -RedirectStandardOutput 'C:\Users\adity\Documents\enroute\.freebuff\backend.log' -RedirectStandardError 'C:\Users\adity\Documents\enroute\.freebuff\backend.err.log' -WindowStyle Hidden -PassThru).Id"
   ```
   - Startup hook auto-seeds SQLite and self-heals stale demo departures; DB lives in `server/enroute.db`.
   - Demo-role auth: send `X-Demo-Role: DRIVER` or `X-Demo-Role: CUSTOMER` (or none = CUSTOMER).
   - Wait for health: `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/api/routes/`

2. **Frontend** (Vite, port 5174 — 5173 was occupied by an earlier listener):
   ```powershell
   powershell -NoProfile -Command "(Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','dev','--','--port','5174' -WorkingDirectory 'C:\Users\adity\Documents\enroute\client' -RedirectStandardOutput 'C:\Users\adity\Documents\enroute\.freebuff\preview.log' -RedirectStandardError 'C:\Users\adity\Documents\enroute\.freebuff\preview.err.log' -WindowStyle Hidden -PassThru).Id"
   ```
   - `client/vite.config.js` proxies `/api` → `http://127.0.0.1:8000`.

## Preview

- Register `http://localhost:5174/` (or `/driver`, `/routes`) with the vite pid.
- `client/width-audit.html` is a standalone audit page: loads `/driver` and `/routes` in iframes at 320/360/390/768/1024/1440px (base + every modal), reports document overflow, clipped elements, and per-frame JS errors. Navigate the preview to `/width-audit.html`, wait ~40s, snapshot. Frames wider than ~500px are laid out at full width and CSS-scaled to fit the preview pane, so results are real-layout.

- `client/compare.html` renders the Stitch reference PNGs (copied to `client/public/stitch-ref-*.png`; originals 390×1626 driver, 1198×1600 customer) beside live iframes of `/driver` (390w) and `/routes` (1198w), CSS-scaled to fit. Re-staging the PNGs is required in a fresh checkout (`cp` from the Stitch folder; it is design-only, never modify it).
- The audit/compare pages overwrite `localStorage['enroute_guest']`; restore `{ name: 'Pooja Verma', role: 'CUSTOMER', email: 'customer@enroute.com' }` afterwards.

## Smoke tests (Playwright)

- Run: `cd client && npm run test:smoke` (or `npx playwright test`; `--ui` variant via `test:smoke:ui`).
- The config (`client/playwright.config.js`) boots its **own isolated stack**: FastAPI on `127.0.0.1:8010` with a **copy** of the dev DB (`server/enroute.db` → `server/enroute.test.db`, never mutated) and Vite on `127.0.0.1:5178` proxying `/api` → `:8010` (override via `VITE_API_PROXY_TARGET`). The dev servers on `:8000`/`:5174` are untouched and may keep running.
- Chromium is used via `channel: 'chromium'` (full build installed with `npx playwright install chromium --no-shell`; the headless shell is absent in this environment).
- Auth is the app's demo mode: localStorage `enroute_guest` { name, role, email } → `X-Demo-Role` header. Remember every `X-Demo-Role: CUSTOMER` caller is the SAME seeded user — the backend 400s a second active request on the same route (tests target demo-driver routes 1/3/4 only).
- A `warmup` test absorbs Vite's cold-start dep-optimization reload on the first page load.
- Test-created bookings are cancelled via the API in `afterEach`, so the DB copy returns to baseline and runs are repeatable.

## Theme (exact Stitch tokens)

- The two Stitch screens use **different palettes** (verified from the reference HTMLs' embedded tailwind configs):
  - **Driver cockpit** = slate/orange system (canvas `#f8fafc`) — unchanged, already exact.
  - **Customer marketplace** = full Material "Industrial Daylight" palette: canvas `#faf8ff` (`bg-surface`), cards `#ffffff`, inputs `#f2f3ff` with `outline-variant/40` (`#e2bfb2` @40%) borders, ink `#131b2e`, variant text `#5a4138`, secondary `#0051d5`, periwinkle containers `#eaedff`/`#e2e7ff`.
- Exact values live in `client/tailwind.config.js` (colors from `industrial_daylight_logistics/DESIGN.md` + the reference's config; incl. `shadow-industrial`).
- `client/index.html` body uses the token classes (`bg-surface text-on-surface selection:bg-primary/20`); `theme-color` = `#ea580c`.
- After editing `tailwind.config.js`, **restart vite** — the dev server compiles the theme at startup, HMR alone is not enough.

## Notes

- `preview_evaluate` on this preview times out at ~10s if an expression keeps the page busy (e.g. iframe load-waiters); use the audit page's self-rendered results instead.
- The audit page overwrites `localStorage['enroute_guest']` with a synthetic "Audit User" profile — restore it afterwards (`Pooja Verma / customer@enroute.com / CUSTOMER` is the seeded demo customer).
