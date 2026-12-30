# Idora odamlarining oylik ishi: boshidan oxirigacha

Savol bitta: PTO muhandisi, buxgalter, kadrlar xodimi va direktor o'z oylik ishini QURAI da oxirigacha qila oladimi?

**Qanday tekshirildi.** Har rolning menyusidagi hamma sahifa mahalliy saytda ochildi (o'ylab topilgan ma'lumot, haqiqiy darvoza qoidasi `requestPermission` va haqiqiy `ROLE_PERMISSIONS`). Bazadagi rol tekshiruvi migratsiya matnidan o'qildi. PTO zanjirining server qismi `docs/QURUVCHI_YOLI_SINOV.md` dagi PGlite sinoviga tayanadi, bu safar qayta yurgizilmadi. Prodga kirilmadi.

Holat: **ishlaydi**, **chala** (odam qoqiladi), **yo'q** (oxirigacha borib bo'lmaydi). «Tuzatildi» — shu PR da.

## PTO muhandisi

| Qadam | Holat | Qayerda qoqiladi | Dalil |
|---|---|---|---|
| Smeta yuklash, qatorlar | ishlaydi | | QURUVCHI_YOLI_SINOV 05-qadam |
| Oy fakti | ishlaydi | | 09-qadam (yozish o'tadi) |
| F-2 qoralama, tekshirish | chala | sinovda topilgan server nuqsonlari hali o'z hujjatida | 12-qadam |
| F-2 tasdig'i | ishlaydi | tasdiq `f2.approve` bilan | `write-command-policy.ts:159` |
| Akt rekviziti | ishlaydi | raqam, imzo sanasi, skan (`20270220210000`, egasi tasdiqladi); qog'oz jami buxgalterda | `akt-rekvizit-pto-pglite.mjs` |
| F-2 reestri yozuvi | ishlaydi | F-2 tasdiqlansa qator o'zi yoziladi, PTO kiritmaydi | `pto-oylik-yoli-pglite.mjs` |
| Forma 3 yaratish | ishlaydi | faqat qoralama (`20270220200000`, egasi tasdiqladi); ESF, qayta hisob, holat buxgalter yoki direktorda | `forma3-pto-qoralama-pglite.mjs` |
| Tasdiqlanmagan F-2 dan Forma 3 | ishlaydi | faqat «Qoralama» belgisi bilan; topshirish va ESF hamma F-2 tasdiqlanmaguncha bazada yopiq (`20270220220000`) | `forma3-tasdiqlanmagan-f2-pglite.mjs` |
| Forma 3 ni topshirish | ishlaydi | mavjud topshiriq; buxgalter «Ishni ochish» bilan o'sha shartnoma va oyga tushadi | `Forma3Topshirish.test.tsx` |
| AOSR va ijro hujjatlari | ishlaydi | xato javobida kod yo'q (Q-A1) | 11-qadam |
| Buyurtmachi sahifasi | tuzatildi | 403 beradigan so'rov PTO dan ketmaydi; texnik nazoratni kim olib borayotgani ko'rinadi, tayinlash direktorda | `pto-yoli.test.tsx` |
| Storno, pereraschet | chala | pereraschet qoidasi egasi qarorini kutyapti | quyida |

## Buxgalter

| Qadam | Holat | Qayerda qoqiladi | Dalil |
|---|---|---|---|
| Kirganda o'z ishi | tuzatildi | «Obyektlar» ochilardi, endi «Moliya» (egasi tasdiqladi) | `boshSahifa.test.ts` |
| Birinchi ekranda nima kutayotgani | tuzatildi | to'lash kerak, xarid, bank navbati, imzo sanasi yo'q F-2, F-3 siz F-2, 60 kunlik qarz; o'qilmagani nomi bilan aytiladi. Imzosiz akt soni `20270303210500` qo'llangach | `bugalter-bugun.test.ts`, `idora-xulosa-pglite.mjs` |
| To'lov topshiriqnomasi | chala | bank nomi, maqsad kodi, rahbar va bosh hisobchi imzosi, bank belgisi qo'shildi; yo'g'i bo'sh chiziq va ro'yxatda. Narx kaliti yo'q: faqat ko'rish. Rasmiy blank bilan solishtirilmagan | `aniqlik.test.ts` |
| Obyekt va loyiha nomini ko'rish | tuzatildi | 36 sahifaning hammasida 403 edi: pulni qayerga yozishni bilmasdi | `idora-ruxsat.test.ts` |
| Shartnoma kiritish | tuzatildi | darvoza `document.write` so'rardi, baza esa buxgalterga ruxsat bergan | `write-command-policy.ts` |
| To'lov kiritish va qarz | tuzatildi | o'qish xatosi «to'lov kiritilmagan» deb ko'rinardi; baza id si chiqardi; o'lik «Excel» tugmasi; bekor qilish yo'q edi | `TolovFaktura.test.tsx` |
| Yetkazib beruvchi fakturasi | tuzatildi | faqat AI orqali kirardi, AI o'qimasa boshi berk; AI xatosini tuzatib bo'lmasdi | `TolovFaktura.test.tsx` |
| Tovarni omborga qabul | tuzatildi | uzilib qayta bosilsa kirim ikki marta yozilardi; birinchi obyekt o'zi tanlanib qolardi | `TolovFaktura.test.tsx` |
| Faktura aslini saqlash | chala | `document.write` kerak; endi saqlanmagani aytiladi | `TestFaktura.tsx` |
| Yangi yetkazib beruvchi kartasi | yo'q | `kontragent_saqla` `document.write` so'raydi | `write-command-policy.ts:281` |
| Forma 3 va ESF | tuzatildi | darvozada to'xtardi, baza ruxsat bergan | `idora-ruxsat.test.ts` |
| Ish haqi | ishlaydi | tabeldan tayyor keladi | `Hr.tsx` |
| Akt sverka, qarzdorlik, To'lovlar | tuzatildi | qaytarilgan pul qo'shilib ketardi: 100 − 30 = 130; endi 70 | `korinish.test.ts`, `supabase/tests/qaytarim-ishora-pglite.mjs` |
| 1C ga eksport | chala | sahifa ochiladi; 1C ga haqiqiy yuklash sinalmadi | `Eksport.test.tsx` |

## Kadrlar xodimi

| Qadam | Holat | Qayerda qoqiladi | Dalil |
|---|---|---|---|
| Kirganda o'z ishi | tuzatildi | texnika sahifasiga tushardi, endi «Kadrlar» ga | `BoshRol.test.tsx` |
| Birinchi ekranda nima kutayotgani | tuzatildi | o'tgan oy tabeli, belgilanmagan kunlar, tibbiy ko'rik va guvohnoma muddati, buyruq kerak odamlar (ismni bosish hujjatni ochadi). Mehnat shartnomasi tugashi va pasport muddati uchun maydon yo'q | `KadrBugun.test.tsx` |
| Ishga olish, xodim kartasi | ishlaydi | | `HrXodimlar` |
| Buyruq, mehnat shartnomasi, karta | chala | to'ldirish va bepul ko'rish ishlaydi; beshala hujjatga narx berilmagan, yuklab olish yopiq va ekran buni ochiq aytadi | `lib/hr/hujjat/kirish.ts:27` |
| Tabel | ishlaydi | endi keyingi qadam ham aytiladi: ish haqini buxgalter hisoblaydi | `Hr.tsx` |
| Ish haqi va KPI tablari | tuzatildi | ko'rinardi, bosilsa rad javobi chiqardi | `BoshRol.test.tsx` |
| Jarima, bonus | tuzatildi | tasdiq tugmasi unga ishlamasdi; endi «Rahbar yoki buxgalter tasdiqlaydi» | `HrPul.tsx` |
| Mehnat muhofazasi yozuvi, fayl yuklash | yo'q | `document.write` kerak | sahifalar aylanmasi |
| Xodimning o'z oyligi | ishlaydi | | `HrMen` |

## Direktor va rahbar

| Qadam | Holat | Qayerda qoqiladi | Dalil |
|---|---|---|---|
| Bitta ekran: pul qayerda, kim kechikyapti, qaysi obyekt zararda | tuzatildi | yangi Bosh sahifada pul haqida hech narsa yo'q edi | `BoshRol.test.tsx` |
| Telefonda shu ekran | tuzatildi | o'ng oyna telefonda ko'rinmaydi; endi asosiy ikki ish ro'yxat tepasida | `BoshTelefon.test.tsx` |
| Suhbat xizmati ishlamaganda | tuzatildi | butun Bosh sahifa yo'qolib qolardi | `BoshTelefon.test.tsx` |
| Kompaniya bugun qanday: bitta xulosa | tuzatildi | pult tepasida besh gap: qaror, pul, shu oy ishi, orqadagi obyekt, kechikkan. Grafikdan orqada qolish bu yerda hisoblanmaydi (ochiq aytiladi) | `direktor-xulosa.test.ts` |
| Obyektga tushish | ishlaydi | karta to'liq ko'rinishni ochadi | `RahbarKartalari.tsx` |
| Telefondan tasdiqlash | boss: ishlaydi, rahbar: yo'q | rahbarda birorta yozish ruxsati yo'q | `effective-authorization.ts:116` |
| Hamkorlar katalogi | tuzatildi | ro'yxatsiz javobda sahifa yiqilardi | `BoshRol.test.tsx` |

## Ombor sanog'i

| Qadam | Holat | Qayerda qoqiladi | Dalil |
|---|---|---|---|
| Sanash | tuzatildi | 200 dan ortiq material ko'rinmasdi; nol va minus qoldiq endi belgi bilan chiqadi | `OmborSanoq.saqlash.test.tsx` |
| Eski sanoq | tuzatildi | oldingi kunning sonlari bugungi qoldiqni o'zgartirib yuborishi mumkin edi; endi qayta sanalmaguncha moslash yopiq | shu test |
| Опись va сличительная | chala | komissiya va moddiy javobgar qatorlari bor, ismlar bo'sh; faqat ekranda ko'riladi, yuklab olish yo'q (narx kaliti yo'q) | `model.test.ts` |
| Kim tasdiqlaydi | qaror kerak | sanagan odamning o'zi qoldiqni ham moslaydi, ikkinchi odam tasdig'i yo'q | `SanoqFarq.tsx` |

