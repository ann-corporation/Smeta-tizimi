# Variantlar: hujjat turlari va material kategoriyalari (22.12.2026)

Egasi shikoyati: hujjat/material tanlanadigan joylarda variant juda kam. Bu hujjat inventar + yagona katalog.

## 1. Inventar (mavjud ro'yxatlar, soni, takrorlanishi)

| Ro'yxat | Joy | Soni | Server tekshiruvi |
|---|---|---|---|
| Hujjat dvigateli reestri (eksportyorli turlar) | `lib/hujjat-dvigatel/reestr.ts` HUJJAT_TURLARI | 21 | yo'q (kod) |
| Rasmiy varaq dizayn turlari | `lib/hujjat-yozuvchi/rasmiy.ts` HUJJAT_TURLARI | 15 | yo'q |
| Disk obyekt hujjat nomlari | `lib/disk-hujjat.ts` JOY_NOMI | 31 | yo'q (`t2_hm_fayl.hujjat_turi` erkin matn) |
| Disk oylik turlar (OylikTur) | `lib/disk-hujjat.ts` | 11 (+2 shartnoma darajasi) | yo'q |
| Disk server turi -> registry | DISK_HUJJAT_TURI | 7 | yo'q (`t2_document_registry.document_type` erkin matn, btrim) |
| Shablon hujjatlar | `lib/hujjat-aylanish/toliqlik.ts` SHABLON_TURLARI | 8 | yo'q |
| Xat turlari | `api/t2-hujjat-aylanish.ts` XAT_TURLARI | 6 | server tekshirishi mumkin (hujjat aylanish RPC) |
| HR hujjatlari | `lib/hr/hujjat/kirish.ts` | 6 | yo'q |
| Shartnoma fayl turi | `api/t2-shartnoma-hujjat.ts` ShartnomaHujjatTur | 4 (asosiy, ds, ilova, boshqa) | **server** `shartnoma_hujjat_bogla_v1` - migratsiya kerak (pastga qarang) |
| Texnika hujjatlari | `admin/zakazchik/TexnikaHujjat.tsx` | 3 | yo'q |
| Hujjat nazorati DocumentType | `lib/construction-document-control/types.ts` | 9 | yo'q |
| Papka/mindmap hujjat turi katalogi | DB jadval `t2_hujjat_turi` (`api/t2-papka.ts`, limit 50) | ~8 (jadval) | **server jadvali** - qo'shish migratsiya |
| Bozor kategoriyalari | `lib/bozor/katalog.ts` KATEGORIYALAR | 23 (13 tovar, 5 xizmat, 5 ijara) | **server** check (kalit a-z0-9_) |
| Narx kategoriyalari (Narxlar.tsx) / F2 vositalari / Tender oferta | `КАТ` 4 / 7 / 7 | xarajat toifasi ЧЕЛ·МАШ·МАТ·ОБ·М/К·КАБ·БЕЗ СКЛАД | **server** `t2_resurs_kategoriya` check - O'ZGARTIRILMAYDI |
| Tender turlari | `api/t2-tender.ts` TENDER_TURLAR | 7 | server |

Takrorlar (bir hujjat - bir necha yozilish): `f3`/`forma3`, `f2`/`f2_hujjat`/`f2_akt`, `akt_sverka`/`akt_sverki`/`sverka`, `soprovod`/`soprovod_xat`,
`narx_dalil`/`narx_asoslash`, `ish_haqi`/`ish_haqi_vedomost`, `esf`/`schet_faktura`/`invoice`, `lrv`/`smeta_lrv`, `sverka_lrv_res`/`lrv_sverka`,
DocumentType (`contract`, `cumulative_statement`, `act`, `handover`, `change_evidence`, `payment_certification`) va shartnoma fayl turi (`asosiy`/`ds`/`ilova`).
Material guruhi alohida ro'yxati omborda/zayavkada/M-29 da YO'Q: ombor `OmborGuruh` nom bo'yicha jamlanadi (kategoriya yo'q); narx katalogida `guruh` - zavod sarlavhasi (erkin matn).
Yagona material kategoriya daraxti yo'q edi - faqat bozor 13 tovar kaliti.

## 2. Yangi yagona katalog

