# Smeta Tizimi (TIZIM_02) — agent boot

**Birinchi shu. 5–10 daqiqada nima qilish kerakligini bilasiz — butun reponi qidirmang.**

## 1. Nima qilish kerak — Obsidian HOME
Kanonik bilim egasining Obsidian vault'ida (asl bosh manba):
- Noutbukda: `D:\Obsidian\Anvar_Brain\20_PROJECTS\Smeta-tizimi\Smeta-tizimi.md` (🏠 HOME)
- Boshqa mashinada: GitHub `ann-corporation/anvar-brain` → `20_PROJECTS/Smeta-tizimi/`

HOME eng tepasida **"HOZIR NIMA QILISH KERAK"** turadi. O'qish tartibi:
1. `CURRENT_STATE.md` — nima ishlaydi, nima buzilgan (faqat joriy holat)
2. `PRODUCT_ROADMAP.md` — yagona navbat; o'z bandingizni oling
3. `CODEMAP.md` — faqat o'z domainingiz qatori (sahifa, API, lib, RPC, migratsiya, test)
4. `ROLE_TRUST_MODEL.md` — buzilmaydigan qonunlar (smeta CONST, F2 muzlaydi, NULL ≠ 0, F2 = nakopitelniy = F3 …)
5. `KOORDINATSIYA.md` — rollar (Claude — rahbar/implementer, Codex — oson ishlar/review), TASK PACKET shakli

Yangi g'oya → `IDEA_INBOX.md`; egasi qarori → `DECISIONS.md`; risk → `RISK_REGISTER.md`.

