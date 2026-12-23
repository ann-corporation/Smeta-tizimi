# Hujjat ishonchi: QR skanerlanganda nima ko'rinadi

QR `/t/<token>` ga olib boradi. Token — tasodifiy 128 bit, hujjat raqami yoki id emas. Sayt ham, Android ham bitta javobni oladi: `GET /api/qr-holat?token=…`.
Hukm va huquq bazada (`t2_nashr_holat_v1`) hal qilinadi, mijoz hech narsa hisoblamaydi.

## 1. Xulosa

| Kod | Matn | Qachon |
|---|---|---|
| `amalda` | Haqiqiy va amalda | yozuv tasdiqlangan, raqam va mazmun nashrdagidek |
| `qoralama` | Haqiqiy, lekin hali tasdiqlanmagan | yozuv qoralama yoki tasdiqda |
| `bekor` | Haqiqiy, lekin bekor qilingan (storno) | yozuv bekor yoki o'chirilgan |
| `yangi_tahrir` | Yangi tahriri bor — bu nusxa eskirgan | almashtirgan akt yoki keyingi nashr bor; bo'lsa yangi nusxa havolasi |
| `ozgargan` | Nashrdan keyin o'zgartirilgan — qog'ozdagi bilan mos emas | mazmun izi farq qiladi; qaysi qismi aytiladi, qiymati yo'q |
| `kuzatilmaydi` | Tizimdan chiqqan, lekin hozirgi holati noma'lum | manbaga bog'lanmagan yoki eski nashr |
| `imzo_yaroqsiz` | Imzo tekshiruvdan o'tmadi — bu hujjatga ishonmang | tizim imzosi buzilgan yoki kaliti shubhali |
| `topilmadi` | Topilmadi yoki soxta | bunday token yo'q (404) |

Server xatosi hech qachon «soxta» deb ko'rsatilmaydi (500/503). Noma'lum narsa «amalda» deyilmaydi.

**Dalil qanday olinadi.** Nashr paytida `t2_nashr_manba` ga manba yozuvi, raqam/sana/davr va mazmunning har qismi bo'yicha SHA-256 yoziladi (faqat qo'shiladi: o'zgartirish, o'chirish va truncate trigger bilan yopiq). Skanerda shu qismlar qayta hisoblanib solishtiriladi. Nashrda bo'sh bo'lgan qism keyin to'lsa (podval, АОСР sanasi) — «o'zgargan» sanalmaydi.

## 2. Kim nimani ko'radi

| `korish` | Kim | Ko'radi |
|---|---|---|
| `ochiq` | kirmagan | xulosa, tur, raqam/sana, tomonlar nomi, mazmun izi, imzolar |
| `begona` | kirgan, tomon emas | shuning o'zi + «bu hujjat sizning kompaniyangizga tegishli emas» |
| `cheklangan` | o'z kompaniyasi, lekin ruxsati yoki obyekti yo'q | shuning o'zi + kimdan ruxsat so'rash |
| `tomon` | egasi, buyurtmachi, bosh pudratchi/subpudratchi, texnadzor | + yo'l (kim tasdiqladi, kim navbatda), nima yetishmaydi, bog'liq hujjatlar va **shu odamning keyingi amali** |

**Kim, qachon imzolagan** (`imzo_yoli`) hammaga chiqadi: qadam nomi, roli, sana va soat, usuli, kim hali imzolamagan. `ochiq`, `begona` va `cheklangan` odamga tasdiqlagan xodimning ismi va loyiha › shartnoma › obyekt yo'li berilmaydi. Yozilmagan ism yoki vaqt o'ylab topilmaydi: `null` va sababi matn bilan.
Summa faqat hujjat egasi kompaniyaning moliya huquqi bor xodimiga qaytadi, boshqa hech kimga. Bekor qilish sababining matni va nusxani chiqargan xodim faqat egasi kompaniyaga ko'rinadi. Eskirgan yoki o'zgargan qog'oz bo'yicha qaror tugmasi berilmaydi.
Qog'ozda imzolangan nusxa skani — alohida dalil turi: «skan bor/yo'q» deb ko'rsatiladi, elektron imzo deb sanalmaydi.

