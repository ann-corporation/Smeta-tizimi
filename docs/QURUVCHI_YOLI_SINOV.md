# Quruvchi yo'li sinovi (PGlite, haqiqiy RPC lar, sintetik ma'lumot)

Maqsad: quruvchining to'liq hayot siklini (kompaniya -> a'zolar -> obyekt -> shartnoma -> smeta -> reja -> ta'minot -> ombor ->
fakt -> AOSR -> F-2 -> tasdiq -> M-29 -> nakopitelniy -> F-3 -> to'lov -> solishtirma -> 2-oy storno/zamena -> subpudrat -> yuk)
haqiqiy RPC lar orqali yurgizish va server javobini mijoz (`frontend/src/api`) bilan solishtirish.
Ma'lumot to'liq uydirma (kompaniya "Sinov ...", kichik yumaloq summalar). Prodga ulanmaydi, SQL va pul mantiqi o'zgartirilmagan.

## Qanday ishga tushiriladi

```
PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/quruvchi-yoli-pglite.mjs   # ~32 s
(cd frontend && npx vitest run src/api/quruvchi-yoli-fixtures.test.ts)                              # mijoz mapperi, ~20 s
```
Ixtiyoriy: `SINOV_SNAP=<fayl.tgz>` (bootstrap'dan keyingi baza suratini keshlaydi), `SINOV_BOOT_JSON=<fayl>` (bootstrap tafsiloti).
CI workflow qo'shilmagan (qo'shni pglite testlari kabi alohida ishga tushiriladi). Runner stdout ga JSON hisobot beradi
(qadamlar, nuqsonlar, jami); fixture lar `supabase/tests/fixtures/quruvchi-yoli/*.json` (har biri `{rpc, args, v|threw}`).

## Harness (muhim cheklov)

