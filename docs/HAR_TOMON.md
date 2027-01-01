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
| Prorab | `prorab` | Obyektlar; `/admin/maydon` «Bugun» | Fakt, kunlik hisobot, propusk | Brigada, texnika, darvoza | Ish jurnali, fakt | Birinchi ekran `maydon` emas, obyektlar ro'yxati | BOR |
| Usta, brigadir | `usta`, `brigadir` | «Bugun» telefon ekrani, oflayn navbat | Hajm yozish, tabel (brigadir) | O'z naryadi | Fakt qoralamasi | Rasm `hujjat-yukla` orqali ketadi, u `document.write` so'raydi, rolda esa yo'q: **rasm rad etiladi** [kod; jonli sinalmadi]. Obyektga biriktirish faqat xarita (mindmap) ichida | CHALA |
| Oddiy ishchi | `ishchi` | Eslatmalar va oy kalendari | «Xavf ko'rdim» + rasm, oyligi | O'z kunlari, instruktaj, himoya vositasi | Xavf xabari | Android ilovasi hali eski ekranni ochadi | YO'Q → **YANGI** |
| Omborchi | `omborchi` | Logistika | Kirim, chiqim, propusk | Qoldiq, kelayotgan yuk | Kirim, М-29 | Darvozadan kirgan mashina kirim hujjatini o'zi ochmaydi | BOR |
| Ta'minotchi | `taminotchi` | Logistika | Zayavka, tender | Narx, yetkazish | Zayavka, buyurtma | Tender g'olibi shartnoma ochmaydi [hujjat: EKOTIZIM] | BOR |
| Logist | `dispetcher` | Logistika | Reys ochish | Reyslar, darvoza | Yo'l varaqasi | Kabinetda «taklif kodi» ekrani chiqardi, tuzatildi. Bitta xaritali markaz alohida PR da (#1220) | CHALA |
| Haydovchi | `haydovchi` | Haydovchi rejimi: yaqin yuk, qadamlar | Keldi, yuklandi, yetkazdi | O'z reysi, daromadi | TTN, foto isbot, imzo | Usta ekraniga tushardi va o'z sahifasiga ruxsati yo'q edi, **tuzatildi** | CHALA → **BOR** |
| Mexanik | `mexanik` | ERP | Texnika yozuvi | Moto-soat, holat | Texnika jurnali | Birinchi ekran umumiy, «qaysi mashina to'xtab turibdi» demaydi | CHALA |
| Buxgalter | `bugalter` | Obyektlar | Bank, to'lov, eksport | Qarz, QQS, kassa | To'lov, ЭСФ, sverka | Birinchi ekran obyektlar ro'yxati, buxgalteriya emas | BOR |
| Kassir | yo'q (lavozim bor) | Buxgalter ekrani | Kassa tabida yozish | Butun buxgalteriya: **keragidan ko'p** | Kassa orderi | Faqat kassani ko'radigan rol yo'q | YO'Q |
| HR | `kadr` | ERP | Xodim, tabel | Tabel, hujjat muddati | Buyruq, tabel | Birinchi ekran HR emas, ERP | CHALA |
| Mehnat muhofazasi | `mehnat_muhofaza` | «Bugun N kishini ishga qo'ymang» | Instruktaj, naryad, hodisa | Kimga nima yetishmaydi, darvoza xabarlari | Instruktaj jurnali, naryad-ruxsat | Darvoza xabari hodisa jurnaliga o'zi o'tmaydi (egasi qarori) | CHALA → **YANGI** |
| Laborant | `laborant` | Laboratoriya | Protokol to'ldirish | Kelgan so'rovlar | Sinov protokoli | «Taklif kodi» ekrani chiqardi, tuzatildi. Protokol АОСР ga qo'lda bog'lanadi | CHALA |
| Geodezist | yo'q (lavozim bor) | Yo'q; `/admin/maydon` ichida bitta tab | Ijro sxemasi | Sxema navbati | Ijro sxemasi, geodezik akt | Rol yo'q, ishini prorab yoki PTO kiritadi | YO'Q |
| **Qorovul** | `qorovul` | «Sizdan kutilmoqda»: yuk, propusk, aylanish | Kirdi, chiqdi, to'xtatdim, xavf | Kim ichkarida, kunning yozuvlari | Darvoza jurnali | Kechki aylanish oralig'i qotirilgan: 20:00–06:00, har 2 soat | YO'Q → **YANGI** |

