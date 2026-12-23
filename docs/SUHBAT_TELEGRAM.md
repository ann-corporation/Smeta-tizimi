# Suhbatlar — Telegram bilan solishtirish (audit va qayta qurish)

Sana: 2026-12-23. Egasining shikoyati: «chat hali professional emas, Telegram darajasida emas».
Usul: haqiqiy `/admin` qobig'i 390 va 1280 px da ochildi, serverda haqiqiy Worker va BFF kodi xotirada ishladi, odamlar va xabarlar o'ylab topilgan. Prod'ga ulanilmagan.

## Eng yomon topilmalar (qayta qurishdan oldin)

1. **`/admin` da 390 px: yozish maydoni pastki menyu ostida qolardi — telefondan umuman yozib bo'lmasdi.**
2. Yorug' mavzuda o'z xabari qora matn, to'q ko'k fonda; avatar harfi qora ustida qora. O'qish qiyin.
3. Aloqa bir lahza uzilsa, butun suhbat o'rniga «Suhbatlarni yuklab bo'lmadi» chiqardi (qayta ulanishda ro'yxat so'rovi yiqilgani uchun).
4. Suhbat ochilishi bilan hamma xabar o'qilgan deb belgilanardi, varaq orqada bo'lsa ham.
5. Javob berish faqat sichqoncha ustiga kelganda chiqardi — telefonda javob berish yo'q edi.
6. Bloklash faqat HTTP yo'lida tekshirilardi: bloklangan odam WebSocket orqali yozishi mumkin edi.
7. Navbatdagi xabar sahifa yangilansa yo'qolardi.

## Jadval

Holat: «bor» — ishlaydi, «buzuq» — bor, lekin ishlamaydi yoki noto'g'ri, «yo'q».

| Imkoniyat | Oldin | Endi |
|---|---|---|
| **Ro'yxat qatori** | | |
| Avatar, nom, oxirgi xabar | buzuq (rang o'qilmaydi, kim yozgani yo'q) | bor: doimiy rang, «Vali: …», rasm/hujjat belgisi |
| Vaqt | buzuq («M12 21») | bor: soat / Kecha / hafta kuni / sana |
| O'qilmagan soni | bor, rangi buzuq | bor |
| Yuborildi / o'qildi belgisi qatorda | yo'q | bor |
| Qadash | faqat «Bosh»da, shu qurilmada | bor, hamma qurilmada bir xil («Bosh»dagi qadash — hali shu qurilmada) |
| Ovozsiz, arxiv | yo'q | bor |
| Suhbat nomi bo'yicha qidirish | bor | bor |
| Hamma suhbatda xabar qidirish | yo'q | bor: oxirgi 30 suhbat; chegara ekranda aytiladi |
| Qoralama belgisi | yo'q | bor |
| **Xabar oynasi** | | |
| Joylashuv telefonda | buzuq (yozib bo'lmasdi) | bor: butun ekran |
| Kun ajratgichi, muallif bo'yicha guruhlash | yo'q | bor, sana tepada yopishib turadi |
| Guruhda ism | buzuq («A'zo») | bor |
| ✓ / ✓✓ | buzuq (doim bitta) | bor |
| Javob, iqtibosdan asl xabarga o'tish | buzuq (telefonda yo'q) | bor, eski xabar o'zi yuklanadi |
| Tahrirlash, hammada o'chirish | yo'q | bor: 48 soat; guruh admini istalganini o'chiradi |
| Uzatish | yo'q | bor |
| Reaksiya | yo'q | bor, 6 ta |
| Havola, @eslatma | yo'q | bor |
| Kontekst menyu | yo'q | bor: o'ng tugma / uzoq bosish / klaviatura |
| «Yangi xabarlar» chizig'i, birinchi o'qilmaganga o'tish | yo'q | bor |
| Oxiriga tugmasi, sanoq bilan | yo'q (doim pastga otardi) | bor |
| Eski xabarlar | tugma bilan | bor: yuqoriga surilganda o'zi, joy sakramaydi |
| Suhbat ichida qidirish | yo'q | bor (lotin va kirill bir-birini topadi) |
| **Yozish maydoni** | | |
| Ko'p qator, Enter / Shift+Enter | bor (o'smasdi) | bor, o'zi o'sadi; telefonda Enter — yangi qator |
| Esc, ↑ oxirgisini tahrirlash, Ctrl+F | yo'q | bor |
| Rasm/fayl: tanlash, tashlash, nusxadan qo'yish | yo'q | bor, yuklanish foizi va qayta yuborish bilan |
| Qoralama har suhbatda | yo'q | bor (shu qurilmada) |
| Ovozli xabar | yo'q | **yo'q** |
| **Fayl va hujjat** | | |
| Rasm eskizi, ochish, yuklab olish | yo'q | bor |
| QURAI hujjati kartasi (F-2, АОСР, zayavka) | yo'q | bor: jonli holat va bitta keyingi amal; huquqi yo'q odamga faqat «sizga ochilmagan» |
| **Tezlik** | | |
| Darhol ko'rinish, navbat, qayta yuborish | qisman (yangilansa yo'qolardi) | bor: matn va karta saqlanadi, ikki marta tushmaydi |
| **Bildirishnoma** | | |
| Ilova ichida nishon | bor | bor, ovozsiz suhbat sanalmaydi |
| Ilova yopiq paytda push | yo'q | **yo'q** |

