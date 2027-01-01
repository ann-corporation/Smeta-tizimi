import { defineConfig, devices } from '@playwright/test';

/**
 * TASHQI TOMONLAR telefonda: buyurtmachi, texnadzor, davlat nazorati, bank, investorning birinchi kuni. Haqiqiy shlyuz + SQL, mock yo'q, hamkor yozishi yopiq (saytdagi sukut).
 *   cd frontend && npx vite build && PGLITE_DIR=<.../@electric-sql/pglite> npx playwright test -c e2e/tashqi/playwright.config.ts
 */
const PORT = Number(process.env.TASHQI_PORT ?? 4175);
const ASOS = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../test-results/tashqi',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    baseURL: ASOS, timezoneId: 'Asia/Tashkent', trace: 'retain-on-failure', serviceWorkers: 'block',
  },
  webServer: { command: `node e2e/tashqi/server.mjs ${PORT}`, cwd: '../..', url: `${ASOS}/__sinov/kirish?komp=B&rol=tayyor`, reuseExistingServer: !process.env.CI, timeout: 240_000, stdout: 'pipe' },
});
