# Ta'minot nazorati

Egasi savoli (23.12.2026): «10 mingdan olingan narsa: 12 oylik kirim narxini ko'rib, aldashyaptimi yoki narx rostdan shunaqami, tizim o'zi aytsin». Ikkinchi, asosiy savol: 4 yildan beri qurilayotgan obyekt har yil va kvartal katalog narxida qayta narxlanadi, haqiqiy narx esa boshqa. Tizimda haqiqiy narx harakati yo'q.

Sahifa: `/admin/taminot-nazorat`, Asboblar → Ombor → «Ta'minot nazorati».

## 0. Haqiqiy narxning yagona yo'li

```
Kirim formasi (t2_ombor_prixod_v3) ─────────────┐
Ombor hisoboti, tuzatish (t2_ombor_narx_qoy_v1) ┤
Keyin narxlash, 1C / Excel, ESF, shartnoma      ├─► _t2_haqiqiy_narx_kirim_v1 ─► t2_narx_kuzatuv ─► narx dinamikasi keshi, Jarvis, MCP
   (t2_haqiqiy_narx_yoz_v1, 1..200 qator)       │        (bitta ichki yadro)      (yagona o'qish qatlami)  ├► Ta'minot nazorati, Narx harakati
Eski narxlar (t2_haqiqiy_narx_toldir_v1) ───────┘                                                          └► F-2 signali, arzon yopilgan ishlar
```

1. Har narx bilan QQS holati (`nds_siz` / `nds_bilan` / `nomalum`), manba turi, hujjat raqami va sanasi yoki manba id, kim yozgani va `operation_id` saqlanadi. QQS holati hech qachon taxmin qilinmaydi.
2. Ishonchni server qo'yadi: aniq nom va birlik — `kuzatilgan`; odam tasdiqlagan, QQS holati va hujjati bor — `tasdiqlangan`; 3 oylik oynadan olingan — `taxminiy`.
3. Bitta kirimda bitta amaldagi kuzatuv. Bor narx almashmaydi; faqat `taxminiy` narx kuchlirog'iga almashadi, eskisi `bekor` holatida qoladi.
4. Moslash qoidasi kodda (`lib/taminot-nazorat/bir-c.ts`), skriptda emas.
5. Storno qilingan yoki ombor tuzatishi bilan bekor qilingan kirimning narxi hisobga kirmaydi (`c11_storno_of_id`, bo'lmasa `c11_juft_id`; egasi qarori 23.12.2026).
6. O'qiydigan ekranlar faqat `t2_narx_kuzatuv` dan o'qiydi. `t2_ombor_narx_keyin` — ombor hisobotlari uchun QQS siz nusxa; QQS holati noma'lum narx unga yozilmaydi. Jadvalga faqat ombor domenining o'z yozuvchisi `_t2_ombor_narx_keyin_yoz_v1` yozadi (audit bilan); narx yadrosi uni chaqiradi.

Migratsiya: `20270214009000_t2_haqiqiy_narx_v1` (fayl, hech qayerda qo'llanmagan). Usiz narx yozilmaydi: shlyuz `MIGRATSIYA_YOQ` qaytaradi va ekran buni aytadi.

## 1. Jarayon xaritasi: haqiqiy narx qayerda tug'iladi va nega tizimga kirmaydi

23.12.2026 dagi prod o'lchovi (koordinator, faqat o'qish): `t2_sklad_harakat` da 9 108 harakat, birortasida narx yo'q edi (keyin 9 103 kirimdan 1 767 tasiga bitta 1C hisobotidan `t2_ombor_narx_keyin` orqali narx qo'yildi, 7 335 tasining nomi 1C da topilmadi); `t2_zayavka_xarid`, `t2_narx_kuzatuv`, `t2_narx_indeks`, `t2_narx_davr` bo'sh. Ya'ni narx dinamikasi mexanizmi bor, lekin unga hech qachon ma'lumot tushmagan.

