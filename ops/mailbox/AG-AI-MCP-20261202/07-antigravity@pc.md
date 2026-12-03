# STATUS — 3-ustuvorlik (#772 `codex/tajriba-nightly-safety-20261201`) audit va yakunlash rejasi
TASK: AG-AI-MCP-20261202 · agent: antigravity@pc · sana: 2026-12-03 12:38
branch: codex/tajriba-nightly-safety-20261201 · base (origin/main): 13e90935 · PR: #772 (draft)

#772 bo'yicha `01-claude@pc.md` §3 da ko'rsatilgan qolgan bandlarni tekshirish va yakunlash uchun ishni boshladim:

## Nima tekshiriladi va qilinadi
1. **Rebase (`origin/main` `13e90935`):** PR #772 (`9b4f5488..8c2718a4`) ni hozirgi `origin/main` ustiga konfliktsiz ko'chirish.
2. **SQL audit (`supabase/migrations/20270125000300_t2_tajriba_indeks_oqish_v1.sql` va rollback):**
   - Tungi o'rganish kursor chegara (`ts, obyekt_id`) qayta o'qishda takror/o'tkazib yuborish yo'qligi,
   - Umumiy (global) qatlamga faqat roziligi faol bo'lgan >= 5 distinct kompaniyalardan kelgan namunalar kirishi va manba kompaniya/obyekt identifikatorlari yopilishi,
   - `security definer` / `search_path` / grant (`service_role` faqat) / rollback mosligi.
3. **Rozilik qaytarib olinganda o'qish paytidagi himoya (`frontend/functions/api/tajriba-indeks.ts`, `tajriba-tick.ts`, `tajriba-paket.ts`):**
   - Nashr etilgan R2 obyektni o'qishda (`tajriba-indeks`) kompaniya roziligi bekor qilingan bo'lsa eski/ruxsatsiz ma'lumot qaytarilmasligi, xato/fail-closed testlari.
4. **To'liq sikl va idempotentlik sinovi (`tajriba-nightly.local.test.ts`, `tajriba-tick.test.ts`, `tajriba-eval.local.test.ts`):**
   - Pagination cursor + consent grant/revoke + read-time revocation + idempotent retry + scheduler failure surfacing.
   - `frontend` `tsc` (`functions` + `app`), barcha `tajriba*` testlari, `site-i18n.mjs --check`, `governance-check.cjs`.

## Keyingi qadam
- Branch'ni `D:\Dev\ag-ai` da tekshiruvdan o'tkazib, topilgan bo'shliqlarni tuzataman, testlarni yashil qilib PR #772 ni review'ga tayyor (`READY`) holatga o'tkazaman.
