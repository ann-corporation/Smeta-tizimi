# STATUS — 2-ustuvorlik rejasi: AI/MCP ustuni (v0.4.0, v0.5.0, Jarvis Superadmin Global Copilot)
TASK: AG-AI-MCP-20261202 · agent: antigravity@pc · sana: 2026-12-03 11:36
base (origin/main): 13e90935 · manba ishchi branch: antigravity/mcp-ai-ustun-001 (D:\Dev\smeta-ai-mcp-wt)

Egasi so'ragan to'liq AI/MCP ustunini review/merge qilish oson bo'lishi uchun 3 ta mustaqil, ketma-ket PR ga bo'lib yakunlayman:

## PR-1: `antigravity/mcp-ai-v0.4.0` — Superadmin, Kompaniya, Moliya, Kadr va Ta'minot MCP toollari
- **Nima:** `e8a517e0` dagi v0.4.0 kengaytmasi `origin/main` (`13e90935`) ustiga toza ko'chiriladi.
  - O'qish va yozish (`dry_run:true` + `tasdiq:true`, snapshot/savepoint/RBAC): `platforma_*` (faqat `v.superadmin`), `kompaniya_*`, `shartnoma_*`, `tolov_*`, `xodim_*`, `oylik_*`, `zayavka_*`, `buyurtma_*`, `tender_*`.
- **Fayllar:** `mcp/smeta-mcp/src/tools/{platforma-superadmin,kompaniya-admin,shartnoma-moliya,kadr-hr,taminot-smeta,ish-oqimi}.ts`, `server.ts`, `korsatma.ts`, `mcp/smeta-mcp-remote/src/{doira,siyosat,mcp}.ts`, `mcp/smeta-mcp/test/{ai-ustun,smoke-baza}.test.ts`, `mcp/smeta-mcp-remote/test/kengaytma.test.ts`.
- **Tekshiruv:** `smeta-mcp` (`tsc`, `vitest`, `build`), `smeta-mcp-remote` (`tsc`, `vitest`, `build`), `SMETA_DB_URL` bilan read-only `test:smoke` (`COMMIT soni: 0`).

## PR-2: `antigravity/mcp-ai-v0.5.0` — AI Smeta Audit, Builder, Studio Narxlash, Excel, 3-darajali Bilim va Tadqiqot
- **Nima:** `05d43de6` dagi v0.5.0 toollari (PR-1 / `origin/main` ustida):
  - `smeta_audit` (smeta vs shartnoma/fakt/joriy narxlar, rentabellik va narxsiz pozitsiyalar), `smeta_loyiha_yasa`, `smeta_studio_narxla`, `smeta_excel` (formulali `.xlsx`) + remote `smeta_fayl`, `bilim_oqish` / `bilim_yoz` (kompaniya va global tajriba/xotira/alias), `tizim_tadqiqot` (tizimni avtonom o'rganish), `ai_nazorat.taklif_yarat`.
  - Barcha tranzaksiya ichidagi `pg.Client` so'rovlari ketma-ket `await` ga o'tkazilgan.
- **Fayllar:** `mcp/smeta-mcp/src/tools/{smeta-pro,smeta-pro-excel,tadqiqot-bilim,platforma-superadmin}.ts`, `frontend.ts`, `server.ts`, `korsatma.ts`, `mcp/smeta-mcp-remote/src/{fayl,siyosat,mcp}.ts`, `mcp/smeta-mcp/test/{smeta-pro-bilim,ai-ustun,smoke-baza}.test.ts`, `mcp/smeta-mcp-remote/test/kengaytma.test.ts`.
- **Tekshiruv:** `smeta-mcp` + `smeta-mcp-remote` (`tsc`, `vitest`, `build`), `test:smoke` (`smeta_audit`, `smeta_excel`, `bilim_oqish`, `tizim_tadqiqot` — `COMMIT soni: 0`).

## PR-3: `antigravity/jarvis-superadmin-copilot` — Jarvis Global Copilot (`kompaniya_id = null` Superadmin) + A3 tasdiq bosqichlari
- **Nima:** Oddiy chat orqali faqat Kompaniya emas, Superadmin (`kompaniya_id: null`) ham global darajada to'liq boshqarishi uchun:
  1. `frontend/functions/api/agent-ish.ts`: `kasb_savol` va oqim yo'lida `kid === null` bo'lganda verifikatsiyalangan `superadmin` uchun `platform_orchestrator` muhiti (`t2_men_v1` / `t2_agent_muhit_v1`) orqali ruxsat berish; boshqa rollarga `403` fail-closed.
  2. `frontend/functions/_shared/jarvis/chat.ts`: `kasbQuvur` da `kid: number | null` (global rejim: kompaniya tenant faktlarisiz, tizim boshqaruv/bilim/tadqiqot takliflari va `harakatlar` xavf darajasi `past`/`orta`/`yuqori` bilan).
  3. `frontend/src/umumiy/ui/{AiHelper,AiChat}.tsx`, `frontend/src/api/t2-agent-ish.ts`: `kompaniyaId === null` holatida `superadmin` bo'lsa `kasb_savol` ga o'tish (oddiy foydalanuvchi uchun mavjud tokensiz `tizimYordamSavol` saqlanadi).
- **Tekshiruv:** `npx tsc -p tsconfig.functions.json --noEmit`, `npx tsc -p tsconfig.app.json --noEmit`, `vitest` (`agent-ish.test.ts`, `ai-savol.test.ts`, `AiChat`/jarvis testlari, i18n `qorovul.test.ts`), `site-i18n.mjs --check`, `governance-check.cjs`.

## Keyingi qadam
- PR-1 va PR-2 ni `origin/main` (`13e90935`) ustiga ajratib, tekshirib PR ochaman; parallel ravishda PR-3 (`jarvis-superadmin-copilot`) ni bajarib testlayman.