| Narx tug'iladigan joy | Odatda kimda | Eng kam mehnat bilan qayerda beradi |
| --- | --- | --- |
| Ta'minotchi yuk xati va hisob-fakturasi (ESF) | Buxgalter (1C / soliq kabineti), nusxasi ta'minotchida | Excel ro'yxat: «Narxsiz kirimlar» → «Excel'dan olish» |
| Ta'minotchi bilan shartnoma, spetsifikatsiya | Rahbar, snabjenets | Guruhga bitta narx: material + ta'minotchi + oy |
| Naqd xarid cheki | Snabjenets, prorab | Ombor «Kirim» formasida jami summa |
| Subpudratchi akti (materiali bilan) | PTO, buxgalter | Ombor kirimi emas. Bu sahifaga kirmaydi |

Qaysi odamda nima borligi umumiy amaliyotdan yozildi. Aniq kompaniyada tekshirilmagan.

### `t2_sklad_harakat` ga yozadigan yo'llar

| Yo'l | Ekran | Narx maydoni | Nega bo'sh |
| --- | --- | --- | --- |
| `c11_warehouse_receipt_v1` (Excel «Приход» importi) | Ombor → kirim importi (`PrixodKitobPreview`) | Yo'q | Import ustunlarida narx umuman yo'q; ekranning o'zi «Narx va summa hozircha noma'lum» deydi. Obyekt ham yozilmaydi |
| `ombor_prixod_sinxron_v1` (kitob sinxroni) | Fon | Yo'q | Manbada narx o'qilmaydi |
| `t2_ombor_prixod_v3` (eski v2, v1) | Ombor «Kirim» formasi, matn/ovoz, Telegram | Bor, ixtiyoriy | Ixtiyoriy bo'lgani uchun to'ldirilmagan. Endi QQS holati aniq so'raladi, hujjat raqami ham saqlanadi |
| Hujjatdan to'ldirish (AI o'qish) | Ombor «Kirim» | Bor | Faqat hujjatda miqdor × narx = summa bo'lsa QQS siz deb olinadi |
| `t2_ombor_narx_qoy_v1` (narxni keyin qo'yish) | Ombor hisoboti, «Narx qo'yish» | Bor, bittalab | Minglab kirimga amalda imkonsiz. Kuzatuvga yozmas edi, migratsiyadan keyin yozadi (QQS holati `nomalum`) |
| `t2_skladga_yozish` | `KirimKunlikForm` (hech qayerga ulanmagan) | Yo'q | — |
| Zayavka → «Sotib oldim» → «Keldi» | `/admin/xarid` | Bor | Bu yo'l prod'da ishlatilmagan. Xato kirim «Kirimni bekor qilish» bilan qaytariladi (2.1) |
| `c11_markaziy_berdim_v1`, `t2_omborchi_berdim_v1` | Markaziy ombordan obyektga berish | Yo'q | Xarid emas, ichki ko'chirish. Hisobdan chiqariladi |
| `t2_m29_chiqim_v1`, storno | M-29, tuzatish | Yo'q | Xarid emas |
| Android ombor ilovasi | `/api/ombor-buyruq` orqali | Yo'q | Kotlin ekranlarida narx maydoni topilmadi |

Xulosa: narxning yo'qligi intizom muammosi emas. Kirimlarning asosiy qismi keladigan import narxni o'qimaydi, keyin qo'yish esa faqat bittalab.

## 2. Bor narsalar (inventar) va ulardan foydalanish

| Nima | Qayerda | Bu yerda |
| --- | --- | --- |
| Kirimlar | `t2_sklad_harakat`, `/api/sb` | Asosiy manba |
| Haqiqiy narx | `t2_narx_kuzatuv` | Yagona narx manbai. Yangi o'quvchi: `/api/sb` ro'yxatiga qo'shildi (a'zolik + `narx.read`) |
| Storno mantiqi | `lib/ombor-moslash/hisobot.ts` | O'zi ishlatiladi |
| Nom va birlik normallashtirish | `lib/ombor-moslash/moslash.ts`, `lib/ombor-import/birlik.ts` | O'zi ishlatiladi |
| Narx dinamikasi (smeta narxi, qoldiq hajm) | `docs/architecture/NARX_DINAMIKASI.md`, `t2_narx_dinamika` keshi | Smeta narxi va qoldiq shu paketdan; `t2_qator` qayta o'qilmaydi |
| Narx kuzatuvi yozuvchisi | `t2_narx_kuzatuv_yoz_v1` | Yadro faqat shu orqali yozadi |
| Tasdiqlangan nomlar | `t2_ombor_lugat` | Smetadagi boshqacha yozilgan nomni F-2 signalida kirimga bog'laydi. 1C juftlari bu yerga yozilmaydi: ombor formasidagi nomlarni o'zgartirib yuborardi |
| Narx manbalari (katalog) | `t2_narx_manba_royxat`, `t2_narx_manba_qator` | «Katalog» chizig'i: faqat yil, kvartal va «QQS siz» belgilangan manba. 1C fayli ham shu yerga `faktura` turi bilan yoziladi |
| Narx anomaliyasi | `narx-anomaliya` (20270212012200) | Smeta ichidagi shubhali narx, boshqa savol. Aralashtirilmadi |
| Takliflar solishtiruvi, tender | `taklif_solishtirma` | Xariddan oldingi bosqich; hozircha ulanmagan |
| Smeta/fakt material solishtiruvi | PR 1150 | Miqdor savoli; hozircha ulanmagan |

