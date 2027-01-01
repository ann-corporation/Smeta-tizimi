# Narx va tannarx: obyekt aslida qancha turdi

Obyekt uch yil quriladi. Smetadagi narx bitta, bozordagi narx esa har oy boshqa. Bu bo'lim direktorning olti savoliga
javob beradi. [NARX_DINAMIKASI.md](NARX_DINAMIKASI.md), [TAMINOT_NAZORAT.md](TAMINOT_NAZORAT.md) va
[PUL_VA_ZARAR.md](PUL_VA_ZARAR.md) ustiga quriladi: narx yozish joyi, yetkazib beruvchi qoidasi va foyda ta'rifi o'zgarmaydi.
Hamma nom va raqam **to'qima**; shu misollar testlarda ham tekshiriladi.

## 1. Avval savollar

Misol obyekt «A», 2024 – 2026. Smetada: beton 100 m³ × 50, armatura 10 t × 800. Haqiqatda:

| Sana | Kirim | Narx | Summa | Smeta narxida |
|---|---|---|---|---|
| 05.2024 | beton 40 m³ | 50 | 2 000 | 2 000 |
| 03.2025 | beton 30 m³ | 60 | 1 800 | 1 500 |
| 08.2025 | armatura 4 t | 900 | 3 600 | 3 200 |
| 02.2026 | beton 10 m³ | 70 | 700 | 500 |
| 02.2026 | beton 5 m³ (boshqa zavod) | 65 | 325 | 250 |
| 02.2026 | bo'yoq 4 kg (smetada yo'q) | 10 | 40 | — |
| 09.2026 | armatura 2 t | yozilmagan | noma'lum | — |

06.2025 da ish haqi 500. Tasdiqlangan F-2: 06.2024 beton 10 × 55, 04.2025 beton 50 × 50, 10.2026 armatura 3 × 800.

| Direktor savoli | Javob (misolda) | Qaysi ma'lumot javob beradi | Nima yetishmaydi |
|---|---|---|---|
| 1. Obyekt menga shu paytgacha aslida qancha turdi, yil va chorak bo'yicha? | 2024: 2 000; 2025: 5 900; 2026: 1 065 va **1 ta kirim narxi noma'lum**. Jami 8 965 dan kam emas | kirimning o'z narxi (`t2_sklad_harakat`, `t2_ombor_narx_keyin`) va yozilgan xarajatlar (`t2_xarajat`) | narxsiz kirimlar; ish haqi va mashina xarajati yozilmagan obyektda faqat material ko'rinadi |
| 2. Smetaning qancha qismi oldinda va bugungi narxda qancha turadi? | narxi ma'lum qismi smetada 2 000, bugun 2 800, farq 800; 5 600 lik armaturaning bugungi narxi noma'lum | `t2_obyekt_narx_kesh` (narx dinamikasi hisobi): smeta − tasdiqlangan F-2, bugungi narx `t2_narx_joriy_v1` | bugungi narxi yo'q resurslar; ular alohida turadi, qo'shilmaydi |
| 3. Smetadan beri nima eng ko'p qimmatladi va foydamdan qancha yedi? | beton smetadan 40% yuqori. Olinganida 975 allaqachon ketgan, qolgan ishda yana 800 | 1 va 2-savol birga: olingan material (kirim − smeta narxida) + qolgan ish farqi | smeta nomi kirim nomiga mos kelmasa solishtirib bo'lmaydi, soni aytiladi |
| 4. Shu F-2 qatorida yopilgan oydagi narxda yutdimmi, yutqazdimmi? | 04.2025 beton: aktda 50, o'sha paytda 60, 500 yo'qotildi. 06.2024: aktda 55, 50 ga olingan, 50 yutildi. 10.2026 armatura: noma'lum | akt qatori narxi va shu oygacha bo'lgan oxirgi haqiqiy narx (12 oy ichida, avval kirim, keyin faktura) | oxirgi 12 oyda narx bo'lmasa xulosa yo'q |
| 5. Bu yetkazib beruvchi 12 oyda boshqalarga nisbatan qanday bergan? | 02.2026 da 70, boshqa zavod 65: 7,7% qimmat, lekin solishtirilgan kirim bitta, xulosa uchun kam | `t2_narx_kuzatuv` + kirimning yetkazib beruvchisi, shu oydagi boshqalar bilan | yetkazib beruvchi yozilmagan yoki yagona bo'lsa solishtirib bo'lmaydi |
| 6. Narx oxirgi 6 oydagidek o'ssa, obyekt oxirida nima bo'ladi? | PROGNOZ: qolgan ish farqi 800 dan qanchaga o'sadi | oxirgi 6 oy narxining oylik o'rtachasi, `prognozQur` (kamida 3 oy) | 3 oylik nuqta bo'lmasa prognoz yo'q; tugash oyini odam tanlaydi |

