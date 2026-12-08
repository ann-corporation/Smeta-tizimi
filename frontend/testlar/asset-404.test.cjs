/* 2026-12-08: /assets/* da yo'q fayl Cloudflare Pages SPA fallback orqali index.html (200, text/html,
 * max-age=14400) qaytarardi. Deploy paytida brauzer yangi chunkni HTML sifatida 4 soat keshlab,
 * butun /admin "Failed to fetch dynamically imported module" bilan ochilmay qolgan.
 * public/assets/404.html bor ekan, Pages /assets/* da yo'q faylga shu sahifani 404 bilan beradi;
 * root'da 404.html yo'q — boshqa yo'llar uchun SPA fallback o'zgarmaydi. */
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const pub = join(__dirname, '..', 'public');

test('/assets/404.html bor (yo\'q chunk → 404, HTML emas)', () => {
  assert.ok(existsSync(join(pub, 'assets', '404.html')));
});

test('root 404.html YO\'Q — SPA fallback saqlanadi', () => {
  assert.equal(existsSync(join(pub, '404.html')), false);
});

test('/assets/* Functions\'dan chiqarilgan (statik 404 ishlaydi)', () => {
  const r = JSON.parse(readFileSync(join(pub, '_routes.json'), 'utf8'));
  assert.ok(r.exclude.includes('/assets/*'));
});
