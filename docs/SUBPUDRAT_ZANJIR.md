# Subpudrat zanjiri: заказчик → генподрядчик → субподрядчик → суб-субподрядчик

Holat: 31.12.2026. Amaldagi model — **oyna obyekt** (qamrov, 20270301110000 va 20270302110000). Zanjir uchun qo'shimcha: `20270303190000_t2_sub_zanjir_oyna_v1.sql`, **qo'llanmagan**.
22.12 dagi birinchi model (`ota_topshiriq_id`, 20270212011300) ishlatilmaydi: ustun va qorovullari qoladi, unda yozuv yo'q.

## 1. Qoida

Har daraja faqat o'z bo'lagini va o'z narxini ko'radi. Hajm pastdan yuqoriga har bo'g'inda bir marta o'tadi. To'lov va ushlanma yuqoridan pastga, har shartnoma o'z sharti bilan.

## 2. Bir bo'g'in qanday ishlaydi

1. Beruvchi o'z obyektidagi qatorlardan hajm ajratadi va narx taklif qiladi (`t2_sub_qamrov_saqla_v1`, `_yubor_v1`, `_javob_v1`).
2. Kelishilganda oluvchi kompaniyada **oyna obyekt** ochiladi: faqat uning hajmi va narxi. `t2_sub_topshiriq.oyna_qator_id` yuqoridagi qatorni oynadagi qatorga bog'laydi.
3. Oluvchi oynada odatdagidek ishlaydi: fakt («Bugun»), F-2, xarajat.
4. Tasdiqlangan F-2 `t2_sub_f2_yubor_v1` bilan yuboriladi, beruvchi `t2_sub_akt_qaror_v1` bilan qabul qiladi: fakt beruvchining obyektiga bir marta, xarajat va qarz asosi faqat beruvchi kompaniyasiga yoziladi.

Ikkinchi daraja — shu bo'g'inning o'zi, faqat beruvchining obyekti oyna obyekt bo'ladi. Alohida jadval yoki alohida qabul yo'li yo'q.

```
D akti (C-D narxi) -> C oynasida fakt -> C F-2 (B-C narxi) -> B oynasida fakt -> B F-2 (A-B narxi) -> A obyektida fakt -> A F-2
```

## 3. Qorovullar

