# Kim kechiktiryapti, material smetaga qanchalik mos, bu oy nima kerak

Direktorning uchta savoliga uchta ko'rinish (Moliya bo'limidagi uchta varaq). Har biri avval bitta gap bilan xulosa aytadi,
keyin raqam, oxirida bitta ish. [PUL_VA_ZARAR.md](PUL_VA_ZARAR.md) va [TAMINOT_NAZORAT.md](TAMINOT_NAZORAT.md) davomi.
Hamma nom va raqam **to'qima**; misollar pglite testida ham tekshiriladi.

## 1. Avval jarayon: ish qayerda to'xtaydi

```
topshiriq -> ish -> fakt -> F-2 -> tekshirish -> tasdiq -> F-3 -> buyurtmachi to'laydi
zayavka -> tasdiq -> xarid -> yetkazildi -> yetkazuvchiga to'lov -> M-29 (PTO -> MJSH -> buxgalter)
hujjat -> imzo qadamlari          biz yuborgan paket -> qarshi tomon ko'rib chiqadi
```

Har o'qda ish kimdadir turibdi. Tizimda bu odam yoki rol yozilgan bo'lsa ko'rsatiladi, yozilmagan bo'lsa
«javobgar yozilmagan» deyiladi: **aybdor taxmin qilinmaydi**.

### Qachon «kechikdi» deymiz

Muddat yozilgan bo'lsa: bugun muddatdan o'tgan. Yozilmagan bo'lsa: shu bosqichda odatdagi kundan ko'p turgan.
Odatdagi kunlar **taklif** (egasi tasdiqlashi kerak); server javobida ham, ekranda ham ko'rinadi.

| Bosqich | Kimda | Odatdagi kun |
|---|---|---|
| Topshiriq bajarilmagan | ijrochi | 14 |
| Bajarilgan topshiriq qabul qilinmagan | topshiriq bergan odam | 3 |
| Murojaat yoki predpisaniye ochiq | ijrochi kompaniya | 7 |
| Hujjat imzoda | navbatdagi rol yoki kompaniya | 3 |
| Yuborilgan paket ko'rilmagan | qabul qiluvchi kompaniya | 5 |
| M-29 tasdiqda | PTO / MJSH / buxgalter | 3 |
| F-2 tekshirish yoki tasdiqda | tekshiruvchi / tasdiqlovchi | 5 |
| Zayavka tasdiqlanmagan | zayavka tasdiqlovchi | 2 |
| Zayavka bo'yicha xarid yo'q | ta'minot | 7 |
| Olingan material kelmagan | yetkazuvchi | 7 |
| Kelgan materialga to'lanmagan | buxgalter | 14 |
| Ish bajarilgan, F-2 yo'q | PTO | 31 |
| F-2 bor, F-3 yo'q | buxgalter | 10 |
| F-3 to'lanmagan | buyurtmachi | 30 |

Oxirgi uchtasining summasi va sanasi `t2_pul_qotgan_v1` dan olinadi: «Pul qayerda qotgan» bilan bir xil raqam.
U eng katta besh obyektni nomi bilan beradi; qolganlari soni alohida aytiladi.

### Misol

| Ish | Muddat yoki yosh | Natija |
|---|---|---|
| Karimda topshiriq, muddati 10 kun oldin o'tgan | muddat | 10 kun kechikkan |
| Karimda topshiriq, muddatsiz, 5 kun oldin berilgan | 14 kun | vaqtida |
| Zayavka 6 kundan beri tasdiqlanmagan | 2 kun | 4 kun kechikkan |
| Beton 3 kun oldin kelishi kerak edi | muddat | yetkazuvchi 3 kun kechiktirgan |
| «A» da 120 lik ish, 40 kundan beri F-2 yo'q | 31 kun | PTO 9 kun kechikkan |
| Buyurtmachi 112 to'lamagan (QQS bilan), 45 kun | 30 kun | 15 kun kechikkan |

> 5 kishi yoki tomonda 5 ta ish kechikyapti. Eng uzoq: buyurtmachi, 15 kun.

Tartib: eng uzoq kechikkan birinchi. Odamlarga ball yoki reyting qo'yilmaydi.

## 2. Smeta va haqiqat: material

Har obyekt va material bo'yicha to'rt miqdor:

| Miqdor | Manba |
|---|---|
| Smetada | amaldagi versiya qatorlari, `_t2_fakt_olchov_v1` (`smeta_hajm`) |
| Bajarilgan ishga norma | o'sha funksiya (`fakt_hajm`) |
| Olingan | ombor kirimi + markaziy ombordan shu obyektga berilgani |
| Hisobdan chiqarilgan | obyekt chiqimi (M-29) |

Storno va to'liq bekor qilingan yozuvlar kirmaydi (`lib/ombor-moslash/hisobot.ts` qoidasi). Boshqacha yozilgan nomlar
faqat tasdiqlangan lug'at (`t2_ombor_lugat`) orqali birlashtiriladi.

### Misol («A» obyekt)

Beton ishi 100 m3, norma 1,02; bajarilgani 50 m3.