## 3. API (sayt va Android uchun bitta)

`GET /api/qr-holat?token=<22 belgi>`; sessiya cookie ixtiyoriy. IP bo'yicha 30 ta/daqiqa, `no-store`.

```jsonc
{ "ok": true, "tur": "nashr",                 // nashr | imzo (imzo QR i)
  "xulosa": "qoralama", "sabab": "tasdiqlanmagan", "rang": "sariq",   // yashil | sariq | qizil | kulrang
  "sarlavha": "…", "izoh": "…",               // o'zbekcha tayyor matn; ru/en - lug'at kaliti sifatida (site-i18n)
  "hujjat": { "turi": "f2", "turi_nom": "…", "raqam": "7", "sana": null, "oy": "2027-01-01", "kompaniya": "…", "ikkinchi_tomon": "…", "chiqarilgan": "ISO" },
  "dalil": { "mazmun_xesh": "64 hex", "manba_mos": true, "ozgargan": [{ "kalit": "qatorlar", "nom": "…" }], "tekshirildi": "ISO" },
  "joriy_havola": null,                       // eskirgan bo'lsa "/t/<yangi token>"
  "imzo_yoli": {                              // sayt, Android, Windows shu ro'yxatni chizadi; manba t2_nashr_dalil_v1 + t2_imzo
    "holat": "qisman",                        // bor | qisman | kutilmoqda | yoq | eski (tekshiruv tizimidan oldin) | oqilmadi
    "matn": "…",
    "qadamlar": [{ "nom": "Tasdiqladi", "holat": "bajarildi", "holat_nom": "Bajarilgan", "kim": "…", "rol": "Rahbar", "tashkilot": "…", "vaqt": "ISO", "sana": null, "muddat": null, "usul": "…" }],
    "chiqargan": { "kim": null, "tashkilot": "…", "vaqt": "ISO" },
    "yol": [{ "tur": "loyiha", "nom": "…" }],  // faqat tomonga
    "summa": null },                          // { qiymat, nom } | null (null - ko'rsatilmaydi, 0 emas)
  "korish": "tomon", "korish_izoh": "",
  "amallar": [{ "kalit": "zanjir_qaror", "nom": "Tasdiqlash yoki rad etish", "izoh": "…", "havola": "/admin/…" }],   // birinchisi - asosiy tugma
  "tomon": { "egasi": false, "chiqargan": null, "ichki_holat": "submitted", "sabab": null, "holat_vaqti": "ISO",
    "zanjir": { "holat": "jarayonda", "raund": 1, "qadamlar": [{ "tartib": 1, "rol": "boss", "kompaniya": "…", "holat": "tasdiqlandi", "muddat": null, "vaqt": "ISO", "kim": "…", "sizniki": false }] },
    "tekshiruvlar": [{ "holat": "qaytarildi", "vaqt": "ISO", "kim": "…", "meniki": false, "ochiq_taklif": 2 }],
    "yetishmaydi": [{ "kalit": "skan", "nom": "…" }], "bogliq": [{ "tur": "forma3", "raqam": "3-1", "sana": "…", "holat": "tayyor" }],
    "nusxa_bor": true, "kutilmaydi": false },  // korish != tomon bo'lsa null; kutilmaydi=true - «sizdan hech narsa kutilmayapti»
  "imzolar": [{ "imzolovchi": "…", "rol": "…", "imzolovchi_kompaniya": "…", "vaqt": "ISO", "holat": "haqiqiy", "kod": "…", "joriy": false }] }
```