## Telegramdan hali past joylar va sababi

- **Ilova yopiq paytdagi push** — FCM/Web Push kaliti va egasining qarori kerak.
- **Ovozli xabar, «yozmoqda…», onlayn o'zgarishi jonli** — keyingi bosqich; «yozmoqda…» har harfda Worker so'rovi, Free tarif byudjetini yeydi.
- **Qoralama boshqa qurilmaga o'tmaydi** — har harfda yozuv qilmaslik uchun qurilmada turadi.
- **Hamma suhbatda qidirish 30 ta oxirgi suhbat bilan cheklangan** — xabar matni Postgres'ga yozilmaydi (ADR), har suhbat alohida so'raladi.
- **Fayl 25 MB gacha**; yuborilmagan fayl sahifa yangilansa qayta tanlanadi (brauzer faylni qayta o'qiy olmaydi).
- **Surib javob berish** yo'q; juda uzun tarixda ro'yxat virtuallashtirilmagan.
- **Eski bloklar**: ilgari qo'yilgan blok WebSocket yo'liga faqat qayta bosilganda o'tadi. HTTP yo'li oldingidek hammasini tekshiradi.

## Ishga tushirish tartibi (egasi)

1. `workers/suhbat` deploy. Eski Worker bilan ham sahifa ishlaydi: tahrir, reaksiya, qidiruv, qadash, fayl tugmalari chiqmaydi, xolos.
2. Migratsiya `20270219110000_t2_suhbat_hujjat_karta_v1.sql` (faqat o'qiydigan funksiyalar; jadval va ma'lumot o'zgarmaydi). Qo'llanmaguncha hujjat kartasi holati ko'rinmaydi, sababi yoziladi.
3. Frontend.

## Bitta kod yo'li (sayt va telefon ilovalari)

Hamma amal `/api/suhbat` (`amal` maydoni) va `/api/suhbat-media` da. Mahalliy ilovalar shu ikki manzilga sessiya tokeni bilan to'g'ridan-to'g'ri murojaat qiladi, shuning uchun `mobil/bff.ts` ro'yxatiga ikkinchi yo'l qo'shilmadi. Android kontraktiga (`SuhbatKontrakt.kt`) yangi maydonlar ixtiyoriy qilib qo'shilgan; ekranlari hali yo'q.

## Tekshiruv

- Worker: `workers/suhbat/test/kengaytma.test.ts`; BFF: `frontend/functions/api/suhbat-kengaytma.test.ts` (begona kompaniya va begona tomon sizib chiqmasligi).
- SQL: `supabase/tests/suhbat-hujjat-karta-pglite.mjs`.
- UI: `frontend/src/suhbat/yordamchi.test.ts`, `oyna.test.tsx`.
