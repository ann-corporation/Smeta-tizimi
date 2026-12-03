# R2 arxiv rejasi (baza 491/500 MB) - 2026-12-03

Holat: REJA + kod (QO'LLANMAGAN). Prodga hech narsa yozilmagan, prod bazadan hech narsa o'qilmagan: barcha raqam repo hujjatlari va egasi bergan bugungi o'lchovdan (quyida "manba").
Real summa/nom yo'q. Hamma "MB" qatori `TAXMIN` deb belgilangan: haqiqiy son `ops/scripts/r2-arxiv.mjs` (dry-run) bilan olinadi.

## 0. Muhim topilma: yangi platforma qurilmadi - mavjudi kengaytirildi
Repoda sovuq-arxiv platformasi allaqachon bor (`docs/ops/MALUMOT_SAQLASH_SIYOSATI.md`, migratsiya `20261224300000`):
- Retention reyestri = `public.t2_arxiv_siyosat` (TS nusxa: `frontend/functions/_shared/arxiv-siyosat.ts`, moslik testi bor). `snapshot.jadval_royxat` retention jadvali EMAS (snapshotga kiradigan jadvallar ro'yxati). `sovutildi`/`r2_key`/`r2_sha256` ustunlari `snapshot.bolak_mazmun` da (20261128000000); qator-arxiv jadvallarida R2 kaliti va sha256 manifestda (`t2_arxiv_bolak`), `ochirildi` = sovutildi vaqti.
- Arxivlovchi = `/api/arxiv-tick` (GitHub Actions `arxiv-tungi.yml`, 3 marta/kun, bitta kichik partiya/chaqiruv), yadro `_shared/arxiv.ts`: batch -> gzip -> R2 -> HEAD + qayta o'qish + sha256 + qator soni -> manifest -> o'chirish.
Parallel arxivlovchi yaratish AGENTS §6.3 ga zid va ikki yozuvchi poyga qilardi. Shu sabab bu PR: (a) xavfsizlik bo'shliqlarini yopadi, (b) t2_signal ni qo'shadi, (c) dry-run + tiklash o'quvchisi + qo'lda CLI beradi.

Topilgan xavf (mavjud kod): `t2_ozgarish` faqat muddat (30 kun) bilan arxivlanadi, lekin `t2_qator_muhr_farq` view (`20261212400000`) `t2_ozgarish` dan `vaqt >= muhr.asos_vaqt` oynasida `jurnal_soni/oxirgi_kim/oxirgi_manba` ni hisoblaydi. 30 kundan eski, muhr oynasidagi yozuv R2 ga ketsa `jurnal_soni=0` bo'lib, "jurnalsiz o'zgarish" (`frontend/src/lib/qator-muhr/farq.ts`) soxta ko'rinadi. Tuzatish: `_t2_arxiv_shart_v1`.

## 1. Jadvallar: sovuqmi, o'qiydigan kod, qoida
| Jadval | Sovuq qism | O'qiydigan kod (tekshirildi) | Qoida | Holat |
|---|---|---|---|---|
| t2_onboarding_command_log | 7 kundan eski | faqat audit tarixi (idempotentlik kaliti 7 kundan keyin kerak emas) | mavjud: 7 kun | mavjud siyosat, ishlashi tekshirilmagan (§6) |
| t2_ozgarish | 30 kundan eski VA (jadval<>'t2_qator' YOKI qator muhrli va yozuv eng eski ochiq muhr `asos_vaqt` idan oldingi) | `t2_qator_muhr_farq` (jurnal_soni), `/api/sb` ruxsat ro'yxati, `t2-hodisa.ts` (boshqa jurnal) | 30 kun + muhr sharti (YANGI) | shu PR |
| t2_signal | `state in (resolved, dismissed)` va yopilganiga >= 14 kun; muddat updated_at < 30 kun | boss paneli, tizim xaritasi, rahbar paneli, AI ishchi: FAQAT `state='open'` yoki oxirgi 24 soat / 14 kun; `t2_signal_emit` bir xil operation_id da yangi qator yaratadi (ochiq signal yo'qolmaydi); `t2_signal_reopen` ni hech kim chaqirmaydi | 30 kun, ochiq HECH QACHON (YANGI) | shu PR |
| t2_f2_import_draft_qator | 7 kundan eski, `holat<>'hal_qilinmagan'` | F2 import (hal qilinmagan qoladi) | mavjud | mavjud siyosat |
| snapshot.bolak_mazmun | p_kun kundan eski VA har obyektning so'nggi N snapshotiga kirmaydi | `snapshot._yukla` sovuq blokda ANIQ xato beradi, MCP avtomatik tiklaydi | mavjud 30 kun, N=1; `t2_arxiv_snap_nomzod_v2` N sozlanadi (YANGI) | N/kun - egasi qarori |
| t2_smeta_versiya_pozitsiya | faqat `t2_smeta_versiya.holat='bekor'` | `t2_smeta_versiya_moslik.pozitsiya_id` FK (o'chirib bo'lmaydi), `/api/sb`, F2 versiya ko'chirma | REJA, kod YO'Q: jadvalda vaqt ustuni yo'q (versiya jadvalidan subquery kerak); FK sababli faqat moslik yo'q versiyalar | egasi qarori |
| t2_smeta_revision | eski seq (seq 0 va so'nggi saqlanadi) | >= 6 funksiya `order by seq desc limit 1`, F2 qatori `revision_id`, forma3, workbench, MCP | KOD YO'Q: `snapshot` jsonb ni NULL qilish uchun hamma o'quvchida "sovuq" yo'li kerak (muhr R2 ADR kabi) - alohida ADR | tegilmaydi |
| t2_qator (112 MB) | `versiya_holat='almashtirilgan'` | F2 tarixi `t2_akt_qator -> t2_qator` FK, AGENTS §2c B-tarix | ARXIVLANMAYDI | biznes manbasi |
| t2_akt_qator (76 MB) | - | tasdiqlangan F2 muzlagan (AGENTS §6.8) | ARXIVLANMAYDI | biznes manbasi |
| t2_qator_muhr (66 MB) | allaqachon R2 yo'li bor | `ADR_MUHR_R2.md`, `muhr_sovutish` (MCP cron) | bu PR da tegilmaydi | holati prodda tekshirilmagan |
| t2_ai_telemetriya, t2_addrepl_command, t2_audit_log | mavjud siyosat | - | o'zgarmagan | - |

## 2. MB taxmini (TAXMIN; arifmetika ochiq)
Kirish (egasi, bugun): onboarding_log 21, signal 11, ozgarish 9.9, bolak_mazmun 50, f2_import_draft 7.5, versiya_pozitsiya 9, revision 8.9 MB. 2026-11-15 hujjatidan: onboarding 11 MB (4546 qator, TOAST 10 MB), 2026-11-17 dan 7 kun.
Taxmin usuli: sovuq ulush (%) NOMA'LUM, shuning uchun diapazon; pastki = konservativ.

| Jadval | Hisob | Bo'shaydi (TAXMIN) | Ishonch |
|---|---|---|---|
| onboarding_log | 21 MB x 80-90% (7 kun oynasi; 11-15 dan 21 MB ga o'sishi arxiv ishlamayotganini ko'rsatadi) | 17-19 | o'rta; YANGI emas - mavjud siyosat |
| f2_import_draft | 7.5 MB x 30-50% (hal_qilinmagan qoladi) | 2-4 | past; YANGI emas |
| t2_signal | 11 MB x 50-70% (yopilgani; 30 kun oynasi) | 5.5-7.7 | past (ochiq/yopiq nisbati ma'lum emas); YANGI |
| t2_ozgarish | 9.9 MB x 20-40% (muhr sharti 30-kun qoidasidan kam ko'chiradi) | 2-4 | past; xavfsizlik uchun kamaydi |
| bolak_mazmun (N=3, 14 kun) | 50 MB x 10-25% | 5-12.5 | past; faqat egasi N/kunni o'zgartirsa |
| versiya_pozitsiya, revision | kod yo'q | 0 | - |
| **Jami** | | **~32-47 MB** (shundan YANGI: signal + snapshot sozlash = ~10-20 MB) | |

Bu disk MB emas, ma'lumot MB: DELETE dan keyin fayl o'lchami o'zgarmaydi (§7). 491 - 32..47 = ~444-459 MB; 380 MB ogohlantirish chegarasidan hali yuqori. 500 MB dan xavfsiz uzoqlashish uchun indeks auditi / Pro (DB_HAJM_REJA C2, C3) kerak bo'lishi mumkin.

## 3. Arxivlash tartibi (idempotent, davom ettiriladigan)
1. `t2_arxiv_batch_v1` (faqat o'qish; siyosat + `_t2_arxiv_shart_v1`), 2. NDJSON -> gzip -> sha256, 3. R2 ga yoz, 4. HEAD hajmi + qayta o'qish + sha256 + gunzip + qator soni, 5. `t2_arxiv_yoz_v1` (manifest: `r2_key`, `sha256`, `qator_soni`; qayta chaqirilsa `takror`, boshqa sha bilan - `MANIFEST_ZIDDIYAT`), 6. `t2_arxiv_ochir_v1` (manifest soni == idlar soni; muddat va shart QAYTA tekshiriladi - orada jonli bo'lib qolgan qator o'chirilmaydi).
Idempotentlik: R2 kaliti mazmun xeshiga bog'liq; qulash (R2 dan keyin / manifestdan keyin) - qayta yurish bir xil kalit bilan tugatadi (test: `arxiv-reja.test.ts`). Checksum mos kelmasa - manifest va o'chirish chaqirilmaydi.
Dry-run (standart): `node ops/scripts/r2-arxiv.mjs` -> `t2_arxiv_reja_v1` (qator + siqilmagan JSON baytlari). Haqiqiy: `--apply --jadval t2_signal --max-partiya 1`.

## 4. Tiklash (foydalanuvchi/admin ma'lumotni qanday qaytaradi)
- O'qish (bazaga yozmaydi): `node ops/scripts/r2-arxiv.mjs --oqi t2_ozgarish --filtr qator_id=123` (manifest -> R2 -> sha256/qator soni tekshiruvi -> filtr). Buzilgan partiya jimgina o'tkazilmaydi.
- Qaytarish: `--apply --tikla <jadval> <r2_key>` yoki `POST /api/arxiv-tick {amal:'tikla', jadval, r2_key, sha256}` -> `t2_arxiv_tikla_v1` (mavjud id o'tkazib yuboriladi, jonli qator ustiga yozilmaydi; test bor).
- Snapshot: `snapshot_qaytar`/`snapshot_farq` sovuq blokni avtomatik tiklaydi (`snapshot.sovuq_tikla`).
- Oddiy foydalanuvchi uchun UI YO'Q (egasi qarori, §8): hozir faqat superadmin/dasturchi.

## 5. Yaxlitlik va audit
- Har partiya: sha256 + qator soni manifestda (`t2_arxiv_bolak`, o'chirilmaydi), R2 obyekti o'zgarmas (kalit xeshli).
- Audit izi o'qiladigan qoladi: `t2_audit_log` va `t2_ozgarish` mazmuni R2 da to'liq (yo'qolmaydi), tiklash o'quvchisi bilan qidiriladi; manifestning o'zi bazada. Muhr/F2 tasdiqlash tarixi (`t2_qator_muhr`, `t2_akt_qator`) tegilmaydi.
- Yuridik: R2 saqlash muddati (qancha yil) egasi/yurist qarori (§8); R2 dan o'chirish bu PR da YO'Q.
- `ochirildi` qisman bo'lishi mumkin (orada jonli bo'lgan qator saqlanadi, manifest esa to'liq partiya soni bilan qoladi): R2 dagi nusxa ortiqcha, zararsiz.

## 6. Tekshirilmagan (prod o'qilmagan)
Prodda 20261224300000/20270103000000 qo'llanganmi, `arxiv-tungi` ishlayaptimi, `t2_arxiv_ish_jurnal` da xato bormi; haqiqiy qator/MB; `t2_ozgarish` ustun nomlari (`qator_id`, `jadval`, `vaqt`) va `t2_qator_muhr.yopildi/asos_vaqt` faqat repo migratsiyalaridan; t2_ozgarish DELETE triggeri (`_t2_kesh_t2_ozgarish_del`) muhr-farq keshini belgilaydi - birinchi katta partiyada kesh qayta hisoblash yuki; `pg_column_size` snapshot bayti.

## 7. Diskni qaytarish
DELETE fayl o'lchamini kamaytirmaydi (Supabase "database size" fayl hajmi). Qaytarish: jadval bo'yicha `VACUUM FULL <jadval>` (ACCESS EXCLUSIVE, vaqtincha jadval hajmicha bo'sh joy kerak; 491/500 da eng kichik jadvaldan boshlang, tungi oyna). Bu hujjat/PR uni bajarmaydi; egasi tasdiqlaydi.

## 8. Egasi qarorlari
1. Migratsiyani qo'llash va TS deployi tartibi: TS reyestrida t2_signal `qator-arxiv`; migratsiyadan OLDIN deploy qilinsa `arxiv-tick` t2_signal da batch xatosi (`BATCH_...`) beradi (ogohlantirish yuboradi, baza tegilmaydi) -> avval migratsiya.
2. Mavjud cron (`arxiv-tungi`) qo'llangach t2_signal ni AVTOMATIK arxivlay boshlaydi (yangi cron yo'q, lekin ta'sir shu). Birinchi marta qo'lda `workflow_dispatch` va dry-run bilan tekshirish tavsiya.
3. t2_signal: 30 kun / 14 kun yopilish oynasi mosmi.
4. Snapshot: N (so'nggi snapshotlar soni) va kun (30 -> 14?) - 5-12 MB.
5. versiya_pozitsiya (`bekor` versiyalar) va t2_smeta_revision (jsonb sovutish ADR) - keyingi PR kerakmi.
6. R2 saqlash muddati va yuridik talab; oddiy foydalanuvchi uchun tiklash UI kerakmi.
7. VACUUM FULL oynasi va tartibi (§7); Pro rejaga o'tish (DB_HAJM_REJA C3).
