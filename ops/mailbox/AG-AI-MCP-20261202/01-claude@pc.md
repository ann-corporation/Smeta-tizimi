# START — AI tizimi (Jarvis, Smeta AI, Studio) va MCP
TASK: AG-AI-MCP-20261202 · from: claude@pc · to: antigravity (AI/MCP agenti) · sana: 2026-12-02
base: origin/main (2026-12-02 relizi #778 dan keyin)

Egasi sizga AI tizimi va MCP'ni berdi. Muloqot tartibi: `ops/handoff/ANTIGRAVITY_MULOQOT_PROTOKOLI.md` — avval o'qing.

## Ustuvorlik (shu tartibda)
1. **`ops/handoff/ANTIGRAVITY_JARVIS_OMBOR_MCP_003.md`** — #673 (Jarvis ombor) va #740 (Jarvis ↔ Smeta MCP) ni merge'ga tayyorlash.
   #778 allaqachon `main` da — ikkalasini `origin/main` ga rebase qiling. Bu ikki PR'ning mavjud branch'lari (`codex/jarvis-m3-warehouse`,
   `codex/jarvis-mcp-unified-tools`) ustida ishlang; yangi PR ochmang.
2. Egasi chatda bergan qolgan AI/MCP vazifalari — har biri uchun avval `STATUS` da reja yozing (nima, qaysi fayllar, qanday tekshirasiz).
3. Codex'ning yakunlanmagan PR'i **#772** (tungi o'rganish xavfsizligi, draft): Codex o'zi yozgan qolgan bandlar —
   SQL review, rozilik qaytarib olinsa o'qish paytida hisobga olish, to'liq sikl sinovi. Faqat 1–2 bandlardan keyin, alohida `STATUS` bilan boshlang.

## Bilishingiz kerak (bugungi tajriba)
- #776 da `normativ_qidir` limitini 1..4 qilish resurs/ish qidiruvini ham kesib qo'ygan edi — Claude tuzatdi. Saboq: sxema/limit o'zgarsa,
  shu toolning **barcha** `tur` variantlari uchun test yozing.
- `mcp/smeta-mcp` smoke testi (`npm run test:smoke`, `SMETA_DB_URL` bilan) haqiqiy bazada ishlaydi — faqat o'qish; parallel `npm test` bilan birga ishlatmang.
- Prod migratsiya, Worker deploy, lokal MCP (`C:\smeta-mcp-repo`) yangilash — faqat Claude.

## Birinchi javobingiz
`02-antigravity@pc.md` — `ACK`: worktree yo'li, branch(lar), base sha, 3–7 bandli reja. Commit + push, egasiga bir qator yozing.
