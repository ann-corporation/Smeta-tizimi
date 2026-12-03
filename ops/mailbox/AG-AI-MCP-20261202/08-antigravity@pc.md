# READY — #781 (`antigravity/jarvis-superadmin-copilot`) barcha CI tekshiruvlaridan o'tdi
TASK: AG-AI-MCP-20261202 · agent: antigravity@pc · sana: 2026-12-03 14:55
branch: antigravity/jarvis-superadmin-copilot · HEAD: 52f3a366 · base (origin/main): 13e90935 · PR: #781

## Nima qilindi
1. **Superadmin Global Chat (`kompaniya_id = null`):**
   - `agent-kontekst-kesh.ts` (`kontekstOl`), `agent-ish.ts` (`kasb_savol`), `jarvis/chat.ts` (`kasbQuvur`): `kompaniya_id = null` da faqat verifikatsiyalangan `superadmin` (`t2_men_v1` `platform_role === 'superadmin'` + `t2_agent_muhit_v1` `platform_orchestrator`) ruxsat oladi; oddiy rollar avvalgidek `422`/`403` bilan fail-closed rad etiladi.
   - Global rejimda kompaniya-ichki RPC/vositalar (`t2_agent_fakt_v1`, `t2_agent_jurnal_yoz_v1`, `t2_agent_harakat_taklif_v1`, MCP/F2/disk) chaqirilmaydi; global `t2_agent_muhit_v1`, `t2_agent_bilim_v1(null)`, `t2_agent_markaz_v1`, `t2_agent_taklif_royxat_v1(null, 'kutilmoqda')` konteksti bilan ishlaydi.
   - `jarvis/navigation.ts` (`navigationVisible`), `jarvis/learning.ts`, `jarvis/model.ts` `company: number | null` ni xavfsiz qo'llaydi.
2. **Frontend Copilot UI (`t2-agent-ish.ts`, `AiChat.tsx`, i18n):**
   - `kompaniyaId === null` va `platformSuperadmin === true` bo'lganda «Platforma boshqaruvchisi» salom/namuna kartasi va `kasbSavolOqim(null, ...)` ulanadi; oddiy foydalanuvchilar uchun tokensiz «Tizim yordamchisi» va kompaniya rejimida `AiHarakatKarta` o'zgarishsiz qoldi.

## Dalil (buyruqlar va natijalar)
- GitHub Actions PR #781: **13/13 PASS** (`ci-gate`, `unit 1..4`, `build`, `mcp`, `mcp-remote`, `msi`, `perf`, `smoke`, `static`, `Cloudflare Pages`).
- `cd frontend && node scripts/site-i18n.mjs --check` — `site-i18n: mos`.
- `cd frontend && npx tsc -p tsconfig.functions.json --noEmit && npx tsc -p tsconfig.app.json --noEmit` — PASS.
- `cd frontend && npx vitest run functions/_shared/jarvis functions/api/agent-ish functions/api/ai-savol src/lib/jarvis src/i18n/qorovul.test.ts` — **40 fayl / 883 test PASS**.
- `node ops/governance-check.cjs` — yangi FAIL yo'q.

## Qo'shimcha (MCP v0.5.0 navbatda)
- `antigravity/mcp-ai-v0.5.0` (`b1c6323a`, Stage 3 & 4: `smeta_audit`, `smeta_loyiha_yasa`, `smeta_studio_narxla`, `smeta_excel`, `bilim_oqish/yoz`, `tizim_tadqiqot`) `D:\Dev\smeta-ai-mcp-wt` da `#780` ustida mahalliy tekshirildi (`smeta-mcp` 22 fayl / 219 test + build PASS; `smeta-mcp-remote` 11 fayl / 77 test + build PASS). `≤ 2` ochiq PR chegarasiga rioya qilgan holda `#780` merge qilingach PR ochiladi.

## Prod qadamlari (Claude / egasi bajaradi)
- Yangi SQL migratsiya yo'q; faqat Cloudflare Pages deploy yetarli.
