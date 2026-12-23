# AI ish ichida: hozirgi holat va reja

Sana: 2026-12-23. Manba: shu repodagi kod. Prodda o‘lchov qilinmagan, model chaqirilmagan.

Egasi: «AI integratsiya tizimning eng kuchli tomoni bo‘lishi kerak», «raqam charchatadi, vizual tushuntirish kerak», «Telegramday sodda».

## 1. Hozir yordamchiga qayerdan kiriladi

| Joy | Qanday | Kamchiligi (shu ishdan oldin) |
|---|---|---|
| Umumiy panel (`AiHelper`, `AiChat`) | Yuqoridagi tugma, `Ctrl+K`, mobil pastki tab, `ai:ochish` hodisasi | Alohida oyna: savolni odam o‘zi yozadi |
| Ko‘rsatkich yonidagi «qayerdan?» (`AiKorsatkich`) | Bosilsa panel tayyor savol bilan ochiladi | Faqat e’lon qilingan ko‘rsatkichlarda |
| Belgilangan matn (`AiSelektsiya`) | Matn belgilansa tugma chiqadi | Telefonda noqulay |
| Mobil ilova, Telegram | `/api/ai-savol` | Rasm va hujjat kartasi yo‘q |
| Suhbatlar (chat) | Yo‘q edi | Odamlar gaplashadigan joyda AI yo‘q |
| Xulosa kartalari (Moliya, Rahbar paneli) | Yo‘q edi | Xulosa bor, «nega» uchun boshqa sahifaga o‘tish kerak |

## 2. Vositalari

- O‘qish: `lib/jarvis/tool-registry.ts` dagi ro‘yxat. F-2 reestri, F-3, M-29, AOSR, nakopitelniy, smeta qiymati, smeta va fakt farqi, ombor qoldig‘i, tasdiq navbati, topshiriqlar, shartnoma svodi, to‘lov zanjiri, kadr holati, yuklar, narx o‘sishi, hujjat qidirish va to‘qqizta rahbar savoli (pul qayerda qotgan, qaysi obyekt zararda, kim kechiktiryapti va h.k.).
- Yozish: faqat ko‘rib chiqish kartasi orqali (F-2 tayyorlash, ombor buyrug‘i, harakat takliflari). Odam tasdiqlamaguncha hech narsa yozilmaydi.
- Har vosita so‘ragan odamning huquqi bilan ishlaydi. Huquqi yo‘q vosita modelga ko‘rsatilmaydi ham.
- Ko‘p savollarga model umuman chaqirilmaydi: javob tizim hisobidan keladi (`model: 'local'`).

## 3. Kontekst qanday uzatiladi

- Kompaniya: joriy ish joyi. Server a’zolikni tekshiradi.
- Sahifa, obyekt, hujjat, davr: `lib/jarvis/sahifa-kontekst.ts`. Faqat havola (id) ketadi, qiymat ketmaydi. Server begona kompaniya, ko‘rinmaydigan sahifa va ruxsatsiz vositani tashlab yuboradi.
- **Topilgan bo‘shliq:** yangi qobiqning asosiy obyekt sahifasi (`/q/bosh?o=…&tab=…`), «Suhbatlar» va «Sizdan kutilmoqda» bu ro‘yxatda yo‘q edi. Obyekt ochiq turganda ham yordamchi uni bilmasdi. Shu ishda tuzatildi (`joriySahifa`).
- «Shu akt», «shu obyekt»: oldingi javobdagi id lar (`t2_jarvis_ctx`).

## 4. Xotirasi

- Uzoq muddatli: tizim, kompaniya va foydalanuvchi afzalliklari (`t2_ai_xotira`). Ko‘rish va o‘chirish mumkin.
- Suhbat tarixi: serverda va qurilmada shifrlangan, 30 kun.
- Yozish uslubi: qisqa yoki batafsil.
- Xotira ma’lumot sifatida beriladi: huquqni kengaytirmaydi, pul qoidasini o‘zgartirmaydi.

## 5. Token

- Model chaqirilishidan oldin limit tekshiriladi. Limit yo‘q bo‘lsa model chaqirilmaydi va sababi aytiladi.
- Model xato qaytarsa yozuv nol token bilan qilinadi: foydalanuvchidan hech narsa olinmaydi.
- Model javob berib, javobi yaroqsiz chiqsa, sarf yoziladi. Bu mavjud qoida, o‘zgartirilmadi.
- Foydalanuvchi faqat token va sababini ko‘radi. Tannarx va ustama kompaniyaga yuborilmaydi.

## 6. Ishlamay qolsa nima ko‘rinadi

Limit, o‘chirilgan AI, tarmoq va server xatolari o‘z matni bilan chiqadi. **Topilgan bo‘shliq:** server «ok» deb bo‘sh javob qaytarsa, ekranda bo‘sh pufak turardi. Endi xato deb aytiladi.

## 7. AI o‘zi kelishi kerak bo‘lgan 10 ta payt

