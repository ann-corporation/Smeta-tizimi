# Obyekt tomoni yo'li: usta/brigadir, prorab, omborchi, ta'minotchi

Savol bitta: **haqiqiy odam haqiqiy ishini boshidan oxirigacha qila oladimi?** Har rol o'z HAQIQIY ruxsatlari bilan ko'rilgan
(`frontend/src/lib/company-authorization/effective-authorization.ts`, `ROLE_PERMISSIONS`), boshliq ko'zi bilan emas.

Qanday tekshirildi: kod o'qildi; server qoidasi PGlite'da (`supabase/tests/obyekt-tomoni-pglite.mjs`) va API testida
(`frontend/functions/api/obyekt-tomoni-ruxsat.test.ts`); ekranlar mahalliy saytda soxta BFF bilan 390 va 1280 da, yorug' va qorong'i.
Prod'ga ulanilmagan, haqiqiy telefonda sinalmagan. Oldingi sinovlar: `HAR_TOMON.md`, `QURUVCHI_YOLI_SINOV.md`, `QURUVCHI_QAMROV.md`.

Holat: **ishlaydi** / **chala** (qisman yoki noqulay) / **yo'q** (odam ishini tugata olmaydi). «Oldin -> endi» - shu PR.

## 1. Usta va brigadir

| Qadam | Oldin | Endi | Dalil |
|---|---|---|---|
| Bugungi ishini ko'rish | **yo'q**: ro'yxatni o'qish `smeta.read` talab qilardi, ustada bu huquq yo'q - 403 | ishlaydi: faqat hajm ustunlari ochiq, narx va summa yopiq | `functions/_shared/permission-policy.ts` (`hajmOqishi`), `functions/api/sb.ts`; test B1 |
| Menyudagi «Fakt kiritish» (rolning uy sahifasi) | **yo'q**: smeta daraxti ochilib, xato chiqardi | ishlaydi: telefon ekrani - obyekt, ish, hajm, surat | `src/admin/sahifalar/FaktNative.tsx` (`FaktSahifa`); `UstaMeniki.test.tsx` |
| Katta smetada ishini topish | **yo'q**: birinchi 600 ta o'qilib, 60 tasi ko'rsatilardi, qolgani haqida aytilmasdi | ishlaydi: hammasi o'qiladi, «Yana N ta ish bor, qidiring» | `src/lib/usta/bugungi-ishlar.ts`, `UstaBugun.tsx` |
| Hajm + surat yuborish | chala: «Yuborish» tugmasining yozuvi fonga singib ko'rinmasdi | ishlaydi, 3 bosish (ish, hajm, yuborish) | `UstaBugun.tsx`; skrin `usta-qayta-390-*` |
| Qabul qilindimi yoki qaytdimi | **yo'q**: faqat kutayotganlar soni | ishlaydi: «Yuborganlarim» holati, sababi, «Tuzatib qayta yuborish» (hajm va izoh to'ldirilgan) | `UstaMeniki.tsx` |
| Naryad: «Bajardim» | ishlaydi | ishlaydi | `UstaNaryad.tsx`; ruxsat `permission-policy.ts:49` |
| Material so'rash | chala: ro'yxat ochilmasa ekran bo'm-bo'sh | ishlaydi: sabab va «Qayta urinish» | `UstaBugun.tsx` (zayavka ekrani) |
| So'rovining taqdiri | chala: ko'rinadigan joy `/admin/xarid`, menyuda ustaga chiqmaydi | chala | `src/admin/sahifalar/Xarid.tsx:125` |
| Brigadir: davomat (tabel) | **yo'q**: huquqi bor, xodimlar ro'yxati rad etilardi | ishlaydi: faqat o'z obyektidagilar, maoshsiz, internetsiz ham. Avval bazada sinalgan, lekin sayt shlyuzi (`sb-yoz`) yozishni rad etardi; `20270303200000` bilan birga tuzatildi. Kadrlar tuzatgan belgi kechikkan yozuv bilan bosilmaydi; ko'chgan yoki o'zgartirilgan odam qolganlarni to'xtatmaydi, ismi va sababi bilan aytiladi. Biriktirilgan prorab ham faqat o'z obyekti odamlarini ko'radi va yozadi | `20270220130000` (OBT-1), `20270303200000` (DD-3..DD-9); PGlite, `dala-doira.test.ts`, `UstaBugun.dala.test.tsx` |
| O'z ishlab topgani | ishlaydi (naryad ichida) | ishlaydi | `UstaNaryad.tsx` (`hrMenOl`) |