Xatolar: 404 `TOPILMADI` (xulosa matni bilan), 429 `KOP_URINISH`, 500 `SERVER_XATO`, 503 `SERVER_YANGILANMAGAN`.
`20270219140000_t2_qr_dalil_v1` qo'llanmagan bo'lsa `imzo_yoli` eski manbalardan (`t2_imzo`, `tomon.zanjir`) yasaladi, sahifa ishlayveradi.
QR migratsiyasi hali qo'llanmagan bo'lsa javob keladi, lekin `sabab: "server_yangilanmagan"` va xulosa `kuzatilmaydi` (yoki `yangi_tahrir`).
Android: notanish `xulosa` yoki `kalit` kelsa — `sarlavha`, `izoh`, `nom`, `havola` ni ko'rsatish yetarli, kodga bog'lanmang.

`amallar.kalit`: `zanjir_qaror`, `taqdim_qaror`, `f2_tekshir`, `taklif_korish`, `f2_yakunla`, `f2_tasdiqla`, `f3_yoz`, `tolov_yoz`, `skan_biriktir`, `aosr_yakunla`, `sub_akt_tuzat`, `qayta_chiqar`, `joriy_nusxa`, `hujjat_och`.

## 4. Audit: topilgan xatolar (fayl:qator — tuzatishdan oldingi holat)

| # | Joyi | Xato | Holati |
|---|---|---|---|
| 1 | `src/lib/imzo/nashr.ts:21`, `functions/api/imzo-ochiq.ts:34` | tur = fayl nomining birinchi so'zi: begona odamga obyekt nomi yoki xodim familiyasi «tur» bo'lib chiqardi | tuzatildi (`turi.ts`, yozishda ham, ko'rsatishda ham) |
| 2 | `20261218000000…sql:420` `_t2_nashr_joriy_v1` | faqat fayl nomi solishtirilardi: bekor, almashtirilgan yoki o'zgargan akt ham «joriy» ko'rinardi | tuzatildi |
| 3 | o'sha joy | A→B→A qaytarilganda amaldagi A «eskirgan» chiqardi | tuzatildi |
| 4 | `…sql:460` tozalash | tozalangandan keyin eskirgan nusxa yana «joriy» bo'lib qolardi | tuzatildi («noma'lum») |
| 5 | `functions/api/hujjat-yarat.ts:188` | mavjud bo'lmagan RPC chaqirilardi: PDF dagi QR aktga hech qachon bog'lanmagan | tuzatildi |
| 6 | `functions/api/imzo-ochiq.ts:28` | baza xatosi «topilmadi» bo'lardi — haqiqiy hujjat soxta ko'rinardi | tuzatildi (500/503) |
| 7 | `src/imzo/ImzoTekshiruv.tsx:43` | F-2 QR tekshiruv paneliga o'tkazib yuborardi: bekor qilingani ko'rinmasdi | tuzatildi (panel — tugma) |
| 8 | `F2TarixNative.tsx:377`, `F2TayyorlashNative.tsx:921` | eksport turni bermasdi, tur fayl nomidan taxmin qilinardi | tuzatildi |
| 9 | `ImzoTekshiruv.tsx:102` | ruxsati bor odamga, nusxa saqlanmagan bo'lsa, «kiring» deyilardi | tuzatildi |
| 10 | `ImzoTekshiruv.tsx:79` | haqiqiy PDF «Mos emas» deyilardi (iz Excel mazmunidan olingan) | tuzatildi (sababi aytiladi) |
| 11 | `ImzoTekshiruv.tsx:106` | «Kirish» dan keyin hujjatga qaytmasdi | tuzatildi |
| 12 | `src/lib/aosr-pdf.ts:18`, `src/lib/aosr-shablon/pdf.ts:17` | АОСР PDF da QR yo'q edi | tuzatildi |
| 13 | `F2OylikPaket.tsx:394,441,495`, `F2Portfel.tsx:225`, `Forma3ShartnomaPanel.tsx:232`, `SubpudratchiBugun.tsx:135`, `TestAosr.tsx:465,491,553` | QR hujjat yozuviga bog'lanmagan edi | tuzatildi (zip ichida har fayl alohida) |

## 5. Qaysi hujjat kuzatiladi

