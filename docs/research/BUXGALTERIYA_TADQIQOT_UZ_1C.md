# Tadqiqot yozuvlari: O'zbekiston buxgalteriyasi va 1C (2026-12-04)

Maqsad: `ADR_BUXGALTERIYA_DAFTAR.md` uchun tashqi dalillar. Hamma narsa ochiq veb-manbadan; to'liq matn o'qilmagan joy **«tasdiqlanmadi»** deb belgilangan.
Bu yuridik yoki soliq maslahati emas: sozlanadigan qiymatlar buxgalter/yurist tomonidan tasdiqlanishi shart («T»).

## 1. Hisoblar rejasi (NSBU № 21)
- NSBU № 21 «Хўжалик юритувчи субъектлар бухгалтерия ҳисобининг ҳисобвараклар режаси ва уни қўллаш бўйича йўриқнома». 2002 tahriri (Moliya vaziri buyrug'i 09.09.2002 № 103, Adliya 23.10.2002 № 1181; 2017 buyrug'i № 47 bilan o'zgartirilgan) 2025-01-01 dan kuchini yo'qotgan; yangi tahrir — Iqtisodiyot va moliya vaziri buyrug'i 14.11.2024 № 191, Adliya 27.12.2024 № 3593, 2025-01-01 dan. Yangi tahrir matni o'qilmadi; hisob kodlari farqi **tasdiqlanmadi**.
  Manbalar: https://lex.uz/ru/acts/417624 ; https://www.lex.uz/docs/7282759 ; https://buxgalter.uz/publish/doc/text206415_kak_rabotat_s_planom_schetov1
- 2002/2017 tahrir ilovasidan (o'qilgan qism) tasdiqlangan hisoblar: 0100 asosiy vositalar (0120 bino, 0130 mashina, 0160 transport…), 0200 eskirish (0220…0260), 1000 materiallar (**1010** xomashyo va materiallar, **1050** qurilish materiallari, 1030 yoqilg'i), **2010** asosiy ishlab chiqarish, 2310 yordamchi ishlab chiqarish, **2510** umumishlab chiqarish xarajatlari, **4010** xaridor/buyurtmachidan olinadigan hisoblar, 4310 yetkazuvchilarga berilgan avanslar, 4410 byudjetga avans to'lovlari (turlar bo'yicha), **5010** milliy valyutadagi pul, **5110** hisob-kitob schyoti, **6010** yetkazuvchi/pudratchiga to'lanadigan hisoblar, 6310 xaridorlardan olingan avanslar, **6410** byudjetga qarz (turlar bo'yicha), **6710** mehnat haqi bo'yicha hisob-kitob, **9010** tayyor mahsulot realizatsiyasidan daromad, 9110 sotilgan mahsulot tannarxi, 9410 sotish xarajatlari, 9420 ma'muriy xarajatlar, **9910** yakuniy moliyaviy natija.
  Manba: https://lex.uz/ru/acts/417624 (Приложение № 1; sahifa 2025 dan oldingi tahrirni ko'rsatadi).
- Yakuniy xulosa QURAI uchun: repodagi seed (`_t2_bux_hisob_seed`) bilan mos; ikki farq tavsiya (T): ombor kirimi qurilish materiali uchun **1050**; kiruvchi QQS uchun **4410** subhisob (rasmiy nomi «avans to'lovlari», QQS nomi sahifada yo'q).

