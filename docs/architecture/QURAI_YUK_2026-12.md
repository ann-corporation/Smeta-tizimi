# QURAI YUK: qurilish yuki uchun «Yandex Taxi / Uber», lekin yuk uchun (loyiha), 2026-12-04

> **v2, 04.12 egasi: to'liq ilova + realtime.** Egasi birinchi variantni (faqat Telegram bot) rad etdi: «logistika botda bo'lmaydi; to'liq ilova bo'lishi kerak; real-time kuzatuv; haydovchi, dispetcher (logist), yuboruvchi va qabul qiluvchi hammasi ideal ulangan bo'lsin». Shu sababli 1, 4, 8, 9, 10, 11 bo'limlar qayta yozildi, 14 (texnik ilova) yangi; raqobatchilar (3), huquqiy (5), daromad (6) va simulyatsiya (7) bo'limlari saqlandi (faqat kerakli joylarda izoh qo'shildi). Telegram bot endi **asosiy yo'l emas**, faqat zaxira va xabarnoma.

Holat: LOYIHA (faqat hujjat va simulyatsiya; kod, migratsiya, baza so'rovi YO'Q) · Til: o'zbekcha (lotin) · O'quvchi: kompaniya egasi (oddiy tilda), texnik ilova 14-bo'limda · Bog'liq: `EKOTIZIM_ARXITEKTURA_V3.md` §4.5, §6, §7.2 (S9, S9b), `REYTING_TIZIMI_2026-12.md`, `YUK_BIRJASI_V1.md` (mavjud dizayn), `docs/simulyatsiya/MONETIZATSIYA_SIMULYATSIYA_2026-12.md` (§12).

