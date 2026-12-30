import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
import { yangiliklarniYig } from './scripts/yangiliklar-yigish.mjs'
import { lugatTilPlagini } from './scripts/lugat-til.mjs'
import { chunkGuruhi, ilovaPreload } from './scripts/chunk-guruh.mjs'

const YANGILIKLAR_DIR = resolve(__dirname, 'yangiliklar')

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    /* Cloudflare Pages yig'ishi (CF_PAGES=1): chunklar jadvali bir yozishda chiqadi va 2026-12-24 da jurnal chegarasidan oshib,
     * yig'ish «internal error» bilan aynan shu jadval o'rtasida uzildi (uch marta, bir xil qatorda). U yerda faqat ogohlantirish va xato chiqadi;
     * lokal va GitHub CI da jadval avvalgidek ko'rinadi. */
    ...(process.env.CF_PAGES ? { logLevel: 'warn' as const } : {}),
    plugins: [
      tailwindcss(),
      react(),
      lugatTilPlagini(resolve(__dirname, 'src/i18n/lugat')),
      ilovaPreload(),
      {
        /* «Nima yangi»: frontend/yangiliklar/*.json (har yangilik alohida fayl — PR to'qnashuvi yo'q) →
         * build paytida /yangiliklar.json ga yig'iladi; dev'da shu yo'l o'sha zahoti yig'ib beriladi. */
        name: 'yangiliklar-yigish',
        configureServer(server) {
          server.middlewares.use('/yangiliklar.json', (_req, res) => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(yangiliklarniYig(YANGILIKLAR_DIR)));
          });
        },
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'yangiliklar.json', source: JSON.stringify(yangiliklarniYig(YANGILIKLAR_DIR), null, 2) });
        },
      },
      {
        /* ⚠️ 2026-08-17 — FAQAT DEV. Produksiyada sessiyani Cloudflare
         * Pages Function (`functions/api/sessiya.ts`) beradi, bu kod
         * bundle'ga TUSHMAYDI (`configureServer` faqat `vite dev` da ishlaydi).
         *
         * NIMA UCHUN KERAK: `/api/sessiya` dev'da stub qilinmagani uchun
         * admin sahifalari LOKAL ochilmasdi — qobiq darhol kirish sahifasiga
         * otib yuborardi. Natijada UI xatolarini faqat produksiyada, qo'lda
         * topish mumkin edi. Endi `npm run dev` da butun admin panel ochiladi
         * va yiqilishlar shu yerda ko'rinadi. */
        name: 'dev-sessiya-stub',
        configureServer(server) {
          server.middlewares.use('/api/sessiya', (_req, res) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
              ok: true, rol: 'admin', email: 'dev@localhost',
              yozaOladi: true, tugaydi: Date.now() + 8 * 3600 * 1000,
            }));
          });
        },
      },
      {
        name: 'gas-proxy',
        configureServer(server) {
          server.middlewares.use('/api/gas', (req, res) => {
          let body = '';
          req.on('data', chunk => body += chunk);
          req.on('end', async () => {
            try {
              const data = JSON.parse(body);
              const r = await fetch(env.GAS_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                  __api: 1,
                  token: env.GAS_TOKEN,
                  fn: data.fn,
                  args: data.args || []
                }),
                redirect: 'follow'
              });
              res.setHeader('Content-Type', 'application/json');
              res.end(await r.text());
            } catch (e: any) {
              res.statusCode = 500;
              res.end(JSON.stringify({ ok: false, error: e.message }));
            }
          });
        });
      }
    }
  ],
  build: {
    rolldownOptions: {
      output: {
        /* INTRO-TEZLIK-20261203: lucide ikonlari har biri alohida ~0.3 KB chunkka bo'linardi (ommaviy bosh sahifada ~35 ta so'rov).
         * Kamida 2 ta chunkda ishlatiladigan ikonlar bitta «ikonlar» chunkiga yig'iladi (qolganlari o'z sahifasi bilan qoladi). */
        codeSplitting: {
          groups: [
            { name: 'ikonlar', test: /node_modules[\\/]lucide-react/, minShareCount: 2, priority: 2 },
            { name: chunkGuruhi(__dirname), priority: 1 }, // doim birga keladigan modullar (scripts/chunk-guruh.mjs)
          ],
        },
      },
    },
  },
  }
})