### 2.1. Xarid kirimini qaytarish va zanjir (`20270303131000`, hech qayerda qo'llanmagan)

- `t2_zayavka_xarid_storno_v1` (`warehouse.receive`, sabab majburiy): «Keldi» ning teskarisi bitta tranzaksiyada. Teskari harakat, obyekt qoldig'i, kirish nazorati, so'rovning yetkazilgan miqdori va holati qaytadi; xarid yana `olindi`. Asl harakat o'chirilmaydi, qaytarilgan kirimlar `t2_zayavka_xarid.storno_tarix` da turadi. 0-bo'lim 5-qoidasiga ko'ra shu kirimning amaldagi narx kuzatuvi ham bekor bo'ladi.
- Kam kelgan xaridning yetishmagani boshqa xarid bilan olingan bo'lsa, qaytarilgan xarid miqdori so'rovning qolganigacha tushadi (avvalgisi `storno_tarix.xarid_miqdor` da): kutilayotgan jami so'ralgandan oshmaydi.
- `t2_zayavka_xarid_tolov_bekor_v1` (`accounting.write`, sabab majburiy): «To'landi» belgisini qaytaradi, pul yozuvi yaratmaydi va o'chirmaydi. To'langan xarid kirimi qaytarilmaydi (`TOLANGAN`): avval buxgalter belgini qaytaradi. Ro'yxat: `t2_zayavka_tolangan_v1`.
- Korzinka: qaytarilgan kirim `t2_korzinka` da ko'rinmaydi, tiklanmaydi va butunlay o'chirilmaydi; xaridga bog'langan faol kirim korzinkaga tashlanmaydi. Qoida bazada (`t2_sklad_harakat` trigger), shlyuz faqat gapini aytadi.
- Rad etiladi: to'langan, qoldiq yetmaydi, oy yopiq, qarz yoki provodka bor, ish jurnali yoki laboratoriya protokoli bog'langan, moddiy javobgar shaxs tasdiqlagan, so'rov yopilgan. Har birida keyingi qadam `lib/xarid-storno.ts` da.
- `t2_zayavka_zanjir_v1` (faqat o'qish): smeta qatori → xarid / buyurtma → ombor kirimi → M-29. Faqat yozilgan bog'lar; nomdan taxmin yo'q, yo'q bo'g'in `null`. M-29 smeta qatori bo'yicha ko'rinadi: qaysi kirimdan sarflangani bazada yozilmaydi.
- `t2_zayavka_qator_bogla_v1` (`procurement.write`): so'rovni smeta qatoriga ixtiyoriy bog'lash (`t2_erp_taminot.smeta_qator_id`). Smeta o'zgarmaydi.

### 2.2. Yetkazuvchiga qaytarish, omborchi kirimi, kechikish (`20270303132000`, hech qayerda qo'llanmagan)

- `t2_yetkazuvchiga_qaytar_v1` (`document.write` va `fakt.write`, `quality.inspect` yoki `quality.decide` dan biri; buyurtma kirimida `t2_buyurtma_qator.qabul_miqdor` ham qaytarilganiga kamayadi): kirish nazoratida rad etilgan partiya dalolatnoma (`ВП-n`, `t2_yetkazuvchi_qaytarish`) bilan qaytariladi. Bitta tranzaksiyada: qoldiq kamayadi (sarf emas), asl kirim `bekor` bo'lib qolganiga yangi kirim qatori yoziladi, so'rov yana ochiladi. Avval «Qaytarildi» faqat karantinni yechardi, mol qoldiqda qolardi.
- Xarid: to'lanmagan bo'lsa to'lanadigan miqdor omborda qolganiga tushadi (narx va hisob formulasi o'zgarmaydi); hammasi qaytsa xarid `bekor`. To'langan bo'lsa to'langan miqdorga tegilmaydi: dalolatnomada va «To'langan xaridlar» da belgi turadi, pulni qaytarib olish buxgalterniki.
- Markaziy ombor kirimi mavjud `t2_ombor_tuzat_v1` orqali tuzatiladi. Dalolatnoma o'zgarmaydi va o'chmaydi; qaytarilgan kirim korzinkadan tiklanmaydi, uning xaridida «Kirimni bekor qilish» yopiq (`QAYTARISH_BOR`).
- Rad etiladi: qoldiq yetmaydi, oy yopiq, qarz yoki provodka bor, ish jurnaliga bog'langan, moddiy javobgar tasdiqlagan, mol obyektga markaziy ombordan berilgan.
- `t2_ombor_zayavka_keldi_v1` (ombor kirimi ruxsati): omborchi qabul qilgan kirim so'rovning yetkazilganiga tushadi. Miqdor ekrandan emas, kirim yozuvidan olinadi; bir kirim bir marta; birlik boshqa bo'lsa qo'shilmaydi.
- `t2_yetkazish_kechikish_v1` (har kuni 08:10, `pg_cron`): muddati oxirgi 7 kunda o'tgan so'rov (`required_date`), buyurtma (`shart.oyna_gacha`) va yuk (`kerak_vaqt` yoki `sana_gacha`) bo'yicha bir martadan bildirishnoma. Muddat surilsa, yangisi o'tganda yana bir marta.

