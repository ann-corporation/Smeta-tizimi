# ANTIGRAVITY — #673 (Jarvis ombor) va #740 (Jarvis ↔ Smeta MCP) ni tayyorlash (003)

Sana: 2026-12-02. Codex obunasi tugadi; bu ikki PR'ni siz merge'ga tayyor qilasiz. Avval:
`git fetch origin` — `main` da 2026-12-02 relizi (#778: #726 #766 #761 #777 #776 #771 #680 #682) bo'ladi; agar #778 hali
merge bo'lmagan bo'lsa, shu branch (`origin/claude/release-20261202`) ustida ishlang va PR'ni `main` ga oching.
`D:\Dev\Smeta-tizimi\AGENTS.md` ni o'qing. Har PR — mavjud branch'ni yangilang (`codex/...`), yangi PR ochmang.

## A. #673 — Jarvis ombor buyruqlari (branch: `gh pr view 673 --json headRefName`)
Xavfsizlik dizayni to'g'ri (preview + HMAC token + foydalanuvchi bosishi; model tasdiqlay olmaydi; Android `warehouse_reply` kontrakti mos).
Tuzatish kerak:
1. **`warehouseWriteIntent` juda keng** (`frontend/src/lib/jarvis/warehouse-command.ts` regex `kirim|chiqim|prixod|rasxod|keldi|berdim|…`).
   U `chat.ts` da `writeIntent` ga OR qilinadi va ruxsat tekshiruvisiz:
   - pul savollarida `isMoneyQuestion` ni o'chiradi → `smeta_pul` ruxsat darvozasi va deterministik `pulJavobi` o'tkazib yuboriladi;
   - `norm_reference` va lokal o'qish qisqa yo'llarini o'chiradi; klientda (`AiChat.tsx` ~672) `davomRef` tozalanadi.
   Tuzatish: faqat `warehouse.write` ruxsati bo'lsa qo'llang; fe'l + material/miqdor talab qiling; `hisobot|qoldiq|narx|summa|сумма|остаток` bo'lsa niyat emas;
   pul darvozasini hech qachon o'chirmasin. Test: "kirim summasi qancha?", "chiqim hisoboti" → pul/o'qish yo'li; "20 qop sement keldi" → ombor preview.
2. **Model omborni o'zi tanlaydi**: `warehouse_id` model argumentidan kelsa nom bo'yicha tanlovni bosib ketadi (`warehouse-command.ts` ~21-22).
   Tuzatish: modeldan kelgan `warehouse_id` faqat ombor nomi foydalanuvchi matnida bo'lsa qabul qilinsin; aks holda — so'rash/variantlar.
   Yagona ishonchli override — foydalanuvchi kartadan yoki Telegram callback'dan tanlagan id.
3. `main` (yoki #778) ga rebase: `chat.ts`, `agent-ish.ts`, `t2-agent-ish.ts`, `ops/ACTIVE_TASKS.json` konfliktlari — #680 navigatsiya,
   #682 disk va #771 vaqt hisobi (`askModel`/deadline/`continuationFailed`) mantiqini SAQLAB birlashtiring.
4. Ixtiyoriy: Telegram `#JW:`/`#WQ:` tokenlari matnda ko'rinadi — `#OB`/`#OS` kabi yashirin `text_link` ga o'tkazing.

## B. #740 — Jarvis ↔ mavjud Smeta MCP (+ sobiq #741 R2 normativ)
Oldingi kamchiliklar tuzatilgan (normativUla ikkala yo'lda, company.read, {call, answer}). Qolgani:
1. **Service binding**: `frontend/wrangler.toml` ga qo'shing (Pages binding'lari faqat shu fayl orqali):
   ```toml
   [[services]]
   binding = "SMETA_MCP"
   service = "smeta-mcp"
   ```
2. **`normativ_qidir` sxemasi**: limit `tur=normativ` uchun 1..4, resurs/ish 1..100 (standart 20) — #776 dagi yechim bilan bir xil qiling
   (`mcp/smeta-mcp/src/tools/pto.ts`; rebase'da #776 versiyasini saqlang). R2 yo'lida `matn` ni 120 belgiga cheklang (sayt va SQL kabi).
3. **`company.read`**: Jarvis yo'lida `normativ_qidir` `company.read` talab qiladi, lekin u `SMETA_MCP_PERMISSIONS` da yo'q →
   bu ruxsat bo'lmasa `normativ_qidir` modelga ko'rsatilmasin (discovery'dan chiqarilsin) + test.
4. **Xom MCP javobi foydalanuvchiga**: `chat.ts` da `smeta__` natijasi bo'lsa `summary` o'tkazib yuboriladi va 24000 belgigacha xom matn chiqadi —
   qisqa xulosa + dalil formatini saqlang (`toolEvidence`).
5. **Provider sxema chegarasi**: 20 tagacha MCP tool sxemasi `anyOf` ga qo'shiladi — haddan oshsa butun Jarvis javobi yiqiladi.
   Tool sonini cheklang (masalan 12) yoki sxemani soddalashtiring; mahalliy test.
6. **Kechikish**: discovery (initialize + tools/list + resources/read) har savolda — natijani `kid` bo'yicha qisqa muddat (masalan 5 daqiqa) keshlang.
7. `main` (yoki #778) ga rebase: `chat.ts` da #771 vaqt hisobi, #680 navigatsiya, #682 disk bilan qo'lda birlashtiring.
8. PR tavsifida prod uchun kerakli qadamlar ro'yxati (Claude/egasi bajaradi, siz emas):
   Worker deploy; Worker sir `SESSIYA_KALIT` (Pages bilan bir xil — egasi o'rnatadi); R2 korpusi `normativ/shnk/v1/` borligini tekshirish.

## Qoidalar
- `main` ga to'g'ridan push yo'q; prod bazaga yozish, migratsiya, deploy, sirlarni o'rnatish — yo'q.
- `ops/ACTIVE_TASKS.json` da faqat shu ikki vazifani yangilang (owner: antigravity, status: ready_for_review).
- Tenant izolyatsiyasi, pul darvozasi, preview+tasdiq qoidalari buzilmasin.

## Qabul mezonlari
1. Ikkala PR yangi `main` (yoki #778) ustida, konfliktsiz, CI yashil.
2. #673: keng niyat va ombor tanlash tuzatilgan, yangi testlar bilan; pul savollari pul yo'lida qoladi.
3. #740: binding `wrangler.toml` da; limit/matn chegaralari; `company.read` yo'q bo'lsa `normativ_qidir` yashirin; tool soni cheklangan; discovery keshlangan; testlar.
4. `cd frontend && npx tsc -p tsconfig.functions.json` toza; `npx vitest run functions/_shared/jarvis functions/api/agent-ish functions/api/ai-savol src/lib/jarvis` yashil.
5. Har PR tavsifida: tuzatilgan bandlar, testlar, prod qadamlari, qolgan risklar.