Migratsiya `20270215120000_t2_qr_kengaytma_v1` xuddi shu mexanizmga (`t2_nashr_manba` + xulosa) yangi manbalar qo'shadi. Yangi jadval yo'q.

| Hujjat | Manba kaliti, id | Qachon `amalda` | Eksport |
|---|---|---|---|
| F-2, АОСР, Forma-3, subpudrat akti | `t2_akt`, `t2_aosr`, `t2_forma3`, `t2_sub_akt` | tasdiqlangan | ulangan |
| M-29 | `hisobot_m29`, obyekt·10⁶ + YYYYMM | hisobot tizimdagi hozirgi ma'lumotga mos (F-2 hajmlari, smeta norma/hajm, ombor) | ulangan |
| Nakopitelniy | `hisobot_nakopitelniy`, o'sha id | mos (F-2 lar, narx, podval, smeta) | ulangan (sahifa, F-2 kartasi, oylik paket) |
| Tabel | `hr_tabel`, kompaniya·10⁶ + YYYYMM | oydagi hamma qator tasdiqlangan | ulangan |
| Naryad | `t2_naryad` | qabul qilingan yoki hisoblangan | ulangan |
| Qabul / bo'shatish buyrug'i, mehnat shartnomasi | `hr_qabul`, `hr_boshash`, `hr_shartnoma`; kadr_id | xodim kartasidagi sana bor; mehnat shartnomasi bo'shash sanasidan `bekor` | manba uzatiladi, yuklab olish yopiq (token kaliti yo'q) |
| Ta'til buyrug'i | `t2_hr_tatil` | tasdiqlangan | manba uzatiladi (tatil rejasidan tanlangan, sanasi o'zgartirilmagan bo'lsa), yuklab olish yopiq (token kaliti yo'q) |
| М-4, М-11, М-15 | `t2_sklad_harakat`, guruhning eng kichik id si | harakat faol | manba uzatiladi, yuklab olish yopiq (narx qarori) |
| Spisaniya akti | `t2_m29_tasdiq` | bugalter qabul qilgan | manba uzatiladi, yuklab olish yopiq |
| Shartnoma, qo'shimcha kelishuv, smeta o'zgarishi | `t2_shartnoma`, `t2_shartnoma_ds`, `t2_smeta_ozgarish` | imzolangan/faol; DS shartnoma bekor bo'lsa u ham `bekor` | manba uzatiladi, yuklab olish yopiq (token kaliti yo'q) |
| Ostatka, slichitelniy | `hisobot_ostatka`, `hisobot_slichitelniy`; obyekt·10⁶ + YYYYMM | mos (smeta, hajmlar, istisno/o'zgarish, aktlar). Ustama foizi o'zgarishi kuzatilmaydi | ulangan |
| Akt-sverka (kontragent / ikki kompaniya) | `bux_sverka` (kontragent·10⁸ + YYYYMMDD), `bux_sverka_tomon` | davr yozuvlari o'zgarmagan | ulangan |
| Instruktaj jurnallari (kirish, ish joyi) | `hse_kirish`, `hse_ish_joyi`; obyekt·10⁶ + YYYYMM, faqat oy boshidan | yozuvlar mos | ulangan |
| Shaxsiy karta | `hr_karta`, kadr_id | mos (xodim, shartlar) | manba uzatiladi, yuklab olish yopiq |
| Zayavka | `t2_erp_taminot`, id | tasdiqlangan; rad/bekor = `bekor` | manba uzatiladi, yuklab olish yopiq |

Ostatka ... zayavka qatorlari `20270218120000_t2_qr_qolgan_v1` migratsiyasidan keyin ishlaydi (hali qo'llanmagan); ungacha QR «holati noma'lum» deydi.

Yangi sabab kodlari: `hisobot_mos` («hisobot ma'lumotga mos, lekin tasdiqlangan hujjat emas») va `yozuv_mos` («yozuv amalda, tomonlar imzosi tizimda tekshirilmagan»). «Tasdiqlangan» so'zi faqat tizimda haqiqatan tasdiqlangan hujjatga yoziladi.
Kadr hujjatida xodim ismi hech bir xulosada chiqmaydi. Kadr, naryad, ombor va spisaniya umumiy «hujjat» granti bilan begona kompaniyaga ochilmaydi.

**Ulash qoldi**

| Hujjat | Nima kerak |
|---|---|
| Reestrlar, ombor kitoblari | qaysi hisob holatiga bog'lash alohida loyihalanadi; hozir `kuzatilmaydi` |
| Bitta F-2 ga M-29, erkin matnli HSE hujjatlari (naryad-dopusk, akt-dopusk, buyruq, SIZ vedomosti), buyurtma | manba yozuvi yo'q yoki bitta yozuvga mos kelmaydi |
| Saqlanmagan F-2, F-2 portfel bitta kitobda, АОСР pechat kitobi | yozuvsiz yoki bitta QR ga ko'p akt |
| F-2 ustamasi podval saqlanmagan bo'lsa | podvalni nashrda muzlatish |
| «Sanasiz» chop etilgan АОСР | nashrga «sanasiz» belgisi |

## 6. `/tekshir/<kod>`, «Imzolarim», «Imzo nazorati»

- Qisqa imzo kodi va QR bitta hisobdan o'tadi: `functions/_shared/qr-holat-javob.ts`. `/api/imzo-kod` javobida `qr` maydoni — §3 dagi shaklning o'zi (`imzolar` siz). O'qilmasa `qr` yo'q va sahifa «faqat imzo tekshirildi» deydi.
- «Imzolarim» (`/admin/imzo?bolim=mening`): sizdan imzo/tasdiq kutayotganlar (`/api/kutilmoqda`) va siz imzolaganlar.
- «Imzo nazorati» (`?bolim=nazorat`, `t2_imzo_nazorat_v1`): faqat superadmin, admin, boss, rahbar, director — shu kompaniyaning faol a'zosi. Imzosiz turganlar: tasdiqlash yo'li, taqdim, F-2 tasdig'i, spisaniya, imzolashdagi shartnoma; kimda va necha kun.
  Nusxalar sahifalab (30 tadan) QR skanerdagi o'sha funksiya bilan tekshiriladi. M-29 va nakopitelniy bu ro'yxatga kirmaydi: har biri butun obyektni o'qiydi.
- Android: `/api/qr-holat` mobil shlyuzda ochildi (faqat GET). Kirgan odam §2 bo'yicha o'z ko'rinishini oladi.

## 7. Qayta chiqarish (faqat reja)

Bog'lanmagan QR ni orqaga qarab bog'lash mumkin emas: chop etilgan paytdagi mazmun izi yo'q, fayl nomi esa dalil emas. Shuning uchun:

1. **Reja** — `t2_nashr_qayta_reja_v1` (`/api/imzo?amal=qayta`): bog'lanmagan QR lar va har biriga mos yozuv nomzodi (`aniq` / `tanlash` / `topilmadi`). Hech narsa yozmaydi, ekranda tugma o'chiq.
2. **Bajarish** (yoqilmagan): `aniq` qatorning hujjati o'z quruvchisi bilan qayta yasaladi, `t2_nashr_tayyor_v1` chaqiriladi:
   - mazmun bir xil — o'sha token qaytadi va yozuvga bog'lanadi: **qo'ldagi eski qog'oz ham kuzatiladi**, qayta chop etish shart emas;
   - mazmun boshqa — yangi QR chiqadi; eski qog'oz fayl nomi bir xil bo'lsa «yangi tahriri bor» ko'rsatadi, bo'lmasa «noma'lum»ligicha qoladi.
3. Bajarishdan oldin kerak: egasi ruxsati, token narxi (qayta yasash bepulmi), kichik partiya va to'xtatish tugmasi.

Keyinga: davlat elektron imzosi (ERI/E-IMZO).
