# Pul qayerda qotgan va qaysi obyekt zarar qilyapti

Direktorning ikki savoliga ikki ko'rinish. Har biri avval bitta gap bilan xulosa aytadi, keyin raqam ko'rsatadi.
Bu hujjatdagi hamma raqam va nom **to'qima** (misol uchun). Shu raqamlar pglite testida ham tekshiriladi.

## 1. Avval jarayon: pul qanday yuradi

```
material olindi -> omborda -> M-29 (sarflandi) -> ish bajarildi (fakt)
                                                     -> F-2 tasdiqlandi -> F-3 sotuv + ESF -> buyurtmachi to'ladi
subpudratga avans ------------------------------> subpudrat akti qabul qilindi
```

Pul har o'qda to'xtab qolishi mumkin. Besh joy, besh savol:

| # | Pul qayerda | Kimning puli | Keyingi bitta ish |
|---|---|---|---|
| 1 | Ish bajarilgan, tasdiqlangan F-2 yo'q | buyurtmachidan olinmagan | F-2 tayyorlash |
| 2 | F-2 tasdiqlangan, sotuv F-3 yo'q | buyurtmachidan olinmagan | F-3 va ESF chiqarish |
| 3 | F-3 berilgan, buyurtmachi to'lamagan | buyurtmachidan olinmagan | to'lovni so'rash |
| 4 | Material olingan, hisobdan chiqarilmagan | o'zimiz bog'lab qo'ygan | M-29 qilish |
| 5 | Subpudratga avans, akt yo'q | o'zimiz bog'lab qo'ygan | akt talab qilish |

1–3 sotuv narxida, 4–5 tannarxda. Shuning uchun **hammasi bitta songa qo'shilmaydi**: ikki yig'indi beriladi.
Bitta ish faqat bitta qatorda turadi: ish 1 dan 2 ga, 2 dan 3 ga o'tadi.

**Kelgan pul ayiriladi (20270304110400).** F-3 berilmagan bo'lsa ham buyurtmachi F-2 uchun to'lagan bo'lishi mumkin. Shu to'lov 2-qatordan ayiriladi
(`f3siz.oldindan`): avval F-3 larni yopadi, ortgani shu shartnomaning F-3 siz F-2 lariga o'tadi, undan ham ortgani avans bo'lib alohida ko'rinadi.
QQS stavkasi taxmin qilinmaydi: QQS sizga shu F-2 larning o'z nisbatida o'tkaziladi, F-2 summasi noma'lum bo'lsa ayirilmaydi va shuni aytadi.
«Bajarilgandan to'lovgacha» qadamlarida esa F-2 to'liq turadi, to'lov o'z qadamida.

## 2. Boshidan oxirigacha misol

«A» obyekt (QQS siz):

| Bosqich | Raqam |
|---|---|
| Sement 10 x 25 = 250 (smetada 20 dan) va armatura 5 x 30 = 150 (smetada 24 dan) olindi | material 400 |
| Ishchi haqi 70 + 60, mashina 45 (xarajat sifatida yozilgan) | 175 |
| Bajarilgan ish smeta narxida: ishchi 100, mashina 50, material 300; ustamasiz 450 | ustamali 540 |
| Tasdiqlangan F-2: birinchi akt 300, ikkinchi akt 120 | ustamali 420 |
| Birinchi aktga F-3: QQS bilan 336 (12 %), to'landi 224 | qarz 112 |
| M-29: sement 7 chiqarildi, armatura chiqarilmadi | |
| Subpudratga 56 to'landi, 22,40 lik akt qabul qilindi (QQS bilan) | avans 33,60 |

«B» obyekt: bajarilgan = F-2 = 240 ustamali (200 ustamasiz), xarajat 190. Hammasi joyida, foyda +50.
«C» obyekt: ombor kirimi bor, narxi yo'q. Foyda hisoblanmaydi: **noma'lum**, nol emas.

### Birinchi ko'rinish shundan nima deydi

