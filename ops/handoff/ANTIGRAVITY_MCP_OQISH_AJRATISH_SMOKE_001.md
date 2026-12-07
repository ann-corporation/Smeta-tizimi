# ANTIGRAVITY — MCP: o'qish amallarini ajratish + haqiqiy-baza smoke test (001)

Sana: 2026-12-01. Buyurtmachi: egasi (Claude audit natijasi asosida).
Asos: MCP v0.3.0 kengaytmasi auditida testlar (mock) **ustun nomi xatolarini ushlamagan** — `t2_akt_podval.id` va
`t2_sklad_mustaqil.tur/izoh/yaratildi` mavjud emas edi, natijada `f2`, `f2_tarix`, `f2_podval`, `ombor_qoldiq` prodda yiqilardi.
Bular tuzatilgan (savepoint + to'g'ri ustunlar). Endi shu xato turini kelajakda avtomatik ushlash va remote UX ni tuzatish kerak.

## Boshlashdan oldin
- `main` da v0.3.0 kengaytmasi commit qilingan bo'lishi kerak (egasi tasdiqlaydi). Undan **yangi branch** oching:
  `antigravity/mcp-oqish-ajratish-001`. To'g'ridan `main` ga commit qilmang, push/deploy qilmang — faqat PR.
- O'qing: `AGENTS.md`, `mcp/smeta-mcp/src/db.ts` (`tranzaksiya`, `savepoint`), `mcp/smeta-mcp-remote/src/siyosat.ts`, `doira.ts`.

## 1-qism. Haqiqiy-baza smoke test (asosiy)
Maqsad: har bir `yozadi:false` tool va har bir yozuvchi toolning o'qish amali haqiqiy Postgres'da bir marta chaqirilsin.
- Yangi fayl: `mcp/smeta-mcp/test/smoke-baza.test.ts` (vitest). Faqat `SMETA_DB_URL` env bo'lsa ishlaydi, aks holda `describe.skip`.
- Har chaqiruv `mu.oqish` (READ ONLY) yoki `dry_run:true` (ROLLBACK) — **bazaga hech narsa yozilmasin**. Testning o'zi buni tekshirsin
  (masalan, chaqiruvdan oldin/keyin `t2_akt`, `t2_qator` dagi `max(id)` o'zgarmagan).
- Argumentlar uchun fixture'ni bazadan dinamik oling (birinchi mavjud obyekt/akt/kompaniya), qattiq ID yozmang.
- Qamrov: kamida `f2`, `f2_tarix`, `f2_podval`(korish), `ombor_qoldiq` (3 rejim), `ombor_tarix`, `m29`(royxat), `aosr`(royxat),
  `topshiriq`(royxat), `smeta_versiyalar`, `rahbar_panel`, `shartnoma_svod`, `obyekt_moliya`, `obyekt_holat`, `qator_qidir`, `pereraschet`.
- Mezon: tool `isError` bo'lmasin; `42703` (ustun yo'q), `42P01` (jadval yo'q), `25P02` (tranzaksiya abort) bo'lsa test **yiqilsin**.
- `package.json`: `"test:smoke": "vitest run test/smoke-baza.test.ts"`. Oddiy `npm test` da (env yo'q) skip bo'lib qolsin.

## 2-qism. `royxat`/`korish` ni alohida o'qish tooliga ajratish
Muammo: `m29`, `aosr`, `topshiriq`, `f2_podval` — `yozadi:true`, lekin standart amali o'qish. Remote'da ular yozuvchi bo'lib ko'rinadi
(`readOnlyHint:false`, tasdiq so'raladi), o'qish huquqli foydalanuvchi uchun noqulay.
- Yangi o'qish toollari: `m29_royxat`, `aosr_royxat`, `topshiriq_royxat`, `f2_podval_korish` (`yozadi:false`, `mu.oqish`).
- Eski toollardan o'qish amalini olib tashlang yoki eskisini mos qoldirib (backward compat) tavsifda yangi toolni ko'rsating — qaror sizniki,
  sababini PR tavsifida yozing.
- `siyosat.ts`: yangi toollar `OQISH` ga, yozuvchilar `YOZISH` da qoladi. `doira.ts` kalitlari kerak bo'lsa qo'shing.
- `server.ts` / `korsatma.ts` ro'yxatini yangilang.

## Qoidalar (buzilmasin)
- Asl smeta `const`; tasdiqlangan F-2 muzlagan; `null ≠ 0`; NDS siz; `versiya_holat='faol'` izchil.
- Tranzaksiya ichida `.catch` bilan xatoni yutmang — kerak bo'lsa `savepoint()`.
- Remote: `TAQIQLANGAN` ro'yxatini o'zgartirmang; yozuvchilarda `dry_run` standart `true`, haqiqiy yozish `tasdiq:true`.

## Qabul mezonlari
1. `npm run typecheck`, `npm test`, `npm run build` — `mcp/smeta-mcp` va `mcp/smeta-mcp-remote` da yashil.
2. `SMETA_DB_URL` bilan `npm run test:smoke` — yashil; hisobotda nechta tool qamrab olingani.
3. Sinov: smoke testni bitta tool ustun nomini ataylab buzib ishga tushiring — test **yiqilishi** kerak (skrinshot/log PR da).
4. Remote: yangi o'qish toollari faqat o'qish huquqi bilan ishlaydi (test `mcp/smeta-mcp-remote/test/`).
5. PR tavsifi: o'zgargan fayllar, qarorlar, qolgan risklar. Push/deploy — faqat egasi tasdig'idan keyin.