## 3. Tashqi tomonlar

Tashqi tomon faqat o'ziga ochilgan narsani ko'radi: server aloqa (`t2_tomon_aloqa`) va grant bo'yicha qirqadi, ochilmagan ustun chizilmaydi.

| Kim | Kirish yo'li | Birinchi ekran | 3 bosishda qiladi | Ko'radi | Nima yetishmaydi | Holat |
|---|---|---|---|---|---|---|
| Buyurtmachi rahbari | `buyurtmachi`, kompaniya taklifi | Kabinet: kutayotgan hujjatlar | F-2, АОСР qabul yoki rad; texnadzor tayinlash | Ochilgan obyektlar, bajarilish, F-3 | **31.12.2026:** foto, bajarilish foizi va muddat bitta kartada. Tayinlagan nazoratchisining predpisaniyalarini ko'radi va yopa oladi. Pudratchi uni yashirin ish ko'rigiga sana bilan chaqiradi, u javob beradi | BOR |
| Buyurtmachi buxgalteri | `bugalter` (o'z kompaniyasida) | Buxgalteriya | **To'lov xabarini yozadi va bekor qiladi** (`financial.write`) | O'z hisobi, xabarlar tarixi | Buyurtmachi kabineti uning menyusida yo'q (12-ish). Saytda yozish shlyuzi hali yopiq (pastdagi izoh) | CHALA |
| Texnadzor | `inspektor` + buyurtmachi vakolati | Nazorat uyi, 5 katta tugma | Tekshiruv, АОСР va F-2 qarori, predpisaniye | O'z obyektlari, muddatlar; summasiz | **31.12.2026:** buyurtmachi tayinlagan, kompaniyasiz texnadzor obyektni ko'radi, tekshiradi, predpisaniyasi pudratchiga boradi, ko'rik chaqiruvi unga ham keladi. Vakolatni faqat shu OBYEKTNING buyurtmachisi (subpudratchi obyektida bosh pudratchi) beradi; bekor bo'lsa darrov yopiladi. Saytda tekshiruv va predpisaniya yozish shlyuzi hali yopiq (pastdagi izoh) | CHALA |
| Davlat nazorati | `inspeksiya` aloqasi, muddatli va fotoli predpisaniya | Nazorat uyi, qaror tugmasiz | Tekshiruv, aktga remark, predpisaniya | Ochilgan obyekt va aktlar; **pul raqamlari kelmaydi**, akt qabul qilmaydi | Alohida roli yo'q (`inspektor`). Yozish shlyuzi: pastdagi izoh | CHALA |
| Loyihachi, mualliflik nazorati | `loyihachi` | Loyihachi: bugun, 4–6 tugma | Chizma, savolga javob | Chizma, murojaat, АОСР | O'zgarish smetaga o'zi o'tmaydi | CHALA |
| Subpudratchi rahbari | Aloqa + grant | Subpudratchi: bugun, 5 tugma | Akt yuborish, fakt, to'lov holati; olgan ishini o'z narxida pastga berish (4 darajagacha) | O'z hajmi va kelishilgan narx, ushlanma, qaytish sanasi, avans; bosh pudratchi ustamasi va pastdagilarning o'zaro narxi kelmaydi | Avans foizi va kafolat shartini kiritadigan ekran yo'q; yangi qism 20270303190000 qo'llangach ochiladi | BOR |
| Subpudratchi prorabi | O'z kompaniyasida `prorab` | «Mening ishlarim», «Bugungi ishni yozish» | Kunlik ish o'z obyektidagi «Bugun» ekranida | O'z ishi: kelishilgan, bajarilgan, bugungi va pastga berilgan hajm; narx va summa berilmaydi | Ikki xil kirish (Obyektlar va Mening ishlarim) hali bitta emas | BOR (20270303190000 dan keyin) |
| Yetkazib beruvchi | Taklif yoki ochiq tender | Yetkazuvchi: bugun, 4 tugma | Narx berish, tayyor, topshirdim | So'rov, buyurtma. **Yangi:** yuki qorovul ro'yxatida chiqadi | O'z qarzini ko'rmaydi; tender g'olibi shartnoma ochmaydi | CHALA |
| Tashuvchi | Yuk birjasi | Yuk birjasi, haydovchi rejimi | Yuk olish, qadamlar, imzo | O'z reyslari | To'lov tomoni yo'q | CHALA |
| Laboratoriya | Kompaniya taklifi | Laboratoriya: kelgan so'rovlar | Protokol | Faqat o'ziga yuborilgan so'rov | Doira shabloni yo'q | CHALA |
| Bank, investor, sug'urta | Rahbar taklifi (`bank`, `investor`, `sugurta`) | `/admin/zakazchik` o'rnida faqat ko'riladigan oyna | Ko'rish (yozish yo'q) | Rahbar ochgan obyekt va ko'rsatkichlar: shartnoma, bajarilish, F-2, F-3, to'lov, muddat, foto. Ustama tarkibi, qarz va ochilmagan raqam kelmaydi | Ma'lumotni faqat obyekt egasi (pudratchi) ochadi, buyurtmachi qayta ulashmaydi | YO'Q → **BOR** |

**Yozish shlyuzi (31.12.2026).** `functions/api/_middleware.ts` so'rovdagi `obyekt_id`/`akt_id` egasi bo'lgan kompaniyada ham ruxsat so'raydi. Buyurtmachi va nazoratchi uchun bu pudratchi, shuning uchun haqiqiy ikki kompaniyada 403 chiqadi. `/api/tomon` o'qish va yozishlari bitta aniq ro'yxat bilan PR #1354 da (`_shared/tomon-nishon.ts`) ochiladi; foto lenta va grafikning tomon ko'rinishi `_shared/tomon-oqish.ts` da (himoya sinovi: `functions/api/tomon-oqish.test.ts`). Yozish bitta kalit bilan yopiq turadi (#1354: `HAMKOR_YOZISH`, sukut `0`), ochish egasining qarorini kutadi; `qaror`, `nazorat_qaror` va `aosr_remark` hozir ham ishlaydi.

**Kim aktni qabul qiladi (31.12.2026).** F-2 va АОСР bo'yicha yakuniy qaror buyurtmachida (davlat buyurtmachisi, direksiya) yoki u vakolat bergan nazoratchida. Bu ruxsat ro'yxati: buyurtmachi rollari, texnadzor, o'z subpudratchisiga nisbatan bosh pudratchi, АОСР da yana loyihachi va mualliflik nazorati. Ro'yxatda yo'q har rol, havola bilan kirgan mehmon va keyin qo'shiladigan rol ham rad etiladi. To'lov xabarini faqat ish beruvchi (buyurtmachi yoki o'z subiga bosh pudratchi) yozadi. Rol kompaniya bo'yicha emas, obyekt bo'yicha: bir obyektda bank, boshqasida buyurtmachi bo'lgan kompaniya har birida o'z roli bilan ko'rinadi. Egasi qarori (31.12.2026): pudratchida ham, buyurtmachida ham a'zo bo'lgan odam o'z F-2 sini qabul qilmaydi, boshqa a'zo qabul qiladi; ruxsati olib qo'yilgan buyurtmachi oldin yuborilgan aktga qaror chiqara oladi. Egasi hal qiladigan savollar: pudratchi bilan bevosita aloqadagi texnadzorning F-2 qabuli va loyihachi yoki mualliflik nazoratining АОСР qabuli buyurtmachinikini almashtiradimi (hozir almashtiradi).

**Pul huquqi yo'q xodim (kuzatuvchi).** Kompaniyada `narx.read` ham, `financial.read` ham bo'lmasa summa va narx `null` keladi, hajm, sana va soni qoladi (`_shared/narxsiz-korinish.ts`, `t2_zakazchik_*`). Hali yopilmagan o'qishlar ro'yxati PR #1360 da.

Yuqoridagi 1-bo'lim sonlari 23.12.2026 holati; keyin bank va investor «YO'Q» dan «BOR» ga o'tdi, davlat nazorati alohida qator bo'ldi.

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
5. ~~Bank va investor uchun bitta o'qish sahifasi.~~ Qurildi (31.12.2026).
6. Darvozadan kirgan yukdan ombor kirimi qoralamasi (kiritish bir marta bo'lsin).

## 7. Tekshirilmagan

- Prod ma'lumoti va haqiqiy foydalanish. Android ilovasida yangi rollar ekrani. Haqiqiy telefon kamerasi va yomon aloqa (brauzerda oflayn rejim bilan sinaldi).
- «Tender g'olibi» satri `EKOTIZIM.md` dan olindi, qayta tekshirilmadi.
