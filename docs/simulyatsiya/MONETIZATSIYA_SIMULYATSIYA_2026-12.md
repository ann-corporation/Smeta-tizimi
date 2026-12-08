# QURAI monetizatsiya simulyatsiyasi (36 oy), 2026-12-04

Belgilar: **[F]** manbali fakt (repo yoki ommaviy narx sahifasi); **[R]** tadqiqot hisoboti (`QURILISH_MUAMMOLAR_TADQIQOT_2026-12.md`, 1, 5, 6, 8, 9-bo'limlar) dagi fakt/taxminga tayanadi; **[T]** tasdiqlanmagan taxmin. Manbasiz hamma parametr [T]. Bu model qaror emas, "nima bo'lsa nima bo'ladi" hisobi: raqamlar pilot va 10-15 ta intervyudan keyin qayta kalibrlanishi shart.

Fayllar: skript `qurai_monetizatsiya_sim.py` (faqat standart kutubxona; hamma parametr faylning tepasida nomlangan va izohlangan); CSV natijalar shu papkada. Baza/tarmoqqa ulanmaydi.

## 0. Qisqa xulosa

1. **Pul GP'dan keladi.** Baza stsenariyda 36-oyda sof tushumning ~82% GP, ~8% loyihachi, ~4% yetkazuvchi premium, ~4% bank+UK+auditor. Bepul tomonlar (ishchi, haydovchi, sub, texnadzor, davlat, kommunal, buyurtmachi, xaridor) to'g'ridan-to'g'ri <1% beradi, lekin ular GP'ning pulli harakatlarini keltiradi (4-bo'lim).
2. **Sof tushum (QQS'siz), oyiga, mln so'm:** pessimistik 6,3 / 14,8 / 30,0; baza 29,2 / 154,5 / 487,6; optimistik 97,0 / 879,4 / 3 061 (12 / 24 / 36-oy). Baza 36-oyda ~$38 ming/oy (kurs 12 700), 12 871 hisob, shundan 6 ta bank.
3. **Free tarifdan chiqish.** Majburiy chiqish oyi: **3-oy** (baza va ikkala chekka), faqat DB hajmi (500 MB) sababli. Bu oy boshlang'ich DB hajmiga juda sezgir: 1-6 oy oralig'ida. Pro xarajati (~$45/oy, ~570 ming so'm) egasining o'z obyektlari tokenlari bilan 1-oydan qoplanadi (egasi to'lasa); egasi to'lamasa 3-6 oyda qoplanadi, yetmay qolgan jami <1 mln so'm.
4. **Infra asosiy xarajat emas:** baza 36-oyda $94/oy (tushumning ~0,2%), optimistikda $519/oy. Haqiqiy xavf tushum emas, **Free'dagi DB hajmi va compute/IO**, shuningdek jamoa/marketing xarajati (modelga kirmagan).
5. **Narx dastagi kuchsiz, o'sish dastagi kuchli.** +-20% o'zgarishda 36-oylik tushum: viral koeffitsiyent -24/+32%, GP obyekt soni -22/+25%, faollik +-19%, to'lovchi ulushi +-19%; token narxi atigi -3,7/+2,2% (elastiklik 0,6 [T]).

## 1. Modelning tuzilishi

- 14 tomon: pulli 6 (GP, loyihachi, yetkazuvchi premium, bank/sug'urta, UK, auditor) [egasi qarori] + bepul 8 (buyurtmachi, texnadzor, sub, ishchi, haydovchi, davlat, kommunal, xaridor). Bozor harakatlari (tender taklifi, kontakt ochish, RFQ, yuk e'loni) har tomonda to'lanadi (bitta qoida), faqat bepul tomonlar kam to'laydi.
- Boshlanish: 1 GP (egasi), 25 obyekt. Egasining obyektlari 3 oyda tashqi tomonlarni ulaydi; keyin har yangi obyekt yangi hisoblar keltiradi + hisoblararo taklif matritsasi (viral) + organik o'sish. Bozor sig'imi geografiya bilan kengayadi (Navoiy -> milliy).
- Har hisob kohorta sifatida yuradi: churn (dastlabki 3 oyda x2), sarf rampa (ro'yxatdan o'tgan oyda 25%, keyin to'liq).
- Pul: sarf = harakat soni x token x 93 so'm (paketlar o'rtachasi, QQS bilan). Sof tushum = (yalpi - sinov va referral yo'qotilgan tushum) / 1,12. Undan: qaytarish 1%, to'lov komissiyasi 1,5% (yalpidan), AI tannarxi, SMS, infra.
- Atributsiya: har pulli hisob qaysi tomon taklifi bilan kelgan (jalb qilish) va qaysi bepul tomon harakati pulli token sarfini keltirgan (quyi oqim).

**Repo bilan nomuvofiqliklar (egasiga ko'rsatilsin):**
- `docs/architecture/TOKEN_EKOTIZIM_HARAKATLAR_V1.md` ko'rsatilgan yo'lda **topilmadi**; `EKOTIZIM_ARXITEKTURA_V2.md` va `BOZOR_TENDER_LOGISTIKA.md` token narxlari jadvalini bermaydi (faqat "har ish token yechadi", komissiya keyinroq). Narxlar `supabase/migrations/*t2_token_narx*` va `t2_token_paket` dan olindi.
- Repoda **obuna tariflari bor** (`t2_tarif`: free/pto_start 99 000/pto_pro 249 000/pto_expert 449 000 so'm; disk tariflari 49-599 ming so'm). Egasi qarori: obuna YO'Q. Model obunani hisobga olmaydi; kodda bu tariflar olib tashlanishi yoki "token paketi"ga aylantirilishi kerak.
- Repo token narxi (1 token = 100 so'm) QQS bilan yoki QQS'siz ekani yozilmagan; model QQS bilan deb oldi [T].

## 2. Taxminlar jadvali (asosiylari; to'liq ro'yxat skript tepasida)

| Parametr | Qiymat | Manba |
|---|---|---|
| QQS | 12% | [F: egasi qarori] |
| Token narxi (ro'yxat) | 100 so'm/token QQS bilan | [F: repo `token_som`=100]; QQS bilan ekani [T] |
| Paketlar | 500/50 000; 1 100/100 000; 3 450/300 000; 12 000/1 000 000 | [F: repo `t2_token_paket`] |
| Paketlar aralashmasi (token hajmi bo'yicha 40/30/20/10%) -> o'rtacha 93 so'm/token | | [T] |
| Sinov | 500 token/hisob, bir marta | [F: repo `royxat_bonus_token`=500; egasi qarori] |
| Sinov ishlatish ulushi / aldash | 90% / 8% | [T] |
| Referral bonus | 200 token, taklif qilingan hisob faollashganda (faollashish 70%) | [T] |
| Bonusni sarflash va almashtirish | pulli 85% / 80%; bepul 25% / 0% | [T] |
| F-2, hujjat, smeta import narxlari | 450 / 140 / 130 token | [F: repo formulasi (asos + har 100 yacheyka) x 1,3]; yacheyka soni [T] |
| AI so'rov | 4 token; AI tannarx ulushi 77% | [F: repo AI formulasi, foyda 30%] |
| Yangi harakatlar (ERI, bozor, bank, UK, ...) | 5-800 token | [T] |
| Qaytarish | 1% | [T]; qoida [F: egasi qarori] |
| To'lov komissiyasi | 1,5% | [T] (tarif sahifasi tekshirilmagan) |
| SMS | 40 so'm, bepul tomon oyiga 1,5 ta | [T] |
| Egasining obyektlari | 25 (10-40 oraliq) | [R: egasi ~10-40]; 25 [T] |
| Yangi obyekt boshiga ochiladigan hisoblar | mijoz 0,30; texnadzor 0,25; sub 0,60; yetkazuvchi 0,45; haydovchi 0,75; ishchi 0,90; ... | [R: 8-15 tashqi, 10-20% hisob ochadi]; taqsimot [T] |
| Obyekt boshlanish tezligi | 10%/oy | [T] |
| GP o'rtacha obyekt soni | 6,3 (55% kichik 2; 35% o'rta 6; 10% katta 20) | [T] |
| GP to'lovchi ulushi | 65% (loyihachi 60, yetkazuvchi 25, auditor 70, bank/UK 100, sub 8, ishchi/haydovchi/xaridor 2) | [T] |
| Churn (oyiga) | GP 2,5%; loyihachi 3%; yetkazuvchi 4%; sub 5%; haydovchi 6%; ishchi 8%; bank 0,5% ... | [T] |
| Bozor sig'imi (O'zbekiston) | GP 4 000; sub 25 000; ishchi 700 000; haydovchi 60 000; bank 40 ... | [T] (rasmiy son topilmadi, [R: 0-bo'lim]) |
| Bozor ochilishi | pessimistik 15-oy; baza 9-oy; optimistik 6-oy | [T] |
| Bank pilotlari | pess. 24-oyda 1; baza 12-oydan boshlab 36-oyda 6; opt. 9-oydan boshlab 10 | [T]; [R: 20-100 mln so'm/yil/bank] |
| Kurs | 12 700 so'm/$ | [F: repo `usd_kurs`] |
| Supabase | Free: 500 MB DB, 5 GB egress, 50 000 MAU. Pro: $25/oy, 8 GB DB, 250 GB egress, $10 compute kredit; ortiqcha DB $0,125/GB, egress $0,09/GB; compute Micro $10, Small $15, Medium $60 | [F: https://supabase.com/pricing, 2026-12-04 o'qildi]; Large/XL ($110/$210) [T] |
| Cloudflare R2 | $0,015/GB-oy; 10 GB bepul; Class A $4,50/mln, B $0,36/mln; egress bepul | [F: https://developers.cloudflare.com/r2/pricing/] |
| Cloudflare Workers | Free 100 000 so'rov/kun; Paid $5/oy, 10 mln so'rov, ortig'i $0,30/mln | [F: https://developers.cloudflare.com/workers/platform/pricing/] |
| Hozirgi DB hajmi | 250 MB | [T] **Supabase Dashboard'dan tekshirilsin; natijaga eng katta ta'sir qiladi** |
| DB: yangi obyektga 12 MB; obyekt-oyga 1,5 MB; hisobga 0,15 MB | | [T] (o'lchanmagan) |
| R2: foydalanuvchi-oyga 5-150 MB foto/PDF | | [T] |
| Free'dan chiqish chegarasi | limitning 85% yoki 1 500 MAU | [T] |
| Stsenariy ko'paytiruvchilari (viral 0,5/1/1,5; churn 1,5/1/0,7; faollik 0,6/1/1,2; hisob konversiyasi 0,6/1/1,3; hudud qamrovi 25/60/90% va h.k.) | | [T] |

Hisobga olinmagan: jamoa maoshi, marketing, qo'llab-quvvatlash, foyda/aylanma solig'i, Supabase PITR zaxira qo'shimchasi, to'lov provayderi shartnomasi. "Operatsion hissa" shularni hisobga olmaydi.

## 3. Stsenariylar: natijalar

| Ko'rsatkich | Pessimistik | Baza | Optimistik |
|---|---|---|---|
| Hisoblar jami: 12 / 24 / 36-oy | 103 / 340 / 724 | 625 / 3 672 / 12 871 | 2 515 / 26 303 / 115 873 |
| Sof tushum (QQS'siz), mln so'm/oy: 12 / 24 / 36-oy | 6,3 / 14,8 / 30,0 | 29,2 / 154,5 / 487,6 | 97,0 / 879,4 / 3 061 |
| 36 oylik sof tushum yig'indisi, mln so'm | 448 | 4 926 | 29 432 |
| Operatsion hissa (infradan keyin), 36 oy, mln so'm | 384 | 4 430 | 26 588 |
| Infra, $/oy: 12 / 24 / 36-oy | 45 / 46 / 49 | 46 / 53 / 94 | 47 / 162 / 519 |
| Egasining o'z tushumi (sof, mln so'm/oy) | 3,3 | 5,5 | 6,6 |
| Egasi to'lamasa, 12 / 24 / 36-oy, mln so'm/oy | 3,0 / 11,5 / 26,7 | 23,7 / 149,0 / 482,1 | 90,4 / 872,8 / 3 054 |

Pessimistikda dastlabki yilda tushumning yarmi egasining o'z obyektlaridan (12-oyda 3,3 dan 6,3 mln). Ya'ni tarmoq ishlamasa ham egasi o'zi pul to'laydi, lekin bu "monetizatsiya isboti" emas, ichki iste'mol. Isbot: egasidan tashqari GP'lar to'lay boshlaganida.

Baza 12-oy pul oqimi tarkibi (mln so'm/oy): yalpi 32,7 (QQS bilan) -> QQS 3,5 -> sof 29,2; sinov va referral bepul tokenlari yo'qotilgan tushum 1,2; AI tannarx 2,1; to'lov komissiyasi 0,5; qaytarish 0,3; infra 0,6.

## 4. Tomonlar bo'yicha tushum: kim oyiga qancha to'laydi

Format: hisob soni / to'lovchi soni / sof tushum, mln so'm/oy / to'lovchi boshiga, ming so'm/oy.

### Baza

| Tomon | 12-oy | 24-oy | 36-oy |
|---|---|---|---|
| Bosh pudratchi (GP) | 37 / 24 / 25,05 / 1 040 | 190 / 123 / 126,4 / 1 025 | 576 / 374 / 401,5 / 1 073 |
| Loyihachi | 22 / 13 / 2,19 / 165 | 114 / 69 / 13,2 / 192 | 310 / 186 / 39,4 / 212 |
| Yetkazuvchi (premium) | 67 / 17 / 0,88 / 52 | 368 / 92 / 6,5 / 71 | 1 135 / 284 / 21,7 / 76 |
| Bank/sug'urtachi | 1 / 1 / 0,41 / 411 | 3 / 3 / 3,9 / 1 308 | 6 / 6 / 9,2 / 1 534 |
| UK/boshqaruvchi | 1,5 / 1,5 / 0,12 / 81 | 11 / 11 / 1,0 / 95 | 41 / 41 / 4,2 / 102 |
| Auditor/buxgalter | 2 / 1,4 / 0,43 / 312 | 10 / 7 / 2,7 / 369 | 33 / 23 / 8,9 / 384 |
| Sub/brigada (bozor harakati) | 85 / 7 / 0,07 / 10 | 485 / 39 / 0,58 / 15 | 1 647 / 132 / 2,1 / 16 |
| Ishchi | 155 / 3 / 0,01 / 2 | 941 / 19 / 0,06 / 3 | 3 486 / 70 / 0,22 / 3 |
| Haydovchi | 104 / 2 / 0,01 / 3 | 582 / 12 / 0,05 / 4 | 1 960 / 39 / 0,18 / 5 |
| Xaridor | 63 / 1 / 0,01 / 7 | 482 / 10 / 0,07 / 8 | 2 130 / 43 / 0,34 / 8 |
| Buyurtmachi, texnadzor, davlat, kommunal | 38 / 37 / 4 / 9 hisob | 214 / 201 / 22 / 50 | 737 / 590 / 73 / 148 hisob; 0 so'm |
| **Jami sof tushum** | **29,2** | **154,5** | **487,6** |

GP to'lovchi boshiga ~1,0-1,07 mln so'm/oy: [R: kichik GP 0,3-1,5; yirik 3-15 mln] bilan mos; bu o'rtacha (kichik ko'p, katta kam). ARPU taxmini obyekt boshiga ~2 500 token (~250 ming so'm/obyekt-oy) x 6,3 obyekt x faollik rampasi [T].

### Pessimistik (mln so'm/oy)

| Tomon | 12-oy | 24-oy | 36-oy |
|---|---|---|---|
| GP | 5,97 (to'lovchi 5,6; 1 066 ming) | 13,26 (16,9; 786 ming) | 26,13 (35,2; 742 ming) |
| Loyihachi | 0,21 | 0,80 | 1,77 |
| Yetkazuvchi premium | 0,04 | 0,29 | 0,65 |
| Bank | 0 | 0,17 (1 pilot) | 0,78 |
| UK + auditor | 0,06 | 0,28 | 0,59 |
| Bepul tomonlar jami | ~0,01 | ~0,03 | ~0,06 |

### Optimistik (mln so'm/oy)

| Tomon | 12-oy | 24-oy | 36-oy |
|---|---|---|---|
| GP | 77,6 (to'lovchi 77) | 702,4 (625) | 2 571,9 (1 850) |
| Loyihachi | 9,7 | 81,2 | 151,2 |
| Yetkazuvchi premium | 5,6 | 55,6 | 152,3 |
| Bank | 1,3 | 6,9 | 18,8 (10 bank) |
| UK | 0,44 | 6,4 | 41,8 |
| Auditor | 1,7 | 18,5 | 84,9 |
| Sub | 0,55 | 6,3 | 27,1 |
| Xaridor | 0,05 | 0,72 | 5,3 |
| Ishchi + haydovchi | 0,11 | 1,4 | 7,7 |

To'liq jadvallar: `tomonlar_oy12_24_36.csv`, oylik: `stsenariy_*_tomonlar.csv`, `stsenariy_*_oylik.csv`.

## 5. Free tarifdan chiqish: break-even oyi

Free chegaralari [F: supabase.com/pricing]: DB 500 MB, egress 5 GB; Workers 100 000 so'rov/kun. Pro: $25/oy + compute + kerak bo'lsa ortiqcha. Model Free'ni limitning 85% ida yoki 1 500 MAU'da tark etadi [T].

| Ko'rsatkich | Pessimistik | Baza | Optimistik |
|---|---|---|---|
| **Majburiy chiqish oyi** | 3 (DB) | 3 (DB) | 3 (DB+egress) |
| Pro xarajati chiqishdan keyin (Supabase+Workers+R2) | ~$45/oy = ~570 ming so'm | xuddi shu | xuddi shu |
| Pro'ni qoplash oyi (egasi o'z obyektlari uchun to'laydi) | 1 | 1 | 1 |
| Pro'ni qoplash oyi (egasi to'lamasa; faqat tashqi tomonlar) | 6 | 4 | 3 |
| Chiqishdan keyin qoplanmagan jami (egasi to'lamasa) | ~1,0 mln so'm (~$76) | ~0,12 mln so'm | 0 |

"Qoplash oyi" = operatsion hissa (infradan oldin) ketma-ket 3 oy Pro xarajatidan yuqori bo'lgan birinchi oy. Ya'ni **break-even muammosi yo'q**: Pro'ga o'tish tushum bilan o'zini oqlaydi, hatto pessimistik va egasi tokenlarisiz ham, faqat 3-5 oy davomida ~1 mln so'm chamasi farq bo'lishi mumkin.

**Asosiy noaniqlik: Free'dan majburiy chiqish oyi** (`free_tarif_chiqish_sezgirlik.csv`). Baza stsenariyda:

| Hozirgi DB hajmi | obyekt-oyga 0,5 MB | 1,5 MB | 3 MB |
|---|---|---|---|
| 150 MB | 5-oy | 4-oy | 3-oy |
| 250 MB | 4-oy | 3-oy | 2-oy |
| 350 MB | 2-oy | 1-oy | 1-oy |
| 420 MB | 1-oy | 1-oy | 1-oy |

Ya'ni agar baza hozir 350 MB dan oshgan bo'lsa, Pro'ga o'tish "keyin" emas, hozir kerak. Birinchi qadam (modelga tashqari): Dashboard -> Database size ni o'qib, bir obyektning o'rtacha hajmini `pg_total_relation_size` bilan o'lchash. Egress (5 GB) optimistikda DB bilan birga ishga tushadi (3-oy).

Pro'dan keyin masshtab: baza 36-oyda DB ~105 GB (8 GB kiritilgan, ortig'i $0,125/GB = ~$12/oy), R2 ~1,8 TB (~$27/oy), egress ~300 GB ($4,5/oy ortiqcha), MAU ~5 700 (Small compute). Optimistik 36-oy: $519/oy modelda (MAU ~47 000, DB ~0,5 TB, R2 ~11 TB); bu past baho: shu hajmda DB arxivlash/bo'laklash, ko'proq compute va read-replica kerak bo'ladi, haqiqiy xarajat bir necha baravar yuqori bo'lishi mumkin, lekin baribir tushumning 1% ichida (3 mlrd so'm/oy). Compute pog'onalari MAU bo'yicha taxminiy [T]; haqiqiy IO yuki (F-2 hisoblash, katta jadvallar) bundan og'ir bo'lishi mumkin: qo'shimcha $50-200/oy zaxira rejalashtirilsin [T]. SMS xarajati (Eskiz va b.) 36-oyda ~265 ming so'm/oy, ahamiyatsiz.

## 6. Qaysi bepul tomonlar eng ko'p pulli faollik keltiradi

Ikki usul: (a) **jalb qilish**: shu tomonning taklifi bilan kelgan pulli hisoblarning 36 oylik sof tushumi; (b) **harakat orqali**: GP/boshqalarning pulli harakat tokenlarining shu tomonga bog'liq ulushi (masalan AOSR imzosi texnadzorga, F-2 tasdig'i buyurtmachiga, t-km tekshiruvi haydovchiga) [T: bog'lanish ulushlari skriptda `PULL`]. Ikkalasi qisman ustma-ust; yig'indi "taxminiy".

Baza stsenariy, 36 oylik sof tushum, mln so'm (jami baza tushumi 4 926):

| Bepul tomon | Jalb qilish | Harakat orqali | Jami (taxminiy) | Hisob 36-oyda |
|---|---|---|---|---|
| 1. Texnadzor | 353 | 953 | 1 306 | 590 |
| 2. Buyurtmachi | 527 | 526 | 1 053 | 737 |
| 3. Subpudratchi/brigada | 212 | 544 | 756 | 1 647 |
| 4. Haydovchi | 8 | 508 | 516 | 1 960 |
| 5. Davlat organi | 0 | 266 | 266 | 73 |
| 6. Yetkazuvchi (bepul profil) | 0 | 245 | 245 | 1 135 |
| 7. Kommunal | 53 | 123 | 176 | 148 |
| 8. Xaridor | 5 | 25 | 30 | 2 130 |
| 9. Ishchi | 1 | 5 | 6 | 3 486 |

Xulosa: **texnadzor va buyurtmachi** eng muhim ("imzo"/AOSR/F-2 tasdig'i zanjiri GP'ni tokenga majbur qiladi va ular yangi GP/loyihachi tavsiya qiladi); keyin sub/brigada va haydovchi (haydovchi to'g'ridan-to'g'ri pul keltirmaydi, lekin transport tekshiruvi va yo'l varaqasi hujjatlari tokeni). Pul mantig'i bo'yicha **ishchi va xaridor** deyarli qiymat bermaydi: 3 486 ishchi hisobi ~6 mln so'm quyi oqim; ular xarajat markazi (R2 foto, SMS), qiymatlari boshqa: reyting, qonuniylik (norasmiylik), xaridorlarda UK/quruvchi sotuv argumenti. Optimistikda tartib o'sha (texnadzor 8,3 mlrd, buyurtmachi 8,0 mlrd, sub 5,5 mlrd, haydovchi 3,1 mlrd), pessimistikda texnadzor 98 mln, buyurtmachi 62 mln.

Amaliy qoida: texnadzor va buyurtmachi uchun havola bilan imzo **eng sodda va 100% bepul** bo'lsin; ularning qabul qilish ko'rsatkichi (necha % havola hisobga aylanadi) eng birinchi kuzatiladigan metrika.

## 7. Sezgirlik: tushumga eng ko'p ta'sir qiladigan 5 parametr

Baza stsenariy, har parametr +-20% (bittadan o'zgartiriladi), ko'rsatkich: 36 oylik jami sof tushum (4 926 mln so'm). `sezgirlik_baza.csv`.

| # | Parametr | -20% | +20% | Diapazon |
|---|---|---|---|---|
| 1 | Viral koeffitsiyent (hamma taklif oqimlari) | -24,0% | +32,4% | 56 p.p. |
| 2 | GP o'rtacha obyekt soni | -22,2% | +24,6% | 47 p.p. |
| 3 | Faollik (birlikka harakatlar soni) | -19,5% | +19,5% | 39 p.p. |
| 4 | Pulli hisoblar ulushi (to'lovchi konversiyasi) | -19,7% | +19,0% | 39 p.p. |
| 5 | Organik o'sish (SEO, Telegram) | -11,4% | +10,8% | 22 p.p. |

Keyingilar: yangi obyekt boshiga hisoblar konversiyasi (20), churn (19, teskari ishorali), obyekt boshlanish tezligi (18), bozor ochilish oyi +-3 oy (9), bozor sig'imi (8), egasining obyektlari (6), **token narxi (6)**, bozor faolligi (2), referral bonusi (1), sinov tokenlari (0,3), AI tannarx (0).

Ma'nosi: kuch **tarmoq o'sishida va GP obyekt chuqurligida** (har obyektda AOSR/F-2 to'liq QURAI ichida yuritilsa), narxda emas. Marketplace (tender, yuk, RFQ) tushumga ta'siri baza stsenariyda juda kichik (faollik +-20% = +-1% tushum; 9-bo'lim: UzTender, LoadMe bepul raqobat; marketplace'ning qiymati pul emas, tarmoqqa jalb qilish [T]).

## 8. Tavsiya etilgan token narxlari (QQS 12% BILAN)

Token = 100 so'm (QQS bilan, ekranda shu narx ko'rsatiladi); paketlar bilan samarali ~93 so'm. QQS'siz narx = narx / 1,12. Ustun "36 oylik ulush" baza stsenariydagi token sarfi ulushi.

| Harakat | Token | So'm (QQS bilan) | So'm (QQS'siz) | Ulush | Izoh |
|---|---|---|---|---|---|
| Hujjat (AOSR, M-29, F-3, akt, ~200 yacheyka) | 140 | 14 000 | 12 500 | 48,3% | Hajm drayveri; narxini ko'tarmaslik, AOSR massaviy |
| F-2 hujjati (~1 500 yacheyka) | 450 | 45 000 | 40 179 | 13,6% | Repo formulasi (asos 20 000 + 1 000/100 yach.) x1,3; hajmga mos |
| Obyekt hujjat paketi | 400 | 40 000 | 35 714 | 4,8% | [T] |
| AI so'rov / Jarvis vazifasi | 4 / 25 | 400 / 2 500 | 357 / 2 232 | 5,0 / 2,3% | tannarx 77%; LLM narxi o'zgarsa qayta hisoblash |
| Transport (t-km/yo'l varaqasi) tekshiruvi | 40 | 4 000 | 3 571 | 4,8% | |
| ERI imzo so'rovi (so'rov yuboruvchi to'laydi) | 15 | 1 500 | 1 339 | 2,7% | imzolovchi bepul [R 9.8] |
| F-2 AI tekshiruv + qizil bayroq | 60 | 6 000 | 5 357 | 1,8% | |
| Shaffof qurilishga yuklash paketi | 150 | 15 000 | 13 393 | 1,4% | [R 9.5] |
| Akt-sverka / pereraschet | 80 / 150 | 8 000 / 15 000 | 7 143 / 13 393 | 1,2 / 0,7% | |
| Smeta import (~10 000 yacheyka) | 130 | 13 000 | 11 607 | 0,2% | repo formulasi |
| Chizma versiyasi / RFI / muallif nazorat | 40 / 15 / 20 | 4 000 / 1 500 / 2 000 | | 1,6 / 0,8 / 0,5% | loyihachi |
| Bank: obyekt dalil hisoboti / API so'rov / transh tekshiruvi | 500 / 5 / 300 | 50 000 / 500 / 30 000 | | 1,4 / 0,3 / 0,3% | bank 1,5 mln so'm/oy ARPU; eng yuqori WTP, narx sinovi shu yerda |
| Audit paketi | 400 | 40 000 | 35 714 | 1,3% | |
| UK: xonadon pasportini ochish / nuqson kartasi | 100 / 10 | 10 000 / 1 000 | | 0,6 / 0,2% | UK ~100 ming so'm/oy/bino [R: 5-20 ming/xonadon/yil] |
| Tender taklifi / hujjat paketi | 100 / 200 | 10 000 / 20 000 | | 0,8 / 0,5% | UzTender bor: "tenderdan keyingi oqim" bilan sotish [R 9.8] |
| Kontakt ochish / RFQ e'lon / RFQ lead (yetkazuvchi) | 20 / 30 / 25 | 2 000 / 3 000 / 2 500 | | 0,9 / 0,4 / 1,9% | |
| Yuk e'loni | 10 | 1 000 | 893 | 0,1% | LoadMe bepul: past narx yoki bepul boshlash |
| Boost (7 kun) / "tekshirilgan" nishon (12 oy) | 100 / 600 | 10 000 / 60 000 | | 0,3 / 0,6% | nishon bir martalik, obuna emas |
| Xaridor mustaqil tekshiruvi (ixtiyoriy) | 800 | 80 000 | 71 429 | 0,1% | [R 5: 0-200 ming] |

Narx siyosati bo'yicha tavsiya:
1. **Token narxini 100 so'm (QQS bilan) qoldiring**, "yaxlit raqam" tushunarli (qoida: pulli harakat narxi tushunarli bo'lishi, [R: xavflar]). Narx tarozisi (`narx_tarozisi_baza.csv`): elastiklik 0,6 da 60-200 so'm oralig'ida 36 oylik tushum 4,45-5,11 mlrd (tekis, 150 so'mda maksimum); elastiklik 1,2 da narx pasaytirish foydali (60 so'mda 6,09 mlrd, 200 so'mda 3,27 mlrd); elastiklik 0,3 da 200 so'mda 6,29 mlrd. Elastiklik noma'lum ([T]) bo'lgani uchun yagona global narxni o'zgartirmang; birinchi 6 oy 100 so'm, so'ng bank/UK/auditor harakatlarida (WTP yuqori, soni kam) A/B sinov +20-50%.
2. **AOSR/hujjat (140) va F-2 (450)** tushumning ~62% ini beradi; ularning narxi tushumning asosiy dastagi, lekin tarmoqni (texnadzor, buyurtmachi) bepul tutish sharti bilan. Bu narxlarni o'zgartirishdan oldin 3-5 GP bilan "AOSR boshiga 14 000 so'm" qabulini sinash.
3. **Bepul qoldiring:** ko'rish, javob berish, imzolash, havola bilan kirish, ro'yxatdan o'tish (egasi qarori).
4. Hujjat narxi hajmga mos (repo formulasi, yuqori chegarasiz): GP uchun "kichik hujjat" min 10 000 so'm psixologik to'siq bo'lishi mumkin; kichik GP (300 ming so'm/oy) uchun paketlar (500 token = 50 000 so'm) pasaytirmang, +10-20% bonus tuzilmasini saqlang.
5. Referral: 200 token (20 000 so'm) va sinov bonuslari yalpi tushumning ~3-4% ini yeydi (12-oy 3,7%; 36-oy 2,9%); bonus +-20% tushumga <1 p.p. ta'sir qiladi, shuning uchun bonusni oshirish arzon, agar u viral koeffitsiyentni (eng sezgir parametr) oshirsa. Bonus faqat taklif qilingan hisob birinchi pulli harakatni bajarganda bering (aldash himoyasi).

## 9. Xavflar

1. **Parametrlar o'lchanmagan.** Viral (eng sezgir parametr), to'lovchi ulushi, obyekt soni, faollik 100% [T]. Eng arzon tekshiruv: 5-10 GP bilan 1-2 oy pilot va har obyektga necha tashqi hisob ochilishini sanash (modelda ~3,65 hisob/yangi obyekt, tomonlar bo'yicha 0,01-0,9).
2. **Egasiga bog'liqlik.** Dastlabki oylarda tushumning katta qismi (pess. 12-oyda 52%) egasining o'z obyektlaridan; bu ichki iste'mol. Tashqi GP to'lovi isboti sinov.
3. **Free'dagi DB hajmi (500 MB)**: majburiy chiqish 1-6 oy; hozirgi hajm o'lchanishi shart. Free'da IO cheklangan, F-2 hisob-kitobi sekinlashishi mumkin. Pro'ga o'tish "Free'da qolish" qaroriga zid bo'lishi mumkin: bu qaror shartli bo'lishi kerak (chegara: DB 425 MB).
4. **"Bepul" tomonlar server xarajati.** 3 486 ishchi + 1 960 haydovchi + 2 130 xaridor 36-oyda deyarli 0 so'm tushum beradi, R2 foto/SMS xarajat keltiradi (hozircha jami infra tushumning ~0,2%; lekin foto hajmi 10x bo'lsa ham ~3%). Himoya: foto siqish, saqlash muddati, SMS limiti.
5. **Obuna siyosati va kod.** Repoda `t2_tarif` obuna tariflari bor (egasi qarori: obuna yo'q): kod/UI/migratsiyalarni tozalash kerak, aks holda foydalanuvchiga ikki xil narx ko'rinadi. Model faqat token tushumini sanaydi.
6. **QQS va to'lov.** Narx "QQS bilan" bo'lsa sof tushum 10,7% kam; token sotilganda QQS hisoblanadimi, sarflanganda mi (avans va to'lov vaqti) buxgalter bilan tasdiqlanishi kerak; modelda sarf vaqtida deb olingan. Foyda/aylanma solig'i yo'q [T].
7. **AI tannarxi USD'da** (kurs, LLM narxlari); repo formulasida foyda 30% bor, AI sarfi 20% oshsa AI harakatlarining marjasi nolga yaqinlashadi. Jarvis/agent harakatlari "cheksiz" ochiq bo'lmasin.
8. **Chetlab o'tish va kontakt ochish.** Kontakt ochilgach tomonlar platformadan tashqarida kelishadi [R 8.7]. Pulli harakatlar (hujjat, ERI, to'lov izi) platforma ichida qolsa himoyalanadi; kontakt ochish va bozor tushumi modelda kichik (token sarfining ~5-6%), unga tayanmang.
9. **Marketplace raqobati.** UzTender (489 ming tender, har 2 soatda), LoadMe (komissiyasiz) bor [R 9.1]; marketplace tushumi uchun emas, tarmoq uchun. Baza stsenariyda marketplace harakatlari token sarfining ~5-6% ini tashkil qiladi.
10. **Davlat va bank sotuvi.** Davlat organlari bepul (modelda 0), bank/sug'urta har biri yiliga ~18 mln so'm (baza ARPU 1,5 mln/oy); eng uzoq sotuv sikli, 12-oydan oldin kutilmaydi. Bu segmentning 2026 eskrou/Shaffof qurilish talabi [R 9.8] ko'tarilishi optimistik tomonga siljish beradi, lekin bank pilotlari soni modelda 6-10 xolos.
11. **Huquqiy:** SMS/ONE-ID kuchaytirilgan ERI emas [R 9.1F]; ERI/E-IMZO integratsiyasi token xizmati sifatida modellashtirilgan (15 token), lekin yuridik tasdiq yo'q. xarid.uzex.uz ma'lumotini qayta ishlatish ruxsati yo'q.
12. **Baza stsenariy "bir GP'dan milliy tarmoq"**ga tayanadi; hududiy kengayish (Navoiy -> boshqa viloyat) uchun savdo/qo'llab-quvvatlash xarajati modelda yo'q, shu sababli 36-oy raqamlari (ayniqsa optimistik 3,1 mlrd so'm/oy) yuqori chegara sifatida o'qilsin.
13. **Attributsiya ustma-ust** (jalb qilish va harakat orqali): 6-bo'limdagi yig'indini umumiy tushum bilan solishtirmang, faqat tartib uchun.

## 10. 9-bo'lim (tadqiqot) bo'yicha moslashtirishlar

Tadqiqotning 9-bo'limi o'qilgach modelga kiritildi: (1) ERI/E-IMZO alohida token xizmati (`eri_imzo_so_rov`, 15 token, GP obyekt-oyiga 6 so'rov); (2) "Shaffof qurilishga yuklash ko'prigi" (`shaffof_yuklash`, 150 token, obyekt-oyiga 0,3); (3) yuk birjasi: LoadMe bepul, komissiyasiz bo'lgani uchun yuk e'loni 15 -> 10 token, GP faolligi 8 -> 3 e'lon/oy; (4) tender radar mustaqil mahsulot emas: tender taklifi 1,5 -> 1,0, tender paketi 0,8 -> 0,5 oyiga; (5) bank segmenti ustuvorligi oshgani (eskrou, 2026-01-01) optimistik jadvalda ilgari bank pilotlari (9-oy) bilan aks etgan. Modelga kiritilmagan, lekin tavsiya qilingan: to'lov taqsimlash (PBA analogi) bank komissiyasi ulushi, indeks ma'lumot obunasi (obuna emas, token so'rovi sifatida qo'shish mumkin), mikro-sug'urta komissiyasi. Bular qo'shimcha tushum (yuqori tomon).

## 11. Qayta ishga tushirish

```
python qurai_monetizatsiya_sim.py
```
Python 3.10+ (sinov: 3.14). Parametrlarni skript tepasida o'zgartiring: `SCENARIOS`, `PAYER_SHARE`, `CORE_USAGE`, `ACTIONS`, `BASELINE_DB_MB` va h.k.; CSV'lar qayta yoziladi.

CSV'lar: `xulosa_stsenariylar.csv`, `xulosa_egasi_tolamasa.csv`, `stsenariy_{pessimistik,baza,optimistik}_oylik.csv`, `stsenariy_*_tomonlar.csv`, `tomonlar_oy12_24_36.csv`, `bepul_tomonlar_quyi_oqim.csv`, `amallar_narxi_va_ulushi.csv`, `sezgirlik_baza.csv`, `narx_tarozisi_baza.csv`, `free_tarif_chiqish_sezgirlik.csv`, `parametrlar_stsenariy.csv`.

## 12. Qo'shimcha stsenariy: QURAI Yuk (qurilish yuki dispetcherligi)

Alohida blok: `python qurai_monetizatsiya_sim.py --yuk` (3–6-bo'limlardagi mavjud natijalar va CSV'lar o'zgarmaydi, bu bayroq ularni qayta yozmaydi). Model yuqoridagi baza simulyatsiyasining faol obyekt va GP sonini o'qiydi, ustiga reys tokeni, firma tayinlashi, tender, boost, «tekshirilgan» nishon va yoqilg'i/sug'urta referral tushumini hisoblaydi. Amal boshlovchi to'laydi, haydovchi bepul; transport tekshiruvi (40 token) reys ichiga kiritilgani uchun kannibalizatsiya ayirib ko'rsatilgan. Hamma parametr [T]. To'liq dizayn: `docs/architecture/QURAI_YUK_2026-12.md`.

Yuk sof tushumi, QQS'siz, mln so'm/oy:

| Stsenariy | 12-oy | 24-oy | 36-oy | Umumiy tushumdagi ulushi (12/24/36) | Reyslar/oy (36-oy) |
|---|---|---|---|---|---|
| Pessimistik | 0,31 | 1,83 | 3,07 | 4,9 / 12,3 / 10,2% | 1 704 |
| **Baza** | **5,80** | **25,34** | **65,26** | 19,9 / 16,4 / 13,4% | 44 039 |
| Optimistik | 36,36 | 232,62 | 703,51 | 37,5 / 26,5 / 23,0% | 504 269 |

Baza: kannibalizatsiyadan keyin sof qo'shimcha 5,19 / 22,20 / 56,18 mln so'm/oy. Reyslarning ~92% i GP obyektlaridan, ~8% ochiq bozordan. Sezgirlik (baza, ±30%): reys tokeni narxi ±27,8%, QURAI orqali o'tish ulushi ±22,4%, obyekt-oyiga reyslar ±22,4%, ochiq bozorga yangi haydovchi ±5,5%. Baza hajmi (yuk bo'lagi, baza): 12-oyda ~22 MB, 24-oyda ~148 MB, 36-oyda ~462 MB (90 kundan keyin R2 arxivi); R2 ~10 / 114 / 360 GB. CSV: `yuk_stsenariy_{pessimistik,baza,optimistik}.csv`, `yuk_xulosa.csv`, `yuk_sezgirlik_baza.csv`. Haqiqiy reys qiymatlari va tarif ochiq manbada topilmadi: pilotdan keyin qayta kalibrlanadi.