## 2. Prorab

| Qadam | Oldin | Endi | Dalil |
|---|---|---|---|
| Odamni obyektga biriktirish | **yo'q**: `company.member.manage` kerak | **yo'q** - egasi qarori | `permission-policy.ts:66` |
| Naryad berish | ishlaydi | ishlaydi | `permission-policy.ts:49` (`smeta.write`) |
| Usta hajm yuborganini bilish | **yo'q**: xabar yo'q, har obyektni o'zi ochib ko'rardi | ishlaydi (migratsiyadan keyin): obyekt bo'yicha bitta karta «Sizdan kutilmoqda»da | `20270220130000` (OBT-2); `src/lib/kutilmoqda/navbat.ts` |
| Hajmni tekshirib qabul qilish | chala: surat o'rnida `#raqam`, kim yuborgani yo'q | ishlaydi: surat, ism, tasdiqlash yoki rad | `UstaKutilmoqda.tsx`; `UstaKutilmoqda.xato.test.tsx` |
| Navbat ochilmasa | **jim**: «hech narsa yo'q»dek ko'rinardi | ishlaydi: ochiq xabar va qayta urinish | shu test |
| Bajarilgan naryadni qabul qilish | **yo'q** xabar | ishlaydi (migratsiyadan keyin) | OBT-2 |
| Material so'rash («Yangi zayavka») | **yo'q**: forma to'ldirilib, oxirida rad etilardi | ishlaydi: «Material kerak» yo'li bilan ketadi | `src/test02/TestZayavka.tsx`; `TestZayavka.sorov.test.tsx` |
| Materialni qabul qilish | chala: kelganini o'zi bilishi kerak edi | ishlaydi: «yo'lda, kelganda qabul qiling» kartasi; «Keldi» omborga o'zi yozadi | `20270212009300_*.sql:195-217` |
| Kunlik hisobot, reja va fakt | ishlaydi | ishlaydi | «Qurilish maydoni» sahifasi, 8 bo'lim |
| O'z so'rovini tasdiqlash | yo'q (ataylab: `procurement.approve`) | yo'q - egasi qarori | `20270212009300_*.sql:118` |

## 3. Omborchi

| Qadam | Oldin | Endi | Dalil |
|---|---|---|---|
| Uy ekrani | chala: «Zayavkalar» ochilardi | ishlaydi: darhol «Sklad» | `src/test02/WrapperLogistika.tsx` |
| Yo'ldagi materialni bilish | **yo'q** | ishlaydi (migratsiyadan keyin): karta | OBT-2 |
| Yuk xati suratini saqlash | **yo'q va jim**: server rad etardi, ekranda hech narsa | ishlaydi: rasm, PDF, Excel, 25 MB gacha; saqlanmasa sababi aytiladi | `functions/_shared/oz-ish-surati.ts` (B6); `HujjatdanToldirish.asl.test.tsx` |
| Kirim (KELDI), chiqim (BERDIM), qoldiq, tuzatish | ishlaydi | ishlaydi | `src/test02/TestSklad.tsx`, `/api/ombor-buyruq` |
| M-29 bo'yicha chiqim | **yo'q**: `fakt.write` kerak, menyuda esa ko'rinadi | **yo'q** - egasi qarori | `permission-policy.ts:35` |
| Prixod kitobini import, kirim nazorati, kirimni storno | **yo'q**: `document.write` kerak | **yo'q** - egasi qarori | `permission-policy.ts` |
| «Yangi zayavka» | **yo'q**: tugma bor, oxirida rad | tugma yo'q, kim so'rashi yozilgan | `TestZayavka.sorov.test.tsx` |

## 4. Ta'minotchi