| Joy | Hisob | Natija |
|---|---|---|
| 1. F-2 siz ish | 540 - 420 | 120 |
| 2. F-3 siz F-2 | ikkinchi akt | 120 |
| 3. To'lanmagan | 112 / 1,12 | 100 |
| Buyurtmachidan olinmagan | | **340** |
| 4. Material | sement 3 x 25 + armatura 5 x 30 | **225**, yana 1 material narxsiz |
| 5. Avans | 56 - 22,40, QQS bilan (foizi noma'lum) | 33,60, alohida |

> Buyurtmachidan hali olinmagan pul 340. Eng ko'pi bajarilgan, lekin F-2 qilinmagan ishda: 120 ta «A» obyektda.

### Ikkinchi ko'rinish shundan nima deydi

«A»: F-2 420 - xarajat 575 = **-155**. Sabablar ko'prigi tiyinigacha yopiladi:

```
foyda = - hujjatlanmagan ish            (540 - 420 = 120)
        + bajarilgan ishning ustamasi   (540 - 450 =  90)
        - ortiqcha xarajat, har tur     (material 400-300 = 100; ishchi 130-100 = 30; mashina 45-50 = -5)
      = -120 + 90 - 125 = -155
```

Eng katta uch sabab: hujjatlanmagan ish 120, material 100 (shundan narx qimmatlashgani 80), ishchi haqi 30.
Oylar: birinchi oy 300 - 320 = -20, keyingi oy 120 - 255 = -135. Yomonlashyapti.

Agar hujjatlanmagan ish F-2 qilinsa: 540 - 575 = -35. Demak zararning katta qismi qog'ozda, lekin 35 si haqiqiy.

## 3. Raqam manbalari (ikkinchi formula yo'q)

| Raqam | Manba |
|---|---|
| Bajarilgan ish, F-2, F-2 qoralama | `_t2_summa_paket_kesh_v1` (rahbar paneli bilan bir xil) |
| F-3 siz aktlar summasi | `_t2_summa_paket_v1(..., 'aktlar', ...)`, obyekt bo'yicha bir chaqiruv |
| Buyurtmachi qarzi | `t2_qarz_svod_v1` (Qarzdorlik sahifasi bilan bir xil) |
| Subpudrat avansi | `t2_qarzdorlik_royxat_v1` dagi manfiy qarz |
| Haqiqiy xarajat va foyda | `t2_rahbar_pult_pnl_v1` («Real foyda» paneli bilan bir xil) |
| Miqdor x narx | `_t2_sklad_summa_v1` |
| Ayirish, yaxlitlash | `_t2_pul_farq_v1`, `_t2_pul_yaxlit_v1`; ekranda `lib/hisob-yadro` |

Qoldiq material narxi: qolgan miqdor eng oxirgi kirimlardan deb olinadi va o'sha kirimning haqiqiy narxida baholanadi.
Yoshi ham shu kirimlarning eng eskisidan sanaladi. O'rtacha narx formulasi kiritilmadi.

## 4. Noma'lum qoidasi

- Narxi yo'q kirim: summaga kirmaydi, «yana N ta material narxsiz» deb yoziladi.
- Xarajat to'liq emas: obyekt foydasi noma'lum, nima yetishmasligi aytiladi. Zararli deb ham, foydali deb ham sanalmaydi.
- F-2 umuman yo'q (tasdiqlangan akt yo'q): bu 0, chunki aniq ma'lum. Akt bor, summasi yo'q: noma'lum.
- Shartnomada aktga bog'lanmagan sotuv F-3 bo'lsa: shu shartnomaning F-3 siz aktlari «aniqlab bo'lmaydi» deb alohida sanaladi.
- F-3 larda QQS foizi har xil bo'lsa: qarzning QQS siz qiymati noma'lum, QQS bilan ko'rsatiladi.
- Subpudrat to'lovida QQS foizi yozilmaydi: avans «QQS bilan» yorlig'i bilan alohida turadi.
- ESF holati faqat belgilangan F-3 lar uchun aytiladi; belgilanmagani «yuborilmagan» deb da'vo qilinmaydi.
- Namuna obyektlar kompaniya raqamiga kirmaydi.

## 5. Bir marta hisoblash

`t2_kesh_pul_qotgan_v1` va `t2_kesh_pul_zarar_v1` natijani `t2_hisob_kesh` da saqlaydi. Kalit: kompaniya jurnali va oqimi,
obyekt keshi holati, hisob kodi xeshi, bugungi kun. Oldin oqimga yozilmagan uch manba (keyin qo'yilgan narx, qarz asosi,
ombor harakati) uchun yengil trigger bor. Ruxsat har safar keshdan oldin tekshiriladi.

`t2_forma3_akt` bog'lanishi kompaniya ustunisiz, shuning uchun uning soni va oxirgi raqami kalitga alohida qo'shiladi.

## 6. Kim ko'radi

`financial.read` va Qarzdorlik sahifasidagi rollar. Buyurtmachi va prorab ko'rmaydi: bu yerda kompaniyaning tannarxi bor.

## 7. Egasi hal qiladigan savollar

1. Foydaning uch ta'rifi bor: bu yer va «Real foyda» (F-2 - xarajat), buxgalteriya jurnali, «Foyda / zarar» tabi. Bittasi asosiy bo'lsinmi?
2. Subpudrat to'lovlarida QQS foizi yozilsinmi? Yozilsa, avans ham QQS siz yig'indiga kiradi.
3. Obyektlar orasida material ko'chirish hujjati yo'q. Chiqim va kirim qilib yozilsa, material «yangi olingan» ko'rinadi. Alohida tur kerakmi?
4. «Real foyda» hisobi olingan materialning hammasini xarajat deb oladi, omborda turgani ham kiradi. Shuning uchun katta zaxira olgan obyekt vaqtincha zararda ko'rinadi (misolda «A» ning 225 i hali omborda). Xarajat faqat M-29 bo'yicha sanalsinmi? Bu ta'rif `t2_rahbar_pult_pnl_v1` da o'zgaradi, ikkala ekran birga yangilanadi.