## 3. Narx kiritish

Tamoyil: bir marta kiritiladi, qolganini tizim qiladi.

- **Yangi kirim.** Birlik narxi yoki jami summa (birlik narxi = summa / miqdor). QQS holati aniq tanlanadi, tanlanmasa ekran kirim narxsiz hisoblanishini aytadi. Ta'minotchi hujjati raqami va sanasi ixtiyoriy.
- **O'tgan kirimlar.** «Narxsiz kirimlar» material + ta'minotchi + oy bo'yicha guruhlangan. Bitta narx guruhning hammasiga yoziladi.
- **1C hisoboti: saqlangan manba yoki yangi fayl.** Yangi fayl `faktura` turidagi narx manbai bo'lib saqlanadi (asl fayl arxivda). Ustunlar: material, birlik, sana, ta'minotchi, narx (yoki summa va miqdor). Ikki qatorli sarlavha va KK.OO.YY sana o'qiladi, birinchi varaq olinadi.
  - Moslash yo'nalishi: **narxsiz kirim nomi → 1C pozitsiyasi**. Bitta pozitsiyaga ko'p kirim nomi tushishi mumkin. Ko'p kirimli nomlar birinchi chiqadi.
  - Nom va birlik aniq mos yoki avval tasdiqlangan: o'zi bog'lanadi. Aks holda o'xshash nomga taklif; o'lcham yoki marka raqami farq qilsa taklif yo'q. Birdan tasdiqlashga faqat ball ≥ 0,75 bo'lgani tushadi: odatda har so'zi mos yoki qisqartma («медн.» = «медный»). O'xshashlarini birdan tasdiqlash, topilmaganini shu birlikdagi 1C nomlaridan qidirib bog'lash mumkin. Tasdiqlanmagani yozilmaydi.
  - Tasdiqlangan juft kompaniya bo'yicha `t2_narx_nom_juft` da saqlanadi (narx yozilmasa ham) va keyingi yuklashda o'zi bog'lanadi; kuzatuvdagi `asl_nom` ham ishlayveradi. Ombor lug'atiga (`t2_ombor_lugat`) yozilmaydi. Migratsiya `20270217110000` (fayl, qo'llanmagan) bo'lmasa faqat kuzatuv xotirasi ishlaydi va ekran buni aytadi.
  - Taklif sababi ko'rsatiladi: standart raqami (ГОСТ/ТУ) yozilishi, so'z tartibi yoki o'lcham belgisi, qisqartma, o'xshash so'zlar. Ikkala nomda standart raqami yozilib, farq qilsa taklif yo'q.
  - **Har kirim bo'yicha hisobot** (sana, hujjat raqami, miqdor deyarli hamma qatorda) o'zi taniladi: 92 kun ichida avval hujjat raqami teng, keyin 7 kun ichida miqdori teng, keyin 7 kun ichida, keyin miqdori teng faktura. «Sanaga qaramaslik» bunda taklif qilinmaydi.
  - Yozishdan oldin: aniq mos / 3 oy ichida / noaniq / topilmadi soni.
  - `t2_haqiqiy_narx_toldir_v1` (yangi ta'rifi shu migratsiyada): QQS siz manba berilsa, o'rtacha narx (shu material narxlarining eng kichigi va eng kattasi orasida) ham QQS siz deb yoziladi. Ilgari yozilgan kuzatuvlar o'zgarmaydi.
  - **Oddiy qoida (bundan keyingi yuklashlar).** Eng yaqin sanali faktura: 7 kun ichida — aniq (nomini odam tasdiqlagan bo'lsa «tasdiqlangan»), 92 kungacha yoki sanasiz — `taxminiy`, undan uzoq — yozilmaydi. Ta'minotchisi boshqa faktura olinmaydi. Kirimga tushmagan sanali faktura qatorlari alohida kuzatuv bo'ladi.
  - **«Sanaga qaramaslik» (eski davr hisoboti).** Sana va ta'minotchi to'smaydi, o'z ta'minotchisi va yaqin sana bo'lsa o'sha afzal. Hamma narx `taxminiy`: bu davr o'rtachasi, kirimning o'z narxi emas. Faktura kuzatuvi yozilmaydi. Qatorlarining yarmidan ko'pi sanasiz manbada o'zi yoqiladi.
  - Ikki rejimda ham ikki xil narx teng da'vo qilsa hech biri yozilmaydi, soni ko'rsatiladi.
- **QQS.** Uchta tanlov: siz, bilan, bilmayman. «QQS bilan» yagona stavka (12%) bilan QQS siz ga keltiriladi, xom qiymat ham saqlanadi.
- **Eski narxlar.** `t2_haqiqiy_narx_toldir_v1` bor `t2_ombor_narx_keyin` qatorlarini kuzatuvga ko'chiradi: ishonch `taxminiy`, izohda «1C davr o'rtacha narxi: nakladnoyning o'z narxi emas». `p_manba_id` berilsa QQS holati manbadan olinadi, lekin faqat narxi va birligi shu manbada haqiqatan bor qatorlar uchun; berilmasa `nomalum`. Avval manba bilan, keyin qolganiga manbasiz chaqiriladi. Qayta chaqirish xavfsiz; `qoldi = 0` bo'lguncha takrorlanadi. Yozilmagan qatorlar bo'lsa javobdagi `xatolar` sababini aytadi: `{"kod yoki SQLSTATE: cheklov": soni}` (20270215130000 dan keyin).
- **Bitta QQS qoidasi.** QQS holati noma'lum narx QQS siz narx bilan solishtirilmaydi. Har materialda ko'proq uchragan guruh olinadi (teng bo'lsa QQS siz), qolgani hisobdan chiqadi va soni ekranda aytiladi.

Hali ekrani yo'q: ESF va shartnoma narxini shu yo'lga yozish (server qabul qiladi). Android formasida yangi maydonlar yo'q.

## 4. Xulosa qoidasi

Hisob serverda: `20270219120000_t2_taminot_nazorat_v1` (fayl, hech qayerda qo'llanmagan). Sayt, Windows va Android ilovasi, Jarvis va MCP shu bitta natijani o'qiydi. Brauzerdagi eski hisob `lib/taminot-nazorat/etalon.ts` da tenglik testi uchun qoldi (`supabase/tests/taminot-nazorat-pglite.mjs`). Hozircha yagona ilova iste'molchisi `lib/real-tannarx/narx.ts` («Narx va tannarx»): u ham serverga o'tishi kerak. Chegaralar o'zgarsa ikkalasida va `lib/taminot-nazorat/hisob.ts` dagi `QOIDA` da birga o'zgaradi.

| Funksiya | Nima beradi |
| --- | --- |
| `t2_kesh_pul_taminot_v1` | Materiallar va ta'minotchilar xulosasi, qamrov, ortiqcha to'langan, narxsizlik sababi |
| `t2_kesh_pul_taminot_material_v1` | Bitta material: kirimlar, oylik jadval, to'rt narx |
| `t2_kesh_pul_yopilgan_narx_v1` | Tasdiqlangan F-2 larda haqiqiy narxdan arzon yopilganlar |
| `t2_kesh_pul_f2_narx_v1` | F-2 signali: saqlangan akt (`p_akt_id`) yoki tahrirdagi qatorlar |

Ilovalardagi F-2 signali saqlangan aktdan o'qiladi: saqlanmagan tahrir unga kirmaydi.

Chegaralar `lib/taminot-nazorat/hisob.ts` dagi `QOIDA` da. Ular boshlang'ich qiymat: haqiqiy narx kiritilgach qayta ko'rish kerak.

1. Narxli kirim 2 tadan kam: **ma'lumot kam**.
2. Oxirgi narx shu oyda boshqa ta'minotchilar bergan medianadan ≥ 5% yuqori: **kuzatuv**, ≥ 15%: **shubhali**. Eng arzon bergan ta'minotchi va narxi aytiladi.
3. Oxirgi narx 12 oylik medianadan (kamida 3 kirim) ≥ 15% yuqori:
   - kamida 2 ta ta'minotchining har birida narx ≥ 5% oshgan bo'lsa, bu bozor, ayb emas;
   - shu oyda boshqalar ham shunday sotgan bo'lsa, ayb emas;
   - solishtirishga hech kim bo'lmasa: **kuzatuv**, ≥ 30%: **shubhali**.
4. 3 tadan kam kirim bo'lsa oldingi kirim bilan solishtiriladi va eng ko'pi **kuzatuv** bo'ladi.
5. Medianadan 5 barobar katta narx: yozishda xato bo'lishi mumkin, deb aytiladi.
6. Oldingi kirimlar o'z oyidagi boshqalardan ≥ 15% qimmat bo'lgan yoki narx smetadan ≥ 15% yuqori: **kuzatuv**.
7. Hech biri bo'lmasa: **joyida**.

Ta'minotchi: solishtirilgan kirim 3 tadan kam bo'lsa solishtirib bo'lmaydi; o'rtacha farq ≥ 10% va kirimlarining yarmidan ko'pi qimmat bo'lsa muntazam qimmat; ≥ 5% biroz qimmat; ≤ −5% arzon.

**Ortiqcha to'langan (taxmin)** = Σ max(0, narx − shu oydagi boshqa ta'minotchilar medianasi) × miqdor. Kamida **N = 5** solishtirilgan kirim bo'lsa ko'rsatiladi, aks holda «noma'lum». Ta'minotchisi, narxi yoki miqdori yo'q kirim kirmaydi.

Cheklovlar: bu statistika, isbot emas. Sifat, yetkazib berish va to'lov sharti hisobga olinmaydi. Turli birlik qo'shilmaydi, birlik koeffitsienti bilan aylantirilmaydi. Turlicha yozilgan nom boshqa material bo'lib qoladi.

### Kirim va 1C: yonma-yon, almashtirish emas

Kirim — miqdor, sana, ta'minotchi, obyekt va chiqim zanjiri. 1C manbai — narx. Tizim ikkalasini bog'laydi, kirimni o'chirmaydi va o'zgartirmaydi. Nakladnoydan kiritilgan kirimlarni butunlay 1C ma'lumotiga almashtirish quyidagilarni yo'qotadi:

- Har kirimning o'z sanasi: 1C hisobotida ko'p qatorda sana yo'q, borida ham faqat oxirgisi. 12 oylik narx harakati va «shu oyda kim arzon bergan» savoli javobsiz qoladi.
- Har kirimning o'z ta'minotchisi: hisobotda oxirgisi turadi, ta'minotchilarni solishtirib bo'lmaydi.
- Alohida miqdorlar: ko'p kirim bitta jami qatorga aylanadi, ortiqcha to'langan summa hisoblanmaydi.
- Kirimga bog'langan chiqim, obyektga berish, M-29, storno, hujjat va audit izi. Qoldiq 1C sanasidan qayta ochilishi kerak bo'ladi.
- Yutug'i: nomlar bir xil va har pozitsiyaning narxi bor. Xuddi shu natija nomlarni bog'lash bilan, yo'qotishsiz olinadi.

### To'rt narx va F-2

Material kartasida smeta, katalog, faktura va kirim narxi yonma-yon turadi; 5% dan katta farq so'z bilan aytiladi.

**F-2 signali.** Har material uchun akt oyigacha bo'lgan oxirgi 12 oydagi eng so'nggi haqiqiy narx olinadi. Zarar = (haqiqiy narx − smeta narxi) × hajm, farq 5% dan katta bo'lsa ko'rsatiladi. Faqat ogohlantirish: saqlashni to'smaydi, akt summasiga tegmaydi. **Arzon yopilgan ishlar** shu qoidani tasdiqlangan aktlarga qo'llaydi. Solishtiruv ustamasiz. Kirim narxida yetkazib berish bo'lishi mumkin, smetada u alohida turadi, shuning uchun zarar taxminiy.

## 5. Narx harakati (4 yillik obyekt)

Har smeta resursi uchun: smeta narxi, katalog narxi va haqiqiy xarid medianasi chorakma-chorak. Farq = (oxirgi haqiqiy narx − smeta narxi) × qolgan hajm. Xarid bo'lmagan chorak bo'sh qoladi, taxmin qilinmaydi. Narxi noma'lum resurslar jami farqqa qo'shilmaydi, ularning smeta bo'yicha qoldig'i alohida aytiladi va nechta kirim narx kutayotgani ko'rinadi.

Haqiqiy narx kompaniyaning hamma kirimlaridan olinadi: markaziy ombor kirimida obyekt yozilmaydi. Smeta narxi yozilgan sanaga bog'lanmagan, shuning uchun bu rasmiy qayta narxlash hujjati emas, qayerda farq kattaligini ko'rsatadigan nazorat.

Simulyatsiya: `lib/taminot-nazorat/ssenariy.ts` (sintetik 2023–2026, notekis o'sish, ikki ta'minotchi, biri qimmatlashtiradi, xaridsiz choraklar). Kutilgan natijalar testda qo'lda hisoblangan.

## 6. Tezlik

Xulosa serverda bir marta hisoblanadi va keshdan o'qiladi. Kirim, narx kuzatuvi, tasdiqlangan F-2, smeta narxi yoki lug'at o'zgarsa versiya izi o'zgaradi va keyingi o'qish qayta hisoblaydi; trigger yo'q. Ruxsat keshdan oldin tekshiriladi. Migratsiya qo'llanmagan bo'lsa sahifa «serverda hali yoqilmagan» deydi, F-2 signali ko'rinmaydi. Xom kirimlar brauzerda faqat «Narxsiz kirimlar» va «Narx harakati» bo'limlarida o'qiladi. Smeta narxi ko'pi bilan 60 obyekt uchun o'qiladi.

Yozishda ehtiyot: har kuzatuv yozuvi narx dinamikasi keshini eskirgan deb belgilaydi. Eski narxlarni ko'chirishni kam yuklamali vaqtda bajarish kerak.

## 7. Keyingi 5 ta kompaniya darajasidagi ko'rinish

| Savol | Kerakli ma'lumot | Bormi |
| --- | --- | --- |
| Pul qayerda qotib qolgan: bajarilgan, lekin akt qilinmagan; akt bor, to'lov yo'q | Fakt, F-2, F-3, to'lovlar | Jadvallar bor; to'liqligi tekshirilmagan |
| Qaysi obyekt zarar qilyapti va nega: narx, hajm yoki qo'shimcha ish | F-2, xarajat, haqiqiy material narxi | Qisman: haqiqiy narx yo'q |
| Kim kechiktiryapti: ta'minotchi, texnadzor yoki buyurtmachi | Zayavka va kirim sanasi, taqdim va imzo sanalari | Qisman: zayavka zanjiri ishlatilmagan |
| Smeta va fakt materiali hamma obyektda: qayerda ortiqcha sarf | Smeta normasi, M-29, kirim, qoldiq | Asosan bor (PR 1150 bitta obyekt uchun) |
| Shu oyda qancha material va qancha pul kerak | Ish rejasi, smeta normasi, qoldiq, haqiqiy narx | Qisman: reja va haqiqiy narx yetishmaydi |