## 2. «Haqiqiy tannarx» nima (ekranda ham yozilgan)

**Har kirim o'zining haqiqiy narxida, kirgan oyida sanaladi. Omborda turgan material ham ichida, u alohida ko'rsatiladi.**
Unga shu obyektga yozilgan xarajatlar (ish haqi, mashina, subpudrat va boshqa) o'z sanasida qo'shiladi.

Bu yangi ta'rif emas: «Real foyda» (`t2_rahbar_pult_pnl_v1`) va «Qaysi obyekt zararda» aynan shunday hisoblaydi,
shuning uchun raqam ikki joyda ikki xil chiqmaydi. Shu jumladan:

- buxgalteriyada material xarajati yozilgan obyektda material o'sha yerdan olinadi, kirim ustiga qo'shilmaydi;
- keyin bekor qilingan (storno) kirim mavjud hisobda chiqarib tashlanmaydi. Bu yerda ham summa ichida, lekin soni va summasi
  ogohlantirishda aytiladi;
- markaziy ombordan berilgan material obyekt xarajatiga kirmaydi, soni aytiladi;
- narxsiz kirim summaga **kirmaydi**. Taxminiy narx qo'yilmaydi: yonida «N ta kirim narxi noma'lum» turadi, jami «dan kam emas» deyiladi.
- har kirim summasi tiyingacha yaxlitlanib qo'shiladi, shuning uchun ko'p qatorda «Real foyda» jamidan bir necha tiyin farq qilishi mumkin.

Boshqa ta'riflar ham bor, ular egasining qarori: §7.

## 3. Qayerda

Moliya → **«Narx va tannarx»**. Avval bitta gapli xulosa, keyin besh savol:

1. **Aslida qancha turdi** — loyiha → shartnoma → obyekt, davr yil / chorak / oy. Obyekt bosilsa: material → razdel → har oyi.
2. **Qolgan ish** — «smetada X, bugungi narxda Y, farq Z» va farqni eng ko'p keltirgan resurslar. Shu yerda PROGNOZ.
3. **Yopilgan qatorlar** — F-2 va M-29 (ombordan chiqarilgan) qatorlari: yutildi / yo'qotildi, arzon yopilganlar ro'yxati.
4. **Narx tarixi** — bitta resurs bo'yicha hamma kuzatuv manbasi bilan, oy bo'yicha eng arzon / mediana / oxirgi, smeta narxi chiziq.
5. **Yetkazib beruvchi** — 12 oy, o'sha oydagi boshqalar bilan, oddiy gapdagi xulosa va dalil qatorlar.

Yangi sahifa emas, Moliya bo'limidagi varaq: rahbar pul savollarini shu yerdan so'raydi. `Ta'minot nazorati` ta'minotchi uchun
(narx kiritish, bitta material), `Narx dinamikasi` obyekt smetasi uchun; hech birida davr bo'yicha tannarx yo'q edi.

## 4. Hisob

