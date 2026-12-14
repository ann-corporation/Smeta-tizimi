# Buxgalteriya: inventar (QURAI ↔ hisob tushunchalari) va PR-o'lchamli yo'l xaritasi

Holat: reja (2026-12-04), `ADR_BUXGALTERIYA_DAFTAR.md` ga ilova. Bu hujjat `BUXGALTERIYA_V1.md` §8 va `BUXGALTERIYA_1C_ORNIGA.md` §5 (P1–P6) ni almashtirmaydi:
P1–P4 kodi repoda bor; bu yerda faqat QOLGAN ishlar bo'laklarga bo'lingan. Migratsiya slotlarini koordinator beradi (shu hujjatda soxta versiya yo'q).

## 1. Inventar: QURAI nima beradi → hisob tushunchasi

Belgilar: **Bor** = repoda ishlaydigan kod; **Qisman**; **Yo'q**. (Prod holati tekshirilmagan.)

| QURAI qismi | Joy (repo) | Hisob tushunchasi | Daftarga ulanishi |
|---|---|---|---|
| `t2_xarajat` (kat ЧЕЛ/МАШ/МАТ/ОБ/SUB/OTK, manba `glavbux_import/qolda`) | `20261107030000_t2_xarajat_pul_v1.sql`, `t2_pul_tahlil_v2` | To'g'ri xarajat (2010 elementi). Ustama EMAS (ADR §3.1) | Bor: `xarajat.chel/mash/ob` → 2010; МАТ/SUB/OTK o'chirilgan (ikki marta sanalmasin) |
| `t2_faktura` | `t2_faktura` (items jsonb) | Kiruvchi/chiquvchi schyot-faktura (nakladnoy) | Yo'q: qarz asosi/ESF bilan bog'lanmagan; S7 da ESF bilan |
| `t2_sklad_harakat` (kirim/chiqim, `narx` QQS siz, `m29_hujjat_id`) + ombor/`t2_m29_hujjat` + prixod (`t2_buyurtma_qabul_yakunla_v1`) | `20261106680000`, `20261211100000`, `lib/m29/` | Material hisobi 10xx; sarf 10xx→2010 | Prixod: bor (Dt 1010/Kt 6010). M-29 narxli sarf: **yo'q** (S2) |
| `t2_qarz_asos` (`yetkazib_berish/bajarilgan_ish/tolov/boshlangich_qoldiq`) | `20261118000000` | Kreditor asosi (nakladnoy, akt) | Bor: `xarid.ombor/xarid.ish/qarz_tolov` |
| `t2_shartnoma*`, `t2_shartnoma_tomon`, `t2_kontragent` | `t2_shartnoma_liniya_v1`, `20261106820000` | Shartnoma/kontragent analitikasi; STIR | Bor (analitika). Kontragent STIR bo'yicha tomonlararo sverka bor |
| `t2_forma3` (`manba='sotuv'`, `sotuv_summa`, `nds_foiz`) | `forma3-export.ts`, `20261106820000` | Realizatsiya (schyot-faktura) 9010 + QQS | Bor: `sotuv.realizatsiya/nds` |
| F-2 akt / reestr / nakopitelniy | `t2_akt*`, `nakopitelniy-svod.ts`, `PTO_DOCUMENT_LINEAGE_F2_F3_V1.md` | Bajarilgan ish (daromad TAN OLINMAYDI; F-3 bilan) | Bor (faqat F-3 daromad beradi). F-2 → 2010 `qator_id` kesimi: S1/S4 |
| `t2_tolov` (+ taqsimot, sorov), `t2_tolov_sorov` = platforma billing | `t2-tolov.ts` | Bank/kassa kirim-chiqim, avans | Bor: `tolov.kirim/chiqim`; avans ajratish (6310/4310): **qisman** |
| `moliya_yoz`, `t2_moliya_qolda` | MCP `moliya_yoz` | Qo'lda moliya yozuvi (daftardan tashqari) | Qisman: S0 da audit qilinadi, qo'lda provodkaga ko'chirish yo'li |
| `rahbar_panel`, `obyekt_moliya`, `t2_pul_tahlil_v2`, `t2_qarz_svod_v1` | `t2_pul_tahlil_*`, `t2_rahbar_pult_pnl_v1` (#852) | Boshqaruv hisoboti (parallel jami) | Qisman: `t2_bux_pul_korinish_v1` daftardan; qolganlar signal. S4–S5 da daftarga o'tadi |
| `sverka-1c` | `frontend/src/lib/sverka-1c/*` | 1C **akt-sverka** importi (to'lov/sotuv moslash, dedupe `barqarorUuid`) | Bor (akt-sverka). 1C **ОСВ** parseri: yo'q (S6) |
| Kadr: `t2_hr_oylik`, naryad, `t2_hr_sozlama` | `lib/hr/*`, P3/P4 | Ish haqi 6710, ushlanma, INPS/NDFL | Bor: `ish_haqi.*`; to'lov hujjati qisman (bank orqali) |
| `narx_manba`, narx dinamikasi (#806…#818) | `t2_narx_manba*`, `t2_narx_kuzatuv` | Bozor narxi (hisob EMAS) | Daftarga tushmaydi; faqat M-29 baholashda `narx` manbai (S2) |
| Token (`t2_token_*`) | platforma domeni | Platforma billing (hisob EMAS) | Ulanmaydi |
| ESF tayyorlash, `didox-webhook` | `20261215300000`, `functions/api/didox-webhook.ts` | E-faktura | Webhook 501 «ulanmagan» (halol). S7 |
| Davr/yopish | `t2_bux_davr`, `t2_bux_sozlama` | Davr yopish | Bor (blok); checklist/yil yopish: S9 |
| Asosiy vositalar, amortizatsiya (0100/0200) | — | OS reyestri | Yo'q (S8) |
| Hisobotlar: balans/foyda-zarar | `t2_bux_hisobot_v1` | Balans (Forma №1), Moliyaviy natijalar (Forma №2) | RPC bor; ekran/Excel: S5 |

Nomlash: soliq/moliya hisoboti **«Buxgalteriya balansi (Forma № 1)»** va **«Moliyaviy natijalar to'g'risidagi hisobot (Forma № 2)»** deb yoziladi; qurilish **F-2 (bajarilgan ishlar akti)** va **F-3 (spravka)** bilan ARALASHTIRILMAYDI (UI, kalit va hujjat nomlarida «Forma-1/Forma-2 (bux)» emas, `bux_balans`, `bux_moliyaviy_natija`).

## 2. 1C dan kuchli bo'ladigan joylar (qurilish uchun)

1. Provodka qo'lda emas: F-3, prixod, M-29, to'lov, naryad, subpudrat akti — hujjat tasdiqlansa daftar o'zi yangilanadi (delta), 1C da hujjat ≠ qurilish hujjati.
2. 2010 obyekt × element (`kat`) × smeta qatori × material kesimida; smeta/F-2/fakt bilan bir bosishda solishtirish (`qator_id`).
3. Haqiqiy foyda/zarar real vaqtda, obyekt bo'yicha; MAT ikki o'lchov + farq signali (ADR §3.2) — 1C da yo'q.
4. Ko'p kompaniya (tenant) bitta platformada, har tomon o'z daftarida; tomonlararo avto-sverka (mavjud P3).
5. Mobil/Android/Windows: kartochka, saldo, farq signali o'qish ekranlari (S10).
6. «Nega bu summa?»: hujjat → provodka → manba zanjiri (jurnal drill-down mavjud).

## 3. Bo'laklar (har biri bitta PR; jadval/RPC · ekran · test · DB hajmi)

Umumiy qoida har bo'lakka: yangi jadval/ustun faqat additive; `.rollback.sql` + `.acceptance.sql`; pglite testi (`supabase/tests/*-pglite.mjs`, paths-filtrli workflow, `@electric-sql/pglite@0.3.14`); UI matni `t()` + `i18n/lugat/qism/bux-*.json`; pul — `numeric(18,2)`, null ≠ 0, ustamali/ustamasiz AGENTS §2b; pul raqamini siljitadigan o'zgarish OLD-vs-NEW ekvivalentlik testi bilan (PR #809 kabi); prodga qo'llanmaydi.

| № | Bo'lak | Mazmun | Jadval/RPC | Ekran | Test | DB hajmi | Bog'liq |
|---|---|---|---|---|---|---|---|
| **S0** | Yadro tekshiruvi (birinchi, qiymatli) | P1–P4 migratsiyalari ketma-ket pglite da; `.acceptance.sql` yurgiziladi; invariantlar: jami Dt = jami Kt, storno qaytaradi, UPDATE/DELETE rad, davr bloki, delta idempotent (2 marta sinxron = 0), tenant izolyatsiyasi, bir manba ikki marta sanalmaydi (ADR §4) | yo'q (faqat test) | yo'q | `supabase/tests/buxgalteriya-pglite.mjs` + `.github/workflows/buxgalteriya-sql.yml` | 0 | — (hammaga to'siq) |
| **S1** | Analitika + MAT sverka (egasi qarori) | `t2_bux_provodka` ga `kat, material, qator_id` (nullable) + indeks; `t2_bux_sozlama.mat_manba_a`; `t2_bux_mat_sverka_v1(obyekt, davr, material)` → {A, B, farq, holat, narxsiz_qator, drill-down hujjatlar}; `kat/material` avto-provodkalarga to'ldiriladi | 1 migratsiya, 1 RPC | «MAT sverka» (obyekt → material → hujjat; farq rangi: mos / A ko'p / B ko'p / bir tomon yo'q) | pglite: A,B,farq, null holatlari (narxsiz, material yo'q), tenant | ≈0 (ustunlar NULL) | S0 |
| **S2** | M-29 narxli sarf → 2010 | `m29.sarf` qoidasi (Dt 2010/Kt 1050|1010, `kat=МАТ`); baho `sklad_harakat.narx` yoki o'rtacha; narxsiz sarf — provodka yo'q, hisobotda soni; prixod `material` kaliti | `_t2_bux_kerak_v4`, `moslik` kaliti | «Narxsiz sarf» ogohlantirish bannerini Jurnalga | pglite: sarf = obyomi×narx, storno, narxsiz→null | +0,5–2 MB/yil/kompaniya | S1 |
| **S3** | Ustama (2510) va tannarx | `t2_xarajat.kat` ga `NAK` (CHECK additive), `t2_bux_xarajat_moddasi_xarita`, `ustama.taqsimot` (oy oxiri, baza `param.ustama_baza`), 2010→9110 aniqlashtirish; import xaritasi navbati | 1 migratsiya, 2 RPC | «Ustama taqsimoti» (ko'rik → tasdiq) | pglite: 2510 → 2010 yig'indisi tiyinigacha teng, qoldiq 9420 | +0,2 MB | S1 |
| **S4** | Obyekt foyda/zarar daftardan | `t2_bux_obyekt_pnl_v1(obyekt, davr)`: daromad (9010), 2010 element kesimi, MAT A va B, foyda_A/foyda_B, qamrov, ustamali+ustamasiz; `t2_bux_pul_korinish_v1` bilan solishtirish testi | 1 RPC | Obyekt sahifasi «Daftardan foyda» + drill-down | OLD-vs-NEW: pul_korinish_v1 bilan teng (manba farqi bo'lmaganda) | 0 | S1, (S2 ixtiyoriy) |
| **S5** | Rahbar paneli (#852) daftarga + MAT ikki o'lchov | `RealFoydaPanel` va `t2_rahbar_pult_pnl_v1` «A yoki B» qoidasidan «ikkalasi + farq» ga; manba tanlovchi o'rniga farq ustuni. #852 merge BO'LGANDAN KEYIN | `t2_rahbar_pult_pnl_v1` yangi versiya | `DirektorPult`/`RealFoydaPanel` | #852 pglite + yangi holatlar | 0 | S4, #852 merge |
| **S6** | 1C ОСВ importi + parallel sverka | `lib/buxgalteriya/osv-parser.ts` (haqiqiy 1C ОСВ xlsx; hisob/kontragent/shartnoma/obyekt moslash), ko'rik (Dt=Kt, schyot jami) → mavjud `t2_bux_saldo_import_v1`; «QURAI ОСВ ↔ 1C ОСВ» farq ekrani | yangi RPC yo'q (mavjud), 1 ixtiyoriy `t2_bux_osv_sverka_v1` | `Saldo.tsx` kengaytirish + «1C bilan sverka» | vitest: parser (sintetik fayl), pglite: import round-trip | ochilish ≈0,2–0,5 MB | S0 |
| **S7** | QQS va ESF | kiruvchi QQS holati (ESF risk, to'langan/to'lanmagan), QQS reyestri ↔ deklaratsiya yig'indi tekshiruvi, ESF holati ↔ F-3; Didox webhook — HALI 501: haqiqiy integratsiya kalit/shartnoma talab qiladi, shu bo'lakda faqat ichki holat; tashqi chaqiruv alohida egasi qarori | 1 migratsiya (holat ustunlari) | `Nds.tsx` kengaytirish | pglite + vitest | ≈0 | S0 |
| **S8** | Asosiy vositalar va amortizatsiya | `t2_bux_os` (reestr), `t2_bux_amort_yurgiz_v1` (oylik, to'g'ri chiziqli; usul/muddat T), provodka Dt 2010|2510|9420 / Kt 02xx | 1 jadval, 2 RPC | «Asosiy vositalar» | pglite | ≈0,05 MB (qatorlar kam) | S0 |
| **S9** | Davr yopish va yil yopish | checklist (provodkaga aylanmagan hujjat, bank, amortizatsiya, taqsimot, QQS), yil yopish 9910→8710 (T), `t2_bux_saldo_oy` (faqat >100 ming qator/yil), R2 arxiv | 2 RPC (+1 ixtiyoriy jadval) | «Davrni yopish» ustalash | pglite | ≈0–1 MB | S3, S5, S8 |
| **S10** | Hisobotlar (Forma № 1 / № 2) + mobil | `t2_bux_hisobot_v1` ekrani/Excel, shakl tahriri ekrani (hozir RPC), Android/Windows (Compose) o'qish ekranlari: ОСВ, kartochka, MAT sverka | yo'q (mavjud RPC) | `Hisobot.tsx` + Android/Windows | vitest + gradle | 0 | S0 (hisobot), S1 (MAT) |
| **S11** | Ish haqi chuqurlashtirish | ish haqi to'lov hujjati, avans/zachet (4310/6310), ushlab qolish (garov), taqsimlash ekrani | 2 RPC | HR ↔ bux | pglite | +1–3 MB | S0 |

## 4. Parallellik

Fayl egaligi bo'yicha (yangi migratsiyalar har biri alohida slot, bir xil funksiyani qayta yozmaydi: `_t2_bux_kerak_*` ni FAQAT S1→S2→S3 ketma-ket o'zgartiradi):

- **1-to'lqin (parallel):** S0 (faqat test) ‖ S6 (`lib/buxgalteriya/osv-parser.ts`, `Saldo.tsx`) ‖ S7 (`Nds.tsx`) ‖ S8 (yangi jadval/ekran) ‖ S10-hisobot qismi (`Hisobot.tsx`). Hammasi har xil fayl. S0 boshqalarga ham test infratuzilmasini beradi, lekin ularni to'smaydi (har biri o'z pglite testi).
- **2-to'lqin (ketma-ket zanjir):** S1 → S2 → S3 (bir xil SQL funksiya oilasi `_t2_bux_kerak_*`, `t2_bux_provodka` ustunlari). S4 S1 dan keyin S2/S3 bilan parallel (yangi RPC).
- **3-to'lqin:** S5 (#852 merge'dan keyin; `DirektorPult`/`RealFoydaPanel`), S9 (S3, S5, S8 dan keyin), S10-mobil (S1 dan keyin), S11 (parallel istalgan paytda S0 dan keyin).
- Boshqa agentlar egaligidagi fayllarga TEGILMAYDI: narx-dinamika (`lib/narx-dinamika/**`, `20270201*`), `OmborKiritish.tsx`, `t2-ombor.ts`, `HolatNative.tsx`, `permission-policy.ts`, jarvis `tool-registry.ts`, `mcp/smeta-mcp/src/server.ts`, #799 fayllari — M-29/prixod bilan bog'liq S2 bu fayllarni EMAS, faqat SQL qoidasini kengaytiradi.

## 5. Birinchi qiymat tezligi
S0 (1 kun, ishonch) + S1 (egasi savoli: «MAT: buxgalteriya vs prixod farqi» darrov javob beradi) — shu ikkitasi bilan egasi MAT bo'yicha ikkala summa va farqni ko'radi, 1C ni almashtirish qarori esa S6 + 1–2 oy parallel sverka dan keyin.

## 6. Xavflar
- Mavjud migratsiyalar prodga qo'llanmagan va uzoq muddat «hech qachon ishlatilmagan» (`1C_ORNIGA` §1): S0 siz S1+ yozish xavfli.
- `t2_sklad_harakat` da material id yo'q: kalit `nomi` ga tayanadi (imlo farqi → farq signali yolg'on chiqishi mumkin); S1 da «bir xil nom variantlari» tavsiyasi, katalog — alohida qaror.
- Supabase Free IO: migratsiya `create index concurrently` emas (Supabase tranzaksiyasi) — kichik jadvalda indeks, lekin `t2_bux_provodka` katta bo'lsa tungi oynada.
- NSFO 2027: reja ma'lumot bo'lgani uchun xavf past; hisobot shakllari (S10) o'zgarishi mumkin.

## 7. Holat (2026-12-14, S4b)
Main'da bor (migratsiya + ekran): S0-S4, S6 (OSV sverka), S7 (QQS/ESF), S8, S10, S11. Qolgan: S5 (rahbar pult daftarga), S9 (davr/yil yopish checklist).
**S4b (bu PR, 20270212004100):** kompaniya foyda/zarari (obyektlar bo'yicha + jami; har obyekt = 	2_bux_obyekt_pnl_v1 AYNAN, yangi pul formulasi yo'q) +
F-3/F-2 tenglik (	2_bux_pnl_tenglik_v1: F-3 manbasi <-> daftar 9010+QQS, F-2 saqlangan <-> jonli aktlar; faqat solishtirish) +
keshli o'ram 	2_kesh_bux_pnl_v1 (tur ux_pnl, 	2_hisob_kesh/	2_hisob_navbat, fon ishchi 	2_bux_pnl_fon_ishchi_v1, cron 	2_bux_pnl_fon) +
ekran Buxgalteriya > «Kompaniya foydasi». Prodga qo'llanmagan.