- `frontend/src/lib/hujjat-katalog/turlar.ts` - 252 hujjat turi, 14 guruh (ruxsat, loyiha, shartnoma, ijro, sifat, xavfsizlik, oylik, ta'minot, moliya, kadr, yozishma, topshirish, texnika, boshqa), uz/ru/en.
  Mavjud kodlar o'zgarmagan; takrorlar `eski` ro'yxatida; `hujjatKodi()` eski/yangi/`kompaniya_` prefiksli kodni asosiyga keltiradi; `hujjatShartnomaTuri()` yangi kodni serverga faqat 4 eski qiymat bilan yuboradi.
- `frontend/src/lib/material-katalog/daraxt.ts` - 26 guruh va 178 kichik guruh (agregat ... SHHV + «Boshqa»), uz/ru/en; material bitta tugunda. `ESKI_KATEGORIYA` bozorning 13 tovar kalitini guruhga bog'laydi; `bozorKategoriyasi()` yangi kodni server check'ga mos eski kalitga qaytaradi.
- `frontend/src/lib/hujjat-katalog/tanlov.ts` - `hujjatTanlovi` / `materialTanlovi`: «Oxirgi ishlatilganlar» + chastota birinchi, keyin guruhlar, lotin/kirill qidiruv, uz/ru/en matnda.
- Test: `lib/hujjat-katalog/katalog.test.ts` (11 test): takror yo'q, har kodda uz/ru/en, eski kodlar hal bo'ladi, bozor kodlari mos, qidiruv/oxirgilar.

## 3. Soni: oldin -> keyin (koddan sanalgan, 22.12)

| Ro'yxat | Oldin | Keyin (katalogda) |
|---|---|---|
| Hujjat turlari (yagona) | 0 (3-31 elementli tarqoq ro'yxatlar) | 252 |
| Hujjat guruhlari | - | 14 |
| Ruxsat/boshlang'ich | 0 | 27 |
| Loyiha va smeta | ~5 (smeta, lrv, resurs, narx) | 34 |
| Shartnoma/DS | 4 (fayl turi) | 16 |
| Ijro (jami) | 1 (aosr) | 46: AOSR 20 (umumiy + 19 tur), jurnal 11, qolgani akt/sxema/reestr |
| Sifat (sertifikat/pasport/lab) | 1-2 | 22 |
| Xavfsizlik | 0 | 14 |
| Oylik yopish | 7 | 18 |
| Ta'minot/ombor | 1 (zayavka) | 15 |
| Moliya | ~4 | 13 |
| Kadr | 6 | 12 |
| Yozishma | 6 | 14 |
| Topshirish/kafolat | 2 | 11 |
| Texnika | 3 | 7 |
| Boshqa | 1 | 3 |
| Material guruhlari | 13 tovar kaliti, 1 daraja | 26 guruh, 178 kichik guruh |

## 3a. Ekranga ulanish (22.12, ikkinchi bosqich)

Umumiy komponent: `umumiy/ui/TanlovMaydoni.tsx` (guruhlangan, qidiruv lotin/kirill/ru/en, «Oxirgi ishlatilganlar» tepada, 44 px, 390 px da to'liq kenglik).
Oxirgi/tez-tez xotirasi: faqat brauzer localStorage (`lib/hujjat-katalog/oxirgi.ts`), serversiz.

To'liq ro'yxat ko'rinadigan ekranlar:
- Shartnoma kartasi, asl hujjatlar (`ShartnomaHujjatlar.tsx`): «Fayl turi» (shartnoma + ruxsat guruhlari, 43 tur). `document_type` erkin matn sifatida saqlanadi; server `shartnoma_hujjat_bogla_v1` ga faqat eski 4 tur (`hujjatShartnomaTuri`) ketadi. Tanlanmasa eski xatti-harakat ('shartnoma').
- Chizmalar reyestri, yangi revizya (`ChizmaReestri.tsx`): «Hujjat turi» (loyiha + ruxsat guruhlari, 61 tur), `document_type` erkin matn; standart 'chizma'.

Ulanmagan ekranlar va sababi:
- `HujjatAylanish.tsx` (xat turi, shablon turi, texnika turi): taqiqlangan fayl; 3 ta tanlov shu yerda. Ulash: `<TanlovMaydoni rejim="hujjat" guruhlar={['yozishma']} .../>` va shablon uchun `['ijro','sifat','topshirish']`. Lekin shablon turi generator bilan bog'liq (8 shablon) - ro'yxatni kengaytirish uchun avval generator kerak.
- Disk (`HujjatMaydoni.tsx`, `hmYukla`): yuklashda hujjat turi yo'q; `/api/hujjat-maydoni-yukla` `turi` qabul qilmaydi - server (worker) o'zgarishi kerak.
- HR hujjatlari (`HrHujjatPanel.tsx`): tanlov generator turlari (qabul/bo'shatish/ta'til/mehnat shartnomasi/karta); kengaytirish uchun yangi generatorlar kerak.
- Laboratoriya yuklash (`LabProtokolYuklash.tsx`, `ProtokolForma.tsx`): `document_type='lab_protokol'` ga lab ko'rinishlari bog'liq, lab sinov turi serverdan (`SinovTuri`) - o'zgartirilmadi.
- Hujjat paketi chiplari (`HujjatPaket.tsx`): faqat tizim yasaydigan 6 tur filtri - katalog turi emas.
- Bozor e'loni (`BozorKabinet.tsx`, `BozorOchiq.tsx`): kategoriya kaliti serverda check; yangi kichik guruh saqlanmaydi. Migratsiya: e'lon jadvaliga `material_kategoriya text` (daraxt kodi, `^[a-z_]+(\.[a-z_]+)?$` check) qo'shish; shundan keyin `TanlovMaydoni rejim="material"` + `bozorKategoriyasi()` eski kalit uchun.
- Material kategoriyasi (ombor kirimi, zayavka, M-29): ustun yo'q (ombor guruhlari faqat nom bo'yicha), shuning uchun material tanlovi hech qaysi ekranga ulanmadi. Migratsiya kerak: `t2_ombor_harakat` va zayavka qatoriga `kategoriya text` (daraxt kodi) + nom bo'yicha taklif.

## 4. NIMA ULANMAGAN va nima kerak (halol holat)

- Katalog ikki ekranga ulangan (3a bo'lim); qolgan tanlov joylari yuqoridagi sabablar bilan ulanmagan.
  `HujjatAylanish.tsx` taqiqlangan fayl: dvigatel reestri (`hujjat-dvigatel/reestr.ts`) eksportyor talab qiladi (`satisfies Record<HujjatKalit,...>`), shuning uchun
  eksportyorsiz turlarni unga qo'shib bo'lmaydi; shablon tanlovini kengaytirish uchun HujjatAylanish.tsx dagi tanlovni `hujjatTanlovi()` ga ulash kerak (egasi PR).
- Server tomonda migratsiya kerak (men o'zgartirmadim): `t2_hujjat_turi` jadvaliga yangi guruhlar (papka/mindmap), `shartnoma_hujjat_bogla_v1` `tur` qiymatlari kengayishi (hozir 4), bozor e'lon kategoriya check (yangi kichik guruhlar bozorga eski 13 kalit orqali ketadi).
- Xarajat kategoriyalari (ЧЕЛ/МАШ/МАТ/ОБ/М/К/КАБ/БЕЗ СКЛАД) o'zgarmadi - pul toifasi, serverda check.
- Kasb, texnika turi, birlik, shartnoma shablonlari - boshqa agentlar.

## 5. Birlashtirilgan tanlov va migratsiya (22.12, uchinchi bosqich)
`TanlovMaydoni` va `TanlovQidiruv` o'rniga yagona `umumiy/ui/Tanlov.tsx` (`lib/tanlov/*`). Hujjat/material manbalari `hujjatManba()` va `MATERIAL_MANBA`.
Migratsiya fayli (QO'LLANMAGAN): `20270212013700_t2_variant_kengaytma_v1` - `t2_bz_elon.material_kategoriya`, `t2_sklad_harakat.kategoriya`, `t2_erp_taminot.kategoriya`, `t2_hm_fayl.turi` (Disk), kengaytirilgan yuk sinfi/mashina turi va ish kartasi birliklari. Material tanlovi ulanishi ana shu ustunlar qo'llangandan keyingi alohida ish.