| Narsa | Qayerdan |
|---|---|
| Kirim summasi | `_t2_sklad_summa_v1(miqdor, narx)` |
| Kirimga smeta narxi | «Qaysi obyekt zararda» dagi moslik (nom va birlik kaliti, faol smeta): farq o'sha yerdagi «narx ta'siri» bilan teng |
| Qolgan ish | `t2_obyekt_narx_kesh` paketi, o'zgartirilmasdan |
| Yil / chorak yig'indisi, foiz | `lib/real-tannarx/*` → `hisob-yadro` |
| F-2 qatori | `t2_kesh_pul_yopilgan_narx_v1` (Ta'minot nazorati bilan bitta server natijasi, 5% dan kichik farq aytilmaydi) |
| M-29 qatori | `t2_kesh_pul_chiqim_narx_v1` (`_t2_narx_nazorat_yopish_v1`: F-2 bilan bitta qoida) |
| Yetkazib beruvchi | `t2_kesh_pul_taminot_v1`, 12 oy (Ta'minot nazorati bilan bitta server natijasi); dalili `t2_kesh_pul_taminotchi_dalil_v1` |
| PROGNOZ | `prognozQur` |

QQS: hamma narx QQS siz. QQS holati yozilmagan narx QQS siz narx bilan aralashtirilmaydi, tarixda belgilanadi.
Har xil birlik (kg va t) bitta qatorga qo'shilmaydi.

**M-29 qatori.** Ombordan chiqarilgan material miqdori × (o'sha paytdagi haqiqiy narx − smeta narxi). Bu F-2 bilan qo'shilmaydi:
bitta material ikkalasida ham bo'ladi.

**PROGNOZ.** Qolgan ish hozirdan tugash oyigacha teng olinadi deb qaraladi, shuning uchun o'rtadagi oy narxi olinadi.
Yo'nalishi aniqlanmagan resurs bugungi narxida qoladi va soni aytiladi. Prognoz alohida qatorda, «PROGNOZ» yozuvi bilan turadi,
haqiqiy raqamlarga qo'shilmaydi va saqlanmaydi.

## 4a. Mashina ishi va texnika ijarasi

Tannarx formulasi o'zgarmaydi: mashina qismi avvalgidek obyekt xarajatidan (`t2_xarajat`, МАШ) olinadi. Yangi narsa: qaysi mashina hujjati
xarajatga yozilgan, qaysisi yozilmagan, ekranda ko'rinadi («Mashina ishi») va buxgalter uni bir bosishda yozadi (`20270304110000`).

| Hujjat | Tannarxga qachon kiradi |
|---|---|
| Ijara akti (`t2_texnika_ijara_akt`) | qabul qilingach, buxgalter yozganda. Akt summasi, QQS siz, ish oyining oxirgi kuni bilan |
| Imzolangan soat, akti yo'q | kirmaydi: summasi noma'lum, soati ko'rsatiladi |
| O'z parkidagi yopilgan reys (`t2_tr_taqsim`) | buxgalter yozganda, obyekt ulushi |
| Yuk birjasi reysi | yuk sahifasidan yoziladi (`t2_yb_p4_xarajat_yoz_v1`), bu yerda faqat holati ko'rinadi |
| Smetadagi МАШ qatori, t·km, F-2 | kirmaydi: bu reja va sotuv tomoni, yonma-yon turadi |
| M-29 | kirmaydi: unda mashina puli yo'q |

Ikki marta sanalmasin deb: bitta hujjat bitta amaldagi xarajat beradi. Bir mashina shu oyda shu obyektga ham ijarada, ham reysda turgan
bo'lsa, tashish yuk birjasida ham bo'lsa, o'xshash summa (15% ichida, QQS ham shu oraliqda) qo'lda yozilgan bo'lsa, obyektga shu oyda yoqilg'i
kirgan bo'lsa yoki mashina o'zimizniki bo'lsa, sababi aytiladi va alohida tasdiqsiz yozilmaydi. Stavkasi 0 yoki yo'q hujjat «noma'lum» turadi.
Buxgalteriyada yopilgan oyning hujjati bugungi sana bilan yoziladi. Isbot: `supabase/tests/mashina-tannarx-pglite.mjs`.

## 5. Bir marta hisoblanadi

`t2_kesh_pul_tannarx_v1` (kompaniya), `t2_kesh_pul_tannarx_obyekt_v1` (obyekt), `t2_kesh_pul_narx_tarixi_v1` (narxlar) natijani
`t2_hisob_kesh` da saqlaydi. Kirim, narx, xarajat, F-2 yoki smeta o'zgarsa kalit o'zgaradi va bir marta qayta hisoblanadi.
Qolgan ish obyekt ochilganda, eskirgan bo'lsa yangilanadi; kompaniya ro'yxatida oxirgi hisob va uning sanasi turadi,
shuning uchun ro'yxatni ochish hamma smetani qayta hisoblatmaydi.

Yopilgan qatorlar va yetkazib beruvchi xulosasi ham serverda hisoblanadi (`20270219120000`, `20270219180000`), brauzerda ikkinchi hisob yo'q.
Bekor qilingan (storno yoki omborda tuzatilgan) kirimning narxi solishtirishda ishlatilmaydi. Isbot: `supabase/tests/tannarx-server-pglite.mjs`.

## 6. Yordamchi

`narx_tannarx` vositasi shu besh savolga ekrandagi bilan bitta hisobdan javob beradi va manbani (sahifa) ko'rsatadi:
«Obyekt aslida qancha turdi?», «Qolgan ish bugungi narxda qancha?», «Qaysi F-2 qatorlari arzon yopilgan?»,
«Beton narxi qanday o'zgargan?», «Yetkazib beruvchi 12 oyda qimmat berganmi?».

## 7. Egasi qarori kerak

1. **Haqiqiy tannarx qaysi narxda?** Hozir: har kirim o'z narxida. Boshqa yo'llar: shu davrning o'rta narxi (mediana); oxirgi narx
   (hamma eski kirimni bugungi qiymatda ko'rsatadi).
2. **Omborda turgan material tannarxmi?** Hozir: ha, kirgan oyida, alohida ko'rsatiladi. Boshqa yo'l: faqat M-29 bilan
   chiqarilgani sanaladi (unda M-29 siz oylar bo'sh chiqadi).
3. **Bekor qilingan (storno) kirim** summadan chiqarilsinmi? Chiqarilsa «Real foyda» ham birga o'zgarishi kerak.
4. **Markaziy ombordan berilgan material** obyekt tannarxiga qo'shilsinmi va qaysi narxda?
5. **Ijara akti qabul qilinganda xarajat o'zi yozilsinmi?** Hozir: buxgalter bosadi. Subpudrat aktida xarajat qabul bilan birga yoziladi;
   ijarada ham shunday qilish mumkin, lekin shubhali hujjatlarda baribir odam qarashi kerak.
6. **O'z mashinamizning ichki ijara stavkasi** tannarxga kirsinmi? Hozir: ogohlantirish bilan yozsa bo'ladi. Haydovchi oyligi va yoqilg'i
   alohida yozilsa, ichki stavkada faqat eskirish qoladi, aks holda ikki marta sanaladi.

## Rahbar panelidagi «Rentabellik» to'liq emasligini aytadi (20270304110400)
Panel tannarxni faqat yozilgan xarajatlardan oladi, shuning uchun bitta yozuv bo'lsa ham marja chiqardi. Raqamlar o'zgarmadi, lekin endi javobda `rentabellik.toliqlik` bor:
olingan, lekin xarajatga yozilmagan material summasi, narxsiz kirimlar soni, topshirilgan F-2 da bor-u xarajati umuman yozilmagan turlar.
To'liq bo'lmasa karta «N% dan ko'p emas» deydi (xarajat qo'shilsa marja faqat kamayadi), sababini va «Foyda / zarar» havolasini ko'rsatadi. Material qoidasi rahbar pultidagi bilan bir xil: xarajatda material yozuvi bor obyektda ombor kirimi ikkinchi marta sanalmaydi.
Telefon va kompyuter ilovalari hozircha faqat foizni ko'rsatadi.