## 2. Repo qoidalari
- `docs/governance/CONSTITUTION.md` — texnik konstitutsiya (Supabase haqiqat, nomli RPC, tenant, actor, operation_id, versiya). Buzilmaydi.
- `docs/architecture/*` — qabul qilingan kontraktlar (faqat vazifaga tegishli bo'lsa).
- `ops/tasks/<ID>.json` — task qulflari, har task alohida fayl (`owns` — faqat shu yo'llarni tahrirlang; `ops/ACTIVE_TASKS.json` faqat indeks, unga task yozilmaydi); `ops/mailbox/INBOX.md` — boshqa mashinadagi agentlar uchun.
- `docs/governance/OWNER_AUTHORIZATION.md`, `AGENT_CAPABILITY_POLICY.md` — egasining doimiy ruxsati va agent chegaralari (Antigravity — faqat audit).
- Handoff oldidan: `node ops/governance-check.cjs`.

## 2a. Til qoidasi (egasi, 2026-10-02 — har ishda majburiy)
Interfeys 4 tilda: o'zbek lotin (manba), o'zbek kirill, rus, ingliz (`frontend/src/i18n/`).
- Interfeysdagi har matn: `t('Oʻzbek lotin matni')` (`import { t } from '…/i18n/til'`). Kalit = o'zbek lotin matnning o'zi; `{nom}` o'rinbosarlar.
- Yangi matn qo'shsangiz — shu commitda tarjimani O'Z YANGI faylingizga yozing: `frontend/src/i18n/lugat/qism/<mavzu>.json` (`{ "kalit": { "ru": "...", "en": "..." } }`). `lugat/ru.json`/`en.json` oxiriga YOZMANG — parallel PR lar ziddiyatga tushadi. O'zbek kirill QO'LDA yozilmaydi: `lotinKirill()` avtomatik; qoidaga sig'maganlar — `lugat/kirill-istisno.json`.
- Yangilik qo'shish («Nima yangi» banneri): BITTA yangi fayl `frontend/yangiliklar/YYYYMMDD-slug.json` (`{ "sana", "sarlavha", "bandlar": [] }`; bir kunda bir nechta bo'lsa `YYYYMMDD-HHMM-slug.json`). id/hisoblagich YO'Q; `/yangiliklar.json` build paytida yig'iladi (`frontend/scripts/yangiliklar-yigish.mjs`). Eski `public/yangiliklar.json` ni QAYTA YARATMANG.
- Qidiruv/kiritish lotin va kirillni bir xil ko'rishi kerak: `qidiruvKaliti()` / `qidiruvdaBor()`.
- Rasmiy hujjatlar (F2, F3, M-29, akt…) RUS tilida qoladi; smeta/obyekt ma'lumotlari tarjima qilinmaydi.
- Qo'riqchi: `src/i18n/qorovul.test.ts` — t() matnlarida ru/en majburiy; fayldagi t() siz matnlar soni `src/i18n/baza.json` dan oshmaydi (yangi faylda 0). Matnni o'tkazgach: `npm run i18n:baza` (faqat kamaytiradi).

## 2b. Pul summasi qoidasi (egasi, 2026-10-24 - har ishda majburiy)
Tizimdagi HAR pul summasi: USTAMALI (nakrutka bilan, asosiy/katta) + ustamasiz (yonida kichik), NDS siz; QQS faqat alohida yorliq bilan. Yangi formula yozilmaydi: `frontend/src/umumiy/ui/SummaJuft.tsx` + `useUstamaliSumma` + `lib/ustamali-summa.ts`. Kategoriya noma'lum bo'lsa - `taxminiy (kat noma'lum: N so'm)`, 0 emas. Joylar ro'yxati - Obsidian CODEMAP.

## 2c. Smeta versiyasi qoidasi (egasi, 2026-10-29 — har ishda majburiy)
**t2_qator o'quvchisi versiyani hisobga olishi shart.** Eski smeta qatorlari o'chirilmaydi (`versiya_holat = 'almashtirilgan'`, F2 tarixi ularda); joriy smeta — `versiya_holat = 'faol'`.
- A — smeta asosi (hajm/narx/summa, jami, narxsiz, ustama, AI konteksti, narxlash, qidiruv, eksport ko'rinishi): faqat `versiya_holat = 'faol'`.
- B — tarix (F2/fakt `t2_akt_qator` orqali, muhr, jurnal, id bo'yicha yozuvchi, texnik): filtrsiz, lekin `public.t2_versiya_xabardorlik_ruxsat` ga sabab bilan yoziladi (yoki izohda `versiya: tarix|texnik|eskirgan|versiya`).
- C — aniq versiya obyektlari (`t2_smeta_versiya*`, faollashtirish, moslik).
- Shlyuz: `/api/sb` `t2_qator` ni sukut bo'yicha faqat faol beradi (`frontend/functions/_shared/versiya-oqish.ts`); tarix kerak bo'lsa — aniq `versiya: 'tarix'`. Ekranda alohida filtr yozilmaydi.
- Qo'riqchi: `select * from public.t2_versiya_xabardorlik_audit_v1()` bo'sh bo'lishi shart (har migratsiya qabulida); repo testi `frontend/src/lib/smeta-versiya/versiya-qoriqchi.test.ts` yangi migratsiyadagi t2_qator o'quvchisini tekshiradi. Farq ekrani — mavjud «Versiyalar va farq» (`SmetaVersiyaFarq.tsx`), yangisi yaratilmaydi.

## 3. Ish tugagach (majburiy)
Gate'lar (`CODEMAP.md` oxirida) → commit → push → deploy tekshiruvi → Obsidian: `CURRENT_STATE.md` **qayta yoziladi**, `PRODUCT_ROADMAP.md` da band holati, `AGENT_LOG.md` ga bir qator. Bitta mavzu — bitta kanonik hujjat; takror hujjat yaratmang, eskirganini birlashtirib o'chiring.

## 4. Tarixiy materiallar
`ops/handoff/`, `docs/reviews/`, `docs/audit/`, `tizim02/MULOQOT.md` (append-only historical journal) — faqat tarix/dalil, joriy holat EMAS (not current state). Repo ildizidagi eski reja/brif hujjatlari 2026-10-02 da kanonik Obsidian hujjatlariga birlashtirilib o'chirildi (git tarixida bor).

## 5. Yangi sahifa/amal qo'shish
Yagona joy: `frontend/src/lib/reestr/` (reestr: sahifa, amal, ish joyi, tomon profili; `docs/architecture/EKOTIZIM_ARXITEKTURA_V2.md`). Yangi sahifa/menyu bandi/amal avval shu yerda e'lon qilinadi - menyu, route va ruxsat shundan hosil bo'ladi. `App.tsx`, `NAV_GURUHLAR` yoki boshqa joyga alohida qo'lda qo'shilmaydi; reestr yo'q bo'lsa (PR #355 main'ga tushmagan) - avval o'sha PR'ni kuting. Ildizga skript/ma'lumot tashlamang: skriptlar `scripts/`, katta ma'lumot R2.

## 6. Yangi narsa qo'shish qoidasi (domen shartnomalari, 2026-11-12 - har PR da majburiy)
Egalik reestri: `frontend/src/lib/reestr/domen.ts`; hujjat: `docs/architecture/DOMEN_SHARTNOMALARI.md`; qo'riqchi: `src/lib/reestr/domen.arxitektura.test.ts`. PR tavsifida 12 qatorni to'ldiring:
1. Domen: yangi jadval/funksiya qaysi domenga tegishli (nom prefiksi shu domenniki; bo'lmasa `domen.ts` PREFIKS/ISTISNO ga sabab bilan).
2. Qaysi mavjud YAGONA manba funksiyasi qayta ishlatildi (`OTORITET`): summa, fakt, nakrutka, ruxsat, tomon ko'rinishi - qayta hisoblanmadi.
3. Nega mavjud sahifa/jadval/funksiya (OXSHASHLAR ro'yxati) mos kelmadi - o'xshash mexanizm yaratilmadi.
4. Capability: qaysi (`t2_role_permissions_v2` ga bog'langan, yangi rol massivi yozilmagan), `write-command-policy.ts` da amal.
5. Idempotentlik: yozish amalida `operation_id` (uuid) + command_log; yo'q bo'lsa sabab.
6. Boshqa domen jadvaliga to'g'ridan yozilmadi (faqat egasining nomli funksiyasi; audit/outbox/signal/command_log mustasno).
7. Pul: narx QQS siz; summa tartibi QQS bilan -> ustamali -> ustamasiz FAQAT yadro orqali (`_t2_summa_paket_v1`, `lib/hisob-yadro`); `1.12`/`round(pul,2)` yozilmadi.
8. Invariantlar: asl smeta o'zgarmadi; tasdiqlangan F2 muzlagan; NULL != 0; bitta fakt manbai; nakrutka faqat smeta podvalidan.
9. Tenant (`kompaniya_id`) + actor + versiya (faol smeta) hisobga olindi.
10. Reestr: sahifa/amal `lib/reestr` ga e'lon qilindi; AI tool'iga ham qo'shildi (yozuvchi amalda dry_run).
11. Testlar: `domen.arxitektura.test.ts` yashil, meros ro'yxati (`domen-meros.json`) KENGAYMADI (kengaysa - sabab va egasi tasdig'i).
12. Katalog: migratsiyadan keyin jonli katalog nusxasi (`domen-katalog.snapshot.json`) yangilandi (faqat nomlar).

## 7. Og'irlik qoidasi (egasi, 2026-12-09 - har PR da majburiy)
Maqsad: Free tarifdagi bazani (kichik instans, 30 s timeout) og'ir so'rov, ortiqcha yozuv va takroriy o'qish bilan bo'g'masdan ishlash.
1. Og'ir o'qish `t2_kesh_*` qatlamidan o'tadi (hisob bir marta, saqlangandan o'qiladi; veb/Android/Windows - POST `/api/kesh`, MCP va Pages Functions - shu o'ramlar). Yangi og'ir funksiya o'ziga kesh o'ramini oladi, kesh F0 jurnal versiyasi (`_t2_hisob_versiya_v1`) bilan bekor qilinadi. Asl funksiya o'zgarmaydi; o'ram hisob mantig'ini takrorlamaydi. `/api/sb` GET-proksi bo'lib qoladi (keshni yozuvchi o'ram u orqali chaqirilmaydi).
2. Yozish faqat o'zgargan qatorga tegadi (`IS DISTINCT FROM`): hammasini o'chirib qayta yozish (delete+insert) yo'q.
3. Sort/hash diskka to'kilmaydi: yangi og'ir so'rov uchun `EXPLAIN (ANALYZE, BUFFERS)` ko'rsatiladi, `temp=0` (temp read/written yo'q).
4. Polling sikli yo'q: ETag (`If-None-Match`/304) yoki push. Migratsiyalar partiyalab beriladi - PostgREST schema reload soni chegaralanadi (har migratsiya reload qo'zg'amasin).
5. Prodda isbot faqat 1-2 obyektda, bitta rollback qilinadigan tranzaksiyada. Hamma obyektlar bo'yicha isbot va `VACUUM FULL` prodda HECH QACHON ishga tushirilmaydi.
Qo'riqchi qizil bo'lsa - to'xtang va xabar bering; qo'riqchi yoki testni yashil qilish uchun tahrirlamang.