| Qadam | Oldin | Endi | Dalil |
|---|---|---|---|
| Yangi so'rovni bilish | **yo'q**: sahifani o'zi ochib ko'rardi | ishlaydi (migratsiyadan keyin): «tasdiqlang» va «endi sotib olish kerak» kartalari | OBT-2 |
| Tasdiqlash, «Sotib oldim», yo'lda, «Keldi» | ishlaydi | ishlaydi | `Xarid.tsx:104-127` |
| O'zi zayavka ochishi | **yo'q**: oxirida rad; smeta materiallari ro'yxati ham bo'sh | ishlaydi | `TestZayavka.sorov.test.tsx` |
| Ulangan yetkazuvchiga buyurtma | chala: yuborgach «Holatni qo'lda o'zgartiring» derdi, u esa qila olmaydi | ishlaydi: javobi qayerda ko'rinishi aytiladi | `TestZayavka.tsx` |
| Narx solishtirish, narx tarixi | **yo'q**: `narx.read` kerak, bo'lim esa ko'rinadi | **yo'q** - egasi qarori | `permission-policy.ts` |
| Taklif so'rovi (RFQ), yangi kontragent | **yo'q**: `document.write` kerak | **yo'q** - egasi qarori | `permission-policy.ts` |

## 5. Eng yomon 10 to'siq («odam ishini tugata olmaydi» bo'yicha)

| # | To'siq | Holat |
|---|---|---|
| 1 | Usta va brigadir ish ro'yxatini umuman ocholmasdi | tuzatildi |
| 2 | Usta yuborgan hajm haqida prorabga hech kim aytmasdi; xato bo'lsa jim | tuzatildi (karta - migratsiya bilan) |
| 3 | Prorab va ta'minotchi «Yangi zayavka»si oxirida rad etilardi | tuzatildi |
| 4 | Omborchi yuk xati asli jim yo'qolardi | tuzatildi |
| 5 | Omborchi M-29 chiqimi, import va storno qila olmaydi | **qoldi**: egasi qarori |
| 6 | Usta qaytarilganini va sababini ko'rmasdi | tuzatildi |
| 7 | Brigadir tabel yurita olmasdi | tuzatildi (migratsiya bilan) |
| 8 | Ta'minotchi narx tarixini ko'ra olmaydi, RFQ va kontragent ocholmaydi | **qoldi**: egasi qarori |
| 9 | Katta smetada ustaning ishi ro'yxatda yo'q edi | tuzatildi |
| 10 | Prorab o'z odamini obyektga biriktira olmaydi | **qoldi**: egasi qarori |

Kichikroq qolganlar: usta o'z so'rovining taqdirini menyudan topa olmaydi; prorab «Ish stoli»da ombor chiqimi haqiqiy ruxsat bilan taklif qilinmaydi (tekshirildi, `functions/api/maydon-hse-ishchi-ruxsat.test.ts`);
telefonda sahifa yuqorisidagi bo'limlar ikki-uch qatorni egallaydi.

## 6. Egasi hal qiladigan savollar (tavsiya bilan)

1. **Omborchi M-29 chiqimini tasdiqlasinmi?** Tavsiya: ha, faqat tasdiqlangan M-29 bo'yicha va o'z omboridan; fakt hajmini o'zgartira olmasin.
2. **Omborchi prixod kitobini import qilsin va o'z kirimini storno qilsinmi?** Tavsiya: ha, `warehouse.write` bilan; storno sababi majburiy.
3. **Ta'minotchi narx tarixini ko'rsinmi?** Tavsiya: ha, faqat material xarid narxlari; smeta va F-2 summalari yopiq qolsin.
4. **Ta'minotchi yangi yetkazuvchi va taklif so'rovi ochsinmi?** Tavsiya: ha.
5. **Prorab odamni o'z obyektiga biriktirsinmi?** Tavsiya: ha, faqat kompaniyada bor odamni va faqat o'z obyektiga; yangi odam taklif qilish rahbarda qolsin.
6. **Ta'minotchi o'zi ochgan so'rovni o'zi tasdiqlasinmi?** Hozir mumkin. Tavsiya: summa chegarasidan yuqorisini boshqa odam tasdiqlasin.

## 7. Qo'yish tartibi

Avval sayt, keyin `20270220130000_t2_obyekt_tomoni_v1.sql`. Sayt migratsiyasiz ham ishlaydi: yangi kartalar chiqmaydi, brigadir tabeli avvalgidek
rad etiladi va sababi ko'rinadi. Migratsiya jadval va yangi RPC qo'shmaydi: `t2_hr_xodimlar_v1` va `t2_kutilmoqda_v1` ni yangilaydi.