## 2. Hisobot va standartlar o'zgarishi
- Yillik moliyaviy hisobot (balans, moliyaviy natijalar) NSBU bo'yicha yuritadiganlar uchun hisobot yilidan keyingi yil 1 martgacha (2025 yil hisoboti — 2026-03-01). Manba: https://buxgalter.uz/ru/publish/doc/text213301_kak_sdaem_finansovuyu_otchetnost_po_itogam_2025_goda  (to'liq tarkib/muddatlar — kvartal bo'yicha **tasdiqlanmadi**).
- NSFO (MHXS asosidagi milliy standartlar): 2027-01-01 dan NSFO № 1 va № 2 kuchga kiradi, NSBU № 1 kuchini yo'qotadi; NSBU № 21 o'rniga NSFO «Hisoblar rejasi» rejalashtirilgan (sanasi ko'rsatilmagan). Jamoat manfaati subyektlari uchun MHXS 2026-01-01 dan majburiy. Manba: https://buxgalter.uz/publish/doc/text217811_nsbu_i_nsfo_kakie_standarty_budut_deystvovat_ichtoizmenitsya
- Nomlash qoidasi (QURAI): moliyaviy hisobot «Forma № 1 (balans)», «Forma № 2 (moliyaviy natijalar)»; qurilish F-2 (bajarilgan ishlar akti) va F-3 (spravka) bilan aralashtirilmaydi.

## 3. QQS va e-faktura
- QQS umumiy stavkasi 12% (2023-01-01 dan). Manba: https://taxsummaries.pwc.com/republic-of-uzbekistan/corporate/other-taxes
- Elektron schyot-faktura (ESF) 2020-01-01 dan majburiy; Soliq tizimi (SoliqOnline) yoki ~15 vakolatli operator (Didox, Faktura.uz) orqali. Manba: https://www.vatupdate.com/?p=355197 (qisman), PwC (yuqorida).
- 2026-01-01 dan har ESF avtomatik AI xavf darajasi (past/o'rta/yuqori) oladi; yuqori xavfli ESF dagi QQS xaridor tomonidan faqat to'langandan keyin hisobga olinadi (yoki soliq agenti sifatida to'lab). O'z-o'zini band qilganlar ham ESF beradi. Manba: https://www.ey.com/en_uz/technical/tax-alerts/2026/01/uzbekistan-tax-updates-2026
- QQS ro'yxatga olish chegarasi: Soliq kodeksida 1 mlrd so'm (m. 237, 461, 462), 2026-06-01 dan Farmon (UP-100) bilan o'zgargan — yangi miqdor **tasdiqlanmadi**. Manba: https://taxsummaries.pwc.com/republic-of-uzbekistan/corporate/other-taxes (qidiruv xulosasi).
- QURAI da: `didox-webhook.ts` hozir halol 501 (ulanmagan); `t2_esf_tayyorlash_v1` ESF paketini tayyorlaydi, mazmunni saqlamaydi.

## 4. Ish haqi solig'i (faqat sarlavha; stavkalar sozlamada, T)
Foyda solig'i bazaviy 15%; NDFL 12%; ijtimoiy soliq 12% (byudjet tashkilotlari 25%). INPS stavkasi manbalarda **tasdiqlanmadi** → `t2_hr_sozlama` da buxgalter kiritadi. Manbalar: https://buxgalter.uz/ru/publish/doc/text212084_chto_izmenitsya_v_nalogovo-tamojennoy_politike_uzbekistana_v_2026_godu ; https://www.spot.uz/ru/2025/11/26/taxes-for-2026/ (loyiha/umumiy ma'lumot — yakuniy qonun bilan solishtirilsin).

## 5. 1C:Buxgalteriya (O'zbekiston) — foydalanuvchilar nimaga tayanadi
Ommaviy manbalar 1C ning o'zbek konfiguratsiyasi funksiyalarini batafsil bermadi (Venkon «1С:Бухгалтерия для Узбекистана» e'lonlari: https://www.spot.uz/ru/2021/04/12/venkon/ ; umumiy 8.3 tavsifi: https://buxgalter.uz/ru/publish/doc/text168774_1s_buhgalteriya_8_3_-_deystvitelno_nadejnyy_pomoshchnik_buhgaltera1). Quyidagi ro'yxat umumiy 1C:Buxgalteriya 8 tajribasi (bank «Клиент-Банк» ko'chirmasi, yopish ro'yxati — https://its.1c.ru/db/bp8doc/content/205/hdoc, https://www.1cbit.kz/blog/zakrytie-goda-v-1s-chek-list-bukhgaltera/ ) va QURAI repo hujjatlari (`BUXGALTERIYA_1C_ORNIGA.md` §2) asosida; o'zbek konfiguratsiyaga to'liq moslik **tasdiqlanmadi**:
provodka jurnali va hujjatdan avto-provodka · ОСВ va hisob kartochkasi · kontragent akt-sverka · kassa kirim/chiqim orderlari · bank ko'chirmasi importi va to'lov moslash · avans hisoboti · ombor (kirim/chiqim, inventarizatsiya) · OS va amortizatsiya · davr yopish (tannarx, kurs farqi) · QQS kitobi/deklaratsiya · ESF integratsiyasi · ish haqi.
QURAI hozirgi qoplanishi: `BUXGALTERIYA_YOL_XARITASI.md` §1.

## 6. Cheklovlar
Veb-qidiruv natijalari qisman; qonun matnlari (lex.uz) ning faqat 2002/2017 tahriri o'qildi. Buxgalter tasdig'isiz hisob kodlari, QQS chegarasi, INPS stavkasi va hisobot muddatlariga tayanmang.
