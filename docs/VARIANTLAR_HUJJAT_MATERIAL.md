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
- `frontend/src/lib/material-katalog/daraxt.ts` - 26 guruh va ~190 kichik guruh (agregat ... SHHV + «Boshqa»), uz/ru/en; material bitta tugunda. `ESKI_KATEGORIYA` bozorning 13 tovar kalitini guruhga bog'laydi; `bozorKategoriyasi()` yangi kodni server check'ga mos eski kalitga qaytaradi.
- `frontend/src/lib/hujjat-katalog/tanlov.ts` - `hujjatTanlovi` / `materialTanlovi`: «Oxirgi ishlatilganlar» + chastota birinchi, keyin guruhlar, lotin/kirill qidiruv, uz/ru/en matnda.
- Test: `lib/hujjat-katalog/katalog.test.ts` (11 test): takror yo'q, har kodda uz/ru/en, eski kodlar hal bo'ladi, bozor kodlari mos, qidiruv/oxirgilar.

## 3. Soni: oldin -> keyin

| Ro'yxat | Oldin | Keyin (katalogda) |
|---|---|---|
| Hujjat turlari (yagona) | 0 (8-31 tarqoq ro'yxatlar) | 252 |
| Hujjat guruhlari | - | 14 |
| Ijro: yashirin ishlar turlari | 1 (aosr) | 20 |
| Ijro: jurnallar | 0 | 10 |
| Sifat (sertifikat/pasport/lab) | 1-2 | 20 |
| Xavfsizlik | 0 | 14 |
| Ta'minot/ombor | 1 (zayavka) | 15 |
| Moliya | ~4 | 13 |
| Kadr | 6 | 12 |
| Yozishma | 6 | 14 |
| Topshirish/kafolat | 2 | 11 |
| Material guruhlari | 13 tovar kaliti, 1 daraja | 26 guruh, ~190 kichik guruh |

## 4. NIMA ULANMAGAN va nima kerak (halol holat)

- Katalog yaratildi va testlandi, lekin UI tanlov joylari (HujjatAylanish.tsx shablon tanlovi, Disk yuklash turi, bozor e'loni, ombor) hali katalogdan o'qimaydi.
  `HujjatAylanish.tsx` taqiqlangan fayl: dvigatel reestri (`hujjat-dvigatel/reestr.ts`) eksportyor talab qiladi (`satisfies Record<HujjatKalit,...>`), shuning uchun
  eksportyorsiz turlarni unga qo'shib bo'lmaydi; shablon tanlovini kengaytirish uchun HujjatAylanish.tsx dagi tanlovni `hujjatTanlovi()` ga ulash kerak (egasi PR).
- Server tomonda migratsiya kerak (men o'zgartirmadim): `t2_hujjat_turi` jadvaliga yangi guruhlar (papka/mindmap), `shartnoma_hujjat_bogla_v1` `tur` qiymatlari kengayishi (hozir 4), bozor e'lon kategoriya check (yangi kichik guruhlar bozorga eski 13 kalit orqali ketadi).
- Xarajat kategoriyalari (ЧЕЛ/МАШ/МАТ/ОБ/М/К/КАБ/БЕЗ СКЛАД) o'zgarmadi - pul toifasi, serverda check.
- Kasb, texnika turi, birlik, shartnoma shablonlari - boshqa agentlar.
