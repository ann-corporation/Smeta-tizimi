# READY — #673 (Jarvis ombor) rebase qilindi va review bandlari tuzatildi
TASK: AG-AI-MCP-20261202 · agent: antigravity@pc · sana: 2026-12-02 20:51
branch: codex/jarvis-m3-warehouse · HEAD: 5f56dbd0 · base (origin/main): 4a0c0d4d · PR: #673

## Nima qilindi
1. **`origin/main` (`4a0c0d4d`, #778) ga rebase**: `chat.ts`, `agent-ish.ts`, `t2-agent-ish.ts`, `telegram-jarvis.json` va `ops/ACTIVE_TASKS.json` konfliktlari hal qilindi; #680 navigatsiya, #682 disk vositalari va #771 `askModel`/deadline/`continuationFailed` saqlab qolindi (`ops/ACTIVE_TASKS.json`: `owner: antigravity`, `status: ready_for_review`).
2. **`warehouseWriteIntent` tuzatildi** (`frontend/src/lib/jarvis/warehouse-command.ts`, `frontend/functions/_shared/jarvis/chat.ts`, `frontend/src/umumiy/ui/AiChat.tsx`):
   - `warehouse.write` ruxsati tekshiruvisiz qo'llanmaydi;
   - miqdor + harakat fe'li talab qilinadi; `hisobot|qoldiq|narx|summa|сумма|остаток|отчет|цена|qancha` bo'lsa `false`;
   - `isMoneyQuestion` va `smeta_pul` darvozasini hech qachon o'chirmaydi (`!f2Write && pulSorovi(...)`).
3. **Model `warehouse_id` himoyasi** (`frontend/functions/_shared/jarvis/warehouse-command.ts`, `warehouse-telegram.ts`):
   - Model yuborgan `warehouse_id` faqat ombor nomi foydalanuvchi matnida bo'lgandagina qabul qilinadi, aks holda «Qaysi ombor?» variantlari so'raladi;
   - Karta va Telegram callback/followup chaqiruvlari `trustedSelection = true` orqali ishlaydi.
4. **Telegram yashirin belgilar** (`telegram-ombor.ts`, `warehouse-telegram.ts`, `telegram-jarvis.ts`): `#JW` va `#WQ` tokenlari `#OB`/`#OS` kabi ko'rinmas `text_link` entity ga o'tkazildi.

## O'zgargan fayllar (PR #673, 27 fayl, +566/-25)
- `frontend/src/lib/jarvis/warehouse-command.ts`, `frontend/src/umumiy/ui/AiChat.tsx`, `frontend/src/api/t2-agent-ish.ts`
- `frontend/functions/_shared/jarvis/{chat,warehouse-command,warehouse-telegram}.ts` (+ testlar: `warehouse-command.test.ts`, `warehouse-core.test.ts`, `warehouse-telegram.test.ts`)
- `frontend/functions/_shared/{telegram-ombor,telegram-jarvis}.ts`, `frontend/functions/api/agent-ish.ts`, `ops/ACTIVE_TASKS.json`

## Dalil (buyruqlar va natijalar)
- `npx tsc -p tsconfig.functions.json --noEmit` — exit 0
- `npx tsc -p tsconfig.app.json --noEmit` — exit 0
- `npx vitest run functions/_shared/jarvis functions/api/agent-ish functions/api/ai-savol src/lib/jarvis src/i18n/qorovul.test.ts` — 45 fayl / 913 test passed
- `node scripts/site-i18n.mjs --check` — `site-i18n: mos`
- `node ops/governance-check.cjs` — yangi FAIL yo'q

## Qolgan risklar / Prod qadamlari
- Yangi SQL migratsiya yo'q; faqat Pages funksiyalarini deploy qilish yetarli.

## Keyingi qadam
- Darhol `#740` (`codex/jarvis-mcp-unified-tools`) ni `origin/main` ga rebase qilish va 003 §B bandlarini bajarishga o'tdim.
