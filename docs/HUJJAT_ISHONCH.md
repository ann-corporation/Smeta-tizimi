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

Summa hech kimga qaytmaydi. Bekor qilish sababining matni va nusxani chiqargan xodim faqat egasi kompaniyaga ko'rinadi. Eskirgan yoki o'zgargan qog'oz bo'yicha qaror tugmasi berilmaydi.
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
Migratsiya hali qo'llanmagan bo'lsa javob keladi, lekin `sabab: "server_yangilanmagan"` va xulosa `kuzatilmaydi` (yoki `yangi_tahrir`).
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

## 5. Ulash qoldi

| Hujjat | Hozir | Nima kerak |
|---|---|---|
| Migratsiyadan oldin chop etilgan QR lar | F-2 texnadzor bog'i bo'lsa — versiya bo'yicha; qolgani `kuzatilmaydi` | qayta chiqarish; orqaga qarab bog'lanmaydi (o'sha paytdagi iz yo'q) |
| М-4, М-11, М-15, material zayavkasi, buyurtma | QR umuman chiqmaydi: yuklab olish yopiq (`tokenKalit: null`) | egasining narx qarori, keyin manba qo'shiladi |
| M-29, nakopitelniy, slichitelniy, ostatka, akt-sverka, reestrlar | `kuzatilmaydi` (yangi nashri chiqsa — `yangi_tahrir`) | bular yozuv emas, hisobot: qaysi hisob holatiga bog'lash alohida loyihalanadi |
| Shartnoma, qo'shimcha kelishuv, kadr buyruqlari | `kuzatilmaydi` | `_t2_nashr_manba_holat_v1` ga yangi tarmoq |
| F-2 tayyorlash oynasidan saqlanmagan akt (`F2TayyorlashNative.tsx:951`), F-2 portfel bitta kitobda, АОСР pechat kitobi va ilovalari | `kuzatilmaydi` | saqlanmagan akt — yozuvsiz; kitobda bitta QR ga ko'p akt to'g'ri keladi |
| F-2 ustamasi podval saqlanmagan bo'lsa | shartnoma foizi o'zgargani sezilmaydi | podvalni nashrda muzlatish |
| «Sanasiz» chop etilgan АОСР | qog'ozda sana bo'sh, sahifada tizimdagi sana chiqadi | nashrga «sanasiz» belgisi |
| `/tekshir/<kod>` (qisqa imzo kodi) | faqat imzo haqiqiyligi, hujjat bekor bo'lgani ko'rinmaydi | shu javobga ulash |

Keyinga: davlat elektron imzosi (ERI/E-IMZO).