| № | Payt | Kim | AI nima qiladi | Holat |
|---|---|---|---|---|
| 1 | Obyekt suhbatida «@Jarvis shu oyda nima qoldi?» | Prorab, PTO | Obyektni suhbatdan topadi, rasm yoki bitta gap bilan javob beradi | Shu ishda |
| 2 | Direktor kartasida «Nega?» | Direktor | Sabab va keyingi ish tugmasi, modelsiz | Shu ishda |
| 3 | Istalgan sahifada yordamchi ochilganda | Hamma | Sahifa, obyekt va hujjatni biladi | Shu ishda (qobiq bo‘shlig‘i yopildi) |
| 4 | Suhbatdagi hujjatga javob berib «bu aktda nima yetishmaydi?» | PTO, texnadzor | Aynan shu hujjatni tekshiradi | Shu ishda (F-2, AOSR, zayavka) |
| 5 | Hujjat rad etilganda | Tayyorlagan odam | Rad sababini va tuzatish joyini ko‘rsatadi | Keyingi |
| 6 | Bo‘sh forma ochilganda | Hamma | Tizim bilgan maydonlarni to‘ldirib qo‘yadi, odam tasdiqlaydi | Keyingi |
| 7 | Yangi smeta yuklanganda | Smetachi | Narxsiz va shubhali qatorlarni bitta ro‘yxatda beradi | Keyingi |
| 8 | Yetkazuvchi hisob-fakturasi kelganda | Ta’minot, buxgalter | 12 oylik narx bilan solishtiradi: qimmatlashganmi | Qisman (rahbar savoli bor) |
| 9 | Ertalab, bugungi ishlar | Prorab, direktor | Kecha nima o‘zgardi, bugun nima kutyapti | Qisman («Bugun») |
| 10 | Uzoq suhbatga qaytganda | Hamma | O‘qilmagan xabarlardan qaror va topshiriqni ajratadi | Keyingi |

## 8. Suhbat ichidagi Jarvis: xavfsiz sxema

Guruhda huquqi har xil odamlar bor. Shuning uchun javob guruhga yozilmaydi:

1. «@Jarvis …» oddiy xabar bo‘lib ketadi, savolni hamma ko‘radi.
2. Javob so‘ragan odamning huquqi bilan hisoblanadi va faqat uning ekranida, o‘sha xabar tagida chiqadi («Faqat sizga ko‘rinadi»).
3. Boshqa a’zo xabar tagidagi «Jarvisdan men ham so‘rayman» tugmasini bosadi va javobni o‘z huquqi bilan oladi. Tugma bosilmasa so‘rov ketmaydi, token sarflanmaydi.
4. Javob faqat varaq xotirasida. Qurilmaga ham, suhbat serveriga ham yozilmaydi. Sahifa yangilansa «Jarvis javobini ochish» qayta so‘raydi.

Rad etilgan variantlar: javobni guruhga yozish (summa sizib chiqadi); eng kam huquqli a’zo bo‘yicha javob berish (direktor ham foydali javob olmaydi, a’zo qo‘shilsa eski javob noto‘g‘ri bo‘lib qoladi).

Obyekt so‘ralmaydi. Tartib: javob berilgan hujjatniki, qo‘lda tanlangan, suhbatga bog‘langan obyekt (`/api/suhbat-bog`, server bilmasa o‘tkazib yuboriladi), suhbatdagi oxirgi ochiq hujjatniki, guruh nomi bilan bir xil obyekt. Topilmasa butun kompaniya. Faqat odamning o‘z ro‘yxatidagi obyekt olinadi.

Himoya:

- `faqat_oqish`: server yozuv vositasi va harakat taklifini tuzmaydi. Har amal mavjud ekranni ochadigan tugma.
- Javob berilgan xabar matni alohida «ishonchsiz ma’lumot» blokida ketadi (1500 belgigacha, ismsiz), savolga qo‘shilmaydi. Suhbat tarixi yuborilmaydi.
- Birov yozgan savolni bosgan odam uni o‘z nomidan so‘raydi: vositalar bosgan odamning huquqida, faqat o‘qish.

Cheklovlar:

- `jarvis` nomi foydalanuvchi nomi sifatida band qilinmagan: shunday nomli odam chiqsa, uni eslatish Jarvisni chaqiradi.
- Faqat-o‘qish rejimi AI jurnaliga yozmaydi (token sarfi yoziladi).
- Rahbar savollari butun kompaniya bo‘yicha javob beradi, obyekt tanlangan bo‘lsa ham. Bu javob tagida yozib qo‘yiladi.

## 9. «Nega?»

`lib/vizual/nega.ts` va `components/vizual/Nega.tsx`. Gaplar, sabablar va keyingi ish kartaning o‘z hisobidan olinadi: yangi pul hisobi, model va token yo‘q. Aytadigan sabab bo‘lmasa tugma chiqmaydi. Joylari: Moliya va Rahbar paneli kartalari, obyektning «Smeta va fakt» tabi, ish grafigi.
