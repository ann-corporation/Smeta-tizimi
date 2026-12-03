# READY — #740 (Jarvis ↔ Smeta MCP) rebase qilindi va review bandlari tuzatildi
TASK: AG-AI-MCP-20261202 · agent: antigravity@pc · sana: 2026-12-03 11:32
branch: codex/jarvis-mcp-unified-tools · HEAD: c4e13f00 · base (origin/main): 4a0c0d4d · PR: #740

## Nima qilindi
1. **`origin/main` (`4a0c0d4d`, #778) ga rebase**: `chat.ts`, `agent-ish.ts`, `pto.ts` va `ops/ACTIVE_TASKS.json` konfliktlari hal qilindi; #680 navigatsiya, #682 disk vositalari (`{ call, answer }` tuzilmasi tiklandi), #771 `askModel`/deadline saqlandi (`ops/ACTIVE_TASKS.json`: `JARVIS-MCP-DIRECT-20261121` -> `owner: antigravity`, `status: ready_for_review`).
2. **Service binding**: `frontend/wrangler.toml` ga `[[services]] binding = "SMETA_MCP" service = "smeta-mcp"` qo'shildi.
3. **`normativ_qidir` sxemasi va R2 matn chegarasi**: `mcp/smeta-mcp/src/tools/pto.ts` da `normativ` limiti `1..4` (standart `4`), `resurs`/`ish` `1..100` (standart `20`) saqlandi; `mcp/smeta-mcp-remote/src/normativ.ts` da R2 yo'li `matn` i 120 belgiga cheklandi (`test/normativ.test.ts` barcha turlar va 121-belgi rad testi bilan yopildi).
4. **`company.read` himoyasi**: `company.read` ruxsati bo'lmaganda `normativ_qidir` ham remote SSO (`mcp/smeta-mcp-remote/src/mcp.ts`), ham Jarvis client (`mcp-client.ts`, `chat.ts`) discovery'sidan chiqariladi va `MCP_CALL_DENIED` bilan bloklanadi.
5. **Qisqa xulosa + Dalil (`toolSummary` + `toolEvidence`)**: `chat.ts` da `smeta__` natijalari uchun `toolSummary` qayta yoqildi; `mcp-client.ts` (`formatMcpEvidence`) >1600 belgili ko'p qatorli natijani raqam/qator kesmasdan `\n\n` bloklarga ajratadi.
6. **Provider sxema chegarasi (`<= 12`)**: `MAX_JARVIS_MCP_TOOLS = 12` (`mcp-contract.ts`, `f2_jami` birinchi 12 talikda), `simplifyInputSchema` `$schema`/ichki `description`/`anyOf` shovqinini olib tashlaydi.
7. **Discovery keshi**: `(service, company, companyRead)` bo'yicha 5 daqiqalik TTL keshi (`mcp-client.ts`).

## Dalil (buyruqlar va natijalar)
- `cd frontend && npx tsc -p tsconfig.functions.json --noEmit` va `npx tsc -p tsconfig.app.json --noEmit` — exit 0
- `cd frontend && npx vitest run functions/_shared/jarvis functions/api/agent-ish functions/api/ai-savol src/lib/jarvis src/i18n/qorovul.test.ts` — 41 fayl / 913 test PASS
- `cd frontend && node scripts/site-i18n.mjs --check` — `site-i18n: mos`
- `cd mcp/smeta-mcp && npm run typecheck && npm test && npm run build` (`SMETA_DB_URL=''`) — PASS (20 fayl / 209 passed, 40 skipped)
- `cd mcp/smeta-mcp-remote && npm run typecheck && npm test` — 13 fayl / 147 test PASS
- `node ops/governance-check.cjs` — yangi FAIL yo'q

## Prod qadamlari (L0 / egasi bajaradi)
1. `mcp/smeta-mcp-remote` (`smeta-mcp`) Worker deploy qilish.
2. Worker sir `SESSIYA_KALIT` ni Pages bilan bir xil qiymatga o'rnatish (`HYPERDRIVE` / `SUPABASE_URL` / `NORMATIV_R2` tekshiruvi bilan).
3. R2 korpusida `normativ/shnk/v1/` obyektlari borligini va Pages `SMETA_MCP` service binding'ni tekshirish.

## Keyingi qadam
- 1-ustuvorlik (#673 va #740) yakunlandi. Endi 2-ustuvorlik (AI/MCP ustuni Stage 1/3/4 modularizatsiyasi + Stage 2 Jarvis Copilot / Superadmin global chat) bo'yicha `05-antigravity@pc.md` (`STATUS`) rejasini yozaman.