`supabase/migrations/` bo'sh bazani ko'tara olmaydi: asos jadvallar (`t2_kompaniya`, `t2_obyekt`, `t2_qator`, `t2_akt`, ...)
uchun `CREATE TABLE` repoda yo'q (`supabase/baseline/README.md`). Shu sabab `supabase/tests/lib/quruvchi-bootstrap.mjs`:
1. asos jadvallarni `supabase/baseline/inventory/{columns,constraints}.json` (prod tuzilma suratidan, ma'lumotsiz) dan quradi;
2. 630 ta migratsiya faylini (rollback/acceptance siz) **ibora-ma-ibora** qayta yurgizadi (8777 ibora), yiqilganlarini jurnalga yozadi,
   so'ng 2-o'tishda qayta urinadi: 2-o'tishda o'tganlari **migratsiya tartibi nuqsonlari**.
3. repoda YO'Q prod-funksiyalar uchun kichik STUB lar: `t2_audit_yoz` (no-op), `t2_kat_birlik` (null), `t2_manba_belgila` (no-op),
   `auth.*`, `uuid_generate_v4`; prod unikal indeks `t2_xarajat_operation_id_uniq` (inventory faqat nomini beradi) qo'lda qo'yildi.
   Har STUB faylda "HARNESS STUB" deb belgilangan.

Natija: 8777 iboradan 128 tasi baribir yiqiladi (quyida). Demak sinov **repodagi migratsiyalardan tiklangan** funksiyalarni
sinaydi; prodda qo'llangan, repoda yo'q yamoqlar (masalan `t2_nakopitelniy_v2` ning "tez" yamoqlari) bu yerda yo'q — shuning
uchun harness bilan bog'liq natijalar prod haqiqatidan farq qilishi mumkin. Har nuqsonni prodda tasdiqlash kerak (men prodga kirmadim).

## Natija (21 qadam, 165 tekshiruv)

| Holat | Soni | Qadamlar |
|---|---|---|
| PASS | 12 | 01, 02, 03, 04, 05, 06, 08, 10, 14, 16, 19, 20 |
| FAIL | 7 | 09, 11, 12, 13, 15, 17, 18 (har birida kamida bitta haqiqiy nuqson, quyida) |
| CANNOT | 2 | 07 (ta'minot "keldi"), 21 (yuk: tashuvchi tomoni) |

Vaqt: to'liq ishga tushirish ~32 s (shundan bootstrap ~29 s); vitest ~20 s.

### Qadamlar bo'yicha

| # | Qadam | Holat | Asosiy tekshiruvlar |
|---|---|---|---|
| 01 | superadmin + kompaniya | PASS | oddiy foydalanuvchi rad (SUPERADMIN_REQUIRED), idempotent; yaratuvchi avtomatik boss bo'ladi |
| 02 | a'zolar/rollar | PASS | pto/prorab/bugalter/kuzatuvchi; kuzatuvchi a'zo qo'sha olmaydi; boshqa kompaniya boss i bizning obyektni yarata olmaydi |
| 03 | loyiha + obyekt | PASS | kuzatuvchi/bugalter rad, idempotent, dublikat nom OBYEKT_NOM_MAVJUD |
| 04 | shartnoma + buyurtmachi | PASS | 1 000 000 000 + QQS 120 000 000 = 1 120 000 000.00; boshqa kompaniya ko'rmaydi |
| 05 | smeta | PASS | bo'lim, ish A (beton 1.02x10=10.2 m3 x 500 000 = 5 100 000; armatura 1.0 t x 12 000 000; ishchi 50 soat x 10 000; qoplama NARXSIZ -> narx/summa null), ish A jami 17 600 000.00, ish B 20 000 000.00 |
| 06 | kalendar reja | PASS | ruxsat, boshqa kompaniya rad |
| 07 | ta'minot | CANNOT | zayavka -> tasdiq -> xarid PASS; "keldi" `t2_skladga_yozish` yo'qligidan yiqiladi (Q-M1) |
| 08 | ombor | PASS | prixod 10.2 m3, chiqim 6 m3, ortiqcha chiqim (100) rad, qoldiq 4.2 m3 |
| 09 | fakt 1-oy | FAIL | A 6 m3, B 12 m2 yozildi, idempotent; kuzatuvchi SQL da yoza oladi (Q-P1) |
| 10 | ish jurnali | PASS | mijoz agregati: 2 yozuv, hajm 6 va 12, summa null (fakt qatorida narx yo'q = noma'lum) |
| 11 | AOSR | FAIL | yaratildi, idempotent, begona kompaniya rad, o'zi "tasdiqlangan" qo'ya olmaydi; xato javobida `code` yo'q (Q-A1) |
| 12 | F-2 qoralama | FAIL | jami 22 560 000.00 (10 560 000 + 12 000 000); Q-F1, Q-F2, Q-P1 |
| 13 | tasdiq zanjiri | FAIL | draft->submitted->checked->approved, STALE_VERSION, retry, SoD (korporativ) PASS; Q-F3 |
| 14 | M-29 | PASS | kuzatuvchi rad, 6 m3, idempotent, ortiqcha sarf rad; obyekt qoldig'i qo'lda seed (Q-O1) |
| 15 | nakopitelniy 1-oy | FAIL | jami tasdiqlangan 22 560 000, narxsiz qator soni bayroqda; Q-N1, Q-N2 |
| 16 | Forma-3 | PASS | kuzatuvchi rad, bugalter yaratadi, idempotent, bir F-2 ikkinchi F-3 ga kirmaydi, jami 22 560 000 (javobda) |
| 17 | to'lov + solishtirma | FAIL | 10 000 000.00 to'lov, idempotent, zanjir F-2 22 560 000 va to'langan 10 000 000; Q-T1, Q-S1, Q-Z1 |
| 18 | 2-oy + storno + zamena | FAIL | zamena: A jami 19 200 000.00; 2-oy F-2 = 5 280 000 - 2 000 000 = 3 280 000.00; nakopitelniy 25 840 000; bekordan keyin aynan 22 560 000; Q-F4 |
| 19 | sverka | PASS | DS 56 000 000.00, kuzatuvchi/begona rad, manfiy DS rad, moslashtirish |
| 20 | subpudrat | PASS | aloqa taklif/qabul, topshiriq, sub akt (alohida akt), yuborish, qabul; begona kompaniya ko'rmaydi |
| 21 | yuk | CANNOT | yuk egasi tomoni (saqlash, e'lon, ruxsat, idempotent) PASS; tashuvchi taklifi/reys/yetkazish bajarilmadi |

## Nuqsonlar (og'irlik bo'yicha)

Fayl:qator — eng so'nggi migratsiya (repo). Prodda tasdiqlash kerak.

### Yuqori
- **Q-F1. F-2 yaratishda idempotentlik buzilgan** (qadam 12). Kutilgan: bir xil `operation_id` takrori `{ok:true, takror:true, akt_id:<o'sha>}`.
  Haqiqiy: `{ok:false, code:'F2_OY_QATOR_TAKROR', kesish:{akt_ids:[5]}}` (o'zining aktiga qarshi). `F2_OY_QATOR_TAKROR` tekshiruvi
  `operation_id` qidiruvidan oldin ishlaydi; tarmoq qayta urinishi (mijoz `yozAmali` shuni qiladi) xato oladi.
  `supabase/migrations/20270212001600_t2_tezlik_baza_v1.sql:182` (shuningdek `20270116000001_t2_bitta_f2_qoidasi_v1.sql:109`). Fixture: `12a2-f2-takror.json`.
- **Q-T1. Manfiy to'lov qabul qilinadi** (qadam 17). `t2_tolov_yoz(summa=-5, tur='tolov')` -> `{ok:true,tolov_id:3}`; kutilgan rad
  (qaytarim uchun `tur='qaytarim'` bor). Nol rad etiladi. `supabase/migrations/20270212010400_t2_tolov_chegara_ogoh_v1.sql:210`. Fixture: `17a-tolov-yoz.json`.
- **Q-S1. Forma-3 `bajarilgan_f2_summa` svodda 0** (qadam 16/17). `t2_forma3_yarat_v1` javobida 22 560 000, lekin `t2_forma3.bajarilgan_f2_summa`
  ustuni 0 qoladi (`t2_forma3_qayta_hisobla_v1` dan keyin ham) va `t2_shartnoma_svod_v1` shuni qaytaradi (`17c-shartnoma-svod.json`);
  mijoz (`lib/nakopitelniy-svod.ts` `SvodF3`) 0 ni haqiqiy qiymat deb o'qiydi. `supabase/migrations/20270212000300_t2_forma3_f2_tasdiqlangan_v1.sql:186`.
- **Q-M1. `t2_skladga_yozish` repoda yo'q** (qadam 07). `t2_zayavka_xarid_keldi_v1` shuni chaqiradi (`20270212009300_t2_zayavka_xarid_oddiy_v1.sql:198`);
  funksiya `supabase/baseline/inventory/functions.json` da bor, ta'rifi migratsiyada yo'q — repodan tiklab bo'lmaydi. Prodda ishlaydi deb taxmin qilinadi.
  Bunday 108 ta funksiya (204 dan) repoda ta'rifsiz (`t2_audit_yoz`, `t2_qator_qosh`, `t2_nakrutka_hisob`, `t2_nakrutka_koef`, `t2_manba_belgila`, ...).

### O'rta
- **Q-P1. SQL darajasida ruxsat tekshiruvi yo'q** (qadam 09, 12): `t2_fakt_yoz_v2` va `t2_akt_yarat_v2` faqat a'zolikni tekshiradi, kuzatuvchi (read-only) yozadi.
  Gateway (`frontend/functions/_shared/write-command-policy.ts:290`, `:138`) `fakt.write` / `f2.prepare` talab qiladi — sinov shuni tasdiqladi, shuning uchun
  faqat to'g'ridan-to'g'ri RPC chaqiruvi (service-role/yangi yo'l) xavfi. `20261114200000_t2_fakt_f2_rs_v1.sql:155`. AOSR (`t2_aosr_yoz_v2`) umuman aktor qabul qilmaydi (gateway: `document.write`).
- **Q-F2. "Obyekt x oy = bitta F-2" qoidasi faqat qator kesishuvini tekshiradi** (qadam 12): boshqa qator bilan ikkinchi qoralama qabul qilinadi (fixture `12c`).
- **Q-F3. Tasdiqlangan F-2 qatorining `hajm`/`narx` ustunlari UPDATE bilan o'zgaradi** (qadam 13); `certified_*` ustunlari qulflangan.
  Hujjat summasi `certified_*` dan; ammo hajm/narx hisobotlarda o'qilsa farq yuzaga keladi.
- **Q-F4. Belgisiz (storno-markersiz) manfiy qator manba hajmidan ortiq bo'lsa ham qabul qilinadi** (qadam 18, faqat ogohlantirish). Tekshiruv faqat
  `raw_snapshot.source='storno'` yoki `manba_akt_qator_id` bor qatorlarga (`20261203000100_t2_f2_storno_takror_qator_v1.sql:30`). Markerli storno ortiqcha hajmni rad etadi (`STORNO_LINE_INVALID`).
- **Q-O1. Ombordan obyektga chiqim M-29 manbaiga tushmaydi** (qadam 14): `t2_ombor_chiqim_v1` dan keyin `t2_m29_bajar_v2` -> `QOLDIQ_YETMAYDI bor=0`,
  chunki M-29 `t2_sklad_qoldiq` ni o'qiydi, uni esa `t2_skladga_yozish` / trigger (repoda yo'q) to'ldiradi. Prodda ishlashi mumkin; tasdiqlash kerak.
- **Q-N2. `t2_nakopitelniy_v2` baza yo'q obyektda `jami.baseline_summa = 0`** (null emas), shu sababli `narx_variance_summa` = butun jami (22 560 000) (qadam 15).
- **Q-Z1. `t2_tolov_zanjir_v1`: F-3 sotuv summasi noma'lum (null) bo'lsa `qarz_qqs_bilan = -10 000 000`** (qadam 17) — "NULL != 0" qoidasi bilan
  zid; mijoz svodi ham f3=0 deb "AVANS_ISHLANMAGAN" ko'rsatadi. `20270208000500_t2_tolov_zanjir_v1.sql:371`.

### Past
- **Q-N1. `davrlar[].davr_muhr`**: server `boolean`, mijoz turi `string | null` (`frontend/src/api/t2-nakopitelniy.ts:56`). Ishlashga ta'sir qilmaydi, tur yolg'on.
- **Q-A1. `t2_aosr_yoz_v2` xato javobi `{ok:false, error:'tur noto\'g\'ri'}`** — `code` yo'q (qolgan RPC lar `code` beradi, mijoz kodga tayanadi). `20270212003100_t2_aosr_yadro_rpc_v1.sql:677`.

### Kuzatuvlar (nuqson emas)
- Ish qatori jami (A = 17 600 000.00) narxsiz resursni **jimgina chiqarib** hisoblaydi; nakopitelniy `jami.smeta_summa_nomalum=1` bilan xabar beradi, qator jamida bayroq yo'q.
- `t2_kompaniya_yarat_v1` yaratuvchi superadminni avtomatik boss qiladi; prorab matritsada `f2.approve`, `object.write`, `smeta.write` ga ega (eng kam huquq nuqtai nazaridan keng);
  F-2 SoD faqat `f2_tasdiq_rejimi='korporativ'` da majburiy (standart `shaxsiy`).

## Bootstrap topilmalari (migratsiya sifati)

- **Migratsiya tartibi nuqsonlari** (2-o'tishda o'tadi, 1-o'tishda yiqiladi): `20260906130000_t2_lrv_approved_f2_rollup_v1`, `20260928103802_t2_f2_lifecycle_audit_lineage_fix`,
  `20261017100629_t2_individual_permission_constructor_v2` (`t2_azolik_ruxsat_qoshimcha` ni o'zidan KEYINGI `20261021130000_...` yaratadi; `column q.berilgan` xatosi shundan), `20261113800000_t2_pul_tahlil_tezlik_v1`, `20270125000002_t2_studio_resurs_tajriba_index` (CONCURRENTLY — harness artefakti).
- **Qolgan 128 yiqilgan ibora** (8777 dan): `20261105300000_t2_boshqaruv_panel_v1` (`end $;` ajratgich), `t2_nakopitelniy_v2` yamoq migratsiyalari ("anchor topilmadi": `20261203001700`, `20261221950000`,
  `20270203000105`, `20270212002900` — asos funksiya tanasi repoda yo'q), `20261113810000_c11_warehouse_receipt_v1` va `20261211110000_c11_markaziy_berdim_v1` (preflight "routines missing"),
  `20261106810000_t2_baza_gigiyena_v1` (~40 yo'q funksiyani o'zgartiradi), yo'q obyektlar (`t2_akt_reestr`, `t2_daraxt`, `t2_sklad_royxat`, `t2_qator_holat` view, `t2_obyekt_nakrutka` view), rol `authenticator`, `pg_trgm`, `lz4`, `cron.*`.
  `t2_nakrutka_hisob` yo'qligi sabab ustamali (ИТОГО-4) jamilar SQL orqali tekshirilmadi (oracle: `supabase/tests/lib/pto-oracle.mjs` `kaskad()` qo'lda solishtirish uchun).

## Bajarilmagan (CANNOT) qadamlar va sabab

- **07 ta'minot "keldi"** — `t2_skladga_yozish` repoda yo'q (Q-M1). Zayavka/tasdiq/xarid-oldim va PTO ning `warehouse.receive` yo'qligi (rad) tekshirildi.
- **21 yuk, tashuvchi tomoni** — taklif (tashuvchi), reys (`t2_tr_reys_*`), yurish, yetkazish, tasdiq, yopish uchun tashuvchi kompaniya, mashina/haydovchi (`t2_tr_mashina`)
  va tashuvchi taklifi RPC si (`t2_yb_p*` guruhi) sozlamalari kerak; ularning yaratish yo'li xaritalanmadi. Faqat yuk egasi tomoni bajarildi.

## Mijoz bilan solishtirish

`frontend/src/api/quruvchi-yoli-fixtures.test.ts` fixture larni mijozning haqiqiy kodidan o'tkazadi: `t2NakopitelniyToliq` (fetch stub), `shartnomaSvodOl` + `shartnomaSvodi` +
`sverkaHisobla` (tiyin hisobi), `t2AktLifecycleTransition` (3 holat), `AktNatija` maydonlari (F-2 yaratish va xato). 14 ta test, hammasi o'tadi; Q-N1, Q-N2, Q-S1, Q-F1, Q-A1
"MA'LUM FARQ" testlari sifatida joriy holatni qayd etadi (nuqson tuzatilsa test o'zgaradi). Mijoz kodiga o'zgartirish kiritilmagan.

## Tekshirilmagan

Prod holati va prodga qo'llangan, repoda yo'q yamoqlar; ustamali (ИТОГО-4) summalar; AOSR/F-2 hujjat chiqarish (Excel/PDF); yuk tashuvchi zanjiri; ommaviy yuk (>1 obyekt); RLS (PGlite da RPC lar to'g'ridan chaqiriladi, gateway yo'q);
Windows/Android mijozlari (bu sinov faqat server + veb mapper).