| Kod | Qoida | Qayerda |
|---|---|---|
| `SUB_HAJM_ORTIQ`, `HAJM_ORTIQ` | Bitta qatorni bir nechta subpudratchiga bo'lish mumkin, jami qator hajmidan oshmaydi | `_t2_sub_topshiriq_qamrov_qorovul` |
| `ZANJIR_HALQA` | Ishni bergan kompaniyaning o'ziga qaytarib bo'lmaydi | `_t2_sub_oyna_zanjir_xato_v1` |
| `ZANJIR_BERILMAYDI` | Undan yuqoridagi kompaniyaga ham bo'lmaydi; sababi aytilmaydi (begona tomon oshkor bo'lmasin) | shu yerda |
| `ZANJIR_CHUQUR` | Ko'pi bilan 4 daraja (`_t2_sub_zanjir_max_daraja()`) | shu yerda |
| `SUB_OYNA_OSHDI` | Oynadagi fakt (o'ziniki + pastdan qabul) kelishilgan hajmdan oshmaydi | 20270302110000 |
| `QK_PASTGA_BERILGAN` | Qo'shimcha kelishuv hajmni o'z fakt + pastga berilgandan kam qila olmaydi (pastga hech narsa berilmagan bo'lsa ham) | `_t2_sub_qk_pastga_v1` |
| `QK_TAKLIF_ESKIRGAN` | Xuddi shu holat, lekin javob beruvchi beruvchi tomon bo'lsa: pastki daraja borligi aytilmaydi | shu yerda |

## 4. Kim nimani ko'radi

| Kim | Ko'radi | Ko'rmaydi |
|---|---|---|
| A (bosh pudratchi) | B nomi, hajmi, A-B narxi, B aktlari | C, D nomi va narxlari; B qancha pastga berganini |
| B (sub) | A-B narxi; o'z sublari C, G va ularning narxi | A smeta narxi va koeffitsienti; C-D narxi, D nomi |
| C (sub-sub) | B-C va C-D narxi | A nomi va narxi, A-B narxi, B ning boshqa sublari |

* Oyna nomida asosiy obyekt nomi va kelishuv raqami bor, tomonlar nomi yo'q.
* Narx ko'rish ruxsati (`narx.read` yoki `financial.read`) yo'q xodim hajm va faktni ko'radi, narx va summani ko'rmaydi (`PUL_YOPIQ`, `narx_yopiq`).
  Kelishuv, zanjir, sub akti, uning taqdim nusxasi va ro'yxati, «Sizdan kutilmoqda», oylik xulosa, to'lov holati va boshqaruv ro'yxati — hammasi `_t2_sub_pul_korinadi_v1` bilan.
* **Subpudratchi prorabi** ham xuddi shunday: hajm bor, narx yo'q. Rol ro'yxati o'zgarmagan: prorabdagi `narx.read` kompaniyaning o'z obyektida kuchda, begona obyekt va oyna obyektda esa `financial.read` kerak (rahbar uni bitta xodimga alohida ruxsat bilan ocha oladi).
  Bazadagi huquq kompaniya darajasida, shuning uchun obyekt bo'yicha yopish bitta joyda, shlyuzda: `frontend/functions/api/_middleware.ts` (web, ilova va Telegram so'rovlari shu yerdan o'tadi).
  * **Ruxsat ro'yxati** (`functions/_shared/oyna-narx-royxat.ts`): har API fayli, har `sb` so'rovi, `kesh` funksiyasi va nazorat amali uchun qaror yozilgan (`ochiq`, `obyekt`, `jadval`, `niqob`, `yopiq`). **Ro'yxatda yo'q nom yopiq.** Yangi yo'l qo'shilib ro'yxatga yozilmasa sinov (`oyna-narx-royxat.test.ts`) qizaradi.
  * So'rovdagi obyekt, akt va qator raqamlari hamma manbadan yig'iladi (tana, manzil, filtrning har bo'lagi). Bittasi oyna yoki noma'lum bo'lsa oyna qoidasi ishlaydi.
  * Oyna obyektda jadval o'qilsa hajm qoladi, pul null + `narx_yopiq`; pul bo'yicha filtr yoki saralash rad (`USTUN_YOPIQ`). Tanilmagan jadvalda raqam faqat id, hajm va son ustunlarida qoladi.
  * Kompaniya bo'yicha yig'indilar (F-2 portfeli, moliya, shartnoma, qarz, ostatka paketi, nakopitelniy) bu prorabga yopiq.
  * AI: o'z suhbatlari, sozlama va aniq tezkor savollar ochiq; erkin savol yopiq, chunki u butun kompaniya summalarini o'qiydi (`SCOPED_AI_REQUIRED`).
  * Hajm yozish («Bugun»), naryad va o'z kompaniyasining obyektlari avvalgidek. F-2 ni oyna obyektda rahbar yoki PTO tayyorlaydi. Kompaniyada oyna obyekt bo'lmasa yoki xodimda `financial.read` bo'lsa hech narsa o'zgarmaydi.
  * **Chegarasi:** Diskdagi tayyor fayllar (imzolangan F-2) shu PR da yopilmagan. Uni idora tomonidagi fayl ruxsatlari yopadi (#1352, 20270303210980).
* `t2_sub_zanjir_v1`: bir qadam yuqori + bir qadam past. Daraja raqami faqat bosh pudratchiga chiqadi.

### Kim bajaradi

Topshirish, taklif, aktni yuborish va qaytarib olish, qabul, qo'shimcha kelishuv, to'lov muddati: rahbar, direktor, admin, PTO (`_t2_sub_rol_ok`, `_t2_tomon_rol_ok`). Prorab, brigadir, usta faqat hajm yozadi va akt qoralamasini saqlaydi.
`f2.prepare` prorabda ham bor, shuning uchun ekran va amal reestri qo'shimcha `SUB_BOSHQARUV_ROLLARI` (`lib/subpudratchi/ruxsat.ts`) bilan tekshiradi; ro'yxat SQL bilan sinovda solishtiriladi. Tugma o'rniga kim bajarishi yoziladi.

## 5. Hajm hisobi (server, aniq numeric)

`berilgan = pastga + o'zimda`; `yuborishga tayyor = o'z fakt + pastdan qabul - yuqoriga qabul - yuqorida kutilmoqda`.
Ma'lumot bo'lmasa NULL («noma'lum»), 0 emas. Pul har bo'g'inda o'z F-2 sidan olinadi, darajalar orasidagi farq hech kimga ko'rsatilmaydi (beruvchi o'z marjasini `t2_sub_qamrov_hisob_v1` da ko'radi).

## 6. To'lov va ushlanma

`t2_sub_qamrov_hisob_kitob_v1` ikki tomonga bir xil javob beradi: aktlar, to'langan, muddat, shartnomaning ushlanma foizi va summasi (QQS siz akt jamidan, `_t2_akt_hisob_v1`), qaytish sanasi, avans (QQS bilan), aktga bog'langan to'lov.
To'lov holatida shartnoma ma'lum va to'lov yozuvi yo'q bo'lsa to'langan = 0 (qarz to'liq); shartnoma yoki summa noma'lum bo'lsa NULL.
Tez topshirishda ulgurji summa smeta puliga mutanosib bo'linadi: ish qatorining puli resurslaridan (`_t2_sub_ish_smeta_v1`). Bir ishning smeta puli ma'lum, boshqasiniki umuman yo'q bo'lsa `SMETA_NARXI_YOQ` rad; hech birida yo'q bo'lsa hajm bo'yicha bo'linadi va ekranda aytiladi. Narxsiz resursli ishlar soni ham aytiladi.
Qaytarilgan pul to'langandan bir marta ayiriladi (`-abs(summa)`): forma uni manfiy, 1C importi musbat saqlaydi. Migratsiya ham, rollback ham 20270303100000 tuzatishini saqlaydi.

### Avans zachoti va to'lanadigan summa

* **Foizni yozish:** bosh pudratchi tomonda kelishuvning «Hisob-kitob» qismida (`FoizTahrir.tsx`, gateway amali `sub_qamrov_foiz`). Yozuvchi bitta va eski: `t2_shartnoma_tolov_param_v1`; huquq `financial.write` (buxgalter, direktor). Bo'sh = yozilmagan, 0 = shartnomada yo'q.
* **Muhr:** foiz almashsa qabul qilingan akt eski foizda qoladi (`t2_sub_akt.muhr_ushlanma_foiz`, `muhr_avans_foiz`, trigger `t2_sub_foiz_muhr`). Foiz ilgari umuman yozilmagan bo'lsa, birinchi yozuv qabul qilingan aktlarga ham kuchga kiradi va keyin o'zgarmaydi; ekran saqlashdan oldin buni aytadi. Kafolat muddati muhrlanmaydi: u summani emas, qaytarish sanasini belgilaydi.
* Buxgalteriya provodkasidagi avans zachoti (20270223120000) o'z qoidasida qolgan: u yerda yozilmagan foiz 100% deb olinadi. Bu PR uni o'zgartirmaydi.
* `_t2_sub_avans_zachet_v1(kompaniya, shartnoma)`: shartnomaning hamma qabul qilingan akti, **qabul qilingan tartibda**; har aktdan `min(akt QQS bilan x foiz, qolgan avans, akt - ushlanma)`, tiyingacha. Obyekt filtri yoki ro'yxat chegarasi qoldiqqa ta'sir qilmaydi; «to'lanadi» manfiy bo'lmaydi.
  Akt QQS bilan: saqlangan qiymat yoki qabulda yozilgan qarz asosi (yangi QQS formulasi yo'q). Hamma narxi ma'lum va jami 0 bo'lgan akt = 0 so'm, noma'lum emas.
* **Ayirma muhri** (`muhr_zachet`, `muhr_vaqt`, `muhr_shartnoma_id`; trigger `t2_sub_akt_qabul_muhr`): ayirma akt qabul qilingan paytda yoziladi va faqat sanasi shu kungacha bo'lgan avans olinadi. Keyin kiritilgan avans (orqaga sanalangan bo'lsa ham), almashgan foiz, keyin qabul qilingan oldingi oyning akti yoki topshiriqning boshqa shartnomaga o'tishi uni o'zgartirmaydi: yangi avans keyingi aktlardan ayiriladi.
  Misol: yanvar akti 1 120, 5-fevralda avans 600, fevral akti 1 120, foiz 50: yanvardan 0, fevraldan 560, qoldiq 40 keyingi aktga.
  Qabul paytida noma'lum bo'lgan ayirma (foiz yoki summa yozilmagan) muhrsiz qoladi va sababi yo'qolgach shu qoida bilan muhrlanadi. Avansning o'zi bekor qilinsa yoki qaytarilsa, yo'q puldan ayirma ham qolmaydi.
* **Aktga bog'lanmagan qaytarim:** shartnomada shu kungacha faqat avans to'langan bo'lsa u avansdan qaytgan va qoldiqdan ayiriladi. Oddiy to'lov ham bo'lsa qaysi biridan qaytgani yozuvdan bilinmaydi: qoldiq noma'lum, sababi ekranda (`QAYTARIM_BOGSIZ`).
* Aktlar ro'yxati ekranga oxirgi 1 000 tani beradi va jami sonini aytadi; buxgalteriya zanjiri hammasini oladi (ilgari 200 dan keyingisi tushib qolardi).
* `_t2_akt_hisob_v1` kreditor shartnomada shuni ishlatadi, shuning uchun `t2_avans_zachet_v1`, `t2_tolov_zanjir_v1` (buxgalteriya) va hisob-kitob ekrani bir xil raqam beradi. Debitor (buyurtmachi) hisobi o'zgarmagan.
* `tolanadi = akt (QQS bilan) - ushlanma - avans`. Qaytish vaqti kelgan ushlanma ayirilmaydi.
* Noma'lum = NULL + sababi: `ZACHET_FOIZ_NOMALUM`, `USHLANMA_NOMALUM`, `AVANS_SUMMA_NOMALUM`, `AKT_SUMMA_NOMALUM`, `AVANS_QOLDIQ_NOMALUM`, `QAYTARIM_BOGSIZ`. `BOSHQA_SHARTNOMA` = akt boshqa shartnoma bo'yicha qabul qilingan, hisobi o'sha yerda.

## 7. Egasi hal qilgan (26 va 28.12.2026)

To'lov buyurtmachi to'loviga bog'liq emas; har bo'g'inda o'z QQS i; akt summasi F-2 dan; material avtomatik ushlanmaydi; genpodryad ushlanmasi yo'q; imzodan keyin faqat qo'shimcha kelishuv; ortiq hajm to'xtatiladi; subpudratchi koeffitsientni va smeta narxini ko'rmaydi.

## 8. Egasi hal qilgan qoidalar (31.12.2026)

1. Ushlanma akt summasining **QQS siz** qismidan.
2. Avans **har aktdan** shartnomadagi foiz bo'yicha ayiriladi, avans qoldig'idan oshmaydi (§6).
3. Zanjir ko'pi bilan **4 daraja**.
4. Bosh pudratchi pastdagi kompaniyalar **nomini ko'rmaydi**.
5. Subpudratchi **prorabi hajmni ko'radi, narxni ko'rmaydi** (§4).

6. Ayirilgan avans **akt qabul qilingan kuni qotadi**, faqat shu kungacha berilgan avansdan (§6). Aktdan keyin kiritilgan avans, orqa sana bilan bo'lsa ham, keyingi aktdan ayiriladi.
7. Ikkala kompaniyada ham a'zo odam **o'z subpudrat aktini o'zi qabul qilmaydi**: `t2_sub_akt_qaror_v1` `OZ_AKT_QABUL` qaytaradi va kim qabul qila olishini aytadi; hech kim bo'lmasa a'zo qo'shishni so'raydi. Qaytarish ochiq. Aktni yozgan yoki yuborgan odam keyin subpudratchidan chiqib ketgan bo'lsa ham qabul qila olmaydi. Usul F-2 dagi bilan bir xil (20270303180000).

Foiz xato yozilib, shu foiz bilan akt qabul qilingan bo'lsa, shartnoma foizini keyin tuzatish o'sha aktni o'zgartirmaydi. Aktning o'zi **tuzatish akti** bilan tuzatiladi (§10).
F-2 dagi storno va tuzatuvchi F-2 bunga yaramaydi: ular hajmni qaytaradi (`HAJM`, `HAJM_ORTIQ`), foiz esa akt qatorida emas, shartnomada turadi.
Ma'lum cheklov: bo'lib berilgan qatorni eski «tez topshirish» (`t2_sub_topshir_v1`) `QATOR_BAND` deb rad etadi, bo'lish kelishuv orqali qilinadi.

## 9. Sinov

`supabase/tests/sub-zanjir-oyna-pglite.mjs`: 5 kompaniya (A-B-C-D-E), kasr hajmlar, qayta yuborish va qabul, tuzatish, halqa va chuqurlik, qatorni bo'lish, qo'shimcha kelishuv, hamma o'qish funksiyasida narx va nom siri, ushlanma, avans zachoti (foiz, qoldiq chegarasi, tartib, takror, noma'lum shartlar), subpudratchi prorabi.
`frontend/functions/_shared/oyna-narx.test.ts`, `oyna-narx-royxat.test.ts`: shlyuz uchidan uchigacha, ruxsat ro'yxatining to'liqligi, prorab, PTO, rahbar, alohida ruxsatli prorab.
`frontend/functions/api/sb-ikki-filtr.test.ts`: ikki joyda ikki xil obyekt yuborilganda begona kompaniya puli chiqmaydi.
`supabase/tests/sub-akt-tuzatish-pglite.mjs`: tuzatish akti (§10), shu jumladan 160 qadamli tasodifiy aralash holatlar. Muhit: `supabase/tests/fixtures/sub-oyna-muhit.mjs`.

## 10. Aktdagi xato foizni tuzatish akti

Migratsiya: `20270304140000_t2_sub_akt_tuzatish_v1.sql`, **qo'llanmagan**, 20270303190000 ustiga. Jadval `t2_sub_akt_tuzatish`; ekran `AktTuzatish.tsx` (ikkala tomonda «Hisob-kitob»); shlyuz amallari `sub_tuzatish_yubor`, `sub_tuzatish_javob`.

1. Qabul qilingan akt, uning muhrlari, fakt, xarajat, qarz asosi va to'lov qatorlari **o'zgarmaydi**. Tuzatish akti faqat to'g'ri foizni, farqni va sababini olib yuradi. Bitta aktga ketma-ket bir nechta tuzatish bo'lishi mumkin, ochiq turgani bittadan oshmaydi.
2. Istalgan firma yuboradi, **ikkinchisi** tasdiqlaydi yoki sababi bilan rad etadi; yuborgan firma qaytarib oladi. Yuborgan odam va yuborgan firmaning a'zosi tasdiqlay olmaydi (`OZ_TUZATISH_QABUL`). Huquq foiz yozish bilan bir xil: `financial.write` (PTO va prorab yozmaydi ham, ko'rmaydi ham).
3. Yuborishdan oldin «oldin / keyin» ko'rsatiladi. U taxmin emas: tuzatish ichki tranzaksiyada qo'llanadi, ekran yadrosi o'qiladi va qaytariladi. Tasdiqda qayta hisoblanadi; orada biror raqam o'zgargan bo'lsa tuzatish eskiradi (`TUZATISH_ESKIRGAN`) va qayta yuboriladi.
4. Ushlanma: to'g'ri foizda, QQS siz summadan. Avans: to'g'ri foizda, lekin akt qabul qilingan paytda bor bo'lgan avansdan (6-qoida) va hozirgi avans qoldig'idan oshmaydi. **Boshqa birorta aktning ayirmasi qimirlamaydi** (server tasdiqda buni tekshiradi, aks holda amal bekor bo'ladi).
5. Qarz (akt summasi) o'zgarmaydi: foiz uni emas, qancha qismi hozir to'lanishini belgilaydi. `to'lanadi = akt (QQS bilan) - ushlanma - avans`.
6. Pul ko'chirilmaydi. Yangi «to'lanadi» aktga to'langandan kam bo'lsa, ortiqcha summa yuborishdan oldin ko'rsatiladi.
7. Buxgalteriya jurnali: farq tuzatish tasdiqlangan **kuni** yoziladi, eski oyga tegilmaydi. Tuzatish akti bor shartnomada jurnal aktlarning ayirmasini shartnomaning hozirgi foizidan emas, muhrdan oladi, ya'ni ekran bilan bir xil. Tuzatish akti yo'q shartnomada jurnal aynan avvalgidek.
8. Tuzatilmaydi: foizi umuman yozilmagan akt (`FOIZ_YOZILMAGAN`: u shartnomada yoziladi va aktga ham kuchga kiradi), hisobi noma'lum akt (`HISOB_NOMALUM`), bir nechta kelishuvga umumiy shartnoma (`SHARTNOMA_UMUMIY`), kelishuvsiz topshirilgan ish akti. QQS foizi ham bu yerda tuzatilmaydi: u hisob-fakturani ham o'zgartiradi.

### Ikki xil javobi bor qoidalar (xavfsizrog'i qurilgan, egasi hal qiladi)

| Savol | Hozir qurilgani | Boshqa yo'l |
|---|---|---|
| To'g'ri foiz bo'yicha ko'proq avans ayirilishi kerak edi, lekin uni keyingi aktlar olib bo'lgan | Faqat hozirgi qoldiq qo'shiladi, keyingi aktlar o'zgarmaydi | Keyingi aktlarni ham qayta hisoblash |
| Tuzatishdan keyin aktga ortiqcha to'langan bo'lib qoldi | Summasi ko'rsatiladi, pul yozilmaydi: firmalar o'zlari kelishadi | Keyingi aktning «to'lanadi»sidan avtomatik ayirish |
| Jurnal hamma shartnomada muhrga o'tsinmi | Yo'q, faqat tuzatish akti bor shartnomada | Hamma subpudrat shartnomasida |
