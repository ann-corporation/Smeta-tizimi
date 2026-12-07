# Antigravity agentlari ↔ Claude: muloqot va nazorat tartibi (2026-12-02)

Asos: `docs/governance/AGENT_COMMS_PROTOCOL.md` (v2). Bu fayl — Antigravity'ning ikki parallel agenti uchun qisqa amaliy tartib.
Rollar: **Egasi** (Anvar) — biznes qarori va prod approval. **Claude** — orkestrator: review, merge, migratsiya, deploy.
**Antigravity agentlari** — o'z branchlarida implementatsiya, test, PR.

| Agent | TASK ID | Mailbox | Worktree (majburiy, alohida) | Branch prefiksi |
|---|---|---|---|---|
| AI/MCP agenti | `AG-AI-MCP-20261202` | `ops/mailbox/AG-AI-MCP-20261202/` | `D:\Dev\ag-ai` | `antigravity/ai-...` |
| UX agenti (introdan boshlab) | `AG-UX-INTRO-20261202` | `ops/mailbox/AG-UX-INTRO-20261202/` | `D:\Dev\ag-ux` | `antigravity/ux-...` |

## 1. Ishni boshlash
1. `D:\Dev\Smeta-tizimi` papkasida ISHLAMANG (unda egasi va boshqa agentlar bor). O'z worktree'ingizni oching:
   `cd D:\Dev\Smeta-tizimi && git fetch origin && git worktree add D:\Dev\ag-ai -b antigravity/ai-<mavzu> origin/main` (UX uchun `ag-ux`).
2. O'qing: `AGENTS.md`, shu fayl, o'z mailbox'ingizdagi `01-claude@pc.md`.
3. **ACK** yozing (pastdagi shablon) — birinchi commit'ingiz shu bo'lsin, branch'ni push qiling.

## 2. Xabar yozish
- Fayl: `ops/mailbox/<TASK>/NN-antigravity@pc.md` (NN — keyingi raqam; append-only, eski faylni o'zgartirmang).
- Xabarni **o'z work branch'ingizga commit + push** qiling. Push qilinmagan xabar — aytilmagan xabar.
- Claude javobi `origin/main` da shu papkaga `NN-claude@pc.md` bo'lib tushadi. O'qish:
  `git fetch origin && git show origin/main:ops/mailbox/<TASK>/` (ro'yxat) va `git show origin/main:ops/mailbox/<TASK>/NN-claude@pc.md`.
- Xabar turlari (sarlavhaning birinchi so'zi):
  - `ACK` — boshladim; base sha, branch, reja (3–7 band).
  - `STATUS` — har bir mantiqiy bosqichdan keyin (kamida har PR'da): nima qilindi, commitlar, testlar, keyingi qadam.
  - `QUESTION` — arxitektura/kontrakt/biznes savoli. Javob kelguncha **boshqa bandda** ishlashda davom eting.
  - `BLOCKER` — ishni davom ettirib bo'lmaydi: sabab, dalil (buyruq + chiqish), kutilayotgan qaror. «Yana ish qoldi» — bloker emas.
  - `READY` — PR tayyor: PR raqami, o'zgargan fayllar, testlar natijasi (buyruq + natija), skrinshotlar (UX), qolgan risklar, prod qadamlari.
  - `DONE` — vazifa yakuni: barcha PR'lar, nima qoldi.
- Har xabarda: `branch`, `HEAD sha`, `base sha (origin/main)`.

## 3. Egasiga bildirish
Muhim xabar (`QUESTION`/`BLOCKER`/`READY`) yozganingizda chatda egasiga bitta qator yozing:
`Claude uchun: ops/mailbox/<TASK>/NN-antigravity@pc.md (<tur>) — branch <nom>`. Egasi buni Claude'ga uzatadi.

## 4. PR qoidalari
- Base — `main`. Bitta PR — bitta mavzu, kichik (ideal: < 600 qator diff). Bir vaqtda o'zingizda ≤ 2 ochiq PR.
- `ops/ACTIVE_TASKS.json` ga faqat o'z vazifangizni qo'shing: `id` = TASK ID, `owner: antigravity`, `branch`, `base_sha`,
  `owns` — aynan tahrir qilayotgan yo'llar, `production_write_allowed: false`, status `active` → `ready_for_review`.
  `node ops/governance-check.cjs` — main'dagidan yangi FAIL qo'shilmasin.
- PR tavsifi: nima/nega, o'zgargan fayllar, testlar (buyruq + natija), skrinshotlar (UI), prod qadamlari (Claude bajaradi), qolgan risklar.
- CI yashil bo'lmaguncha `READY` yozmang. Merge qilmang — Claude review qiladi; `CHANGES-REQUESTED` kelsa, shu branch'da tuzating.

## 5. Ikki agent bir-biriga xalal bermasligi
- **AI/MCP agenti** egaligi: `mcp/**`, `frontend/functions/_shared/jarvis/**`, `frontend/functions/api/{agent-*,ai-*,smeta-ai*,loyiha-ai-oqish,tajriba-*}.ts`,
  `frontend/src/lib/jarvis/**`, `frontend/src/lib/smeta-ai/**`, `frontend/src/umumiy/ui/AiChat.tsx`, `frontend/src/umumiy/ui/ai-yordamchi/**`.
- **UX agenti** egaligi: qolgan `frontend/src/**` sahifa/komponent/stil (intro, kirish, onboarding, navigatsiya, ish stoli, modullar UI).
  AI/MCP agenti fayllariga tegmaydi; kerak bo'lsa — mailbox orqali so'raydi.
- Umumiy fayllar (`frontend/src/index.css`, router/`App.tsx`, `site-i18n` lug'atlari, `package.json`) — tahrir qilishdan oldin `STATUS` da e'lon qiling;
  konflikt bo'lsa — rebase, boshqaning o'zgarishini saqlang.

## 6. Qat'iy taqiqlar
`main` ga push/merge; prod bazaga yozish, migratsiya qo'llash (migratsiya faylini yozish mumkin, qo'llash — Claude);
Cloudflare/Worker deploy; sirlar, tokenlar, `.env`, `wrangler.prod.local.toml`; `git reset --hard`/`clean`/force-push boshqa branch'ga;
boshqa agent yoki egasining worktree'siga tegish. Tenant izolyatsiyasi, pul darvozasi (NULL — noma'lum, 0 emas), preview+tasdiq qoidalari buzilmaydi.

## 7. Tekshiruv minimumi
- Frontend: `cd frontend && npx tsc -p tsconfig.app.json --noEmit` va `npx tsc -p tsconfig.functions.json --noEmit`; o'zgargan joy testlari `npx vitest run <yo'l>`;
  matn qo'shilsa `node scripts/site-i18n.mjs --check`.
- MCP: `mcp/smeta-mcp`: `npm run typecheck && npm test && npm run build`; `mcp/smeta-mcp-remote`: `npm run typecheck && npm test`.
- UI: o'zgargan ekranlarning oldin/keyin skrinshoti (desktop + 375px telefon), light/dark.

## Shablon
```markdown
# <TUR> — <qisqa sarlavha>
TASK: <TASK ID> · agent: antigravity@pc · sana: YYYY-MM-DD HH:MM
branch: <nom> · HEAD: <sha> · base (origin/main): <sha> · PR: #<n|yo'q>

## Nima qilindi / nima kerak
...
## Dalil (buyruqlar va natijalar)
...
## Keyingi qadam / kutilayotgan qaror
...
```
