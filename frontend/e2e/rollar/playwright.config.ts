import { defineConfig, devices } from '@playwright/test';

/**
 * HAR ROL — HAQIQIY EKRAN: qurilgan sayt + haqiqiy shlyuz (functions/) + SQL (rol sahnasi), mock YO'Q. Uydirma ma'lumot, tashqi tarmoq yopiq.
 *   cd frontend && npx vite build && PGLITE_DIR=<.../@electric-sql/pglite> npx playwright test -c e2e/rollar/playwright.config.ts
 * Mavjud smoke to'plami (e2e/playwright.config.ts) bu papkani o'qimaydi.
 */
const PORT = Number(process.env.SINOV_PORT ?? 4174);
const ASOS = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../test-results/rollar',
  timeout: 45_000,
  expect: { timeout: 15_000 },
  /* Baza va server bitta (PGlite navbat bilan ishlaydi): uch brauzer yetadi. O'qish sinovlari yozuvchi yo'llar o'zgartirmaydigan raqamlarni tekshiradi. */
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 1500 }, // baland oyna: virtual jadvallarda qidirilgan qator chizilgan bo'ladi
    baseURL: ASOS,
    timezoneId: 'Asia/Tashkent',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
  },
  /* `maydon`: prorab -> brigadir -> usta -> ishchi va geodezist -> prorab yo'llari telefon o'lchamida; boshqa sinovlar tekshiradigan raqamga tegmaydi, shuning uchun birga yuradi.
     `qamrov` omborni, M-29 ni va aktlarni o'zgartiradi: qolganlari tugagach yuradi (baza bitta). */
  projects: [{ name: 'rollar', testIgnore: ['maydon.spec.ts', 'geodezist.spec.ts', 'qamrov.spec.ts'] }, { name: 'maydon', testMatch: ['maydon.spec.ts', 'geodezist.spec.ts'], retries: 0 }, { name: 'qamrov', testMatch: 'qamrov.spec.ts', dependencies: ['rollar', 'maydon'] }],
  webServer: {
    command: `node ../supabase/tests/lib/jonli/server.mjs ${PORT}`,
    cwd: '../..',
    url: `${ASOS}/__sinov/sahna.json`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000, // birinchi yurishda baza va sahna noldan quriladi
    stdout: 'pipe',
  },
});