Belgilar: **[F]** = manbali fakt (havola ko'rsatilgan); **[T]** = tasdiqlanmagan taxmin; **[R]** = tadqiqot hisoboti (`QURILISH_MUAMMOLAR_TADQIQOT_2026-12.md` §2.9, §8.4, §9); **[K]** = repoda kod/migratsiyada ko'rilgan. Yangi statistika to'qilmagan: topilmagan narsa «topilmadi» deb yozilgan.

---

## 1. Qisqa xulosa (egasi uchun)

**Nima quramiz.** Bitta ilova (mavjud QURAI Android ilovasi, ichida «Haydovchi» rejimi) va veb-panel, ular orasida **jonli xarita**: mashina qayerda ekanini 4 tomon bir vaqtda ko'radi.

| Tomon | Nima oladi | Qanday kiradi |
|---|---|---|
| **Haydovchi** | Buyurtma lentasi, bir bosish bilan qabul, navigatsiyaga o'tish (Yandex/Google xarita), avtomatik «keldim / yetib keldim», foto va tarozi cheki, daromad va to'lov holati, reyting | QURAI Android ilovasi, «Haydovchi» rejimi (alohida ilova emas) |
| **Dispetcher (logist)** | Butun parkning jonli xaritasi, tayinlash/almashtirish, ETA, kechikish va ogohlantirishlar, har kunlik takroriy reyslar, qaytish yuki | Veb (birinchi), keyin Windows (Compose) |
| **Yuboruvchi** (beton zavodi, karer, ombor) | Mashinasi qayerda, qachon yuklanadi, yetib bordimi | **Havola, hisob kerak emas** (Telegram/SMS orqali) |
| **Qabul qiluvchi** (prorab / omborchi obyektda) | Mashina qachon keladi (ETA), 300 m qolganda xabar, **bir tugma + foto = qabul** → ombor kirimi, M-29, t·km tekshiruvi, ESF bog'lash o'zi bo'ladi | **Havola, hisob kerak emas** |
| **GP / mijoz** | Obyektdagi hamma reyslar, haqiqiy transport xarajati va smetadagi transport farqi | Mavjud veb/ilova |

**Asosiy texnik qaror (1 jumla):** jonli joylashuv **Postgres'ga yozilmaydi**; u Cloudflare Durable Objects (WebSocket) orqali faqat xotirada o'tadi va hech qayerda saqlanmaydi. Bazaga faqat **voqealar** (qabul qildi, keldi, yukladi, jo'nadi, yetib keldi, tushirdi, imzoladi) va reys tugagach **soddalashtirilgan trek** R2 ga fayl bo'lib tushadi (bazada faqat havola). Shuning uchun 498/500 MB baza «jonli kuzatuv»dan to'lmaydi.

**Nega aynan Cloudflare, Supabase Realtime emas.** Supabase Realtime'da har bir xabar uchun to'lanadi: bitta joylashuv xabari + uni ko'ruvchi har bir odam uchun yana bitta xabar sanaladi [F: supabase.com/docs/guides/platform/manage-your-usage/realtime-messages]. Pro rejada atigi 500 ta bir vaqtdagi ulanish va 5 mln xabar kiritilgan, undan ortig'i $2,5/mln [F: supabase.com/docs/guides/realtime/pricing, /limits]. Kuniga 1 000 reysda bu ~$134/oy va ulanish chegarasiga yaqin; 5 000 reysda ~$640 va chegaradan oshadi. Cloudflare Durable Objects'da kelgan xabar 20 tasi 1 so'rov deb hisoblanadi, **chiqayotgan xabar (ko'ruvchilarga) bepul** [F: developers.cloudflare.com/durable-objects/platform/pricing/]: 1 000 reysda ~$6/oy, 5 000 reysda ~$12/oy. Xarajat jadvali: 9.4-bo'lim.

**Oylik infratuzilma xarajati va daromad (baza simulyatsiya narxlari bilan, [T]):**

| Kuniga reys | Reys real-time + R2 + baza (so'm/oy, taxminan) | Yuk tushumi (so'm/oy, sof) | Xarajat ulushi |
|---|---|---|---|
| 100 | ~0,4 mln ($31) | ~5,4 mln | ~7% (S0 Pro'ni hisobga olmasa ~1,4%) |
| 1 000 | ~0,5 mln ($39) | ~48 mln | ~1% |
| 5 000 | ~2,3 mln ($180) | ~222 mln | ~1% |

**MVP (≤8 hafta) 4 tomon uchun real-time bilan ketadi** (9-bo'lim): Haydovchi rejimi + dispetcher jonli xaritasi + yuboruvchi/qabul qiluvchi havolasi + bir tugmali qabul. Keyinga qoladi: Windows paritet, jadvalli takroriy reyslar avtomatikasi, backhaul, marshrut API bilan aniq ETA, eskrou.

**Qolgan asosiy g'oyalar o'zgarmadi:** umumiy yuk birjasi (LoadMe bepul) yutmaydi; QURAI yutadigan joy **obyektning yuk logistikasi** (talab smeta/grafikdan, dalil hujjatga o'tadi); reysni boshlagan token to'laydi (~0,3%), javob beruvchi bepul; obuna yo'q; pulni QURAI ushlamaydi (P0/P1/P2); reyslarning ~92% i GP obyektlaridan, shuning uchun boshlash joyi egasining o'z obyektlari. Baza stsenariyda yuk tushumi 5,8 / 25,3 / 65,3 mln so'm/oy (12/24/36-oy, sof, QQS'siz, [T], 7-bo'lim).

**Uch asosiy xavf** (batafsil 11-bo'lim): (1) haydovchi telefonida fon joylashuvi: batareya, Android cheklovlari, rozilik va ZRU-547; (2) real-time ulanish va GPS sifati (tunnel, signal yo'q, soxta GPS) — ishonchsiz kuzatuv ishonchni yo'qotadi; (3) tovuq-tuxum: dispetcher panelini faqat o'z parki bor firmalar ishlatadi, yakka haydovchilar uchun talab GP obyektlaridan kelishi shart.

---

## 2. Muammo

| Kim | Hozirgi og'riq | Dalil |
|---|---|---|
| Prorab / ombor | Beton yoki PGS kelmaydi, qachon kelishi noma'lum; telefon va Telegram guruhlarda qidirish; kimdir «bugun yo'q» deydi, brigada kutib turadi | [R §2.9] haydovchiga to'lov kechikishi, qalbaki yo'l varaqasi, t·km farqi |
| GP / PTO | Reys soni va t·km qo'lda; haydovchi varaqasi smeta bilan mos emas; transport ikki marta hisoblanib qolish xavfi | repo: `20270120200000_t2_transport_turi_v1.sql` («ikki marta haqi olinmasin») |
| Haydovchi | Ish topish Telegram guruhlarida, e'lonlar yo'qolib ketadi, avans aldovi, kech to'lov; kim to'laydi, qachon to'laydi bilmaydi | [R §8.4] |
| Yetkazuvchi (beton zavodi, karer) | O'z mashinalari bilan emas, ko'p hollarda tashqi haydovchi bilan yetkazadi; kim yetkazganini nazorat qilolmaydi | [R §2.8] |
| Logistika kompaniyasi | Dispetcher qo'lda telefon qiladi; park hisobi alohida; GPS qimmat | repo: `t2_tr_*` park/reys/tannarx bor |

Eski xulosa (to'g'ri): umumiy yuk birjasi marja past, LoadMe bepul [R §9.1E, Sim §9 p.9]. Bu hujjatning farqi: **biz birja qurmaymiz; obyekt zanjirining bir halqasini quramiz** (talab smetadan keladi, dalil hujjatga o'tadi).

---

## 3. Raqobatchilar va saboq

| Raqobatchi | Nima qiladi | Narx / komissiya | Bizga saboq | Manba |
|---|---|---|---|---|
| **LoadMe** (Qubix MCHJ, UZ) | 400+ Telegram guruhdan yuk va bo'sh mashina lentasi, veb + iOS/Android | Ro'yxat va e'lon bepul, komissiya yo'q, to'lov tomonlar o'rtasida | Lenta bilan raqobat qilmaymiz; **hujjat, obyekt, to'lov holati** bilan qo'shamiz. Ixtiyoriy: LoadMe lentasini import qilish huquqiy tekshiruvdan keyin [T] | https://www.loadme.uz/llms.txt |
| **Yandex Go (Cargo / Delivery), UZ** | Ilovada «yuk mashinasi» chaqirish, 2020 dan Toshkentda; shaharlararo posilka xizmati | Taksida haydovchidan komissiya 13% dan 14,6% gacha oshgan (soliq sababli); **yuk uchun foiz topilmadi** | Uber-ga o'xshash tezlik va ishonch bor, lekin umumiy; obyekt/smeta/M-29 bilan bog'liq emas | https://kun.uz/en/news/2023/12/06/yandex-go-increases-the-commission-collected-from-drivers-due-to-payment-of-taxes ; https://www.spot.uz/ru/2020/11/26/yandex-go/ |
| **MyTaxi (UZ)** | Ilovada «Delivery» tarifi (kichik buyumlar); yuk mashinasi/yuk xizmati **topilmadi** | topilmadi | Hozircha qurilish yukida raqib emas [T] | https://apps.apple.com/uz/app/mytaxi-uz/id865012817 |
| **Diip.uz, E-Logistika (Transport vazirligi/UZEX), Cargoinfo.UZ** | E'lon va qidiruv; Diip.uz «komissiyasiz» deydi | asosan kelishuv | Ishonch va hujjat zaif; kimsa qurilish yukiga ixtisoslashmagan [T] | `YUK_BIRJASI_V1.md` §1 (ikkilamchi) |
| **Uber Freight (AQSh)** | Tashuvchi «bir bosish» bilan yukni bron qiladi, oldindan qat'iy narx | Tezkor to'lov (2 ish kuni) uchun tashuvchidan 2,5% chegirma; chorakda ≥15 reys bo'lsa bepul | **To'lov tezligi** haydovchi uchun asosiy sotuv argumenti; «birinchi qabul qilgan yutadi» rejimi ishlaydi | https://www.uber.com/us/en/legal/uber-freight-quick-pay-terms-and-conditions/ ; https://www.uberfreight.com/en-US/carrier-services |
| **Lalamove (Malayziya misoli)** | Shahar ichi buyurtma, haydovchi-hamkorlar | Haydovchidan 20% + SST 8% (2024-03), uzoq yo'lda 10% | Shahar ichi yuk komissiyasi 10–30% oralig'ida; biz bundan keskin past (~0,3%) bo'lamiz, chunki daromadimiz boshqa joyda | https://www.lalamove.com/en-my/sticker-low-commission-offer ; https://www.lalamove.com/en-my/driver/long-haul-delivery-commission |
| **Porter (Hindiston)** | Shahar ichi mini-yuk, 3 lakh haydovchi-hamkor, 35 shahar | Matbuot: buyurtma summasidan 30% gacha (birlamchi manba topilmadi) | Zichlik (bir shaharda ko'p buyurtma) foydani beradi; **geografiya kengaytirmaslik** | https://inc42.com/startups/porter-intracity-last-mile-delivery-pan-india-logistics-quick-commerce |
| **BlackBuck (Hindiston)** | Yuk e'loni + to'lov (FASTag, yoqilg'i), GPS | Daromad asosan **yo'l to'lovi (FASTag), kuzatuv, yoqilg'i to'lovi**; sof komissiya emas; take-rate raqami topilmadi | **Yoqilg'i/yo'l hamkor referrali va to'lov xizmati** daromadning katta qismi bo'la oladi → bizda yoqilg'i/sug'urta referral oqimi | https://inc42.com/buzz/blackbuck-q4-profit-slumps-77-to-₹66-cr-despite-52-yoy-revenue-growth/ |
| **Convoy (AQSh), yopilgan 2023-10** | Raqamli brokerlik: yuk egasi va tashuvchi o'rtasidagi farqdan daromad | Yuk egasi to'laydigan va tashuvchiga beriladigan narx farqi (nozik marja) | Pastdagi «Convoy saboqlari» | https://www.cnbc.com/2023/10/19/bezos-backed-freight-firm-convoy-shuts-down-read-ceo-memo-here.html ; https://www.freightwaves.com/news/death-from-overfunding-an-obituary-for-convoy |

### Convoy saboqlari va QURAI uchun javob

| Convoy nima bo'ldi | Sabab (manbalarga ko'ra) | QURAI javobi |
|---|---|---|
| Yuk bozori tushganda (freight recession) va kapital bozori qisilganda pul topolmadi | Brokerlik marjasi nozik, yirik yuk egalari narxga sezgir; to'liq pul oqimini o'zi ushlagan [CNBC, FreightWaves, SupplyChainDive] | **Aylanmani ushlamaymiz, marja yo'q**: tokenli xizmat haqi, har reysda kichik; marja siqilmaydi, chunki biz yukni sotib olib qayta sotmaymiz |
| Ortiqcha moliyalash va tez o'sish (blitzscaling), yalpi tushum metrikasi sifatida | Investorlarni yalpi tushum (gross) qiziqtirgan [FreightWaves «overfunding»] | Sof token tushumi bilan o'lchaymiz (Sim bilan bir xil); haydovchiga **subsidiya, bonus urushi yo'q** |
| Ilova buzilganda kichik tashuvchilar ish bilan qolmadi | Texnologiyaga haddan ortiq tayanish, inson omili yetishmadi [FreightWaves «human element», PressReader] | **Zaxira yo'li doim ochiq**: Telegram bot + telefon + qog'oz varaqa; ilova ishlamasa dispetcher bir tugma bilan reysni qo'lda yopadi |
| Narx dinamikasi shipperga ham tashuvchiga ham ishonchsiz | — | Narx formulasi ochiq va «taxminiy narx ±15%» diapazon bilan ko'rsatiladi; tarif sozlamasi egasida (`t2_yb_sozlama`) |

---

## 4. Mahsulot dizayni (v2: to'liq ilova + real-time)

### 4.1. Asosiy g'oya (bitta jumla)

**«Obyekt uchun yuk mashinasi: tugma bosing, mashina keladi, uni xaritada ko'rasiz, qabul qilganda dalil o'zi omborga va smetaga tushadi.»** Talab turlari to'rtta:

| Tur | Qanday ishlaydi | Kim boshlaydi (to'laydi) | Misol |
|---|---|---|---|
| **1. Zudlik bilan (on-demand, Uber kabi)** | Yuk egasi A→B, material, hajm, vaqtni kiritadi; narx tavsiyasi ko'rinadi; mos haydovchilarga push; birinchi qabul qilgan yutadi (mavjud `narx_rejim='qat_iy'`) | Yuk egasi | Prorab: «2 samosval shcheben, 1 soatda» |
| **2. Jadvalli takroriy** | Obyekt jadvali/smetadan «har kuni 8:00 da 12 mikser beton» avtomatik reys qatorlari; «ishonchli haydovchilar» ro'yxati avval, keyin ochiq bozor | GP yoki yetkazuvchi (bir marta sozlaydi, har reys arzon) | Beton quyish kunlari, PGS har kuni |
| **3. Tender (katta hajm)** | «50 000 m³ shcheben, 6 oy»: narx takliflari, g'olib bilan hajm shartnomasi, reyslar ichida arzon token | GP | Yo'l/poydevor ishlari (mavjud `t2_tender_*` ustiga) |
| **4. Qaytish yuki (backhaul)** | Haydovchi «men bo'shman, X ga qaytyapman» belgisini qo'yadi; yo'nalishi mos yuk bo'lsa tizim taklif qiladi | Yuk egasi | Navoiydan Toshkentga bo'sh qaytayotgan mashina |

Shahar ichi qisqa reys (Uber kabi tezlik) va shaharlararo reys bir tizimda; reys turi tarifi `reys_ondemand` va `reys_shaharlararo` (4.5-bo'lim).

**Mavjud repo holati (men ko'rgan, [K]):** `t2_yb_*` jadvallari (tashuvchi, mashina, yuk, taklif, bron, dalil, baho, nizo, to'lov, hodisa), `t2_yb_p1_*`/`p2_*` RPC (qabul, qadam, tayinla, ega kuzati), veb sahifalar `frontend/src/admin/yuk-tashish/` va `yuk-birjasi/`, BFF `functions/api/yuk-tashish.ts`, `yuk-dalil.ts`, `yuk-marshrut.ts`. **Yo'q:** Android'da joylashuv ruxsati (manifestda «No location permission» deb yozilgan), Supabase Realtime yoki WebSocket/Durable Object ishlatilishi (topilmadi), Telegram haydovchi boti (YUK_BIRJASI_V1 da «PR4 keyin»). **Muhim topilma:** mavjud `t2_yb_p1_joy_v1` / `p2_joy_v1` har joylashuv ping'ida `t2_yb_joy` qatorini UPSERT qiladi va `iz jsonb` (≤120 nuqta) ni qayta yozadi, shuningdek `t2_yb_tashuvchi.joy_lat/lng/vaqt` ni yangilaydi. Bu aynan egasi taqiqlagan «ping'ni qatorma-qator Postgres'ga yozish»; jonli oqim Durable Objects'ga o'tgach bu RPC'lar faqat voqea nuqtasida bir marta yozadigan qilib o'zgartiriladi (8.5, 14.4).

### 4.2. Reys hayot sikli (hamma uchun bir xil) va kim nimani ko'radi

```
Buyurtma kartasi ──► narx tavsiyasi (±15%) ──► haydovchilarga push (FCM) / Telegram zaxira
      │                                              │ qabul (bepul)  ── hodisa: QABUL
      ▼                                              ▼
  Reys ochildi ◄──── Haydovchi «Reysni boshlash» (kuzatuv YOQILADI, rozilik ekrani 1 marta)
                          │
                          ▼ yuklash nuqtasiga yo'l (navigatsiya)   ── yuboruvchi: «mashina 20 daq.da»
                 avto: geofence KELDI (yuklash)                    ── hodisa: KELDI_YUKLASH
                          ▼ yuklash: foto + tarozi cheki (netto kg) ── hodisa: YUKLANDI
                 «Jo'nadim»                                        ── hodisa: JONADI  ── qabul qiluvchiga ETA
                          ▼ yo'lda (jonli xarita, ETA, kechikish)
                 avto: geofence YETDI (obyekt, 100–150 m)          ── hodisa: YETDI_OBYEKT; qabul qiluvchiga «300 m qoldi»
                          ▼ tushirish: foto                        ── hodisa: TUSHIRILDI
        Qabul qiluvchi: [Qabul] [Kam: miqdor] [Rad: sabab] + foto  ── hodisa: IMZO (operativ tasdiq)
                          ▼ kuzatuv O'CHADI, trek R2 ga yuklanadi
  ① ombor kirimi (mavjud t2_buyurtma_qabul_v1)  ② M-29 qatori
  ③ t·km tekshiruvi (haqiqiy km × tonna vs smeta, transport_tekshir)   ④ ESF-akt moslik yozuvi
  ⑤ «to'landi» holati (ikki tomon tasdig'i, P0)  ⑥ haydovchi reytingi (hujjatdan, REYTING §5)
```

Qoidalar:
- **Transport ikki marta olinmaydi (egasi qoidasi, repoda himoya triggeri bor).** Reys qiymati smetaga faqat shu material `transport_usul = 'tkm'` bo'lsa t·km qatori sifatida tushadi. Material `foiz` yoki `narx_ichida` bo'lsa, tizim «transport allaqachon hisobda» ogohlantirishini chiqaradi va smeta xarajat qatorini yaratmaydi (reys faqat logistika yozuvi bo'ladi). Grunt/chiqindi tashish kabi **ish qatorlari** (E310/С310/Е311) alohida: reys soni shu ishga dalil, lekin t·km qatori emas.
- **Qabul qiluvchi hisobsiz**: havola (`t2_havola_amal`, V3 §6.2, #853/#840 poydevori) orqali; tasdiq bo'lmasa 48 soatdan keyin avto-yopilish (mavjud `tasdiq_soat`), nizo bo'lsa ochiq qoladi. 4 xonali kod/QR ixtiyoriy ikkinchi omil.
- **Kuzatuv faqat faol reys paytida** (qabulidan tushirish/bekorgacha). Reysdan tashqarida joylashuv yig'ilmaydi va yuborilmaydi (8.7).
- **Voqealar** bazaga yoziladi (har biri 1 nuqta: lat, lng, vaqt, aniqlik, manba), jonli ping'lar yozilmaydi.

**Kim nimani ko'radi (real-time ko'rinish qoidasi):**

| Ko'ruvchi | Qachon | Nima | Nima ko'rmaydi |
|---|---|---|---|
| Dispetcher (haydovchi firmasi) | Hamma faol reys | Butun park xaritasi, ETA, holat, ogohlantirish | Reysdan tashqari joy |
| Yuboruvchi (havola) | Qabuldan «Jo'nadim» gacha + 30 daq. | Mashina, raqam, ETA yuklash nuqtasiga | Haydovchi telefoni, keyingi reyslar, tarix |
| Qabul qiluvchi (havola) | «Jo'nadim» dan tushirishgacha | Mashina, ETA, raqam, material, miqdor | Yuklashgacha yo'l, haydovchi telefoni |
| GP / mijoz | Obyektga tegishli reyslar | Yuqoridagidek + reys tarixi, treki (reys tugagach, soddalashtirilgan) | Boshqa obyektlar |
| Haydovchi | O'z reysi | O'zi va nuqtalar, kimlar ko'rayotgani soni | Boshqa haydovchilar |

### 4.3. Rollar bo'yicha oqimlar (to'liq ilova)

#### A. Haydovchi: QURAI ilovasidagi «Haydovchi» rejimi (alohida ilova EMAS)

**Nega alohida ilova emas:** QURAI Android ilovasi allaqachon bor (Room bazasi, `Outbox.kt` offline navbat, `PhotoQueue.kt` + `PhotoProcessor.kt` foto siqish, `KeystoreCipher`/`AppLock` xavfsizlik) [K]; **push (FCM) hozir ilovada YO'Q** (repoda topilmadi), Y1 da qo'shiladi; haydovchi boshqa rolda ham bo'la oladi (yakka tadbirkor + o'z ishchisi); bitta o'rnatish, bitta yangilanish. Alohida ilova faqat bitta sababda oqlanadi: Play Store joylashuv siyosati va ruxsat so'rovi **boshqa rollarni qo'rqitsa**. Yechim: joylashuv ruxsati faqat Haydovchi rejimida, birinchi «Reysni boshlash»da so'raladi (boshqa rol hech qachon ko'rmaydi). Agar Play ko'rigi (location declaration) umumiy ilovani to'xtatsa, «Haydovchi» alohida paket variantiga ajratiladi (`productFlavors`, kod bir xil) [T].

| Ekran | Nima | Texnik asos |
|---|---|---|
| **Bugun / Lenta** | Menga mos buyurtmalar (mashina turi, sig'im, hudud), narx, masofa; [Qabul] bir bosish; jadvalli reyslar «ishonchli ro'yxat»dan avval | `t2_yb_p1_yaqin_v1`, push: FCM (yangi qo'shiladi, yuqori ustuvorlik), zaxira Telegram. «Yaqin» hisobi **jonli GPS bilan emas**: haydovchi tanlagan hudud / oxirgi reys tugagan nuqta bilan (reysdan tashqarida GPS yo'q) |
| **Reys** (faol) | Qadamlar ketma-ketligi, katta tugmalar; navigatsiya; foto; tarozi cheki; qabul qiluvchi kodi | `t2_yb_p1_qadam_v1` / `p2_qadam_v1` |
| **Navigatsiya** | «Yo'l ko'rsat» → Yandex Navigator yoki Google Maps, ilovaning o'zi yo'l chizmaydi | Intent: `yandexnavi://build_route_on_map?lat_to=..&lon_to=..`, `google.navigation:q=lat,lng`; Android 11+ `<queries>` e'loni; o'rnatilmagan bo'lsa brauzer havolasi |
| **Daromad** | Reys narxi, hisoblangan, «to'landi» holati (ikki tomonlama), GP to'lov intizomi | P0; `t2_yb_tolov` ko'zgusi |
| **Reyting** | Ball, «nega» paneli, to'lov intizomi | REYTING §5 (haydovchi dimensiyasi), faqat o'ziga ko'rinadi |
| **Bo'shman** | «Qayerga qaytyapman» (backhaul) | 3-bosqich |

**Joylashuvni yig'ish (Android):**

| Masala | Qaror |
|---|---|
| Qachon | Faqat faol reys: «Reysni boshlash» bosilganda boshlanadi; tushirish/bekor/12 soat taymaut/«Reysni yakunlash» da o'chadi |
| Qanday | **Foreground service**, turi `location` (Android 14 `FOREGROUND_SERVICE_LOCATION`), doimiy bildirishnoma «Reys kuzatuvi yoqilgan»; fused provider |
| Ruxsat | `ACCESS_FINE_LOCATION` (+ `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`). **`ACCESS_BACKGROUND_LOCATION` so'ralmaydi**: servis foydalanuvchi ilovani ochiq turganda, tugma bosilgach ishga tushadi (Android «while-in-use» qoidasi) [T, maqsadli SDK'da sinov kerak]. Bu Play ko'rigi uchun ham yengil |
| Chastota | 10 soniyada 1 ta (harakatda, >5 km/s); to'xtaganda 30–60 s; yuklash/tushirish geofence ichida 30 s. Aniqlik: harakatda yuqori, to'xtaganda balanslangan |
| Batareya byudjeti | Maqsad ≤5%/soat [T, pilotda 3 xil telefonda o'lchanadi]; WebSocket 30 s keepalive; geofence kirish/chiqishni qurilma hal qiladi (tarmoqsiz ham) |
| Offline navbat | Voqealar (muhim) `Outbox.kt` navbatida, idempotent `operation_id` bilan qayta yuboriladi; fotolar `PhotoQueue`; jonli ping'lar navbatga **qo'yilmaydi**, lekin qurilmada halqa bufer (1 s/10 s, ≤1 soat) trek uchun saqlanadi |
| Tarmoq uzilsa | Jonli oqim to'xtaydi («aloqa yo'q», dispetcherga ogohlantirish 2 daq.dan keyin), tiklangach WebSocket qayta ulanadi; trek qurilmadagi bufer'dan to'liq tiklanadi |
| Rozilik | Birinchi marta aniq ekran: nima yig'iladi, qachon, kim ko'radi, qancha saqlanadi; rad etilsa reysni qabul qilish mumkin, lekin kuzatuvsiz (dispetcher bayroq ko'radi, reyting «dalil to'liq» ko'rsatkichi pasayadi) |
| Windows | Haydovchi rejimi Windowsda **yo'q** (haydovchi telefonda); Windows logist paneli 4.3.B |

**Telegram bot:** asosiy yo'l emas. Faqat (1) xabarnoma va push ishlamasa zaxira, (2) ilovasi yo'q haydovchi uchun ro'yxatdan o'tish havolasi va yengil «Qabul / Keldim / Yukladim / Tushirdim» tugmalari (kuzatuvsiz rejim; Convoy saboqi: zaxira yo'li doim ochiq).

#### B. Dispetcher (logist) paneli: veb (birinchi) va Windows (Compose, paritet)

| Imkoniyat | Tafsilot | Bo'lak |
|---|---|---|
| **Jonli xarita** | Butun park: mashina belgilari (rang = holat), tanlansa reys kartasi, 10–15 s yangilanadi; filtr: obyekt, material, haydovchi | Y1 |
| **Tayinlash / qayta tayinlash** | Reysni haydovchiga tayinlash, boshqa mashinaga o'tkazish (eski haydovchida kuzatuv avtomatik o'chadi, yangida yoqiladi); 2 token firma amali | Y1 |
| **ETA va kechikish** | ETA = qolgan masofa / oxirgi 5 daqiqalik tezlik (oddiy model, [T]); buyurtma oynasidan kechiksa sariq/qizil; keyin marshrut API bilan aniqroq | Y1 oddiy, Y3 aniq |
| **Ogohlantirishlar** | aloqa yo'q >2 daq.; 15 daq. to'xtab turish (geofence tashqarisida); marshrutdan chetlanish; ortiqcha yuk (tarozi cheki > sig'im); soxta GPS belgisi; kechikish | Y1 asosiy 4 ta |
| **Takroriy jadval** | «Har kuni 8:00, 12 mikser» shablon; tizim har kuni oldindan reys qatorlarini yaratadi; ishonchli haydovchilar avval | Y2 |
| **Backhaul** | Bo'sh qaytayotgan mashinaga mos yuk taklifi | Y3 |
| **Hisobot** | Kunlik reys, t·km, kechikish, to'lov holati | Y2 |

**Windows paritet:** ro'yxat, tayinlash, ogohlantirishlar Compose'da to'liq (mavjud `desktop` moduli, ui-common) [K]; **xarita** Compose Desktop'da tayyor komponent yo'q: tavsiya, bir xil veb-xaritani ichki brauzer (JCEF/WebView2) oynasida ko'rsatish [T, texnik sinov kerak]. Shuning uchun Windows paritet Y2 ga qoldirildi, Y1 da dispetcher veb panelda ishlaydi (egasi qarori «Windows = Compose, Tauri to'xtatilgan» saqlanadi).

#### C. Yuboruvchi (beton zavodi, karer, ombor): havola, hisobsiz

Material buyurtmasi (RFQ → buyurtma, V3 S8) tasdiqlangach «yetkazish: bizning mashina / tashqi haydovchi» tanlanadi. Tashqi bo'lsa yuboruvchi reysni ochadi (boshlovchi, to'laydi). Yuboruvchi havola oladi (Telegram yoki SMS):

| Nima ko'radi | Nima qila oladi |
|---|---|
| Bugungi mashinalar ro'yxati, har birining xaritadagi o'rni va ETA | [Yuklash boshlandi] [Yuklandi + tarozi cheki foto + netto kg] (ikkinchi manba: haydovchining raqami bilan solishtiriladi) |
| Mashina 300 m qolganda push/Telegram | Reysni bekor qilish (sabab bilan) |
| Qabul qilindimi (qabul qiluvchi tasdig'i) va ESF-ga tayyor dalil | — |

Qiymat: «mashinam qayerda, qabul qilindimi» telefon qilmasdan; yuboruvchi premium (V3 S8) ga o'tish kuprigi.

#### D. Qabul qiluvchi (prorab / omborchi): havola, hisobsiz, bir tugma

Reys «Jo'nadim» bo'lgach qabul qiluvchiga havola boradi (`t2_havola_amal`, bir martalik, 128-bit token, faqat shu reys, 8.4).

| Bosqich | Ekran |
|---|---|
| Yo'lda | Xarita, ETA, mashina raqami, material va miqdor; «keladigan vaqt o'zgardi» bildirishi |
| 300 m / geofence | Push/Telegram: «Mikser keldi: 8 m³ beton» |
| Qabul | **[Qabul] [Kam: miqdor] [Rad: sabab]** + foto (kamera, galereya yo'q) → bitta RPC: ombor kirimi (mavjud `t2_buyurtma_qabul_v1`) + M-29 qatori + t·km tekshiruvi + ESF moslik yozuvi, hammasi `operation_id` bilan idempotent |
| Keyin | Havola «Yakunlandi, rahmat»; tarix ko'rsatilmaydi |

**Transport ikki marta olinmasin:** qabul RPC'si avval materialning `transport_usul` ini tekshiradi; `tkm` bo'lmasa t·km qatori yaratilmaydi va qabul qiluvchiga ogohlantirish ko'rsatilmaydi (faqat GP/PTO ko'radi).

#### E. GP / mijoz: obyektdagi hamma reys

Obyekt sahifasida «Yuk» tabi: bugungi va tarixiy reyslar ro'yxati, jonli xarita (faol reyslar), **haqiqiy xarajat va smetadagi transport farqi** (reys haqi vs `transport_tekshir` natijasi, t·km farqi qizil bayroq), kechikishlar, soxta/shubhali reyslar. Reys tugagan treki xaritada qayta o'ynatiladi (R2 dagi soddalashtirilgan polyline).

#### F. Logistika kompaniyasi (firma)

Mavjud `t2_yb_p2_*` (park, tayinlash, haydovchi qo'shish) o'zgarmaydi: firma reysni qabul qiladi (bepul), o'z haydovchisiga tayinlaydi (2 token), hamma reysni dispetcher panelida (4.3.B) ko'radi. Firma haydovchilarini ilovaga havola bilan qo'shadi. Firmaga alohida obuna yo'q.

### 4.4. Mos tushirish (matching) va narx

- **Mosligi:** (1) jadvalli reysda GP/yetkazuvchining «ishonchli haydovchilar» ro'yxati avval, 10 daqiqada qabul bo'lmasa ochiq bozorga; (2) on-demand: mashina turi + sig'im + masofa (mavjud `t2_yb_p1_yaqin_v1`, radius 150 km), onlayn haydovchilarga xabar; (3) reyting va to'lov intizomi tartibi: yuqori reytingli haydovchiga avval xabar.
- **Narx:** mavjud formula `narx_baza + km × sinf stavkasi + yuklash + kutish`, ±15% diapazon (`t2_yb_sozlama`). Hozirgi default'lar **[T] taxminiy** (masalan samosval 8 500 so'm/km). **Haqiqiy tarif ochiq manbada topilmadi**: OLX/Glotr e'lonlarida «narx so'rov asosida», bitta e'londa «1 000 000 so'mdan» (nima uchun ekani noma'lum) [F: https://glotr.uz/uz/usluga-samasvalov-p-1103160/]. Shuning uchun **birinchi 200 reysning haqiqiy narxi (egasining Navoiy yetkazuvchilaridan) kalibrovka bazasi**; shu paytgacha `stavka_tkm` NULL (noma'lum = 0 emas).
- Haydovchi o'z narxini qarshi taklif bilan berishi mumkin (mavjud `taklif` rejimi), lekin sukut «qat'iy narx, birinchi qabul qilgan yutadi».

### 4.5. Narxlar (token, QQS bilan ko'rsatiladi; 1 token = 100 so'm [F: repo/Sim])

Qoida: **amalni boshlagan to'laydi, javob beruvchi bepul; hisobga bitta sinov (500 token); refund faqat isbotlangan tizim xatosida; obuna YO'Q.**

| Amal | Kim boshlaydi | Token | So'm (QQS bilan) | ~Reys qiymatiga nisbatan |
|---|---|---|---|---|
| Reys, jadvalli takroriy (beton, PGS kunlik) | GP/yetkazuvchi | 12 | 1 200 | ~0,27% (reys ~450 ming) |
| Reys, zudlik bilan shahar ichi | yuk egasi | 25 | 2 500 | ~0,55% |
| Reys, hajm shartnomasi doirasida (tender g'olibi) | GP | 8 | 800 | ~0,18% |
| Reys, shaharlararo (>100 km) | yuk egasi | 60 | 6 000 | ~0,2% (reys ~3 mln) |
| Katta hajm tenderini e'lon qilish | GP | 100 | 10 000 | — |
| Firma haydovchiga tayinlashi | firma | 2 | 200 | — |
| Boost (7 kun ko'rinishni oshirish) | haydovchi/firma | 100 | 10 000 | — |
| «Tekshirilgan» nishon (12 oy, bir martalik) | haydovchi/firma | 600 | 60 000 | — |
| Qabul qiluvchi tasdig'i, haydovchi qabuli, «to'landi» belgisi | javob beruvchi | **0** | **bepul** | — |

Hisob (v2): jonli kuzatuv, yuboruvchi/qabul qiluvchi havolasi va bir tugmali qabul ham reys narxiga **kiritilgan** (ko'ruvchilar uchun alohida haq yo'q; real-time xarajati ~1% tushum, 9.4-bo'lim). Bitta reysga t·km tekshiruvi, M-29/ombor yozuvi, dalil fotolari **ichiga kiritilgan** (alohida «transport tekshiruvi 40 token» olinmaydi; shu sababli Sim'da kannibalizatsiya ayirilgan, 7-bo'lim).

**Nega komissiya emas, token:** egasi qarori (obuna va foiz-komissiya o'rniga token). Takliflangan token narxi ~0,3% effektiv, ya'ni Yandex taksi 14,6% yoki Lalamove 20% ga qaraganda 50 baravar past; sababi: daromadimiz reyslar **soni** va **tarmoq** (GP boshqa pulli amallarni qiladi), har reysdan foiz olish kerak emas. Bu narxni 2 baravar oshirish sinovi mumkin (sezgirlik: ±30% narx = ±28% tushum).

**Mavjud kod bilan ziddiyat (hal qilinadi):** `t2_yb_sozlama.komissiya_foiz` va `YUK_BIRJASI_V1.md` «pilotda 0%, keyin 3%» deydi. Egasi qarori tokenlar. Tavsiya: `komissiya_foiz` **0 da qoldiriladi va UI/hisobda ishlatilmaydi**; `yb_hisob` «komissiya» jadvali rejasi bekor, o'rniga token yechish (mavjud `t2_token_*`). Aks holda bir reysga ikki xil haq olish xavfi.

### 4.6. Reyting va ishonch (hujjatdan)

Reyting soxta bo'lmaydi, chunki reys **tushirildi + qabul tasdig'i** bilan yopiladi (V3 §4.1 g'oyasi):

| Ko'rsatkich | Manba | Kim ko'radi |
|---|---|---|
| Yopilgan reyslar soni, t·km | reys + ombor kirimi | hamma |
| Vaqtida kelish | «keldim» vaqti va buyurtma vaqti | GP, yetkazuvchi |
| Qabul bahosi (kam/ortiqcha yuk, nuqson) | M-29 / qabul tasdig'i | GP |
| **GP to'lov intizomi** (haydovchi uchun) | F-2 imzo va to'lov sanasi farqi (V3 §4.3 indeksi) + shu reys «to'landi» tasdiqlari | haydovchi |
| Tekshirilgan nishon | 600 token, hujjat tekshiruvi (haydovchilik guvohnomasi, mashina hujjati, sug'urta) | hamma |

**To'lov holati ikki tomonlama:** haydovchi ham GP ham «to'landi» ni tasdiqlaydi; farq bo'lsa nizo. GP «kechikuvchi» belgisi haydovchiga ko'rinadi: shuning uchun haydovchi kafolatsiz GP dan reys olishdan oldin ogohlantiriladi, bu raqobatchilarda yo'q [T].

---

## 5. Pulni ushlash masalasi va huquqiy to'siqlar

### 5.1. QURAI mijoz pulini ushlay oladimi?

**Ushlamaydi.** Sabablar:
- Markaziy bank to'lov tashkilotlari va to'lov tizimi operatorlarini litsenziyalaydi: nizom № 3431 (2023-05-05), o'zgartirishlar № 3431-1 (2024-07-04); litsenziya uchun davlat boji 5 BHM [F: https://cbu.uz/uz/ ; https://lex.uz/docs/6461366 (matn o'qilmadi)].
- To'lov tashkiloti = «bank bo'lmagan, to'lov xizmatlarini ko'rsatishga vakolatli yuridik shaxs». KPMG yozishicha, minimal ustav kapitali 10 mlrd dan **20 mlrd so'mga** oshirilgan va aksiyadorlik jamiyati shakli talab qilinadi; 51 ta litsenziyalangan tashkilot bor [F, ikkilamchi: https://kpmg.com/uz/en/insights/2026/09/overview-of-payment-organizations.html; aniq shartlar tekshirilmagan]. Bu QURAI uchun hozir ma'nosiz xarajat.
- **Eskrou yoki split-to'lovni marketplace o'zi ushlasa litsenziya kerakmi: ochiq manbada javob topilmadi.** Qaror yuristdan (7-bo'lim, blokerlar).

### 5.2. Yo'l (uch bosqich)

| Bosqich | Qanday | Litsenziya | Haydovchiga to'lov tezligi | Qachon |
|---|---|---|---|---|
| **P0. To'g'ridan-to'g'ri** | Yuk egasi haydovchiga to'laydi (o'tkazma yoki naqd); QURAI faqat «to'landi» holatini ikki tomonlama yozadi, to'lov tarixini reytingga qo'shadi | Kerak emas | Kelishuv bo'yicha (GP tarixi ko'rinadi) | **MVP** |
| **P1. Provayder orqali eskrou** | Litsenziyali provayder (Payme/Click/Uzum yoki bank) pulni ushlab turadi va tushirish tasdig'idan keyin haydovchiga chiqaradi; QURAI faqat «ushla/chiqar» buyrug'ini yuboradi (mavjud `t2_yb_tolov` ko'zgusi va `TolovProvayder` interfeysi) | Provayderda; QURAI agent roli yuridik tekshiruvdan keyin | Tasdiqdan keyin 1 kun [T] (maqsad) | 2-faza, **yuridik xulosa va provayder shartnomasi bo'lgach** |
| **P2. O'z litsenziyasi / faktoring** | Tezkor to'lov (haydovchiga 24 soat ichida, GP keyin to'laydi) | Kapital/litsenziya yoki hamkor bank | 24 soat | 3-faza, tavsiya etilmaydi (kapital talabi) hamkor bilan bo'lmasa |

Uber Freight tezkor to'lov uchun 2,5% oladi [F]; bizda P1 da haydovchi bepul bo'lishi kerak (egasi qarori: haydovchi bepul), xarajatni provayder komissiyasi GP dan yoki token orqali qoplash masalasi ochiq (egasiga savol, 11-bo'lim).

### 5.3. Elektron hujjatlar (qonuniy talablar)

| Masala | Holat | Ta'siri |
|---|---|---|
| **Elektron TTN (tovar-transport yuk xati)** | Vazirlar Mahkamasi qarori № 673 (2023-12-21): 2024-04-01 dan yirik soliq to'lovchilar, **2024-07-01 dan barcha xo'jalik yurituvchi subyektlar** uchun elektron TTN majburiy; noto'g'ri ma'lumotli elektron TTN bilan tashish soxta hujjat bilan tashish [F: https://www.norma.uz/oz/qonunchilikda_yangi/tovar-transport_yuk_hatlari_-_faqat_elektron_shaklda ; ikkilamchi] | Reys dalili TTN **o'rnini bosmaydi**: QURAI TTN raqamini/skrinshotini reysga bog'laydi va tushirish dalilini TTN bilan solishtiradi; TTN ni Soliq tizimida yuk egasi/yetkazuvchi chiqaradi. API integratsiyasi **hujjati topilmadi** |
| **Yo'l varaqasi** | 2004 yildagi yo'riqnoma (ro'yxat № 1382) 2024-09-22 dan kuchini yo'qotgan deb belgilangan; **hozirgi elektron yo'l varaqasi tartibi topilmadi** [F: https://lex.uz/docs/-906218] | Hujjat so'zi «yo'l varaqasi» deb emas «reys dalili + TTN» deb ishlatiladi; yuridik tekshiruvgacha «yo'l varaqasini almashtiradi» deb va'da berilmaydi |
| **Davlat chegarasidan o'tish** | Xalqaro tashishda E-permit (Turkiya, Xitoy) 2026 dan; elektron navbat | MVP doirasiga **kirmaydi** (faqat mamlakat ichi) |
| **Haydovchi soliq maqomi** | YaTT / o'zini o'zi band qilgan / firma; QQS to'lovchi emasi taklifda 0%; manbalar ziddiyatli [R, `YUK_BIRJASI_V1.md` §1] | Reys kartasida QQS alohida satr, noma'lum = NULL; soliq maslahati platforma vazifasi emas |
| **Joylashuv ma'lumoti** | Haydovchi joyi shaxsiy ma'lumot; foydalanuvchi roziligi, saqlash muddati kerak [T, yuridik tekshiruv]. **v2:** jonli kuzatuv endi bor | Faqat faol reys paytida; jonli ping saqlanmaydi (xotirada); voqea nuqtalari + soddalashtirilgan trek R2 da 12 oy, keyin o'chadi; alohida rozilik ekrani; ko'ruvchi faqat o'z reysini ko'radi (8.7-bo'lim); yuridik xulosa Y0 da |
| **Platforma maqomi** | QURAI tashuvchi emas, dispetcher/vositachi (shartnoma shabloni) | Foydalanish shartnomasi va «yuk sug'urtasi yo'q» ogohlantirishi; yuridik ko'rik |

---

## 6. Daromad oqimlari

| # | Oqim | Qanday | Holat | Simulyatsiyada |
|---|---|---|---|---|
| 1 | **Reys tokeni** | Yuk egasi/GP/yetkazuvchi har reys uchun 8–60 token; asosiy oqim | MVP | Ha (90%+) |
| 2 | **Firma tayinlash tokeni** | Firma o'z haydovchisiga 2 token | 2-faza | Ha |
| 3 | **Katta hajm tenderi** | GP e'lon qilganda 100 token | 2-faza | Ha |
| 4 | **Boost** | Haydovchi/firma 100 token / 7 kun (ko'proq xabar, ro'yxatda yuqori) | 2-faza | Ha |
| 5 | **«Tekshirilgan» nishon** | 600 token / 12 oy, bir martalik (obuna emas) | 2-faza | Ha |
| 6 | **Yoqilg'i kartasi hamkori (referral)** | Hamkor har yangi faol haydovchi uchun 15 000 so'm (QQS'siz) [T]; BlackBuck misoli: yoqilg'i va yo'l to'lovi katta daromad bo'la oladi | 2–3-faza | Ha (kichik) |
| 7 | **Sug'urta hamkori (referral)** | Polis boshiga 30 000 so'm [T] (yuk/OSAGO/baxtsiz hodisa) | 3-faza | Ha (kichik) |
| 8 | **Shoshilinch ustuvorlik (shipper)** | +10 token bilan buyurtma xabari kengroq radiusga ketadi | 2-faza | **Yo'q** (yuqori tomon) |
| 9 | **Faktoring / tezkor to'lov** | Haydovchiga 24 soatda to'lash, GP dan keyin undirish | 3-faza, litsenziya/hamkor bank | **Yo'q** |
| 10 | **Bank/sug'urta uchun dalil hisoboti** | Reys tarixi bilan obyekt dalili (V3 S15) | Boshqa bo'lak | **Yo'q** (Sim'da bank oqimida) |

Chetlab o'tish xavfi: GP va haydovchi bir-birini tanigach platformadan tashqarida kelishishi mumkin (V3 §4.1 R2 xavfi). Himoya: haq juda kichik (~1 200–2 500 so'm), shuning uchun chetlab o'tishga arzimaydi; qiymat esa dalil (ombor/M-29/ESF), reyting va to'lov tarixi ichkarida qoladi.

---

## 7. Simulyatsiya natijalari (36 oy, `qurai_monetizatsiya_sim.py --yuk`)

Model mavjud baza simulyatsiyasining obyekt va GP sonini **o'qiydi** va ustiga yuk tushumini hisoblaydi (mavjud 3 stsenariy natijalari o'zgarmadi). Qo'shimcha CSV: `yuk_stsenariy_{pessimistik,baza,optimistik}.csv`, `yuk_xulosa.csv`, `yuk_sezgirlik_baza.csv`. Hamma parametr [T].

> v2 izohi: 7-bo'lim natijalari v1 modeli bilan hisoblangan va **o'zgarmadi** (token narxi, adopt, reyslar soni real-time dan bog'liq emas). v2 dagi yangi xarajat (real-time infratuzilma, SMS) 9.4-bo'limda alohida va tushumning ~1–6% i. Real-time tufayli adopt (reyslar ulushi) oshishi mumkin (jonli kuzatuv telefon qilishni kamaytiradi), lekin bu [T] va Simga kiritilmagan.

### 7.1. Asosiy taxminlar (baza; hammasi [T])

| Parametr | Pessimistik | **Baza** | Optimistik | Izoh |
|---|---|---|---|---|
| Yuk bo'lagi ishga tushadigan oy | 9 | **6** | 4 | MVP ≤8 hafta (v2, real-time bilan); GP ulanishidan keyin. Eslatma: Sim v1 da ishga tushish 6-oy edi; v2 MVP 2 hafta uzoqroq, lekin 4 tomon real-time bilan |
| Obyektga bog'liq reyslarning QURAI orqali o'tish ulushi (to'liq daraja) | 8% | **20%** | 35% | Qolgani telefon/qog'ozda; 6–10 oyda shu darajaga |
| Faol obyekt-oyiga yuk mashinasi reyslari | 35 | **60** | 90 | Taxmin: o'rta obyekt, beton + PGS + shcheben + armatura |
| Ochiq bozor: oyiga yangi yakka haydovchi | 15 | **60** | 150 | Telegram, haydovchi-haydovchi taklif |
| Ochiq bozor: oyiga yangi firma (8 mashina) | 0,5 | **2** | 4 | |
| Ochiq bozor: tashuvchi-oyiga reyslar | 4 | **6** (×0,5 mos tushish) | 8 | |
| Reys tokeni (o'rtacha, obyektga bog'liq / ochiq) | 15,5 / 30,5 | **15,5 / 30,5** | 15,5 / 30,5 | tarkib 4.5-bo'limdagi narxlardan |
| Faol tashuvchi boost / tekshirilgan nishon | 4% oy / 10% yil | **4% / 10%** | | |
| Sinov va referral yo'qotilishi, qaytarish | 4% va 1% | **4% va 1%** | | Sim bilan mos (2,9–3,7%, 1%) |

### 7.2. Natijalar (mln so'm/oy, sof, QQS'siz)

| Stsenariy | 12-oy | 24-oy | 36-oy | 36-oy: reyslar/oy | Yuk ulushi umumiy tushumda (12/24/36) |
|---|---|---|---|---|---|
| Pessimistik | 0,31 | 1,83 | 3,07 | 1 704 | 4,9% / 12,3% / 10,2% |
| **Baza** | **5,80** | **25,34** | **65,26** | **44 039** | **19,9% / 16,4% / 13,4%** |
| Optimistik | 36,36 | 232,62 | 703,51 | 504 269 | 37,5% / 26,5% / 23,0% |

| Baza: ko'rsatkich | 12-oy | 24-oy | 36-oy |
|---|---|---|---|
| Yuk sof tushumi (token + hamkor referral) | 5,80 | 25,34 | 65,26 |
| Shundan qo'shimcha (mavjud «transport tekshiruvi» tushumi ayirilgach) | 5,19 | 22,20 | 56,18 |
| Reyslar/oy: obyektga bog'liq / ochiq bozor | 2 260 / 924 | 13 109 / 2 593 | 40 506 / 3 533 |
| Ochiq tashuvchilar (yakka + firma mashinalari) | 308 | 864 | 1 178 |
| Effektiv token haqi / reys qiymati | ~0,30% | ~0,31% | ~0,33% |

36-oylik yig'indi (baza): sof 740 mln so'm, qo'shimcha 644 mln so'm, 472 ming reys. (Umumiy QURAI baza 36-oy yig'indisi 4 926 mln so'm, ya'ni yuk +13% atrofida.)

### 7.3. Nima qayerdan chiqadi

- **~92% reyslar GP obyektlaridan**, ~8% ochiq bozordan; ochiq bozor token tushumining ~15% i. Mahsulot GP ulanishiga bog'liq, haydovchilar bozoriga emas.
- Bitta obyekt to'liq QURAI orqali yuritilganda (adopt 100%): 60 reys × 15,5 token ≈ 930 token ≈ 93 000 so'm/obyekt-oy (QQS bilan); GP'ning boshqa token sarfi ~3 100 token/obyekt-oy (F-2 450 + hujjat 10×140 + paket, sverka, AI, ERI, transport tekshiruvi; `CORE_USAGE` dan qo'pol hisob). Demak to'liq o'tganda yuk ~30% qo'shimcha bo'lardi, lekin baza stsenariyda faqat 20% reys o'tadi.
- **Sezgirlik (baza, ±30%, 36 oylik tushumga):** reys tokeni narxi ±27,8%; reyslar ulushi (adopt) ±22,4%; obyekt-oyiga reyslar soni ±22,4%; tashuvchi-oyiga reyslar ±6,7%; oyiga yangi haydovchi ±5,5%; oyiga yangi firma ±2,0%; ishga tushish 3 oy erta +5,0% / 3 oy kech −5,3%. **Xulosa: ochiq bozorga haydovchi jalb qilishga pul sarflash arzimaydi; asosiy dastak: GP qamrovi va reyslar ulushi.**

---


## 8. Real-time arxitektura, maxfiylik va baza byudjeti (Supabase, hozir ~498 MB / 500 MB)

**Qoida (egasi talabi + baza holati):** jonli joylashuv Postgres'ga **yozilmaydi**. Jonli oqim = vaqtinchalik kanal (xotirada, hech qayerda saqlanmaydi). Bazaga faqat reys voqealari, R2 ga reys tugagach soddalashtirilgan trek (bazada faqat havola). Hozirgi holat bu mahsulotni Free'da qurishga imkon bermaydi (V3 §5.6, §6.8); MVP boshlanishidan oldin Pro qarori (S0) hal bo'lishi shart (voqealar va foto metasi uchun ham).

### 8.1. Real-time texnologiyani tanlash (narxlar rasmiy hujjatlardan, 2026-12-04 o'qildi)

| Variant | Limit va narx [F, manba] | Joylashuv oqimi uchun xulosa |
|---|---|---|
| **Supabase Realtime (Broadcast)** | Bir vaqtdagi ulanish: Free 200, Pro 500, Team 10 000. Xabar/soniya: 100 / 500 / 2 500. Kiritilgan: Free 2 mln xabar+200 ulanish; Pro 5 mln xabar+500 ulanish; oshganda $2,5 / 1 mln xabar, $10 / 1 000 ulanish. **Hisob: bitta broadcast = 1 yuborilgan + har bir qabul qiluvchiga 1 ta** (4 kishi tinglasa 5 xabar). Pro $25/oy, Team $599/oy. [https://supabase.com/docs/guides/realtime/limits ; https://supabase.com/docs/guides/realtime/pricing ; https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages ; https://supabase.com/pricing] | Mavjud bazaga yaqin, yangi servis kerak emas. Lekin xarajat **ko'ruvchilar soniga proporsional** (dispetcher + yuboruvchi + qabul qiluvchi = ~3× xabar), Pro'da 500 ulanish ~1 000 reys/kunda tugaydi, 500 xabar/s chegarasi 5 000 reys/kunda yaqinlashadi. Free'da (200 ulanish, 2 mln xabar) faqat kichik pilot |
| **Cloudflare Durable Objects + WebSocket (Hibernation)** — **TANLANDI** | Kelgan WebSocket xabari 20:1 hisoblanadi (100 xabar = 5 so'rov), **chiqayotgan xabar va protokol ping bepul**. Paid: 1 mln so'rov/oy kiritilgan, keyin $0,15/mln; davomiylik 400 000 GB-s kiritilgan, keyin $12,5/mln GB-s; uyquda (hibernation) turgan ob'ekt davomiylik to'lamaydi; SQLite saqlash: 5 GB kiritilgan. Free: faqat SQLite DO, 100 000 so'rov/kun, 13 000 GB-s/kun. Workers Paid minimal $5/oy. [https://developers.cloudflare.com/durable-objects/platform/pricing/ ; https://developers.cloudflare.com/durable-objects/best-practices/websockets/] | Narx ko'ruvchilar soniga bog'liq emas; 1 000 reysda ~$6/oy. Bizda Cloudflare (Pages, R2, Worker) allaqachon bor [K: `frontend/wrangler.toml`, `mcp/smeta-mcp-remote`]. Kamchilik: yangi Worker (DO sinflari Pages Functions ichida bo'lmaydi, alohida Worker kerak [T]), DO'ni o'zimiz yozamiz va monitoring qilamiz |
| Ably / Pusher / PubNub (boshqarilgan pub/sub) | Narxlari bu hujjatda **tekshirilmadi** [T] | Yana bir vendor, har xabar/ulanish uchun to'lov; faqat DO muammo bo'lsa zaxira |
| Firebase Realtime DB / Firestore | Tekshirilmadi [T]; hujjat/qiymat yozish asosida narxlanadi | Har ping — yozish, aynan qochayotgan model; **tavsiya etilmaydi** |
| O'z serveri (VPS, Centrifugo / MQTT) | Tekshirilmadi [T] | Arzon, lekin ops va 24/7 javobgarlik; hozir ortiqcha |

**Qaror:** Cloudflare Durable Objects (WebSocket Hibernation) + alohida Worker `qurai-rt`. Xabarlar ustida yupqa interfeys (`RtKanal`: `ping`, `voqea`, `obuna`) yoziladi, shunda keyin Supabase/Ably ga almashtirish mumkin. **Supabase Realtime** ishlatilmaydi (ko'ruvchi soniga proporsional narx va 500 ulanish chegarasi). Mavjud `t2_outbox → t2_bildirishnoma → Telegram/push` oqimi o'zgarmaydi (voqealar uchun).

**Joylashuvni saqlash joyi (ZRU-547):** Durable Object'ning joyi Cloudflare tanlaydi (O'zbekistonda emas; `locationHint` bilan Yevropa/Yaqin Sharq tomon yo'naltiriladi [T]). Jonli ping hech qayerda saqlanmaydi, shuning uchun saqlash/mahalliylashtirish talabi asosan R2 dagi trek va bazadagi voqea nuqtalariga tegishli (8.7). Supabase serveri allaqachon chet elda (Sidney) [K, `wrangler.toml` izohi]. **Yuridik xulosa kerak** (14-bo'lim).

### 8.2. Arxitektura diagrammasi

```mermaid
flowchart LR
  subgraph Mijozlar
    H["Haydovchi (Android, Haydovchi rejimi)\nforeground service, 10 s ping"]
    L["Dispetcher (veb / Windows)"]
    Y["Yuboruvchi (havola, hisobsiz)"]
    Q["Qabul qiluvchi (havola, hisobsiz)"]
    G["GP / mijoz (veb, Android)"]
  end
  subgraph Cloudflare
    BFF["Pages Functions /api/rt/* (ticket berish)"]
    W["Worker qurai-rt (WebSocket yo'naltirish, ticket tekshiruvi)"]
    PARK["Durable Object PARK (kompaniya/hudud):\nhaydovchi ulanishlari, dispetcher obunasi,\nxotirada oxirgi nuqta + 2 soatlik halqa"]
    REYS["Durable Object REYS (bron_id):\nyuboruvchi/qabul qiluvchi/GP ko'ruvchilari,\nETA, geofence tekshiruvi"]
    R2[("R2: trek (polyline), foto, tarozi cheki")]
  end
  subgraph Supabase
    DB[("Postgres: reys voqealari, ledger,\nR2 havolasi (jonli joy YO'Q)")]
    OB["t2_outbox → t2_bildirishnoma"]
  end
  H -- "WSS ping (jonli)" --> W --> PARK
  PARK -- "faqat ko'ruvchi bor reysga" --> REYS
  PARK -- "WSS push" --> L
  REYS -- "WSS push" --> Y
  REYS -- "WSS push" --> Q
  REYS -- "WSS push" --> G
  H -- "HTTPS: voqea (idempotent RPC)" --> BFF --> DB
  H -- "HTTPS: foto, yakuniy trek" --> BFF --> R2
  BFF -- "voqea e'loni (ichki)" --> PARK
  DB --> OB -- "Telegram / FCM xabarnoma" --> H
  OB --> Q
```

Oqimlar: (1) **jonli** = WebSocket, saqlanmaydi; (2) **voqea** = HTTPS RPC bazaga (kafolatli, idempotent), shu zahoti real-time kanalga ham e'lon qilinadi; (3) **fayl** = R2 (presigned/BFF orqali), bazada faqat kalit va xesh.

### 8.3. Kanal va mavzu (topic) dizayni

| Ob'ekt | Kalit | Kim ulanadi | Rol |
|---|---|---|---|
| `PARK` DO | `park:{tashuvchi_kompaniya_id}` (>400 haydovchi bo'lsa `:{shard}`); yakka haydovchilar uchun `park:yakka:{hudud}` | haydovchilar (yozadi), dispetcher (o'qiydi) | Ping qabul qiladi, xotirada oxirgi nuqta va 2 soatlik halqa bufer, geofence va «aloqa yo'q» tekshiruvi, dispetcherga tarqatish |
| `REYS` DO | `reys:{bron_id}` | yuboruvchi, qabul qiluvchi, GP (faqat o'qish) | Faqat ko'ruvchi ulangan bo'lsa `PARK` shu reysning nuqtasini unga yo'naltiradi (ko'ruvchi yo'q bo'lsa qo'shimcha so'rov ketmaydi); ETA hisoblaydi |

Xabar turlari (JSON, ≤100 bayt; keyin ikkilik formatga o'tish mumkin):

| Tur | Yo'nalish | Maydonlar |
|---|---|---|
| `p` (ping) | haydovchi → PARK | `bron, lat, lng, tezlik, yo'nalish, aniqlik, ts, seq, mock?` |
| `v` (voqea e'loni) | BFF → PARK/REYS | `bron, tur(QABUL/KELDI_YUKLASH/YUKLANDI/JONADI/YETDI_OBYEKT/TUSHIRILDI/IMZO), vaqt` |
| `pos` | PARK/REYS → ko'ruvchi | `bron, lat, lng, eta_daq, holat` (haydovchi telefoni/ismi ko'rsatilmaydi, faqat raqam) |
| `ogoh` | PARK → dispetcher | `bron, tur(ALOQA_YOQ/TURIB_QOLDI/CHETLANISH/ORTIQCHA_YUK/MOCK/KECHIKISH)` |

**Uzluksizlik:** ulanish uzilsa mijoz eksponensial kutish bilan qayta ulanadi; qayta ulanganda oxirgi nuqta darhol yuboriladi (DO xotirasida). DO qayta ishga tushsa xotira yo'qoladi, lekin voqealar bazada, jonli joy keyingi ping bilan tiklanadi (≤10–30 s). Ping tezligi: ~0,1 xabar/s/haydovchi; bitta PARK DO uchun 400 haydovchi ≈ 40 kelgan xabar/s, DO uchun yengil [T, yuklama sinovi bilan tasdiqlanadi].

### 8.4. Autentifikatsiya (qisqa muddatli imzolangan ticket)

| Ko'ruvchi/yozuvchi | Qanday kiradi | Ticket (imzolangan, ES256/HMAC, Worker sirri) |
|---|---|---|
| Haydovchi | Mavjud ilova sessiyasi → BFF `/api/rt/ticket` (RPC reys egasi/tayinlanganini tekshiradi) | `{rol:haydovchi, aktor, bron, park, exp ≤10 daq.}`, WS ichida yangilanadi; yozish faqat o'z `bron` uchun |
| Dispetcher | Sessiya + `t2_azolik` (kompaniya a'zosi, rol ruxsati) | `{rol:dispetcher, park, exp ≤10 daq.}`, o'qish |
| GP / mijoz | Sessiya + obyekt ruxsati (RPC) | `{rol:gp, bron[] yoki obyekt, exp}` |
| **Yuboruvchi / qabul qiluvchi (hisobsiz)** | `t2_havola_amal` tokeni (≥128 bit, bazada faqat xesh, bir reys + bir rol, V3 §6.2) → `/api/rt/havola` almashtiradi | `{rol:yuboruvchi|qabul, bron, exp ≤15 daq.}`, faol reys paytida yangilanadi; reys yopilgach +30 daq. dan keyin amal qilmaydi; havola bekor qilinadi (dispetcher/GP «havolani o'chirish») |

Qoidalar: ticket faqat bitta `bron` yoki park doirasi uchun; boshqa kompaniya (tenant) ticketi bilan boshqa park'ga ulanib bo'lmaydi (DO kirishda `park`/`bron` ni tekshiradi); qabul qiluvchi/yuboruvchi **faqat o'qiydi**, yozish va boshqa reysga o'tish taqiqlangan; ulanish tezligi chegarasi (IP/qurilma) va havolaga urinishlar jurnali; ticket URL'da emas, WebSocket ichki birinchi xabarida (log'larga tushmasin) [T].

### 8.5. Nima bazaga, nima R2 ga, nima hech qayerga

| Ma'lumot | Qayerda | Qancha | Muddat |
|---|---|---|---|
| **Jonli ping** (har 10 s) | Faqat DO xotirasi (oxirgi nuqta + 2 soatlik halqa) | 0 bayt diskda | Reys tugaguncha, so'ng o'chadi |
| **Reys voqealari** (QABUL, KELDI_YUKLASH, YUKLANDI, JONADI, YETDI_OBYEKT, TUSHIRILDI, IMZO, TOLANDI; har biri 1 nuqta + vaqt + aniqlik + manba) | Postgres (`t2_yb_hodisa` + `meta jsonb`, mavjud) | 8–9 qator ≈ 2 KB; **issiq qator jami ~3,5 KB/reys** [T] | **30 kun issiq**, keyin ixcham (~0,4 KB/reys: reyting, t·km, to'lov, R2 havolasi) doimiy; batafsil JSON R2 ga arxiv |
| **Yakuniy trek** (reys tugagach, qurilmadagi to'liq buferdan Douglas–Peucker ~15–20 m bilan soddalashtirilgan, ~60–120 nuqta, gzip) | **R2** `yuk/trek/{yil}/{bron}.gz` | ~2–4 KB/reys | 12 oy (nizo bo'lsa uzoqroq) |
| Foto: yuklash, tushirish, tarozi cheki, qabul qiluvchi foto | R2 (mavjud foto oqimi, mijozda ~350 KB gacha siqiladi) | ~1,4 MB/reys (4 ta) | 12 oy |
| Trek va foto xeshi | Postgres | ~0,1 KB/reys (ixchamga kiradi) | doimiy |

Trekning ishonchli manbai: **qurilmadagi halqa bufer** (tarmoq uzilsa ham to'liq). Qurilma o'chib qolsa zaxira: PARK DO dagi 2 soatlik halqa reys yopilganda soddalashtirilib R2 ga yoziladi. Mavjud `t2_yb_joy` jadvali endi **jonli ping qabul qilmaydi**: `p1_joy_v1` / `p2_joy_v1` RPC'lari voqea nuqtasida bir marta yozadigan qilib o'zgartiriladi, `iz jsonb` va `t2_yb_tashuvchi.joy_*` ping'da yangilanmaydi (14.4).

### 8.6. Baza va R2 hajmi: 100 / 1 000 / 5 000 reys/kun (hammasi [T], formulalari ochiq)

Taxmin: issiq qator 3,5 KB/reys, 30 kundan keyin ixcham 0,4 KB/reys; foto 1,4 MB/reys, trek 3 KB/reys; foto/trek R2 da 12 oy. Faol kuzatuv o'rtacha 1,5 soat/reys, ping 10 s ⇒ ~540 nuqta/reys.

| Kuniga reys | Reys/yil | **DB, 1-yil oxirida** (30 kunlik issiq oyna + ixcham) | DB, har keyingi yil o'sishi (ixcham) | **R2, 12 oylik to'plam** | R2 yozish (Class A/oy) |
|---|---|---|---|---|---|
| 100 | 36 500 | **~24 MB** (issiq 9 MB + ixcham 15 MB) | ~15 MB/yil | **~51 GB** | ~15 000 (bepul kvota 1 mln ichida) |
| 1 000 | 365 000 | **~240 MB** | ~146 MB/yil | **~512 GB** | ~150 000 |
| 5 000 | 1 825 000 | **~1,2 GB** | ~730 MB/yil | **~2,6 TB** | ~750 000 |

Hisob: DB = reys/yil × 0,4 KB + 30 kunlik reys × (3,5 − 0,4) KB; R2 = reys/yil × (1,4 MB + 3 KB). Misol 1 000/kun: 365 000 × 0,4 = 146 MB; 30 000 × 3,1 KB = 93 MB; jami 239 MB.

Izohlar: (1) 100/kun da baza Pro'ga o'tgach muammo emas; Free'da (500 MB) 24 MB ham mavjud ~2 MB bo'sh joyga sig'maydi, ya'ni S0 shart. (2) 5 000/kun da 8 GB Pro disk ~7 yilga yetadi, lekin issiq oyna 30 kundan 14 kunga qisqartirilishi yoki ixcham ledger oylik jamlanishi mumkin. (3) Oldingi hujjat (v1) baza stsenariysi: 36-oy oxirida DB 462 MB / R2 360 GB; v2 da trek va qo'shimcha foto (tarozi cheki, qabul foto) hisobga olindi, DB hajmi 30 kunlik oyna bilan oldingidan ancha past. (4) R2 narxi: $0,015/GB-oy, 10 GB bepul, chiqish (egress) bepul, Class A $4,5/mln [F: https://developers.cloudflare.com/r2/pricing/].

### 8.7. Maxfiylik: ZRU-547 va saqlash (yuridik xulosa kerak, 14-bo'lim)

| Qoida | Qanday amalga oshadi |
|---|---|
| Joylashuv faqat reys paytida | Servis faqat faol reysda ishlaydi; reysdan tashqarida ruxsat bo'lsa ham yuborilmaydi; bildirishnoma doim ko'rinadi |
| Aniq, alohida rozilik | Birinchi reysdan oldin ekran: maqsad (reys kuzatuvi, dispetcher/yuboruvchi/qabul qiluvchi ko'radi), saqlash muddati, rad etish yo'li; rozilik vaqti va versiyasi bazada. Rad etish mumkin (reys kuzatuvsiz, bayroq bilan) |
| Minimal ko'rsatish | Ko'ruvchi faqat o'z reysini, faqat kerakli oraliqda ko'radi (4.2 jadval); haydovchi telefon raqami, ismi, tarixi yuboruvchi/qabul qiluvchiga ko'rinmaydi, faqat mashina raqami |
| Saqlash | Jonli: 0 (xotira). Voqea nuqtalari: ixcham ledger doimiy (reyting uchun, aniq koordinata 12 oydan keyin o'chiriladi/umumlashtiriladi). Trek va foto: 12 oy, keyin o'chiriladi (nizo bo'lsa to'xtatiladi). Haydovchi so'rasa o'z reyslari treki o'chiriladi (hujjat dalili bo'lmasa) |
| O'z-o'zini ko'rish | Haydovchi reysda «hozir N kishi kuzatmoqda» ko'radi; tugagach «kuzatuv o'chdi» |
| Mahalliylashtirish | Jonli ping hech qayerda saqlanmaydi; R2 uchun yurisdiksiya sozlamasi va bazani ro'yxatdan o'tkazish talabi yuristdan so'raladi (Supabase hozir Sidneyda) [T] |
| Xavfsizlik | Ticketlar qisqa umrli; WSS shifrlangan; trek R2 yopiq bucket, kirish BFF orqali; havola tokeni xeshlanadi |

### 8.8. Firibgarlikka qarshi (GPS, foto, tarozi cheki)

| Xavf | Himoya | Natija |
|---|---|---|
| **Soxta GPS** (mock location, emulyator) | Android `Location.isMock()` / mock provider bayrog'i, Play Integrity bahosi [T], dasturchi rejimi belgisi; sakrash/tezlik haqiqiy emas (>150 km/s yoki joy sakrashi); ping tartibi (`seq`) va vaqt oralig'i | `MOCK` ogohlantirishi dispetcherga; reys «dalil zaif» bayrog'i; reytingga **faqat moderator ko'rigidan keyin** ta'sir qiladi (REYTING §8.3 e'tiroz oqimi) |
| Foto eski yoki boshqa joyda olingan | Faqat ilova ichidagi kamera (galereya yo'q), **server vaqti** tamg'asi, EXIF vaqt ±10 daq., EXIF/qurilma joyi voqea geofence ichida (aniqlikka qarab), xesh (sha256) darhol, takror foto xeshi/perseptual xesh [T] | Mos kelmasa «shubhali» bayroq, qabul qiluvchi ko'rishi mumkin |
| Tarozi cheki soxta / yo'q | Foto + netto kg kiritish (haydovchi) va (ixtiyoriy) yuboruvchining ikkinchi kiritishi; mashina sig'imiga nisbatan ortiqcha yuk tekshiruvi; yuboruvchi, haydovchi, qabul qiluvchi uchta qiymatni solishtirish (kamomad = M-29 farqi). OCR keyin [T] | Farq >foiz bo'lsa dispetcher/GP ko'radi, qabul qiluvchi «Kam» tanlaydi |
| Ortiqcha km / aylanma yo'l | Trek uzunligi va marshrut taxminiy km (`yuk-marshrut.ts` [K]) solishtiriladi; farq >15% bayroq [T] | t·km tekshiruvi (`transport_tekshir`) haqiqiy km bilan ishlaydi |
| Reysni ilovasiz yopish / yolg'on «keldim» | Geofence hodisasi qurilma va server (PARK DO) ikkalasida; qo'lda «keldim» faqat geofence'dan tashqarida izoh bilan | Reyting «dalil to'liq» ko'rsatkichi |
| Qabul qiluvchi tomonidan soxta rad | Ikkala foto, trek, geofence vaqti; nizo oqimi mavjud `t2_yb_nizo` | Nizo; haydovchiga ham himoya |

---

## 9. Bosqichli reja (bo'laklar) va xarajat

### 9.1. Mavjud nima bor (qayta qurilmaydi)

| Qatlam | Bor | Fayl |
|---|---|---|
| Yuk e'loni, taklif, bron, dalil (R2), baho, nizo, to'lov ko'zgusi | `t2_yb_*` | `20261201000000_t2_yuk_birjasi_v1.sql` |
| Qat'iy narx rejimi, yaqin yuklar, qadamlar (keldi/yuklandi/yo'lda/yetkazdi), ega kuzati, ombor qabul so'rovi; **`t2_yb_joy` (har ping'da UPSERT: o'zgartiriladi)** | `t2_yb_p1_*` | `20261216400000_t2_logistika_yuk_p1_v1.sql` |
| Firma haydovchisi, tayinlash, narx formulasi, iz arxivi, bekor qilish | `t2_yb_p2_*` | `20261216410000_t2_logistika_yuk_p2_v1.sql` |
| Park, reys, tannarx, tariflar | `t2_tr_*` | `20261123000000_t2_transport_v1.sql` |
| Material transport usuli (ish/tkm/foiz/narx_ichida), ikki marta himoyasi | transport turi | `20270120200000_t2_transport_turi_v1.sql` |
| Veb sahifalar, BFF | haydovchi, yuk egasi, marshrut, dalil | `frontend/src/admin/yuk-tashish/`, `yuk-birjasi/`, `functions/api/yuk-tashish.ts`, `yuk-dalil.ts`, `yuk-marshrut.ts` |
| Android poydevori | Room, `Outbox.kt`, `PhotoQueue.kt`, `PhotoProcessor.kt`, Keystore/AppLock; Windows `desktop`, `ui-common` | `android-native/` |
| **Yo'q / noma'lum** | Android joylashuv ruxsati va servisi; FCM push; WebSocket/Durable Object; qabul qiluvchi hisobsiz havola (`t2_havola_amal`, #853/#840 OCHIQ PR, V3 §6.2); Telegram haydovchi boti; token yechish; reys → M-29/t·km avto-bog'lash; ixcham ledger/arxiv | tekshirish kerak |

Eslatma: migratsiya fayl nomlari (20261216..., 20270120...) bugungi sanadan keyin; prodda qo'llanganligini L0 tekshiradi (men baza bilan ishlamadim).

### 9.2. Bo'laklar (har birida DB MB/yil, bog'liqlik, hajm; S ≤1 hafta, M 2–4, L >1 oy [T])

DB MB/yil ustunlari: kuniga 100 / 1 000 / 5 000 reysda (8.6 formulasi, 30 kunlik issiq oyna).

| Bo'lak | Nima | DB MB/yil (100 / 1 000 / 5 000) | Bog'liqlik | Hajm |
|---|---|---|---|---|
| **Y0** | Pro qarori (S0); `komissiya_foiz`=0; `t2_yb_joy` ping'da yozishni o'chirish qarori; Cloudflare Workers Paid ($5) va R2; Play Console joylashuv deklaratsiyasini boshlash; yuridik xulosa so'rovi (joylashuv, TTN, to'lov) | 0 | V3 S0 | S |
| **Y1 (MVP, ≤8 hafta): 4 tomon real-time bilan** | Quyida 9.3 | **24 / 240 / 1 200** (voqealar + ixcham) + ~1 (rozilik) | Y0, S2 (havola #853/#840), mavjud `t2_yb_p1/p2`, V3 S8 qisman | L (≈8 hafta, 2 dasturchi [T]) |
| **Y2** | Jadvalli takroriy reyslar (smeta/grafikdan) + ishonchli ro'yxat; Windows Compose paritet (ro'yxat + ichki brauzerda xarita); firma hisoboti; boost va «tekshirilgan» nishon; kunlik GP to'lov intizomi | +2 / +3 / +5 (shablon, ogohlantirish bayroqlari) | Y1 | M |
| **Y3** | Marshrut API bilan aniq ETA; qaytish yuki (backhaul); katta hajm tenderi (mavjud `t2_tender_*`); shaharlararo; yoqilg'i hamkori | +1 / +2 / +3 | Y2, S13 | M |
| **Y4** | Provayder orqali eskrou (P1); sug'urta hamkori; faktoring faqat hamkor bank bilan | +4 / +37 / +183 (to'lov hodisalari) | yuridik xulosa, provayder shartnomasi | L |

MVP **kirmaydi:** eskrou, tender, boost, jadvalli reyslarni avtomatik yaratish, Windows paritet, backhaul, marshrut API, OCR, xalqaro, LoadMe import.

### 9.3. MVP (Y1) ≤8 hafta: nima har bir tomon uchun, haftama-hafta

Har hafta oxirida ishlaydigan natija (vertikal bo'lak); real-time 2-haftadan ko'rinadi.

| Hafta | Natija | Kim ko'radi |
|---|---|---|
| 1 | `qurai-rt` Worker + `PARK`/`REYS` DO skeleti, ticket berish (`/api/rt/*`), `t2_yb_p3_hodisa_v1` (idempotent voqea RPC); Play deklaratsiya yuborildi; FCM loyihasi | texnik |
| 2 | Android Haydovchi rejimi: ruxsat/rozilik, foreground service, 10 s ping, qurilma buferi; dispetcher veb xaritasida **birinchi jonli nuqta** | haydovchi, dispetcher |
| 3 | Lenta + qabul (FCM push), reys qadamlari, navigatsiya intenti, foto (`PhotoQueue`), voqealar offline navbat (`Outbox`) | haydovchi |
| 4 | **Yuboruvchi/qabul qiluvchi havolasi**: ticket almashtirish, jonli xarita, ETA (oddiy), 300 m xabari (Telegram/push); avto geofence (qurilma + PARK) | yuboruvchi, qabul qiluvchi |
| 5 | **Bir tugma qabul** (foto + miqdor) → ombor kirimi + M-29 + t·km tekshiruvi (ikki marta himoyasi); tarozi cheki | qabul qiluvchi, GP |
| 6 | Dispetcher: tayinlash/qayta tayinlash, 4 ogohlantirish (aloqa yo'q, to'xtab qolish, kechikish, mock); GP «Yuk» tabi: reyslar + smeta farqi | dispetcher, GP |
| 7 | Reys tugaganda trek R2 ga, ixcham ledger/30 kun arxiv; reys tokeni yechish; to'lov P0 («to'landi» ikki tomonlama); haydovchi daromad/reyting ekrani | hamma |
| 8 | Pilot: egasining 3–5 obyekti, 2 yetkazuvchi, 10–20 haydovchi; batareya va ulanish sinovi 3 xil telefonda; Telegram zaxira yo'li; KPI o'lchash | hamma |

**MVP hajm xavfi (halol):** 8 hafta 2 dasturchi uchun siqiq. Birinchi kesiladigan narsalar (ketma-ketlikda): Telegram zaxira tugmalari, tarozi chekini yuboruvchi tomonidan ikkinchi kiritish, GP «Yuk» tabi smeta farqi. Kesilmaydigan yadro: haydovchi servisi + PARK/REYS DO + qabul qiluvchi bir tugma. Play joylashuv deklaratsiyasi ko'rik muddati noma'lum [T]: shuning uchun 1-haftadayoq yuboriladi; kechiksa pilot APK'ni to'g'ridan-to'g'ri tarqatish bilan boshlanadi (mavjud `AppUpdate.kt` oqimi [K]).

### 9.4. Xarajat: oylik infratuzilma va simulyatsiya daromadi (3 miqyos)

Taxminlar [T]: 1,5 soat faol kuzatuv/reys, 10 s ping (540 ping/reys), ko'ruvchilar o'rtacha 2 ta (dispetcher, yuboruvchi/qabul qiluvchi qisman), 30 kun/oy, foto 1,4 MB/reys, kurs ~12 500 so'm/$ [T]. Har ping DO'da 1/20 so'rov hisoblanadi; ko'ruvchi bo'lgan reysga `PARK→REYS` yo'naltirish reysning ~50% ida (1 so'rov/ping) [T].

**Oylik ping soni:** 100/kun → 1,62 mln; 1 000/kun → 16,2 mln; 5 000/kun → 81 mln.

| Kuniga reys | **DO (tanlangan)** so'rov (mln) → narx | R2 (12-oy to'plamda) | Supabase Pro | Qo'shimcha (hisob/hosting) | **Jami $/oy** | so'm/oy |
|---|---|---|---|---|---|---|
| 100 | 0,08 + 0,81 = 0,9 (kiritilgan 1 mln ichida) → Workers Paid **$5** | 51 GB → $0,6 | $25 (S0 uchun kerak) | — | **~$31** | ~0,39 mln |
| 1 000 | 0,81 + 8,1 = 8,9 → $5 + $1,2 = **$6** | 512 GB → $7,5 | $25 | — | **~$39** | ~0,49 mln |
| 5 000 | 4,05 + 40,5 = 44,6 → $5 + $6,5 = **$12** | 2,6 TB → $38 + Class A $3,4 | $25 + hisoblash qo'shimchasi ~$100 [T, narx tekshirilmadi] | — | **~$180** | ~2,3 mln |

DO davomiyligi (GB-s) 5 000/kun da ham ~50 000 GB-s (kiritilgan 400 000 ichida) [T, xabar boshiga ~5 ms taxmin].

**Taqqoslash: agar Supabase Realtime tanlansa** (har ping = 1 + ko'ruvchilar 2 = 3 xabar):

| Kuniga reys | Xabar/oy | Narx ($/oy): Pro $25 + oshgan xabar $2,5/mln | Ulanish chegarasi |
|---|---|---|---|
| 100 | 4,9 mln | $25 (kiritilgan 5 mln ichida, chegarada) | Bir vaqtda ~30–60 ulanish, yetadi |
| 1 000 | 48,6 mln | **~$134** | ~500 ulanishga yaqin: Pro chegarasi |
| 5 000 | 243 mln | **~$640** (+$20 ulanish) va 500 ulanish / 500 xabar/s chegarasidan oshadi → Team $599 + ~$595 xabar ≈ **$1 200** | **Oshadi** |

**«100 faol haydovchi, 10 s ping, kuniga 8 soat» (savolga aniq javob):** 100 × 8 × 360 × 26 kun = **7,5 mln ping/oy**. Cloudflare DO: 0,37 mln (kelgan 20:1) + ~3,7 mln yo'naltirish = ~4,1 mln so'rov ⇒ **~$5,5/oy**. Supabase Broadcast: 7,5 × 3 = 22,5 mln xabar ⇒ 25 + (22,5 − 5) × 2,5 = **~$69/oy**. Pilot (≤20 haydovchi) ikkalasida ham bepul tarifga sig'adi (Cloudflare Free: 100 000 so'rov/kun; Supabase Free: 200 ulanish, 2 mln xabar), lekin Free bazamiz to'la.

**Qo'shimcha xarajat moddalari (hisobga kiritilmagan, [T]):** (1) **xarita**: OpenStreetMap umumiy tile serveri og'ir foydalanishga mo'ljallanmagan; tavsiya: MapLibre + PMTiles (O'zbekiston chiqarilmasi) R2 da, chiqish bepul; PMTiles hajmi o'lchanmagan; (2) marshrut/ETA API (Y3): narx tekshirilmadi, MVP da oddiy model; (3) **SMS**: qabul qiluvchi uchun Telegram/veb-push; SMS (40 so'm/ta [T, Sim §2]) faqat Telegram yo'q bo'lsa; 2 SMS/reys = 80 so'm/reys ≈ reys tokeni tushumining ~5% (100/kun: ~0,24 mln, 1 000/kun: ~2,4 mln, 5 000/kun: ~12 mln so'm/oy) — SMS'ni minimal ushlash kerak; (4) FCM bepul; (5) monitoring/log (Workers Logs) kichik.

**Daromad bilan solishtirish** (Sim §7 baza: 12/24/36-oy sof yuk tushumi/reys = ~1 820 / 1 610 / 1 480 so'm/reys, QQS'siz, hamkor referral bilan; shu qiymatlarni 3 miqyosga qo'llash, [T]):

| Kuniga reys | Reys/oy | Yuk tushumi (mln so'm/oy, sof) | Infra xarajati (mln so'm/oy) | Xarajat ulushi | Izoh |
|---|---|---|---|---|---|
| 100 | 3 000 | ~5,4 (1 800 so'm/reys) | ~0,39 | ~7% (S0 Pro chiqarilsa ~1,4%) | Sim baza 12-oy (3 183 reys/oy) ga yaqin |
| 1 000 | 30 000 | ~48 (1 600) | ~0,49 | ~1,0% | Sim baza 24–36-oy oralig'i (15 701 → 44 039 reys/oy) |
| 5 000 | 150 000 | ~222 (1 480) | ~2,3 | ~1,0% | Sim baza 36-oydan 3,4 baravar yuqori, optimistik (504 269 reys/oy) dan ancha past |

Xulosa: real-time infratuzilmasi **tushumning ~1% i**; asosiy xarajat modda SMS (tejash mumkin), keyin inson (dasturchi/qo'llab-quvvatlash). Supabase Realtime tanlansa 1 000–5 000 reysda xarajat 3–5 baravar ko'p va ulanish chegarasi bloker.

---

## 10. KPI (pilotdan keyin o'lchanadi)

| KPI | Maqsad (pilot, 8 hafta) [T] | Nega |
|---|---|---|
| QURAI orqali o'tgan reyslar ulushi (pilot obyektlarda) | ≥ 30% | Asosiy dastak (sezgirlik ±22%) |
| Buyurtmadan qabulgacha o'rtacha vaqt (jadvalli / zudlik) | ≤ 3 / ≤ 10 daqiqa | Uber kabi sezgi |
| Reysning to'liq dalil bilan yopilishi (8 voqea + 4 foto + qabul) | ≥ 85% | Ombor/M-29 avtomatlashuvi |
| Faol reysda kuzatuv uzluksizligi (10 s ping'larning yetib kelgan ulushi) | ≥ 90% | Real-time ishonchliligi |
| Haydovchi telefoni batareya sarfi (kuzatuv soatiga) | ≤ 5% | Haydovchi roziligi |
| Qabul qiluvchi bir tugma bilan qabul qilgan reyslar ulushi (qo'ng'iroqsiz) | ≥ 70% | Hisobsiz havola qiymati |
| Yuboruvchi/qabul qiluvchi havolasi ochilgan reyslar ulushi | ≥ 60% | 4 tomon real-time qabul qilinishi |
| «Mashina qayerda» telefon qo'ng'iroqlari soni (pilot oldi/keyin) | −50% | Dispetcher/prorab vaqti |
| Soxta GPS / foto bayroqlari ulushi | o'lchanadi | Firibgarlik darajasi |
| Reys → ombor kirimi qo'lda tuzatish | ≤ 10% | Qiymat isboti |
| t·km farqi qizil bayroqlari | o'lchanadi | Egasi qoidasi |
| Haydovchi 30 kunlik qaytishi | ≥ 60% | Taklif: GP to'lov ko'rsatkichi va jadvalli reys |
| Reys tokeni yechilgan reyslar ulushi | ≥ 90% | Chetlab o'tishni o'lchash |
| «To'landi» ikki tomonlama tasdig'i ulushi | ≥ 70% | P0 uchun asos |
| GP dan chaqirilgan har yangi haydovchi → yana bir GP ga reys | o'lchanadi | Tarmoq effekti |
| DB KB/reys (issiq), R2 MB/reys, **bazaga yozilgan ping soni** | ≤ 3,5 KB / ≤ 1,5 MB / **0** | Byudjet va «ping Postgres'ga yozilmaydi» qoidasi |
| Yuk tushumi / umumiy tushum | ≥ 10% (12-oy) | Sim bilan taqqoslash |

---

## 11. Xavflar va nima bo'lsa nima qilamiz

| # | Xavf | Ehtimol | Javob |
|---|---|---|---|
| 1 | **Tovuq-tuxum** (haydovchi yo'q → GP kelmaydi; GP yo'q → haydovchi kelmaydi) | Yuqori | **Talabni o'zimiz yaratamiz**: egasining o'z obyektlari va ularning yetkazuvchilari; haydovchi GP orqali keladi (V3 §2.3). Ochiq bozorga reklama yo'q (sezgirlik kichik) |
| 2 | Chetlab o'tish (haq tejash uchun platformadan tashqarida kelishish) | O'rta | Haq ~0,3% (arzimaydi); qiymat ombor/M-29/to'lov tarixida; reyting faqat ichkarida |
| 3 | Pul ushlash litsenziyasi talabi | Aniq | Ushlamaymiz (P0); P1 yuristdan keyin; P2 yo'q |
| 4 | Elektron TTN/yo'l varaqasi talablari buzilishi | O'rta | TTN ni almashtirmaymiz, bog'laymiz; yuridik xulosa Y0 da |
| 5 | Convoy usuli: aylanma va marja, bonus urushi | Past (modelimiz boshqa) | Sof token, subsidiya yo'q, zaxira yo'li (Telegram/telefon, dispetcher qo'lda yopadi) |
| 6 | DB hajmi (reys soni obyektdan ko'p) | Yuqori | 30 kunlik issiq oyna, jonli ping Postgres'ga yozilmaydi (Durable Objects), trek va foto R2, Pro qarori Y0 da (8.6) |
| 7 | Narx/tarif noma'lum (haqiqiy samosval narxi topilmadi) | Yuqori | Birinchi 200 reys kalibrovka; tavsiya narx «taxminiy» deb ko'rinadi |
| 8 | Haydovchilar kuzatilishdan norozi / telefon raqami maxfiyligi | Yuqori | Faqat faol reysda, rozilik ekrani, «kim ko'rayotgani» ko'rinadi, telefon raqami ko'ruvchiga ko'rsatilmaydi, rad etsa kuzatuvsiz reys |
| 9 | Haydovchi GP tomonidan kech to'lanishdan norozi bo'ladi va QURAI ni ayblaydi | O'rta | GP to'lov intizomi ko'rsatilishi; P1 eskrou keyin |
| 10 | Yandex Go yoki LoadMe qurilish yukiga ixtisoslashadi | Past–o'rta | Bizning qiymat — obyekt/smeta/M-29/ESF integratsiyasi; ular bunga ega emas [T] |
| 11 | **Haydovchi telefonida fon joylashuvi**: batareya, Android ishlab chiqaruvchilari (Xiaomi/Samsung) servisni o'chirishi, Play joylashuv siyosati | Yuqori | Foreground service + doimiy bildirishnoma, batareya sinovi 3 xil telefonda, «batareya optimallashtirish» ko'rsatmasi, qurilma buferidan trek tiklash, Play deklaratsiyasi 1-haftada, kerak bo'lsa APK'ni to'g'ridan-to'g'ri tarqatish |
| 12 | **Real-time ishonchliligi**: tarmoq/GPS tunnel, soxta GPS, DO chegarasi yoki xizmat uzilishi | O'rta | Qayta ulanish + oxirgi nuqta, «aloqa yo'q» ogohlantirishi, mock/sakrash tekshiruvi, `RtKanal` interfeysi (Supabase/Ably ga almashtirish), voqealar bazada (jonli uzilsa ham reys yopiladi) |
| 13 | **Tovuq-tuxum, ikki baravar:** dispetcher paneli faqat o'z parki borlar uchun; hisobsiz havola esa ko'ruvchi kiritadi | O'rta | Birinchi mijoz egasining o'z obyektlari va yetkazuvchilari; havola orqali ko'rgan yuboruvchi/prorab keyin hisob ochadi (V3 §6.2) |
| 14 | MVP muddati (8 hafta) siqiq, bitta joyda 3 yangi texnologiya (Android FGS, Durable Objects, FCM) | Yuqori | 9.3 dagi kesish ketma-ketligi; yadro kesilmaydi; haftama-hafta ishlaydigan natija |
| 15 | Simulyatsiya haddan ortiq optimistik | O'rta | Hamma parametr [T], pilotdan keyin qayta kalibrlanadi; asosiy 3 parametr (adopt, reys/obyekt, token narxi) o'lchanadi |

### Egasiga kam savol (qaror tavsiyasi bilan)

| # | Savol | Tavsiya |
|---|---|---|
| 1 | `komissiya_foiz` (3% reja) bekor, faqat token | **Ha** (egasi qarori bilan mos) |
| 2 | Pilotda haydovchi bepul, yuk egasi 500 token sinov bilan | **Ha** |
| 3 | Yuridik xulosaga (TTN, to'lov, joylashuv) byudjet | **Ha**, Y0 ichida |
| 4 | Provayder eskrou xarajati kim to'laydi | Pilotdan keyin hal qilinadi (haydovchi bepul qoidasini saqlash uchun GP/token) |

---

## 12. Tekshirilmagan va ochiq narsalar

- Samosval/mikser/kran haqiqiy tariflari (reys, t·km, soat): ochiq manbada topilmadi; **kalibrovka kerak**.
- Yandex Go yuk va MyTaxi yuk komissiyasi: topilmadi. Porter 30% va Lalamove foizlari boshqa mamlakat va ikkilamchi manbadan.
- Eskrou/split to'lovni marketplace ushlasa litsenziya kerakmi; TTN API; joriy elektron yo'l varaqasi tartibi; haydovchi soliq maqomi: yuridik xulosa.
- UZ da `Yuk.uz` kabi ilova topilmadi (oldingi tadqiqot ham: `YUK_BIRJASI_V1.md` §1); boshqa ilovalar yo'q degani emas.
- Telegram haydovchi botining mavjud holati repoda tasdiqlanmadi. **v2:** Android ilovada FCM push, joylashuv ruxsati va WebSocket/Realtime ishlatilishi repoda topilmadi (men grep qildim; yashirin filial/yopiq PR bo'lishi mumkin).
- Cloudflare DO: bitta PARK ob'ektining haqiqiy o'tkazuvchanligi (400 haydovchi) va Pages bilan alohida Worker birikmasi — yuklama sinovi bilan tasdiqlanadi.
- Supabase compute qo'shimchasi, marshrut/ETA API va xarita (PMTiles) narxi: tekshirilmadi.
- Boshqa pub/sub (Ably/Pusher/PubNub, Firebase, o'z serveri) narxlari: tekshirilmadi.
- Hamma texnik raqam (batareya ≤5%/soat, 540 ping/reys, 1,4 MB foto, 3,5 KB issiq qator) [T] va pilotda o'lchanadi.
- Simulyatsiya: hamma parametr [T]; reys qiymatlari (450 ming / 1,2 mln so'm) taxminiy.

## 13. Manbalar

- LoadMe: https://www.loadme.uz/llms.txt
- Yandex Go komissiya (taksi): https://kun.uz/en/news/2023/12/06/yandex-go-increases-the-commission-collected-from-drivers-due-to-payment-of-taxes ; yuk mashinasi Toshkentda: https://www.spot.uz/ru/2020/11/26/yandex-go/
- MyTaxi: https://apps.apple.com/uz/app/mytaxi-uz/id865012817
- Uber Freight: https://www.uber.com/us/en/legal/uber-freight-quick-pay-terms-and-conditions/ ; https://www.uberfreight.com/en-US/carrier-services
- Lalamove: https://www.lalamove.com/en-my/sticker-low-commission-offer ; https://www.lalamove.com/en-my/driver/long-haul-delivery-commission
- Porter: https://inc42.com/startups/porter-intracity-last-mile-delivery-pan-india-logistics-quick-commerce
- BlackBuck: https://inc42.com/buzz/blackbuck-q4-profit-slumps-77-to-₹66-cr-despite-52-yoy-revenue-growth/
- Convoy: https://www.cnbc.com/2023/10/19/bezos-backed-freight-firm-convoy-shuts-down-read-ceo-memo-here.html ; https://www.freightwaves.com/news/death-from-overfunding-an-obituary-for-convoy ; https://www.freightwaves.com/news/convoys-tech-focus-may-have-obscured-importance-of-human-element ; https://www.supplychaindive.com/news/convoy-closes-weak-freight-capital-markets/697255/
- To'lov tashkiloti litsenziyasi: https://lex.uz/docs/6461366 ; https://kpmg.com/uz/en/insights/2026/09/overview-of-payment-organizations.html ; https://kinstellar.com/upload/BaaS%20Uzbekistan.pdf
- Elektron TTN: https://www.norma.uz/oz/qonunchilikda_yangi/tovar-transport_yuk_hatlari_-_faqat_elektron_shaklda ; eski yo'l varaqasi yo'riqnomasi: https://lex.uz/docs/-906218
- Samosval e'lonlari: https://glotr.uz/uz/usluga-samasvalov-p-1103160/
- Real-time narx va limitlar (o'qilgan 2026-12-04): https://supabase.com/docs/guides/realtime/limits ; https://supabase.com/docs/guides/realtime/pricing ; https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages ; https://supabase.com/pricing ; https://developers.cloudflare.com/durable-objects/platform/pricing/ ; https://developers.cloudflare.com/durable-objects/best-practices/websockets/ ; https://developers.cloudflare.com/r2/pricing/
- Ichki: `REYTING_TIZIMI_2026-12.md` (§5, §7, §8), `EKOTIZIM_ARXITEKTURA_V3.md`, `YUK_BIRJASI_V1.md`, `BOZOR_TENDER_LOGISTIKA.md`, `MONETIZATSIYA_SIMULYATSIYA_2026-12.md`, `QURILISH_MUAMMOLAR_TADQIQOT_2026-12.md` (§2.9, §8.4, §9)

## 14. Texnik ilova (dasturchilar uchun; kod emas, shakl)

### 14.1. Komponentlar

| Komponent | Joy | Vazifa |
|---|---|---|
| Worker `qurai-rt` + DO sinflari `Park`, `Reys` | yangi `workers/qurai-rt/` (yoki `mcp/`-ga o'xshash alohida paket), `wrangler.toml`: `durable_objects`, SQLite migratsiya `new_sqlite_classes` | WebSocket Hibernation API (`acceptWebSocket`, `webSocketMessage`), ticket tekshiruvi, tarqatish, geofence, ETA, ogohlantirish. DO diskka ping yozmaydi |
| BFF `frontend/functions/api/rt-ticket.ts`, `rt-havola.ts` | mavjud Pages Functions uslubida | Ticket berish: sessiya/RPC ruxsat → imzolangan ticket; havola tokenini almashtirish (rate limit, jurnal) |
| RPC'lar (yangi, `public.t2_yb_p3_*_v1`, uslub: `p_actor_id`, `p_operation_id`, SECURITY DEFINER, `search_path`) | `supabase/migrations/…_t2_yb_realtime_v1.sql` + rollback + acceptance (mavjud uslub [K]) | `t2_yb_p3_hodisa_v1` (voqea yozish, idempotent), `t2_yb_p3_rozilik_v1`, `t2_yb_p3_trek_yakun_v1` (R2 kalit+xesh), `t2_yb_p3_qabul_v1` (qabul qiluvchi bir tugma: ombor kirimi + M-29 + t·km + ESF yozuvi; mavjud `t2_buyurtma_qabul_v1` ni chaqiradi), `t2_yb_p3_havola_yarat_v1`, `t2_yb_p3_ega_kuzat_v1` (mavjud `p1_ega_kuzat_v1` o'rniga: joyni DO'dan oladi) |
| Android `haydovchi` paketi | `android-native/app/src/main/java/uz/anncorp/smeta/haydovchi/` | `ReysKuzatuvXizmati` (foreground service, `foregroundServiceType="location"`), `RtMijoz` (OkHttp WebSocket, qayta ulanish), `JoyBufer` (halqa bufer, Douglas–Peucker), `Geofence` (qurilmada), `NavIntent`, ekranlar (Compose). Mavjud `Outbox.kt`, `PhotoQueue.kt` qayta ishlatiladi |
| Veb `frontend/src/admin/yuk-tashish/` | mavjud papka | Dispetcher xaritasi (MapLibre GL), hisobsiz havola sahifasi (yengil, alohida bundle), GP «Yuk» tabi |
| Windows (Y2) | `android-native/desktop`, `ui-common` | Ro'yxat/tayinlash/ogohlantirish Compose'da; xarita ichki brauzer (JCEF/WebView2) [T] |

Manifest o'zgarishi (hozir «No location permission» [K]): `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`; Play Data Safety va joylashuv deklaratsiyasi yangilanadi.

### 14.2. Voqea → baza yozuvi (nima hamma voqeada o'xshash)

`t2_yb_hodisa(yuk_id, bron_id, tur, actor, meta)` (mavjud, o'zgarmas jurnal [K: `_t2_yb_hodisa_ozgarmas` trigger]) `meta jsonb`: `{lat, lng, aniqlik_m, vaqt_qurilma, vaqt_server, manba: 'geofence'|'qo'lda'|'havola', mock: bool, foto_r2, foto_sha256}`. Idempotentlik: `operation_id`. Xuddi shu yozuv `_t2_yb_outbox` orqali `t2_outbox → t2_bildirishnoma` ga boradi (Telegram/FCM xabarnoma), BFF esa DO'ga qisqa e'lon yuboradi (`bron`, `tur`).

### 14.3. Voqea tartibi va mashina

`QABUL → KELDI_YUKLASH → YUKLANDI → JONADI → YETDI_OBYEKT → TUSHIRILDI → IMZO → TOLANDI`; yon yo'llar: `BEKOR`, `NIZO`, `ALOQA_YOQ` (faqat ogohlantirish, jurnalga emas). Mavjud qadamlar (`keldi/yuklandi/yolda/yetkazdi`, `qadam.ts`) bilan moslashtiriladi (yangi nomlar mavjud qiymatlarga xarita).

### 14.4. Mavjud kodga minimal o'zgarish (expand-contract)

| Nima | O'zgarish |
|---|---|
| `t2_yb_p1_joy_v1`, `t2_yb_p2_joy_v1` | Ping qabul qilmaydi: faqat voqea nuqtasida (yoki reys tugaganda) oxirgi joyni bir marta yozadi; `iz jsonb` ga qo'shishni to'xtatadi; `t2_yb_tashuvchi.joy_lat/lng/vaqt` ni faqat shunda yangilaydi |
| `t2_yb_p1_yaqin_v1` | «Yaqin» uchun `joy_*` (oxirgi voqea) yoki haydovchi tanlagan hudud |
| `t2_yb_joy` jadvali | Saqlanadi (orqaga moslik), yozuvlar kamayadi; arxiv/trek `t2_yb_p3_trek_yakun_v1` orqali R2 ga; keyingi bo'lakda olib tashlash |
| `komissiya_foiz` | 0 da qotiriladi (4.5-bo'lim) |

### 14.5. Contract testlar (har bo'lak uchun)

Ticket: muddat, boshqa `bron`, boshqa tenant, qayta ishlatish; hisobsiz havola: bir reys/bir rol, bekor qilingan, 30 daq. dan keyin; kuzatuv faqat faol reysda (DO reys yopilgach ulanishni uzadi); `t2_yb_p3_hodisa_v1` takror `operation_id` bir xil natija; `t2_yb_p3_qabul_v1` transport ikki marta himoyasi (`tkm` bo'lmasa t·km qatori yaratilmaydi) va ombor kirimi bir marta; `t2_yb_joy` ping'da yozilmaydi; DO ping saqlamaydi (DO storage yozuv hisoblagichi 0); yuklama sinovi: 400 haydovchi × 0,1 xabar/s + 1 000 ko'ruvchi bitta PARK'da.

### 14.6. Ochiq savollar (yuristga / egasiga)

| # | Savol | Kimga | Tavsiya |
|---|---|---|---|
| 1 | Haydovchi joylashuvi (jonli + trek 12 oy), rozilik shakli, DO/R2 joylashuvi (O'zbekistondan tashqari) ZRU-547 ga mos keladimi | Yurist (Y0) | Jonli saqlanmaydi, rozilik ekrani, 12 oy; xulosagacha pilot faqat egasining o'z haydovchilari bilan |
| 2 | Play Console joylashuv deklaratsiyasi qabul qilinadimi (ruxsat faqat foreground service orqali) | Dasturchi (1-hafta) | Kechiksa APK'ni to'g'ridan-to'g'ri tarqatish |
| 3 | Kuniga 5 000 reysda Supabase hisoblash qo'shimchasi aniq narxi | Dasturchi (Y2) | Pilotdan keyin |
| 4 | Xarita: PMTiles hajmi va Windows'da ichki brauzer | Dasturchi (Y2) | O'lchash |
| 5 | Workers Paid ($5/oy) ni ochish | Egasi | **Ha** (MVP uchun shart; pul oz) |
