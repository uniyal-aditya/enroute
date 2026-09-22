// @ts-check
/**
 * Playwright config — Enroute smoke suite.
 *
 * Boots the full stack for tests on ISOLATED PORTS (so a dev server on 5174
 * or a backend on 8000 never conflicts):
 *   - FastAPI backend on 127.0.0.1:8010 (separate SQLite test DB copy)
 *   - Vite dev server on 127.0.0.1:5178 (proxies /api → :8010)
 *
 * Auth: real JWT flow — the spec logs in via POST /api/auth/login and seeds
 * `enroute_token` in localStorage (see tests/smoke.spec.js loginAs helper).
 */
import { defineConfig, devices } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

// --- Isolated test database: copy the seeded dev DB, never mutate the dev one ---
const DEV_DB = path.join(repoRoot, 'server', 'enroute.db')
const TEST_DB = path.join(repoRoot, 'server', 'enroute.test.db')
if (fs.existsSync(DEV_DB)) {
  fs.copyFileSync(DEV_DB, TEST_DB)
}

export const PORTS = { api: 8010, web: 5178 }
export const API_BASE = `http://127.0.0.1:${PORTS.api}`

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // one shared backend DB — keep runs sequential
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORTS.web}`,
    trace: 'retain-on-failure',
  },
  // channel:'chromium' uses the full installed Chromium build (headless shell
  // is not downloaded in this environment).
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
  webServer: [
    {
      command: `"${path.join(repoRoot, 'server', '.venv', 'Scripts', 'python.exe')}" -m uvicorn app.main:app --host 127.0.0.1 --port ${PORTS.api}`,
      cwd: path.join(repoRoot, 'server'),
      url: `${API_BASE}/api/routes/`,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: `sqlite:///${TEST_DB.replace(/\\/g, '/')}`,
        // No SMS gateway in tests: echo OTP codes in responses so the login
        // flow is testable end-to-end (dev-only flag, never for production).
        OTP_DEV_ECHO: 'true',
      },
      timeout: 60_000,
    },
    {
      // Windows-safe: spawn node directly (npx/npm .cmd shims need a shell).
      // Proxy pointed at the isolated test backend so the app under test
      // never touches the dev backend on :8000.
      command: `node node_modules/vite/bin/vite.js --port ${PORTS.web} --strictPort --host 127.0.0.1`,
      cwd: __dirname,
      url: `http://127.0.0.1:${PORTS.web}/`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_PROXY_TARGET: `http://127.0.0.1:${PORTS.api}` },
    },
  ],
})