## Eng og'ir 10 to'siq

Tartib: odam ishini umuman tugata olmaydigani birinchi.

1. Buxgalter obyekt va loyihani ko'rmasdi. **Tuzatildi.**
2. Buxgalter Forma 3, ESF va shartnomani yoza olmasdi. **Tuzatildi.**
3. Faktura faqat AI orqali kirardi, xatosi tuzatilmasdi. **Tuzatildi.**
4. Omborga qabul uzilsa, qayta bosish kirimni ikkilantirardi. **Tuzatildi.**
5. Suhbat ishlamasa Bosh sahifa butunlay yo'qolardi. **Tuzatildi.**
6. To'lovlarda xato «kiritilmagan» bo'lib ko'rinardi, xato to'lovni bekor qilib bo'lmasdi. **Tuzatildi.**
7. Qaytarilgan pul to'langan summaga qo'shilib ketardi. **Tuzatildi** (saytda darhol, bazada `20270220160000` qo'llangach).
8. Kadrlar xodimi birorta buyruq yoki shartnomani yuklab ololmaydi. Qaror kerak.
9. Rahbar roli hech narsani tasdiqlay olmaydi. Qaror kerak.
10. PTO Forma 3 ni yarata olmasdi, topshirish yo'li ham yo'q edi, buyurtmachi sahifasi 403 berardi. **Tuzatildi.**

Keyingi navbat: buxgalterga Bosh sahifadagi «Yangi obyekt» tugmasini yashirish (unda obyekt ochish huquqi yo'q), buxgalterga yetkazib beruvchi kartasini ochish, fakturani obyektga bog'lash (jadvalda ustun yo'q, shuning uchun loyiha bo'yicha guruhlab bo'lmaydi), `/admin/narxlar` va `/admin/narx-manbalari` ning `control.global.read` rad javobi, direktor panelining qolgan bloklari.

## Egasi tasdiqladi (2026-12-24)

- PTO Forma 3 qoralamasini yaratadi, tasdiqlanmagan F-2 dan ham; imzolangan akt raqami, sanasi va skanini yozadi. Tasdiq va ESF buxgalter yoki direktorda.
- Buxgalter (moliya o'qish huquqi) obyekt va loyihalarni, smetasi bilan, o'qiydi.
- Buxgalterning birinchi sahifasi «Moliya».
- Qaytarilgan pul to'langan summadan bir marta ayiriladi. Yozuvlar o'zgarmaydi: forma manfiy, 1C sverka musbat saqlaydi, o'qish ikkalasida ham modulini ayiradi.
  Saytda yagona joy `src/lib/moliya/tolov-ishora.ts`; bazadagi 12 o'qish funksiyasi va `t2_bux_dashboard` da xuddi shu qoida (`20270220160000`).

- Buxgalteriya provodkasida ham shu qoida (`20270220190000`, qo'llangach): qaytarim o'sha hisoblarda minus summa bilan (qizil storno) o'tadi, shuning uchun
  oborot-saldo, bosh daftar va bank taklifi To'lovlar bilan teng. Sinov: `supabase/tests/bux-qaytarim-ishora-pglite.mjs`. Uy sotuvi to'lovlari boshqa jadvalda, doim musbat: xato yo'q.

## Egasi qarori kerak

| # | Savol | Tavsiya |
|---|---|---|
| 2 | Beshta kadr hujjatiga narx kaliti | Tabel bilan bir xil kalit (`ISH_HAQI_VEDOMOST`) |
| 3 | Rahbar F-2 ni tasdiqlasinmi? | Ha, faqat `f2.approve` |
| 5 | Buxgalter yetkazib beruvchi kartasini va faktura aslini saqlasinmi? | Ha, shu ikki amalga alohida ruxsat |
| 6 | Kadrlar xodimi mehnat muhofazasi yozuvini kiritsinmi? | Ha |
| 8 | Buxgalteriya dizayni (`BUX_1C_DAN_KUCHLI*`), pereraschet va «obyektga oyiga bitta F-2», narx kuzatuvidagi QQS belgisi | Bu yerda hal qilinmadi |