| Material | Smetada | Norma | Olingan | Chiqarilgan | Xulosa |
|---|---|---|---|---|---|
| Beton | 102 | 51 | 60 (narxi 55) | 56 | normadan 5 ko'p sarflangan: 275 |
| Armatura | 10 | 5 | 12 (narxi 900) | 3 | smetadan 2 ko'p olingan: 1 800; 2 tasi hisobdan chiqarilmagan: 1 800 |
| Gips | 20 | 0 | 30 (narxsiz) | 0 | smetadan 10 ko'p olingan, summasi noma'lum |
| Sement | 5 т | 0 | 100 кг | 0 | birligi boshqa, solishtirilmadi |
| Bo'yoq | yo'q | | 4 | 0 | smetada topilmadi |

5 foizdan kichik farq aytilmaydi (Ta'minot nazoratidagi chegara bilan bir xil). Farq obyektdagi oxirgi haqiqiy kirim narxida
baholanadi; narx yo'q bo'lsa summa **noma'lum**. Ro'yxatlar bir-biriga qo'shilmaydi: bitta material ikkitasida turishi mumkin.
Chiqim bor-u fakt yozilmagan material «ortiqcha sarf» deb hisoblanmaydi, alohida ro'yxatda turadi.

### Arzon yopilgan F-2 qatorlari

Egasining asosiy savoli: F-2 da material smeta narxida yopilgan, haqiqiy kirim narxi esa undan qimmat.
Bu hisob «Ta'minot nazorati» da bor (server: `t2_kesh_pul_yopilgan_narx_v1`). Bu yerda **o'sha funksiya va o'sha kesh** ishlatiladi, ikkinchi formula yo'q.
Narxsiz kirimlar tekshirilmagan bo'lib qoladi va soni aytiladi.

## 3. Bu oy nima kerak

1. Grafik: `t2_grafik_reja_v1` ma'lumoti va yagona formula `lib/grafik/reja.ts` (`grafikHisobla`).
2. Har razdelning **qolgan** ishidan shu oy oxirigacha tushadigan ulush: bugundan oy oxirigacha bo'lgan ish kunlari /
   bugundan razdel tugashigacha bo'lgan ish kunlari. Muddati o'tgan razdelning qolgani to'liq olinadi va «kechikkan» deb belgilanadi.
3. Kerak = (smeta hajmi - bajarilgan hajm) x ulush.
4. Olish kerak = kerak - ombordagi qoldiq - yo'ldagi xarid (manfiy bo'lsa nol). Qoldiqdan bajarilgan ishga norma bo'yicha
   ketgan, lekin hali M-29 qilinmagan material ham ayriladi.
5. Narx: `t2_narx_joriy_v1`; topilmasa smeta narxi olinadi va soni aytiladi. Ish haqi va texnika smeta narxida.
6. Pul tomoni: buyurtmachi qarzi `t2_pul_qotgan_v1` dan. Bu **kutilayotgan** pul, kelishi va'da qilinmaydi.

### Misol

«A» razdeli: qolgan beton 51, shu oyga ulush 0,5. Kerak 25,5; omborda 60 - 56 = 4; olish kerak 21,5 x 55 = 1 182,50.
Sement: 5 x 0,5 = 2,5, haqiqiy narxi yo'q, smeta narxida 2,5 x 20 = 50. Gips va armatura omborda yetarli. Material jami **1 232,50**.
Ish haqi: qolgan 100 soat x 0,5 x 2 = 100. Yetkazuvchiga 30 qarz. Jami 1 362,50, buyurtmachi qarzi 100 (QQS siz).

> Shu oy oxirigacha 1 362,50 so'm kerak. Buyurtmachi qarzini to'liq to'lasa ham 1 262,50 so'm yetmaydi.

Bank qoldig'i, ustama xarajatlar va soliq bu hisobga kirmaydi; ekranda shunday yozilgan.

## 4. Noma'lum qoidasi

- `null` = noma'lum, hech qachon nol emas. Narxsiz, kategoriyasiz, birligi mos kelmagan qatorlar soni ekranda.
- Grafigi yo'q (boshlanish sanasi yoki mehnati yo'q) razdellar nol deb olinmaydi: «hisobga kirmadi» deb sanaladi.
- Hamma summa QQS siz. Buyurtmachi qarzi QQS bilan keladi, `hisob-yadro` bilan ajratiladi; foizi noma'lum shartnoma chetda qoladi.
- «Bu oy»da biror narx yoki grafik yetishmasa summa «kamida» deb yoziladi va «yetadi» deb va'da qilinmaydi; shartnomada QQS foizi
  yetishmasa «yetmaydi» ham deyilmaydi.
- Bekor va namuna obyektlar kirmaydi.

## 5. Tezlik

Natija `t2_hisob_kesh` da: manba o'zgarmaguncha qayta hisoblanmaydi. Yangi trigger va jadval yo'q; oqimga yozilmaydigan
manbalar (topshiriq, imzo qadami, xarid, narx kuzatuvi) kesh versiyasiga imzo bo'lib kiradi, shuning uchun ular boshqa og'ir
keshlarni bekor qilmaydi. Grafik obyektma-obyekt keshlanadi: birinchi ochilishda server 15 soniyada ulgurganini beradi,
sahifa qolganini o'zi davom ettiradi. Prod'da vaqt hali **o'lchanmagan**.

## 6. Egasiga savollar

1. 1-bo'limdagi odatdagi kunlar to'g'rimi?
2. F-2 ni tekshiruvchi va tasdiqlovchi, zayavkani tasdiqlovchi aniq kim? Tizimda faqat bosqich bor, ism yo'q.
3. «Bu oy» oy oxirigacha. Oyning oxirgi haftasida keyingi oyni ham ko'rsatish kerakmi?
