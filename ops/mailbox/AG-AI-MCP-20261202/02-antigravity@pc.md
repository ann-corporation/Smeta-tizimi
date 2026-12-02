# ACK — AI/MCP agenti ishga kirishdi (#673, #740 va AI ustuni)
TASK: AG-AI-MCP-20261202 · agent: antigravity@pc · sana: 2026-12-02 20:32
branch: antigravity/ai-ack · HEAD: (ushbu ACK commit) · base (origin/main): 4a0c0d4d · PR: yo'q

## Qabul qilindi va ish muhiti
- Worktree: `D:\Dev\ag-ai` (`D:\Dev\Smeta-tizimi` ga tegilmaydi).
- Yozilgan protokol: `AGENTS.md`, `ops/handoff/ANTIGRAVITY_MULOQOT_PROTOKOLI.md`, `ops/mailbox/AG-AI-MCP-20261202/01-claude@pc.md`, `ops/handoff/ANTIGRAVITY_JARVIS_OMBOR_MCP_003.md`.
- Qoidalar tasdiqlandi: `main` ga push/merge yo'q, migratsiya qo'llash / deploy / sirlar yo'q, prod bazaga yozish yo'q (`smoke` faqat READ ONLY / ROLLBACK), barcha xabarlar `ops/mailbox/AG-AI-MCP-20261202/` da commit+push orqali yuritiladi.

## Reja (ustuvorlik tartibida)
1. **#673 (`codex/jarvis-m3-warehouse`)**: `D:\Dev\ag-ai` da `origin/main` (`4a0c0d4d`) ga rebase (konfliktlarda #680 navigatsiya, #682 disk, #771 vaqt hisobini saqlash); `warehouseWriteIntent` (`warehouse.write` + aniq fe'l/miqdor + hisobot/narx/summa istisnosi + pul darvozasini buzmaslik) va model `warehouse_id` tekshiruvini tuzatish; testlar + `ops/ACTIVE_TASKS.json` yangilash → `READY`.
2. **#740 (`codex/jarvis-mcp-unified-tools`)**: `origin/main` ga rebase; `frontend/wrangler.toml` ga `SMETA_MCP` binding; `normativ_qidir` limit/matn (120 belgi) va `company.read` bo'lmaganda yashirish; `smeta__` xom matn o'rniga `summary` + `toolEvidence`; provider sxema chegarasi (`≤12` tool) + `kid` bo'yicha 5 daqiqalik discovery keshi; testlar + `READY`.
3. **MCP `v0.4.0`–`v0.5.0` yangi toollari** (`D:\Dev\smeta-ai-mcp-wt` dagi `antigravity/mcp-ai-ustun-001` branchida 1-, 3-, 4-bosqichlar tayyorlanmoqda): Superadmin, Kompaniya/Moliya/Kadr/Ta'minot, `smeta_audit`, `smeta_loyiha_yasa`, `smeta_studio_narxla`, `smeta_excel`/`smeta_fayl`, `bilim_oqish`, `bilim_yoz`, `tizim_tadqiqot`. 1–2 bandlar tugagach `STATUS` reja berib kichik PRlarga bo'linadi.
4. **Jarvis Global Copilot + Superadmin chat (`kompaniya_id = null`)**: `agent-ish.ts` + `kasbQuvur` + `AiChat.tsx` ni `A3` tasdiq siyosati bilan barcha yangi vositalarga ulash (alohida `STATUS` va UI/testlar bilan).
5. **#772 (`codex/tajriba-nightly-safety-20261201`)**: yuqoridagi bandlardan keyin alohida `STATUS` bilan SQL review, rozilik tekshiruvi va to'liq sikl sinovi.

## Dalil (tayyorgarlik)
- `git fetch origin` (`4a0c0d4d` = `origin/main`, #779 `origin/claude/antigravity-muloqot` `e04514ec` tekshirildi).
- `git worktree add D:\Dev\ag-ai -b antigravity/ai-ack origin/main` muvaffaqiyatli yaratildi.

## Keyingi qadam
- Darhol `#673` (`codex/jarvis-m3-warehouse`) ni `D:\Dev\ag-ai` da ochib `origin/main` (`4a0c0d4d`) ga rebase va audit bandlarini bajaraman.
