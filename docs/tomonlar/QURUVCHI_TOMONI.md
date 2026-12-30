# Quruvchi tomoni — 11 bo'lim holati (Q4, 2026-12-05)

Holat: **FAQAT HUJJAT** (kod, migratsiya, prod so'rovi YO'Q). Asos: `EKOTIZIM_EGASI_QARORLARI_2026-12-05.md` §2.2 (PR #877, V3 dan ustun) — «bo'lim → asosiy 3–7 vazifa → har biri ≤3 bosishda».
Dalil manbasi (faqat repo, `origin/main` @ 67df6baed): `frontend/src/lib/reestr/sahifa.ts`, `frontend/src/lib/nav/navReestr.ts`, `frontend/src/App.tsx`, `supabase/migrations` (`create function public.t2_*`), `docs/architecture/EKOTIZIM_ILOVALAR_V1.md` §A, `EKOTIZIM_QAMROV_2026-12.md`.

**Belgilar.** holat: **bor** = RPC va ekran repoda bor · **qisman** = bir qismi bor yoki faqat bitta yuza/eski backend · **yo'q** = repoda RPC/ekran topilmadi. «Bosish soni» ustunida **hozir** qiymati — kod o'qishdan **taxmin** (UI sinalmagan, ishga tushirilmagan); **maqsad** — ≤3. `(#N)` = ochiq PR, holatga QO'SHILMAGAN. Tashqi hujjatlardagi sanalar (ILOVALAR 11-04, QAMROV 12-04) eskirgan bo'lishi mumkin — «taxmin» deb belgilangan.

## Jadval

| Bo'lim | Vazifa | Holat | Dalil | Bosish (hozir → maqsad) |
|---|---|---|---|---|
| **1. Rahbariyat** | Kompaniya holati «bugun» (direktor pulti) | bor | `/admin/pult` (`DirektorPult.tsx`), `t2_rahbar_pult_v1` | 1 → 1 (taxmin) |
| | Obyekt bo'yicha smeta/fakt/F-2/moliya svodi | bor | `/admin/dashboard`, `t2_rahbar_panel_v1`, `t2_moliya_tahlil_v1` | 2 → 2 (taxmin) |
| | Pul oqimi: buyurtmachi → GC → sub, qarz | qisman | `t2_zakazchik_bugun_v1`, `t2_qarz_svod_v1`, `t2_sub_tolov_holati_v1`; retention/avans zachoti/aktga bog'liq to'lov yo'q (xarita S7); NULL qoidasi bir xil emas | 3 → 2 (taxmin) |
| | Qizil bayroq / signallar | qisman | `t2_signal_emit/_resolve`; ILOVALAR §0: shovqinli, guruhlash kerak | 2 → 1 (taxmin) |
| | Tasdiq navbati (F-2, topshiriq) | bor | `/admin/f2-tarix`, `/admin/topshiriqlar` | 2 → 2 (taxmin) |
| | Tomonga mos «Quruvchi menyusi» | qisman | `lib/nav/ishJoyiMenyu.ts` (7 ish joyi); `lib/nav/rolMenyu.ts` yo'q (xarita S5) | — |
| **2. PTO va smeta** | Smeta yuklash, tahrir, versiya | bor | `/admin/obyektlar`, `/admin/smeta-studio`, `/admin/holat` | 2 → 2 (taxmin) |
| | Narxlash, narx dalili, usta narxi tekshiruvi | bor | `/admin/smeta-narxlash`, `/admin/narx-dalil`, `/admin/narx-tekshiruv`, `/admin/narx-manbalari` | 3 → 3 (taxmin) |
| | F-2 tayyorlash / import / reestr | bor | `/admin/f2-tayyorlash`, `/admin/f2`, `/admin/f2-reestr`, `t2_f2_*` (29) | 2 → 2 (taxmin) |
| | Nakopitelniy va F-3 (F-2 ga bog'lash) | qisman | `/admin/nakopitelniy`; F-3 bog'lash qo'lda RPC (ILOVALAR L4) | 3 → 2 (taxmin) |
| | AOSR / ijro hujjatlari | bor | `/admin/aosr`, `t2_aosr_*` (5) | 2 → 2 (taxmin) |
| | Loyiha ↔ smeta ↔ fakt, chizma reviziyasi | bor | `/admin/loyiha-smeta`, `/admin/chizmalar` | 2 → 2 (taxmin) |
| | Ish grafigi / baseline | qisman | `/admin/grafik`, `t2_grafik_reja_v1`; loyiha grafigi UI yo'q (QAMROV, taxmin) | 2 → 2 (taxmin) |
| **3. Uchastka (prorab, master, usta)** | Usta: bugungi fakt (telefon) | bor | `/admin/bugun` (`UstaBugun.tsx`), `t2_usta_fakt_qoralama_v1/_qaror_v1` | 2 → 2 (taxmin) |
| | Prorab: fakt kiritish va qabul | bor | `/admin/fakt` (`FaktNative`), `t2_usta_fakt_qaror_v1` | 2 → 2 (taxmin) |
| | Naryad brigadaga | qisman | `/admin/naryad`, `t2_naryad_*` (3); brigada = matn (xarita S6) | 3 → 2 (taxmin) |
| | Foto-dalil | bor | `/admin/foto`, `functions/api/foto-dalil.ts` | 2 → 2 (taxmin) |
| | Usta → ta'minotga zayavka | bor | `t2_usta_zayavka_v1`, `/admin/zayavka` | 2 → 2 (taxmin) |
| | Sub/brigada kunlik fakt → sub-akt → to'lov holati | bor (ushlanma/avans: 20270303190000 qo'llangach) | `t2_sub_qamrov_*`, `t2_sub_akt_*`, `t2_sub_kun_*`, `/admin/subpudrat`; zanjir: `docs/SUBPUDRAT_ZANJIR.md` | 4 → 3 (taxmin) |
| **4. Ta'minot** | Zayavka → tender / RFQ | bor | `/admin/zayavka`, `/admin/tender`, `t2_tender_*` (22) | 3 → 3 (taxmin) |
| | Bozordan narx so'rash | bor | `/admin/bozor-sorov`, `t2_bz_sorov_*` | 2 → 2 (taxmin) |
| | Buyurtma yaratish va qabul | bor | `t2_buyurtma_yarat_v1`, `t2_buyurtma_qabul_v1` | 3 → 3 (taxmin) |
| | Smeta resursidan zayavka (hajm ≤ smeta) | qisman | ILOVALAR L8 (qisman; 11-04, taxmin) | — |
| | PR → RFQ → PO → GRN uzluksiz zanjir | qisman | QAMROV §B («zanjir uzluksiz emas») | — |
| | Kirim hujjati → yetkazuvchi qarzi | yo'q | ILOVALAR L12: `t2_sklad_markaziy_prixod_import_v1` va `t2_qarzdorlik_saqla_v1` alohida import (taxmin: hozir ham shunday) | — → 3 |
| **5. Ombor** | Kirim (prixod) | bor | `t2_ombor_prixod_v2`, `/admin/logistika` (tab «sklad») | 3 → 3 (taxmin) |
| | Chiqim va M-29 | bor | `t2_ombor_chiqim_v1`, `t2_m29_bajar_v1/_bekor_v1`, `/admin/m29` | 3 → 3 (taxmin) |
| | Qoldiq va harakat tarixi | bor | `t2_ombor_qoldiq_v2`, `t2_ombor_tarix_v1`, `t2_ombor_harakat_royxat_v1` | 2 → 2 (taxmin) |
| | Material nomlari (alias) | bor | `t2_ombor_alias_tasdiq_v1`, `t2_ombor_lugat_*`, tab «alias» | 3 → 3 (taxmin) |
| | Mobil/oflayn omborchi | qisman | QAMROV §B: Android M#736, M#499; Windows ombor topilmadi | — |
| | Inventarizatsiya (sanoq, farq) | yo'q | `git grep -i inventar` — faqat sotuv migratsiyasi va matn; ombor uchun yo'q | — → 3 |
| **6. Mexanizatsiya / transport** | Texnika reestri va holati | qisman | `/admin/texnika` (`ErpTexnika.tsx`) eski GAS `apiTexnikaDashboard` orqali; reestrda yo'q; `t2_texnika_*` jadval bor | 2 → 2 (taxmin) |
| | Yoqilg'i, texnika tarixi | qisman | `ErpTexnika.tsx` (`yoqilgiUlush`), GAS backend | — |
| | Reys, mashina, haydovchi | bor | `/admin/yuk-chaqirish`, `/admin/haydovchi`, `t2_tr_reys_saqla_v1`, `t2_tr_haydovchi_saqla_v1` | 3 → 3 (taxmin) |
| | Reys → obyekt xarajati | qisman | `t2_tr_reys_yop_v1`, `t2_tr_xarajat_otkaz_v1` (ILOVALAR L11) | — |
| | Texnika ish soati → F-2 / tannarx | yo'q | repoda bog'lovchi RPC topilmadi (taxmin) | — → 3 |
| **7. Moliya va buxgalteriya** | To'lov va xarajat kiritish | bor | `/admin/moliya`, `t2_xarajat_kirit_v1`, `t2_bux_tolov_v1` | 3 → 3 (taxmin) |
| | Shartnoma svodi, qarzdorlik | bor | `/admin/shartnoma-liniya`, `/admin/qarzdorlik`, `t2_qarz_svod_v1` | 2 → 2 (taxmin) |
| | Buxgalteriya (provodka, kassa, bank, OSV, NDS) | bor | `/admin/buxgalteriya`, `t2_bux_*` (35), `admin/buxgalteriya/*` | 3 → 3 (taxmin) |
| | Solishtiruv / akt-sverka | bor | `/admin/solishtiruv`, `SverkaTomon.tsx` | 2 → 2 (taxmin) |
| | To'lov zanjiri bitta panelda | qisman | alohida RPC'lar bor; `t2_tolov_zanjir_v1` yo'q (xarita S7) | 4 → 2 (taxmin) |
| | Avans zachoti, retention, aktga bog'liq to'lov | yo'q | xarita S7: faqat `tur='avans'`; retention modeli yo'q | — → 3 |
| | Sub ESF (faqat F-3 ESF bor) | qisman | `t2_forma3_esf_holat_v1`, `t2_shartnoma_esf_id_v1` | — |
| **8. Kadrlar** | Xodim kartasi | bor | `/admin/hr`, `t2_hr_xodim_saqla_v1`, `t2_hr_xodimlar_v1` | 2 → 2 (taxmin) |
| | Tabel (kalendar) | bor | `HrTabelKalendar.tsx`, `t2_hr_tabel_saqla_v1`, `t2_hr_kalendar_saqla_v1` | 2 → 2 (taxmin) |
| | Oylik hisob → buxgalteriya | bor | `t2_hr_oylik_hisobla_v1`, `t2_hr_oylik_buxgalteriya_v1`, `HrPul.tsx` | 3 → 3 (taxmin) |
| | KPI | bor | `t2_hr_kpi_v1`, `HrKpiBlok.tsx` | 2 → 2 (taxmin) |
| | Ishga qabul / bo'shatish buyrug'i | yo'q | `t2_hr_*` (14) ichida buyruq RPC yo'q (taxmin: boshqa joyda ham yo'q) | — → 3 |
| | Sub ishchisiga to'lov | qisman | ish haqi hujjatlari #862 ochiq (xarita S6) | — |
| **9. Sifat (OTK)** | Ichki tekshiruv va navbat | qisman | `/admin/nazorat`, `/admin/nazorat/tekshiruv`, `t2_nazorat_ichki_navbat_v1/_qaror_v1` (asosan texnadzor yuzasi) | 3 → 3 (taxmin) |
| | Nuqson (defekt) reestri | qisman | `/admin/sifat` (`ErpSifat.tsx`), eski GAS `apiSifatDashboard`; reestrda yo'q; `t2_defekt*` yo'q | 2 → 2 (taxmin) |
| | Laboratoriya so'rovi va protokol | bor | `/admin/laboratoriya`, `t2_lab_sorov_yarat_v1`, `t2_lab_protokol_yoz_v1` | 3 → 3 (taxmin) |
| | AOSR ko'rigi | bor | `t2_nazorat_aosr_korik_v1`, `/admin/aosr` | 2 → 2 (taxmin) |
| | Remark/NCR yopish sikli | yo'q | QAMROV: remark sikli #834 ochiq; NCR RPC=0 | — → 3 |
| **10. Mehnat muhofazasi** | Instruktaj jurnali | yo'q | `git grep -il instruktaj` — kod yo'q; faqat reja hujjatida (`cloud-rejalar/HR_KPI_BUXGALTERIYA.md`) tilga olingan | — → 3 |
| | Baxtsiz hodisa / yaqin-hodisa qaydi | yo'q | `t2_hse*`, `t2_xavfsizlik*` RPC yo'q | — → 3 |
| | SIZ (himoya vositasi) berish hisobi | yo'q | topilmadi (taxmin) | — → 3 |
| | Xavfli ishga ruxsatnoma (naryad-dopusk) | yo'q | `t2_naryad_*` da dopusk maydoni yo'q (taxmin) | — → 3 |
| **11. Yuridik** | Shartnoma reestri va svod | bor | `/admin/shartnoma-liniya`, `t2_shartnoma_liniya_v1`, `t2_shartnoma_*` (15) | 2 → 2 (taxmin) |
| | Shartnomaga hujjat bog'lash | bor | `t2_shartnoma_hujjat_bogla_v1`, `_royxat_v1` | 3 → 3 (taxmin) |
| | Kiruvchi/chiquvchi xat, tasdiq | qisman | `/admin/hujjat-aylanish`, `t2_hujjat_aylanish_hujjat_ol_v1` | 3 → 3 (taxmin) |
| | Elektron imzo | bor | `/admin/imzo`, `t2_imzo_*` (10) | 2 → 2 (taxmin) |
| | Qo'shimcha kelishuv (DS) shabloni va tasdig'i | yo'q | `t2_*kelishuv*` RPC topilmadi | — → 3 |
| | Pretenziya/da'vo, o'zgartirish buyurtmasi (claim) | yo'q | QAMROV §B: «o'zgartirish buyurtmasi / claim / RFI» RPC=0 | — → 3 |

## Hisob (jadvaldagi qatorlar bo'yicha)

| Bo'lim | bor | qisman | yo'q |
|---|---|---|---|
| 1. Rahbariyat | 3 | 3 | 0 |
| 2. PTO va smeta | 5 | 2 | 0 |
| 3. Uchastka | 4 | 2 | 0 |
| 4. Ta'minot | 3 | 2 | 1 |
| 5. Ombor | 4 | 1 | 1 |
| 6. Mexanizatsiya/transport | 1 | 3 | 1 |
| 7. Moliya va buxgalteriya | 4 | 2 | 1 |
| 8. Kadrlar | 4 | 1 | 1 |
| 9. Sifat (OTK) | 2 | 2 | 1 |
| 10. Mehnat muhofazasi | 0 | 0 | 4 |
| 11. Yuridik | 3 | 1 | 2 |
| **Jami (64)** | **33** | **19** | **12** |

Ogohlantirish: «bor» = repoda RPC+ekran; ishlash sifati, prod holati va haqiqiy bosish soni **tekshirilmagan** (prod so'rovi taqiqlangan, UI ishga tushirilmagan).

## Eng katta bo'shliqlar

1. **Mehnat muhofazasi — butun bo'lim yo'q** (instruktaj, hodisa, SIZ, ruxsatnoma): RPC ham, ekran ham, reestr yozuvi ham yo'q.
2. **Pul zanjiri to'liq emas**: retention, avans zachoti, aktga bog'liq to'lov yo'q; `t2_tolov_zanjir_v1` va sub ESF yo'q — Platforma sessiyasi migratsiyasini kutadi.
3. **Yuridik**: DS/qo'shimcha kelishuv, pretenziya/da'vo, claim va o'zgartirish buyurtmasi yo'q (shartnoma reestri va imzo bor).
4. **Mexanizatsiya**: `/admin/texnika` va `/admin/sifat` eski GAS backendda, reestrda yo'q (sahifa.ts'da `/admin/texnika|sifat|taminot` = 0 qator) — yo'qolish xavfi; texnika ish soati → tannarx bog'lanmagan.
5. **Sifat (OTK)**: nuqson/NCR sikli hozir faqat GAS sahifasi; remark yopish sikli (#834) main'da yo'q; ichki OTK navbati texnadzor yuzasiga aralashgan.
6. **Ta'minot ↔ ombor ↔ moliya uzilishi**: kirim hujjati yetkazuvchi qarziga o'tmaydi (ILOVALAR L12, taxmin), PR→GRN zanjir uzluksiz emas, inventarizatsiya yo'q.
7. **Uchastka ↔ sub**: `t2_sub_kunlik` yo'q, brigada = matn, sub → ishchi to'lovi #862 ochiq.
8. **Quruvchi menyusi**: `rolMenyu.ts` yo'q — 11 bo'lim uchun yagona kirish va ≤3 bosish kafolati yo'q; bosish sonlari o'lchanmagan (birinchi navbatda o'lchash kerak).
