# HAR TOMONNING O'RNI: qurilishdagi har bir odam QURAI da qayerda turibdi

Sana: 23.12.2026. Asos: `origin/main` @ be0e3ce29 kodi va shu PR. **Prod o'qilmadi**: kim haqiqatda foydalanayotgani bu yerda da'vo qilinmaydi.

Baho mezoni (uchtasi ham bo'lsa «bor»):

1. tizimda o'z roli bor (kompaniyaga shu rol bilan taklif qilish mumkin);
2. ochilgan birinchi ekran **undan nima kutilayotganini** aytadi (yangi qobiqning «Bosh» sahifasida «Sizdan kutilmoqda» hamma rolda bor; pastdagi «birinchi ekran» — rolning o'z ish sahifasi);
3. kundalik asosiy ishini 3 bosishgacha qiladi.

Belgilar: **BOR** ishlaydi · **CHALA** kirsa bo'ladi, lekin yuqoridagilardan biri yetishmaydi · **YO'Q** o'z roli yoki joyi yo'q · **YANGI** shu PR da qurildi (migratsiya qo'llangach ishlaydi).

## 1. Xulosa

| | Avval | Shu PR dan keyin |
|---|---|---|
| BOR | 9 | 13 |
| CHALA | 14 | 12 |
| YO'Q | 6 | 4 |

Jami 29 o'rin (quyidagi ikki jadval qatorlari). Eng katta bo'shliq obyektning o'zida edi: qorovul va oddiy ishchi tizimga umuman kira olmasdi. Haydovchi ustaning ekraniga tushardi. Mehnat muhofazasi muhandisi, laborant va dispetcher birinchi ekranda «taklif kodini kiriting» degan yozuvni ko'rardi, chunki ularning ish joyi belgilanmagan edi.

## 2. Quruvchi ichida

| Kim | Rol | Birinchi ekran | 3 bosishda qiladi | Ko'radi, nazorat qiladi | Hujjati | Nima yetishmaydi | Holat |
|---|---|---|---|---|---|---|---|
| Direktor | `boss`, `rahbar` | Rahbar paneli; qobiqda «Sizdan kutilmoqda» | Tasdiqlash, obyektga kirish | Obyektlar, pul, qarz, endi darvoza ham | Imzo | Panel raqamga boy, bitta rasmli xulosa kam | BOR |
| Bosh muhandis | yo'q (lavozim ro'yxatida bor) | `rahbar` yoki `pto` ekrani | Shu rolnikini | Shu rolnikini | Texnik tasdiq | O'z roli va «texnik qarorlar navbati» yo'q | YO'Q |
| PTO | `pto` | Obyektlar | F-2, АОСР, nakopitelniy | Hajm, hujjat holati | F-2, АОСР, М-29 | Birinchi ekran ro'yxat, vazifa emas | BOR |
| Smetachi | yo'q; `pto` yoki `ekspert` bilan ishlaydi | Obyektlar | Narxlash, zamena | Smeta, narx | Smeta, asos | O'z roli yo'q; `ekspert` ning tugmalari umumiy | CHALA |
| Prorab | `prorab` | Obyektlar; `/admin/maydon` «Bugun» | «Sizni kutmoqda»: usta hajmi, mashina, remark, ishchi xabari; fakt, tabel | Brigada, texnika, darvoza | Ish jurnali, fakt | Birinchi ekran `maydon` emas, obyektlar ro'yxati; kunlik hisobot aloqasiz saqlanmaydi | BOR |
| Usta, brigadir | `usta`, `brigadir` | «Bugun» telefon ekrani, oflayn navbat | Hajm yozish, tabel (brigadir) | O'z naryadi | Fakt qoralamasi | Rasm `hujjat-yukla` orqali ketadi, u `document.write` so'raydi, rolda esa yo'q: **rasm rad etiladi** [kod; jonli sinalmadi]. Obyektga biriktirish faqat xarita (mindmap) ichida | CHALA |
| Oddiy ishchi | `ishchi` | Eslatmalar va oy kalendari | «Xavf ko'rdim» + rasm (javobi ko'rinadi), «bu kun noto'g'ri», oyligi | O'z kunlari, instruktaj, himoya vositasi | Xavf xabari | Android ilovasi hali eski ekranni ochadi | YO'Q → **YANGI** |
| Omborchi | `omborchi` | Logistika | Kirim, chiqim, propusk | Qoldiq, kelayotgan yuk | Kirim, М-29 | Darvozadan kirgan mashina qabul ekranining tepasida to'ldirilgan holda turadi (20270303201000, qo'llanmagan) | BOR |
| Ta'minotchi | `taminotchi` | Logistika | Zayavka, tender | Narx, yetkazish | Zayavka, buyurtma | Tender g'olibi shartnoma ochmaydi [hujjat: EKOTIZIM] | BOR |
| Logist | `dispetcher` | Logistika | Reys ochish | Reyslar, darvoza | Yo'l varaqasi | Kabinetda «taklif kodi» ekrani chiqardi, tuzatildi. Bitta xaritali markaz alohida PR da (#1220) | CHALA |
| Haydovchi | `haydovchi` | Haydovchi rejimi: yaqin yuk, qadamlar | Keldi, yuklandi, yetkazdi | O'z reysi, daromadi | TTN, foto isbot, imzo | Usta ekraniga tushardi va o'z sahifasiga ruxsati yo'q edi, **tuzatildi** | CHALA → **BOR** |
| Mexanik | `mexanik` | ERP | Texnika yozuvi | Moto-soat, holat | Texnika jurnali | Birinchi ekran umumiy, «qaysi mashina to'xtab turibdi» demaydi | CHALA |
| Buxgalter | `bugalter` | Obyektlar | Bank, to'lov, eksport | Qarz, QQS, kassa | To'lov, ЭСФ, sverka | Birinchi ekran obyektlar ro'yxati, buxgalteriya emas | BOR |
| Kassir | yo'q (lavozim bor) | Buxgalter ekrani | Kassa tabida yozish | Butun buxgalteriya: **keragidan ko'p** | Kassa orderi | Faqat kassani ko'radigan rol yo'q | YO'Q |
| HR | `kadr` | ERP | Xodim, tabel | Tabel, hujjat muddati | Buyruq, tabel | Birinchi ekran HR emas, ERP | CHALA |
| Mehnat muhofazasi | `mehnat_muhofaza` | «Bugun N kishini ishga qo'ymang» | Instruktaj, naryad, hodisa | Kimga nima yetishmaydi, darvoza xabarlari | Instruktaj jurnali, naryad-ruxsat | Darvoza xabari ekran tepasida, hodisa shaklini muhandis bir bosishda ochadi; jurnalga o'zi o'tmaydi (egasi qarori) | CHALA → **YANGI** |
| Laborant | `laborant` | Laboratoriya: «Bugun» (sinov kuni kelganlar, javobsiz so'rovlar) | Namuna olish, protokol (o'z obyekti yoki so'rov bo'yicha), fayl | Kelgan so'rovlar, namunalar; summasiz | Sinov protokoli | «Mos» protokol ish qatori bo'yicha АОСР ga o'zi ilova bo'ladi, akt egasi uzadi. Roldagi `document.write` aktni «qog'ozda imzolangan» qilishga ham yetadi (egasi qarori kerak) | BOR (migratsiya 20270303203000 dan keyin) |
| Geodezist | yo'q (lavozim bor) | Yo'q; `/admin/maydon` ichida bitta tab | Ijro sxemasi | Sxema navbati | Ijro sxemasi, geodezik akt | Rol yo'q, ishini prorab yoki PTO kiritadi | YO'Q |
| **Qorovul** | `qorovul` | «Sizdan kutilmoqda»: yuk, propusk, aylanish | Kirdi, chiqdi, to'xtatdim, xavf | Kim ichkarida, kunning yozuvlari | Darvoza jurnali | Aylanish vaqti obyekt bo'yicha sozlanadi (20270303201000, qo'llanmagan); ilovada eslatma (push) yo'q | YO'Q → **YANGI** |

## 3. Tashqi tomonlar

Tashqi tomon faqat o'ziga ochilgan narsani ko'radi: server aloqa (`t2_tomon_aloqa`) va grant bo'yicha qirqadi, ochilmagan ustun chizilmaydi.

| Kim | Kirish yo'li | Birinchi ekran | 3 bosishda qiladi | Ko'radi | Nima yetishmaydi | Holat |
|---|---|---|---|---|---|---|
| Buyurtmachi rahbari | `buyurtmachi`, kompaniya taklifi | Kabinet: kutayotgan hujjatlar | F-2, АОСР qabul yoki rad; texnadzor tayinlash | Ochilgan obyektlar, bajarilish, F-3 | Obyekt rasmi va muddat bitta rasmda emas | BOR |
| Buyurtmachi buxgalteri | `bugalter` (o'z kompaniyasida) | Buxgalteriya | To'lov xabari yoza olmaydi [hujjat: EKOTIZIM] | O'z hisobi | To'lov xabari huquqi | CHALA |
| Texnadzor | `inspektor` + buyurtmachi vakolati | Nazorat uyi, 5 katta tugma | Tekshiruv, АОСР va F-2 qarori, predpisaniye | O'z obyektlari, muddatlar; summasiz | Kompaniyasiz yakka texnadzor yo'li tekshirilmadi | BOR |
| Loyihachi, mualliflik nazorati | `loyihachi` | Loyihachi: bugun, 4–6 tugma | Chizma, savolga javob | Chizma, murojaat, АОСР | O'zgarish smetaga o'zi o'tmaydi | CHALA |
| Subpudratchi rahbari | Aloqa + grant | Subpudratchi: bugun, 5 tugma | Akt yuborish, fakt, to'lov holati | O'z hajmi va kelishilgan narx; bosh pudratchi ustamasi kelmaydi | To'lov tomoni qisman | BOR |
| Subpudratchi prorabi | O'z kompaniyasida `prorab` | Obyektlar | Kunlik kiritish subpudratchi sahifasida | O'z ishi | Birinchi ekrani «bugun» emas | CHALA |
| Yetkazib beruvchi | Taklif yoki ochiq tender | Yetkazuvchi: bugun, 4 tugma | Narx berish, tayyor, topshirdim | So'rov, buyurtma. **Yangi:** yuki qorovul ro'yxatida chiqadi | O'z qarzini ko'rmaydi; tender g'olibi shartnoma ochmaydi | CHALA |
| Tashuvchi | Yuk birjasi | Yuk birjasi, haydovchi rejimi | Yuk olish, qadamlar, imzo | O'z reyslari | To'lov tomoni yo'q | CHALA |
| Laboratoriya | Kompaniya taklifi | Laboratoriya: «Bugun» | Namuna, protokol | Faqat o'ziga yuborilgan so'rov (obyekt va ish nomi, sinov, namuna) | Yangi taklif shabloni `lab_sorov`. Avval ulanganlarda «obyekt holati» ruxsati turibdi (egasi qarori kerak) | BOR (migratsiyadan keyin) |
| Bank, investor | Aloqa turi bor (`bank`, `investor`) | O'z ekrani yo'q | Hech narsa | Hech narsa | Rahbar ochgan ko'rsatkichni ko'radigan bitta sahifa | YO'Q: faqat nomi bor |

Davlat nazorati uchun `inspeksiya` aloqasi, muddatli va fotoli predpisaniye hamda quruvchi tomonida «Davlat nazorati» kartasi bor. Inspektorning o'zi texnadzor ekranidan foydalanadi. Shu sabab u texnadzor qatorida sanaldi.

## 4. Nega aynan shu uchtasi qurildi

1. **Qorovul.** Umuman o'rni yo'q edi, uning yozuvi esa boshqalarga kerak: omborchi yuk kelganini, direktor nima chiqqanini, logist mashina yetganini shundan biladi.
2. **Oddiy ishchi.** Eng ko'p sonli odam, tizimda esa faqat boshqalar yozadigan satr edi. Endi o'z kunlarini ko'radi va xato bo'lsa shu kuni aytadi.
3. **Mehnat muhofazasi.** Ma'lumoti tayyor turgan edi, lekin kirgan odam «taklif kodi» ekranini ko'rardi. Yangi jadval kerak bo'lmadi: mavjud hisob bitta xulosa va bitta rasmga aylandi.

## 5. Qorovul yozuvi qanday yuradi

```
Reys / buyurtma / propusk  ->  qorovul ekranida tayyor turadi  ->  «Kirdi»
                                                                    |
           prorab, omborchi, logist, rahbar: Darvoza lentasi  <-----+
           bildirishnoma: yuk keldi · material to'xtatildi · xavf
```

- Yozuv o'zgarmaydi: xato bo'lsa ustidan «tuzatildi» yozuvi tushadi, eskisi chizilgan holda qoladi. Kim va qachon yozgani serverda qo'yiladi.
- Material faqat amaldagi propusk bilan chiqadi. Propusk bir marta ishlaydi va shu kuni tugaydi. Propusksiz material uchun yagona tugma: «To'xtatdim, rahbarga xabar».
- Internet yo'q bo'lsa yozuv telefonda turadi va navbat soni ekranda ko'rinadi. Aloqa kelgach o'zi ketadi, ikki marta yozilmaydi.
- Qorovul pul, narx va smetani ko'rmaydi. Reys holati va ombor kirimi bu yozuvdan **o'zgarmaydi**: faqat dalil.

## 6. Keyingi navbat (muhimligi bo'yicha)

1. Usta va brigadir rasmi: `hujjat-yukla` ruxsati yoki darvozadagidek alohida rasm yo'li.
2. Usta, brigadir, haydovchini obyektga biriktirish oynasi (hozir faqat qorovulniki bor).
3. Birinchi ekranlar: prorab `maydon` ga, buxgalter `buxgalteriya` ga, HR `hr` ga, mexanik «to'xtab turgan texnika» ga tushsin.
4. Kassir va geodezist uchun tor rollar.
5. Bank va investor uchun bitta o'qish sahifasi.
6. ~~Darvozadan kirgan yukdan ombor kirimi qoralamasi~~ — tayyor (20270303201000, qo'llanmagan). Qoldi: «Sotib oldim» xaridi qorovul ro'yxatida kutilgan yuk bo'lib chiqmaydi.

## 7. Tekshirilmagan

- Prod ma'lumoti va haqiqiy foydalanish. Android ilovasida yangi rollar ekrani. Haqiqiy telefon kamerasi va yomon aloqa (brauzerda oflayn rejim bilan sinaldi).
- «Buyurtmachi buxgalteri» va «tender g'olibi» satrlari `EKOTIZIM.md` dan olindi, qayta tekshirilmadi.
