# Subpudrat zanjiri: заказчик → генподрядчик → субподрядчик → суб-субподрядчик

Holat: 22.12.2026. 1-qism (ota bog'i, qorovul, o'qish) — `supabase/migrations/20270212011300_t2_subpudrat_zanjir_v1.sql`, **qo'llanmagan**.
Pul qoidalari — egasi qarori kutilmoqda (§8). Oldingi reja: `docs/architecture/kabinetlar/MUNOSABAT_MODELI.md` M5, `SUBPUDRATCHI.md` S5.

## 1. Maqsad

Har daraja faqat o'z bo'lagini va o'z narxini ko'radi. Hajm pastdan yuqoriga bir marta o'tadi
(sub-sub akti → sub akti → bosh pudratchi F-2), har bosqichda farq ko'rinadi. To'lov va ushlanma yuqoridan pastga, har shartnoma o'z qoidasi bilan.

## 2. Bugun nima bor (bir daraja)

| Qism | Qayerda | Nima qiladi |
|---|---|---|
| Aloqa | `t2_tomon_aloqa` (20261106200000) | Juft model: ikki kompaniya + ikki rol. Bir kompaniya istalgancha aloqada — «yuqoriga pudratchi, pastga buyurtmachi» ifodalanadi |
| Ko'rinish | `t2_tomon_grant`, `t2_tomon_ruxsat_bor` → `_t2_tomon_ruxsat_togri` (20261218300000) | Resurs `sub_ish`, `tolov_holati`, doira = obyekt |
| Topshiriq | `t2_sub_topshiriq` (20261216300000) | Bosh pudratchi smeta qatorini beradi: hajm + kelishilgan narx (QQS siz, NULL = noma'lum) |
| Sub akti | `t2_sub_akt`, `t2_sub_akt_qator`, `t2_sub_akt_yoz_v1`, `t2_sub_akt_yubor_v1` | Sub o'z hajmini yozadi, `t2_tomon_taqdim` orqali yuboradi (snapshot + xesh) |
| Qaror | `t2_sub_akt_qaror_v1` | Qabulda: `t2_fakt_yoz_v2` (bosh pudratchi obyektiga, bir marta), `t2_xarajat` toifa `subpudrat`, shartnoma bo'lsa `t2_qarz_asos` (QQS bilan) |
| Kunlik | `t2_sub_kun*` (20270208000600, 20270212004990) | Kunlik yozuv, PTO qarori, aktga yig'ish |
| To'lov | `t2_tolov.sub_akt_id`, `t2_tolov_zanjir_v1`, `t2_retention_holat_v1`, `t2_avans_zachet_v1` (20270208000500) | GC → sub to'lovi, ushlanma va avans zachoti shartnoma parametri bilan |
| Bitim | `t2_bitim` (20270212001900) | `ota_bitim_id` bor; backfill sub/yetkazish/lab bitimini yagona pudrat bitimiga bog'laydi (chuqurlik 1) |

## 3. 2+ darajada nima buziladi (kod bo'yicha)

1. **Pastga berish yo'q.** `t2_sub_topshir_v1` qatorni faqat egasi beradi: `q.kompaniya_id <> p_kompaniya_id → QATOR_BEGONA`
   (20261216300000, 1-o'tish). Subda smeta yo'q, u olgan ishini bera olmaydi.
2. **Bitta qator = bitta faol topshiriq.** Indeks `t2_sub_topshiriq_qator_faol_uq (qator_id) where holat='faol'` ikkinchi darajani taqiqlaydi.
3. **Grant ikkinchi darajada ishlamaydi.** `_t2_tomon_ruxsat_togri`: `o.kompaniya_id = g.beruvchi_kompaniya_id`. Sub (B) bosh pudratchi (A)
   obyekti bo'yicha sub-subga (C) grant bera olmaydi → `t2_sub_ishlarim_v1` C ga ishni ko'rsatmaydi, `t2_sub_akt_yoz_v1` `RUXSAT_YOQ`.
4. **Ikki marta sanash xavfi.** `t2_sub_akt_qaror_v1` qabulda fakt **A ning smeta qatoriga** yozadi. B C aktini qabul qilsa — C ishi A faktiga tushadi;
   keyin A B aktini qabul qilganda yana tushadi. `t2_xarajat` esa `obyekt_id` = A obyekti bilan B nomiga yoziladi.
5. **Oraliq daraja o'z berganini ko'rmaydi.** `t2_sub_boshqaruv_v1` obyekt aktorniki bo'lishini talab qiladi (B uchun `OBYEKT_YOQ`).
6. **Bitim daraxtida qorovul yo'q.** Faqat `check (ota_bitim_id is distinct from id)`; A → B → A halqasi va cheksiz chuqurlik mumkin.
7. **Back-to-back bog' yo'q.** «A ning F-2 qatori qaysi sub akt qatorlari bilan qoplangan» — hech qayerda (audit, bo'shliq 7).

To'lov tomoni (`t2_tolov_zanjir_v1`, ushlanma, avans) har juftlikda alohida ishlaydi: B → C to'lovi B ning `t2_tolov` qatori va B–C shartnomasi.
Buzilmaydi, lekin zanjir bo'ylab hech narsa avtomatik o'tmaydi (to'g'ri: har shartnoma alohida; qoida — §8).

## 4. Ma'lumot modeli (yangi jadval yo'q)

* **Qator darajasi:** `t2_sub_topshiriq.ota_topshiriq_id` (NULL = ildiz). B → C topshirig'i = A → B topshirig'ining bo'lagi:
  `kompaniya_id = ota.sub_kompaniya_id`, `qator_id`, `obyekt_id` — otaniki. Narx — B–C kelishuvi, A ning narxidan mustaqil.
* **Bitim darajasi:** mavjud `t2_bitim.ota_bitim_id` (B–C subpudrat bitimi → A–B bitimi). Yangi ustun kerak emas, faqat qorovul.
* **Indeks:** «bitta qator = bitta faol topshiriq» faqat ildiz uchun; bo'lak uchun `(ota_topshiriq_id, sub_kompaniya_id)` yagona.
  Mavjud `t2_sub_topshir_v1` bola bo'lsa shu qatorni qayta topshirmaydi (`QATOR_BAND` → butun chaqiruv rad) — xavfsiz rad.

Invariantlar (trigger `_t2_sub_zanjir_qorovul`, xato kodi 23514):

| Kod | Qoida |
|---|---|
| `ZANJIR_QOSHNI_EMAS` | Pastga faqat o'zingizga berilgan ishni berasiz |
| `ZANJIR_QATOR_BOSHQA` | Bo'lak otaning qatori va obyektida |
| `ZANJIR_HALQA` | Kompaniya zanjirda ikki marta yo'q (A → B → A ham, C → A ham) |
| `ZANJIR_CHUQUR` | Daraja ≤ `_t2_sub_zanjir_max_daraja()` (hozir 4, egasi qarori) |
| `ZANJIR_HAJM_ORTIQ` | Σ faol bolalar hajmi ≤ ota hajmi (aniq numeric, yaxlitlanmaydi) |
| `ZANJIR_BOLA_BOR`, `ZANJIR_HAJM_PAST` | Bolasi bor topshiriq bekor qilinmaydi, boshqa subga o'tmaydi, bolalardan kam bo'lmaydi |
| `ZANJIR_OTA_OZGARMAYDI` | Ota bog'i yozilgandan keyin o'zgarmaydi |
| `ZANJIR_QABUL_QAROR_KERAK` | 2+ daraja akti `qabul` holatiga o'tmaydi (§6, egasi qarorigacha) |
| `BITIM_HALQA`, `BITIM_CHUQUR` | `t2_bitim.ota_bitim_id` uchun |

## 5. Ko'rinish qoidalari

Har kompaniya ikki xil bog'inda tomon: **yuqori** (o'zi oluvchi) va **pastki** (o'zi beruvchi). Faqat shularni ko'radi.

| Kim | Ko'radi | Ko'rmaydi |
|---|---|---|
| A (bosh pudratchi) | A → B: B nomi, hajm, A–B narxi, B aktlari; o'z F-2 hajmi | C, D nomi; B–C, C–D narxi; B qancha pastga berganini |
| B (sub) | A → B (A–B narxi), B → C, B → G (o'z narxlari), aktlar | A smeta narxi; C → D va undan pastini |
| C (sub-sub) | B → C (B–C narxi), C → D | A nomi va narxi, A–B narxi, B ning boshqa sublari |

* Smeta narxi (`t2_qator.narx`) zanjirda hech kimga chiqmaydi.
* **Zanjir uzilsa** (A B dan `sub_ish` grantini olsa yoki oraliq aloqa faol bo'lmasa) — pastdagilar yuqorini ko'rmaydi (`yuqori_yopiq`),
  o'z pastki shartnomalari qoladi. Ildizda qoida bugungi bilan bir xil (`t2_tomon_ruxsat_bor`); 2+ darajada — `_t2_sub_zanjir_yuqori_ochiq`.
* Buyurtmachi va texnadzor — o'zgarishsiz: faqat A ning F-2 si.
* O'qish: `t2_sub_zanjir_v1(actor, kompaniya, aloqa)` — service_role, `_t2_sub_azo(…, 'korish')`, aloqa tomoni bo'lmasa `TOPILMADI`.

## 6. Hajm yuqoriga: ikki marta sanalmasin, tiyinigacha

Oqim: D akti → C qabul qiladi → C o'z aktiga (B → C topshirig'i bo'yicha) qo'shadi → B qabul → B aktiga → A qabul → **faqat shu yerda**
`t2_fakt_yoz_v2` bir marta (A ning smetasi) → F-2.

* **Fakt faqat ildizda.** Oraliq daraja qabuli smetaga fakt yozmaydi: u «pastdan qabul qilingan hajm» bo'lib sub akt qatorida qoladi.
  Shuning uchun bugun 2+ darajadagi qabul yopiq (`ZANJIR_QABUL_QAROR_KERAK`) — mavjud qaror funksiyasi faktni A ga yozardi.
* **Har tugun hisobi** (server, numeric, yaxlitlanmaydi):
  `berilgan = pastga + o'zimda`; `farq = yuqoriga_qabul − pastdan_qabul`.
  Ildizda `yuqoriga_qabul` = shu qator bo'yicha A ning tasdiqlangan F-2 hajmi. Manfiy farq = pastdan qabul qilingan, yuqoriga hali o'tmagan;
  musbat = o'z kuchi bilan yoki pastdan akt kelmagan. Farq yashirilmaydi; noma'lum bo'lsa NULL («noma'lum»), 0 emas.
* **Pul har bog'inda o'z narxida:** `qabul_summa_qqs_siz = Σ(hajm × narx)` qabul qilingan akt qatorlari bo'yicha (mavjud formula,
  `t2_sub_akt_royxat_v1` bilan bir xil), narxsiz qator bo'lsa NULL. Darajalar orasidagi pul farqi (marja) hisoblanmaydi va ko'rsatilmaydi.
  Tekshiruv: 20.25 × 800.33 + 0.1 × 800.33 = 16286.7155 aynan (pglite).
* **Back-to-back (keyin):** sub akt qatoriga «qaysi pastki akt qatorlari kirdi» bog'i — majburiy yoki ixtiyoriy, egasi qarori (§8, 9).

## 7. To'lov va ushlanma pastga

Har bog'in alohida shartnoma: B → C to'lovi — B ning `t2_tolov` qatori (`sub_akt_id` bilan), ushlanma/avans — B–C shartnomasi parametrlari
(`retention_foiz`, `retention_baza` standarti sub uchun `f2_ustamali`, `avans_zachet_foiz`, `kafolat_oy`). Mavjud `t2_tolov_zanjir_v1`
har juftlikni o'z tomonidan ko'rsatadi. **Hech narsa avtomatik pastga o'tmaydi** va bu PR pul funksiyalariga tegmaydi.
C ning to'lov holati: hozirgi `t2_sub_tolov_holati_v1` faqat `tolov_holati` granti bilan — 2+ darajada grant muammosi (§3.3) bu yerda ham bor.

## 8. Egasidan so'raladigan qarorlar (pul — faqat tasdiq bilan)

1. Eng ko'p daraja: 4 (A → S1 → S2 → S3 → S4) to'g'rimi?
2. Oraliq qabul (B C aktini qabul qiladi): B uchun `t2_xarajat` (toifa `subpudrat`) va C ga kreditor qarz asosi (`t2_qarz_asos`, QQS bilan) yoziladimi;
   xarajat qaysi obyektga (A obyekti, B kompaniyasi nomidan) bog'lanadi?
3. B yuqoriga yuboradigan hajm «o'z ishi + pastdan qabul» dan oshsa: **to'xtatish** yoki faqat **ogohlantirish**? (O'z ishi hajmi hozir alohida yozilmaydi.)
4. To'lov sharti: B C ga A to'lagandan keyin to'laydimi (pay-when-paid / pay-if-paid) yoki mustaqil?
5. Ushlanma pastga: har shartnoma o'z foizi bilan (taklif) yoki yuqoridagi ushlanma pastga o'tkaziladimi (C ushlanmasi ≥ B niki)?
6. Avans zachoti har bog'inda alohidami (taklif: ha)?
7. A sub-sub nomlari/hajmini ko'radimi (xavfsizlik, obyektga kirish, mehnat muhofazasi uchun)? Standart — yo'q.
8. QQS har bog'inda o'z foizi (standart 12) — tasdiqmi?
9. Back-to-back bog' (A F-2 qatori ↔ sub akt qatorlari): majburiymi?
10. Token: 2+ daraja sub akti hujjati uchun kim to'laydi (`SUB_AKT` kaliti)?
11. Zanjir uzilganda (grant bekor) pastdagilar yuqorini ko'rmay qoladi — tasdiqmi?
12. 2+ darajada ko'rinish qoidasi (`_t2_sub_zanjir_yuqori_ochiq`: aloqa faol + yuqoridagi ham ko'radi) — `t2_tomon_ruxsat_bor` ni kengaytirish o'rniga shu yo'lmi?

## 9. Bosqichlar

* **1-qism (bu PR, qo'llanmagan):** ota bog'i, qorovullar, `t2_sub_zanjir_v1`, bitim sahifasida «Subpudrat zanjiri» paneli (faqat hajm, pulsiz),
  `/api/tomon?bolim=sub_zanjir`. Funksiya yo'q bo'lsa panel chiqmaydi — sahifa bugungidek.
* **2-qism (qarorlardan keyin):** pastga berish RPC (`t2_sub_zanjir_topshir_v1`, hajm + B–C narxi, operation_id), 2+ daraja grant/ko'rinish
  (`t2_sub_ishlarim_v1`, `t2_sub_akt_yoz_v1`), oraliq qaror (`t2_sub_akt_qaror_v2`: faktsiz, §8.2 bo'yicha pul), SubpudratBoshqaruv sahifasida
  pastga berish, mobil BFF ro'yxatiga `sub_zanjir`.
