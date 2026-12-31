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
  Kelishuv, zanjir, sub akti, uning taqdim nusxasi, oylik xulosa, to'lov holati va boshqaruv ro'yxati — hammasi `_t2_tomon_pul_korinadi` bilan.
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
Ushlanma QQS siz, to'lov va avans QQS bilan bo'lgani uchun ular bir-biridan ayirilmaydi: «hozir to'lanadigan sof summa» egasi qarorini kutadi (§8).

## 7. Egasi hal qilgan (26 va 28.12.2026)

To'lov buyurtmachi to'loviga bog'liq emas; har bo'g'inda o'z QQS i; akt summasi F-2 dan; material avtomatik ushlanmaydi; genpodryad ushlanmasi yo'q; imzodan keyin faqat qo'shimcha kelishuv; ortiq hajm to'xtatiladi; subpudratchi koeffitsientni va smeta narxini ko'rmaydi.

## 8. Egasidan kutilayotgan qarorlar

1. **Ushlanma bazasi.** Akt summasining QQS siz qismidan (hozir shunday) yoki QQS bilan? Javobsiz sof to'lanadigan summa chiqarilmaydi.
2. **Subpudratchi avansi.** Har aktdan shartnomadagi foiz bo'yicha hisobga olinadimi? Hozir faqat avans summasi ko'rinadi.
3. **Eng ko'p daraja** 4 tami?
4. **Bosh pudratchi pastdagi kompaniyalar nomini** (narxsiz) obyektga kirish va xavfsizlik uchun ko'radimi? Hozir ko'rmaydi.
5. **Subpudratchi prorabi** kelishilgan narx, ushlanma va avansni ko'radimi? Hozir `prorab` rolida `narx.read` bor, shuning uchun ko'radi.

Ma'lum cheklov: bo'lib berilgan qatorni eski «tez topshirish» (`t2_sub_topshir_v1`) `QATOR_BAND` deb rad etadi, bo'lish kelishuv orqali qilinadi.

## 9. Sinov

`supabase/tests/sub-zanjir-oyna-pglite.mjs`: 5 kompaniya (A-B-C-D-E), kasr hajmlar, qayta yuborish va qabul, tuzatish, halqa va chuqurlik, qatorni bo'lish, qo'shimcha kelishuv, hamma o'qish funksiyasida narx va nom siri, ushlanma.
