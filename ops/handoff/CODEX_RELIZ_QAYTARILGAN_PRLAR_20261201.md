# CODEX — relizdan qaytarilgan PR'lar (2026-12-01)

Kontekst: 2026-12-01 relizida (#774 = MCP v0.3.0 #773 + 13 ta ko'rib chiqilgan PR) quyidagilar kiritilmadi.
Har birini **yangi `main` ustiga rebase** qiling, tuzating, CI yashil bo'lsin. `ops/ACTIVE_TASKS.json` konfliktlari —
vazifa id bo'yicha birlashtiring (boshqa vazifalarni o'chirmang). Prod migratsiyasi — faqat egasi tasdig'i bilan.

Relizga chiqqanlar (vazifalari `completed`): #746, #678, #702, #703, #708, #713, #717, #721, #738, #743, #750, #759, #677.

## Tuzatib qayta topshirish

### #741 — MCP: R2 normativ manbai (FIX)
1. `mcp/smeta-mcp-remote/src/mcp.ts`: `normativUla(mu, env, v)` faqat `mcpFetch` da; #740 ning Jarvis yo'li (`mcpVakolatFetch`)
   uni chaqirmaydi → Jarvis `normativ_qidir` SQL fallback'ga tushadi. `mcpVakolatFetch` ichida ham `masofaviyServer` dan oldin chaqiring.
2. `mcp/smeta-mcp-remote/src/normativ.ts:11-14`: faqat a'zolik tekshiriladi; sayt (`frontend/functions/api/normativ-qidir.ts`)
   `company.read` talab qiladi (superadmin'dan tashqari) — bir xil qiling.
3. `mcp/smeta-mcp/src/tools/pto.ts` `normativQidir`: `limit ?? 20` (max 100). Prod `t2_normativ_qidir_v1` faqat `p_limit BETWEEN 1 AND 4`
   qabul qiladi (SQL fallback doim INPUT_INVALID), R2 yo'lida esa 100 ta o'qish. Sayt kabi 1..4 ga cheklang.

### #740 — Jarvis ↔ Smeta MCP (FIX, #741 bilan birga)
- `frontend/functions/_shared/jarvis/chat.ts` MCP tsikli: `results` va `[...seen][index]` indekslari MCP va lokal o'qish toollari aralashganda
  mos kelmasligi mumkin — `{call, answer}` juftini saqlang.
- #773 (MCP v0.3.0) yangi o'qish toollari Jarvis'ga ko'rinishi uchun `frontend/src/lib/jarvis/mcp-contract.ts` `SMETA_MCP_READS` ni kengaytirish — alohida qaror.
- Prod: Pages service binding `SMETA_MCP` + Worker `SESSIYA_KALIT` kerak.

### #680 — Jarvis navigatsiya + F2 konteksti (FIX)
- `F2TarixNative.tsx` ~462: `ArxivTugma onDone` `setSelectedAktId(null)` → `aktTanla(null)` bo'lsin (aks holda URL da eski `akt` qoladi, panel bo'sh).
- Obyekt almashganda URL dagi `akt` tozalanishini tekshiring.
- `chat.ts` da #740 MCP tsikli bilan chuqur konflikt — #740/#741 dan keyin rebase.

### #682 — Jarvis Disk o'qish (xavfsiz, faqat rebase)
- `chat.ts` / `agent-ish.ts` konfliktlari (#740 bilan). Mantiq o'zgarishi shart emas.

### #739 — nakrutka shartnoma darajasida (FIX — chiqarilmasin)
1. `t2_nakrutka_podval_saqla_v1` endi shartnoma foizidan farqni `istisno_dalil` siz rad etadi, lekin sayt yo'li
   (`frontend/functions/api/sb-yoz.ts:281` `nakrutka_podval_saqla`) da `istisno_dalil` maydoni ham, `SHARTNOMA_FOIZIDAN_FARQ` xatosi ham yo'q →
   podval muharriri foydalanuvchini sababsiz bloklaydi. UI maydoni + xato matni qo'shing.
2. Ikkala sinxron trigger xatoni `raise warning` bilan yutadi → qoralama F-2 jim eskirib qoladi. Audit/outbox yozuvi qo'shing.
3. Mavjud 6 ta obyekt (27 qator) podval foizi shartnomadan farq qiladi, ularda 4 ta qoralama F-2 bor — egasi bilan qaror:
   dalil qo'shish yoki shartnoma qiymatiga qaytarish. Avval farq funksiyasini read-only audit sifatida ishga tushiring.
4. Migratsiya versiyasi (20270120100000) prod max (20270124000400) dan eski — qo'lda qo'llanadi.
Migratsiya prodda ROLLBACK sinovidan o'tgan (2026-12-01).

### #771 — Studio: kuzatilgan chastota (FIX)
1. `20270125000001_*.sql:2,11`, `20270125000004_*.sql:2`: `create function` → `create or replace function`.
2. `20270125000002_*.sql`: `create index concurrently if not exists`; tranzaksiyasiz alohida, 01 dan keyin qo'llanadi; keyin `pg_index.indisvalid` tekshiruvi.
3. Acceptance (sxema/grant smoke) fayli qo'shing; `domen-katalog.snapshot.json` ni yangilang (AGENTS 12-qoida).
4. #774 bilan konflikt: `chat.ts`, `read-tools.ts`, `agent-ish.ts`, `ai-savol.ts` — rebase va qo'lda hal qiling.
Migratsiyalar (01, 04) prodda ROLLBACK sinovidan o'tgan.

### Kichik kuzatuvlar (chiqqan PR'lar, follow-up)
- #713 `contract-scope.ts:6`: "2026-05 lot 8" → lot "05" olinadi; raqamli lotni `\d-` dan keyin olmang + test. Bekor obyekt butun lotni "unavailable" qilmasin.
- #708: model kontekstiga tool metama'lumoti hajm chegarasisiz uzatiladi — chegaralang.
- #721: juda uzun javob cheksiz ko'p Telegram xabariga bo'linadi — yuqori chegara.
- #759: har tab uchun shifrlangan IndexedDB slotlari tozalanmaydi.
- #677: klient `warehouse_reply` ni o'qiydi, lekin server uni hali chiqarmaydi (#673 server qismi).

### Konflikt / CI
- #766, #726, #673 — `main` bilan konflikt; #761 — CI yiqilgan. Rebase + yashil CI.
