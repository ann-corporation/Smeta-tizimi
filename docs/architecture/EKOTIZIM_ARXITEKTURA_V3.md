# QURAI EKOTIZIM ARXITEKTURASI V3 (maqsadli holat), 2026-12-04

Holat: LOYIHA (faqat hujjat; kod, migratsiya, prod so'rovi YO'Q) · Til: o'zbekcha (lotin) · O'quvchi: kompaniya egasi (1–8-bo'limlar), dasturchilar (9-bo'lim, Ilova).

Asos (yagona dalil bazasi, boshqa manba ishlatilmadi):
- **Tadqiqot** = `QURILISH_MUAMMOLAR_TADQIQOT_2026-12.md` (§1–9; §9 oldingi bo'limlarni tuzatadi, ziddiyatda §9 yutadi).
- **Sim** = `docs/simulyatsiya/MONETIZATSIYA_SIMULYATSIYA_2026-12.md` va CSV'lar.
- **Audit** = `EKOTIZIM_QAMROV_2026-12.md` (branch `claude/ekotizim-qamrov-2026-12`, main'da hali yo'q).
- Moslik uchun ko'rildi: `CONSTRUCTION_OS_MASTER_ROADMAP.md`, `ekotizim/E1_TOMON_MODELI.md`, `E6_YOL_XARITASI.md`, `E7_SHAXS_KATALOG_PRIMITIVLAR.md`, `SUPABASE_DIETA_2026-11.md`.

Belgilar: **[T]** = tasdiqlanmagan taxmin; **[F]** = manbali fakt (manba ko'rsatilgan joyda); «(Tadqiqot §9.4)» = shu hujjatning shu bo'limi. Hujjatda yangi statistika to'qilmagan: hamma raqam yuqoridagi uch manbadan, yoki [T].

---

## 1. Qisqa xulosa

### 1.1. QURAI nimaga aylanadi

Bugun QURAI **quruvchining ichki tizimi**: smeta, fakt, F-2, ombor, token. Audit bahosi: tomonlar bo'yicha o'rtacha **2,25 / 5**, domenlar bo'yicha 2,56 / 5; faqat bosh pudratchi (4) va ichki rollar (4) kuchli, davlat, kommunal, bank, UK = 0 (Audit A, B).

Maqsad: **qurilishning hamma tomoni bitta suhbatda**. Obyekt, shartnoma, hujjat = suhbat; tomonlar = ishtirokchilar; amal = tugmali karta; «Sizdan kutilmoqda» = bitta pinlangan ro'yxat; tashqi tomon ro'yxatdan o'tmasdan havola/QR/Telegram orqali bitta amalni bajaradi; Jarvis = bot; direktor xulosasi = kanal; pul aniqligi tafsilot panelida (Tadqiqot §2 «Umumiy UX tamoyillari», Audit §7).

Telegramday oddiy degani: 35 ikonka o'rniga 5 pastki tugma; oddiy foydalanuvchi uchun asosiy vazifa ≤3 bosish; har yangi imkoniyat **mavjud narsani birlashtirishi** shart, yangi modul qo'shmaydi (murakkablik byudjeti, 3.6-bo'lim).

### 1.2. Muhim 3 raqam

| # | Raqam | Qiymat | Manba | Nimani anglatadi |
|---|---|---|---|---|
| 1 | **Pul qayerdan keladi** | Baza stsenariyda 36-oyda sof tushumning **~82% bosh pudratchidan (GP)**, ~8% loyihachi, ~4% yetkazuvchi premium, ~4% bank+UK+auditor; 8 bepul tomon <1% | Sim §0 p.1, §4 | Bepul tomonlar pul keltirmaydi, lekin GP'ning pulli harakatlarini (AOSR imzosi, F-2 tasdig'i) keltiradi: texnadzor va buyurtmachi eng muhim (36 oylik quyi oqim ~1,3 va ~1,05 mlrd so'm) (Sim §6) |
| 2 | **Tushum kattaligi** | Sof, QQS'siz, oyiga: pessimistik 6,3 / 14,8 / 30,0; **baza 29,2 / 154,5 / 487,6**; optimistik 97 / 879 / 3 061 mln so'm (12 / 24 / 36-oy) | Sim §3 | Baza 36-oyda ~$38 ming/oy, 12 871 hisob. Hamma parametr [T], pilotdan keyin qayta hisoblanadi |
| 3 | **Eng katta xavf: Free'dagi baza hajmi** | Baza hozir **~498 MB / 500 MB** (Audit §11 «Baza hajmi»); simulyatsiya esa 250 MB [T] deb hisoblagan | Sim §2 (qator «Hozirgi DB hajmi»), §5; Audit §11 | Simulyatsiya jadvalida 420 MB qatori ham «1-oy» beradi; ya'ni **Pro'ga o'tish keyingi emas, hozirgi masala**. Pro ~$45/oy (~570 ming so'm) egasining o'z obyektlari tokenlari bilan 1-oydayoq qoplanadi (Sim §5) |

### 1.3. Asosiy qarorlar (egasi tasdig'iga)

1. **Ikki poydevor birinchi**: (a) `t2_kutilmoqda_v1` o'qish-modeli + kichik o'qilganlik jadvali; (b) `t2_havola_amal` bir martalik amal tokeni + QR + Telegram deep-link. Ularsiz keyingi hamma bo'lak sust (Audit §5, §11).
2. **Pul faqat token bilan, obuna YO'Q.** Repodagi `t2_tarif` obuna tariflari (free/pto_start 99 000/pto_pro 249 000/pto_expert 449 000 so'm) qarama-qarshilik: olib tashlash yoki «token paketi»ga aylantirish (Sim §1; 8.2-bo'lim).
3. **Token narxi 100 so'm (QQS bilan) saqlanadi**; narx dastagi kuchsiz (±20% narx = −3,7/+2,2% tushum), o'sish dastagi kuchli (Sim §0 p.5, §8).
4. **Imzo ikki darajali**: operativ tasdiq (SMS/ONE-ID, dalil) va yuridik imzo (ERI/E-IMZO). SMS/ONE-ID kuchaytirilgan ERI emas (Tadqiqot §9.1F). «Qonuniy imzo» deb faqat ERI e'lon qilinadi.
5. **Marketplace pul uchun emas, tarmoq uchun**: bozor harakatlari token sarfining ~5–6%; UzTender va LoadMe bepul raqobatchi (Sim §9 p.8–9; Tadqiqot §9.1E,G). Birinchi quriladigan: material RFQ va qurilish yuki (obyektga bog'liq), keyin profil/reyting, oxirida tender radar.
6. **Baza byudjeti**: har yangi jadvalga yillik o'sish baholanadi, og'ir fayl R2'da. Yangi jadvallarning jami ~13–29 MB/yil [T]; asosiy o'sish esa **mavjud ish ma'lumotidan** (Sim: obyekt-oyga ~1,5 MB [T], 25 obyekt ~37 MB/oy) (6.8, 9.9-bo'lim).
7. **Birinchi 3 bo'lak**: S1 «Sizdan kutilmoqda», S2 havola orqali bitta amal, S3 AOSR + foto/GPS + lab (7.2-bo'lim). Oldidan S0 (baza o'lchovi va Pro qarori).

---

## 2. Tomonlar xaritasi

Ustunlar: **Og'riq** (Tadqiqot bo'limi), **QURAI beradi**, **Kirish**, **Bepul/pulli**, **Boshqalarga keltiradigan pulli harakat** (Sim §6), **Ball hozir → maqsad** (Audit A; 5 = sayt + mobil/desktop paritet + tashqi kirish). Hamma tomon uchun qoida bitta (egasi qarori): amal tokenli, narx QQS bilan, bir hisobga bir sinov, refund faqat isbotlangan tizim xatosida. «Bepul» = shu tomon boshqa birov boshlagan amalga **javob berishi/imzolashi/ko'rishi**; boshlovchi to'laydi (egasi 04.12 tasdiqladi).

Kirish turlari: **L** = havola/QR/Telegram, hisobsiz (b poydevor); **H** = hisob (ro'yxatdan o'tadi); **L→H** = havoladan boshlab keyin hisob.

### 2.1. Pulli oltita tomon (Sim §1)

| Tomon | Og'riq (dalil) | QURAI beradi | Kirish | Bepul / pulli | Boshqalarga keltiradigan pulli harakat | Ball |
|---|---|---|---|---|---|---|
| **Bosh pudratchi (GP)** | Kechikkan to'lov, soliq qarzi 3,8 trln so'm / 1 517 tashkilot [F] (Tadqiqot §1 #1, §2.2, §9.1A); F-2 qo'lda; narx noaniqligi (#3); hujjat yig'ish | Smeta-fakt-F-2-sverka-to'lov zanjiri (yadro bor), kutilmoqda, to'lov zanjiri paneli, rentabellik | H | **Asosiy to'lovchi.** Hujjat 140 token, F-2 450 token (tushumning ~62%); GP to'lovchi ulushi 65% [T]; ~1,0–1,07 mln so'm/oy to'lovchi boshiga | O'zi tarmoq markazi: har yangi obyektga ~3,65 tashqi hisob [T] (Sim §9 p.1) | 4 → 5 |
| **Loyihachi** | Revizya tarqatilmaydi, RFI, mualliflik nazorati qog'ozda (Tadqiqot §2.4) | Chizma versiyasi, RFI kartasi, mualliflik nazorati yozuvi | H (RFI javobi: L) | Chizma versiyasi 40, RFI 15, muallif nazorat 20 token (Sim §8); ~165–212 ming so'm/oy (Sim §4) | RFI → qo'shimcha ish (GP tokeni) | 3 → 4 |
| **Yetkazuvchi (premium)** | Mijoz topish, kechikkan to'lov, qo'lda ESF (Tadqiqot §2.8, §9.1C) | Buyurtma kanali, prays-narx lentasi, RFQ javobi | L → H | Profil, RFQ javobi BEPUL; RFQ lead 25, kontakt ochish 20 token, boost/tekshirilgan nishon pulli; to'lovchi ulushi 25% [T] | Buyurtma → GRN/M-29 → ESF (GP tokeni) | 3 → 4 |
| **Bank / sug'urta** | Ijro foizi ko'rinmaydi, kafolat paketi qo'lda; 2026-01-01 eskrou (Tadqiqot §2.12, §9.8) | Obyekt dalil paneli, tranch signali | H (pilot shartnoma) | Dalil hisoboti 500, API so'rov 5, tranch tekshiruvi 300 token; ~1,3–1,5 mln so'm/oy/bank (Sim §4, §8); 36-oyda 6 bank | Tranch GP'ning F-2/AOSR tasdig'iga bog'liq | 0 → 2 |
| **UK / boshqaruvchi** | As-built yo'q, nuqson kimga, kafolat taymeri (Tadqiqot §2.14); 63,6% shartnomada kafolat yo'q [F] (§9.2) | Raqamli pasport, nuqson kartasi, kafolat taymeri | L → H | Pasport ochish 100, nuqson 10 token; ~100 ming so'm/oy/bino (Sim §8) | Nuqson → pudratchiga karta (kafolat boshqaruvi tokeni) | 0 → 2 |
| **Auditor / buxgalter** | Hujjat zanjirini yig'ish, ESF-akt mosligi (Tadqiqot §2.15) | Audit paketi, ESF solishtirish | L (ko'rish) → H | Ko'rish BEPUL; audit paketi 400 token; ~370–384 ming so'm/oy (Sim §4) | O'z mijoz GP'sini keltiradi | 3 → 4 |

### 2.2. Bepul sakkiz tomon (tarmoq drayveri) va qolganlar

| Tomon | Og'riq (dalil) | QURAI beradi | Kirish | Bepul / pulli | Boshqalarga keltiradigan pulli harakat (Sim §6, 36 oy baza) | Ball |
|---|---|---|---|---|---|---|
| **Texnadzor** | 42 000 kamchilik, sertifikatsiz nazoratchi, imzo kutish, jinoiy javobgarlik (Tadqiqot §1 #8, §2.5) | Havola bilan AOSR ko'rish, imzo/rad, remark kartasi, imzolangan hujjatlar reestri | **L** → H | **BEPUL** (imzolash/rad). Ko'p obyektli texnadzor kompaniyasi hisoboti pulli (kichik) | **~1 306 mln so'm** (353 jalb + 953 harakat); №1 tomon | 3 → 5 |
| **Buyurtmachi (ДКС, investor)** | Hajmni mustaqil tekshira olmaydi: 506 «qog'ozdagi ish» holati, 25 mlrd so'm [F]; 36% obyekt qabul dalolatnomasi yuklanmagan [F] (Tadqiqot §1 #2, #9, §2.1) | Obyekt kanali, F-2 kartasi (Tasdiq/Rad), qizil bayroq, haftalik digest | **L** → H | **BEPUL** ko'rish + imzo; portfel paneli/AI tekshiruv/arxiv paketi pulli (davlat uchun nol, xususiy uchun [T]) | **~1 053 mln so'm** (527 + 526); №2 | 3 → 5 |
| **Sub / brigada** | To'lov kechikishi, hajmni isbotlay olmaydi, shartnomasiz (Tadqiqot §2.3) | «Bugungi ish» kartasi: foto + hajm (ovoz), «menga qancha qarz», sub-akt | **L** → H | Topshiriq qabuli BEPUL; o'z akti hujjat tokeni; to'lovchi ulushi 8% [T], ~10–16 ming so'm/oy | ~756 mln so'm (212 + 544) | 3 → 4 |
| **Haydovchi** | Qalbaki yo'l varaqasi, t·km farqi, kech to'lov (Tadqiqot §2.9) | Reys kartasi: «Yuklandi / Yetkazildi» + foto + GPS, to'lov holati | **L** (Telegram) | **BEPUL**; kontakt ochish juda kam | ~516 mln so'm (transport tekshiruvi 40 token) | 3 → 4 |
| **Davlat organi** (ekspertiza, GASN, hokimiyat, kadastr) | Alohida tizimlar; 36% yuklanmagan; ShaffofAI (Tadqiqot §2.6, §9.5) | Faqat o'qish paneli, ruxsatnoma muddat kartasi, «Shaffof qurilish»ga yuklash paketi (GP to'laydi) | **L** | **BEPUL**; shartnoma yoki grant bo'lsa keyin | ~266 mln so'm (shaffof_yuklash 150 token) | 0 → 2 |
| **Kommunal** (elektr, gaz, suv) | Reglament qisqa (2–3 ish kuni [F]); asl muammo quvvat/gaz mavjudligi (Tadqiqot §9.1B) | «Ulanish tayyorligi» kartasi; qabul aktini havola bilan imzolash | **L** | **BEPUL** | ~176 mln so'm | 0 → 1 (past ustuvorlik) |
| **Xaridor** (uy) | Qurilish bosqichi ko'rinmaydi; 2 057 shikoyat, 33,8% sifatsiz, 33,1% kechikish [F] (Tadqiqot §9.4) | «Mening kvartiram» kanali (haftalik foto), qabul chek-listi, nuqson kartasi | **L** | **BEPUL**; mustaqil tekshiruv 800 token ixtiyoriy | ~30 mln so'm to'g'ridan-to'g'ri; qiymati: quruvchi uchun sotuv argumenti, UK'ga yo'l | 2 → 3 |
| **Ishchi** | 71% norasmiy [F ILO], ish haqi qarzi, jarohat sug'urtasi yo'q (Tadqiqot §2.3, §9.7 №6) | Kunlik tabel, «ishlagan kunim», shartnoma shabloni, instruktaj | **L** | **BEPUL** | ~6 mln so'm (pul emas; qiymat: qonuniylik, reyting, «Shaffof qurilish» ball) | 3 → 3 (sub bilan birga) |
| **Texnika egasi** | Mashina-soat bahsi, bo'sh turish, topish qiyin (Tadqiqot §2.10) | Texnika kartasi, mashina-soat (operator foto/GPS), kalendar | L → H | Ro'yxat BEPUL; taklif/boost tokenli | Mashina-soat hujjati (GP tokeni) | 2 → 3 |
| **Laboratoriya** | Qog'oz protokol, obyektga bog'lash xatosi (Tadqiqot §2.11) | Namuna kartasi + QR, protokolni AOSR'ga bog'lash | **L** → H | Fayl yuklash BEPUL; so'rovchi (GP) to'laydi; protokol generatori pulli | AOSR (hujjat 140) lab protokolsiz yopilmaydi | 3 → 4 |
| **Ichki rollar** (direktor, PTO, smetachi, prorab, omborchi, buxgalter, kadr, ta'minot) | Real foyda ko'rinmaydi, takroriy kiritish (Tadqiqot §2.16) | Kutilmoqda, kunlik digest, rentabellik | H | GP hisobidan to'laydi | — | 4 → 5 |

### 2.3. Tarmoq effekti (Sim asosida)

- Bitta yangi obyekt ~3,65 yangi tashqi hisob keltiradi (mijoz 0,30; texnadzor 0,25; sub 0,60; yetkazuvchi 0,45; haydovchi 0,75; ishchi 0,90 va h.k.) [T] (Sim §2, §9 p.1). Bu **o'lchanmagan** va viral koeffitsiyent eng sezgir parametr (±20% = −24/+32% tushum; Sim §7).
- Shuning uchun birinchi metrika: **«havola ochilgan / hisobga aylangan» foizi**, ayniqsa texnadzor va buyurtmachi (Sim §6 «Amaliy qoida»).
- Davlat, kommunal, bank, UK ballari 0 bo'lgani uchun birinchi yilda faqat havola orqali yengil kirish; bank 12-oydan oldin kutilmaydi (Sim §9 p.10).

---

## 3. Telegram modeli

### 3.1. Metafora jadvali

| Telegram | QURAI | Misol |
|---|---|---|
| Suhbat (chat) | **Obyekt, shartnoma, hujjat** | «Navoiy bog' — AOSR-14», «Shartnoma №7» |
| Ishtirokchi | Tomon (rol + ruxsat doirasi, E2) | GP, texnadzor, lab, haydovchi |
| Xabar | **Hodisa/hujjat kartasi** | «F-2 №12 yuborildi: 412 mln so'm» |
| Tugma | **Amal** | [Imzolash] [Rad] [Izoh] [Keyinroq] |
| Pinlangan chat | **«Sizdan kutilmoqda»** | muddati bilan, bitta ro'yxat |
| Kanal | Direktor kunlik xulosasi; buyurtmachi obyekt holati; tender; narx lentasi; yuk e'lonlari | muallif yozadi, o'quvchi javob beradi |
| Bot | **Jarvis** (preview → tasdiq) | «3-obyektda bu hafta nima bajarilmadi?» |
| Havola/QR/deep-link | Tashqi tomon kirishi | akkauntsiz bitta amal |
| Profil kartasi | Tomon profili, hujjatdan reyting | |
| (Telegramda yo'q) | **Tafsilot paneli**: smeta, F-2, P&L tiyinigacha | kartadan ochiladi |

### 3.2. Ekran tuzilishi (5 pastki tugma, hamma rolga bir xil qobiq)

1. **Kutilmoqda**: pinlangan inbox. Har qator = karta + tugmalar + muddat. Tartib: muddati yaqin, keyin summasi katta. Nol bo'lsa «Hammasi tayyor».
2. **Suhbatlar**: obyektlar, shartnomalar, hujjatlar; qidiruv yagona. Suhbat ichida: kartalar oqimi, fayllar, izohlar, ishtirokchilar.
3. **Kanallar**: direktor digest, tender, yuk, material narxi, obyekt holati (buyurtmachi/xaridor uchun).
4. **Jarvis**: matn/ovoz; har yozuvchi amal avval ko'rinish (preview), keyin tasdiq (mavjud `t2_jarvis_*` qoidasi, Audit §1).
5. **Men**: kompaniya, token hisobi, sozlama. Superadmin: eski guruhli menyu «Boshqa joydan» ichida.

**Tafsilot paneli**: karta yoki suhbat sarlavhasidan ochiladigan yon/past panel. Mavjud F-2, fakt, smeta, nakopitelniy, buxgalteriya, P&L ekranlari shu yerda qoladi: **kuch va tiyingacha aniqlik saqlanadi**, faqat kirish eshigi o'zgaradi (Audit §7 «Tafsilot paneli»).

### 3.3. Karta turlari (yangi komponent bitta: `fz-*` karta)

| Karta | Manba (mavjud RPC/jadval) | Tugmalar | Kim ko'radi |
|---|---|---|---|
| Imzo kartasi (AOSR, F-2, akt) | `t2_tomon_taqdim`, `t2_imzo_*` | Imzolash / Rad (sabab) / Izoh | texnadzor, buyurtmachi |
| Remark/predpisaniya | `t2_nazorat_*` | Qabul / Javob / Muddat | GP |
| Topshiriq | `t2_topshiriq*` | Qabul / Bajarildi + foto | sub, prorab |
| To'lov | `t2_tomon_tolov_qaror_v1` | Tasdiq / Kechiktir | buyurtmachi, GP |
| RFQ / taklif | `t2_birja_*`, `t2_tender_*` | Taklif berish / Tanlash | yetkazuvchi, GP |
| Reys | `t2_yb_*`, `t2_tr_*` | Qabul / Yetkazdim | haydovchi |
| Nuqson | P4 izoh turi | Foto / Yuborish | xaridor, UK |
| F-2 qizil bayroq | `t2_nazorat_f2_tekshiruv_v1` | Ko'rish / Tuzatish | PTO, buyurtmachi |

### 3.4. Tashqi tomon yo'li (hisobsiz)

`Havola/QR/Telegram deep-link` → bitta ekran (hujjat + 2–3 tugma) → amal bajariladi → «Hisob ochish?» (#840 taklif oqimi). Shaxsni tasdiqlash: operativ daraja SMS/ONE-ID yoki Telegram; yuridik daraja kerak bo'lsa ERI (6.4-bo'lim). Havola faqat shu amal uchun, muddatli, bir martalik (6.2-bo'lim).

### 3.5. 3 bosishli asosiy vazifalar

| Vazifa | Kim | Yo'l | Bosish |
|---|---|---|---|
| AOSR imzolash | texnadzor | Havola → hujjat → [Imzolash] | 2 |
| F-2 tasdiqlash | buyurtmachi | Telegram kartasi → [Tasdiq] (yoki tafsilot → tasdiq) | 1–2 |
| Fakt kiritish | prorab | Kutilmoqda «Topshiriq» → foto/hajm → [Bajarildi] | 3 |
| Reys yopish | haydovchi | Telegram «Yetkazdim + foto» | 2 |
| RFQ'ga narx | yetkazuvchi | Havola → narx → [Yuborish] | 3 |
| Direktor qarori | direktor | Kanal digest → karta → [Qaror] | 2–3 |
| Sinov so'rovi javobi | lab | Havola → PDF → [Yuborish] | 3 |

Hozirgi holat: «Taqdimlar sahifasi → tafsilot → qaror» ≈ 4–5 bosish [T] (Audit §3.1). Reliz oldidan «oddiy foydalanuvchi» testi har bo'lakka majburiy (Audit §6 qoida 9, hozir yo'q).

### 3.6. Murakkablik byudjeti (qoida)

1. Yangi bo'lak yangi ikonka/sahifa qo'shmaydi: u **karta turi**, **kanal** yoki **tafsilot panel bo'limi** bo'ladi.
2. Har bo'lak DoD'ida: «qaysi mavjud yuza yashirildi/birlashtirildi?» deb yoziladi; javobsiz bo'lak qabul qilinmaydi.
3. Oddiy a'zoda ≤7 yon band; tashqi tomonda menyu YO'Q, faqat Kutilmoqda va o'z obyektlari (Audit §8).
4. «IQ 200» UI taqiqlanadi: ko'p parametrli filtr, dashbord-labirint, ko'p daraja menyu o'rniga Jarvis so'rovi.

### 3.7. Eski sahifa → yangi joy

~35 ikonka va ~81 reestr yozuvi (Audit §0 p.5, §8) quyidagicha yig'iladi. Yangi sahifa yozilmaydi; `navReestr.ts`, `ishJoyiMenyu.ts` maydonlari o'zgaradi.

| Eski sahifa/papka | Yangi joy | Izoh |
|---|---|---|
| `Bugun.tsx`, `BugunBolimi.tsx`, `LoyihachiBugun`, `SubpudratchiBugun`, `YetkazuvchiBugun` (4 «Bugun») | **Kutilmoqda** (rol filtri) | 4 → 1 |
| `zakazchik/TaqdimlarInbox`, `Murojaatlar`, `TolovXabarlari`, `QatorIzohlari` | Kutilmoqda kartalari | taqdim/murojaat/to'lov/izoh = 4 ro'yxat → 1 |
| `zakazchik/ObyektPortali`, `AosrTaqdimKorinish` | Kanal «Obyekt holati» + tafsilot paneli | |
| `nazorat/TekshiruvForma`, `PredpisaniyaOgohlantirish`, `KorikPanellari` | Remark/tekshiruv kartasi | |
| `loyihachi/ChizmaReestri` | Suhbat (chizma) + revizya kartasi | |
| `subpudratchi/*`, `sub-ui` | Suhbat (shartnoma/akt) + sub-akt kartasi | |
| `tender/*` (Sahifa, Tafsilot, TaklifForma, Taqqos) | Kanal «Tender» + taklif kartasi + taqqos paneli | |
| `yuk-birjasi/*`, `yuk-tashish/HaydovchiSahifa` | Kanal «Yuk» + reys kartasi (Telegram) | |
| `laboratoriya/*` | Sinov so'rovi/protokol kartasi | |
| `sotuv/*` | Suhbat (bitim) + shaxmatka tafsilot panelida | xaridor havola bilan |
| `F2*`, `Fakt*`, `Smeta*`, `Nakopitelniy*`, `F2Portfel` | **Tafsilot paneli** | kuch saqlanadi |
| `Buxgalteriya*`, `buxgalteriya/*`, `DebitorPanel`, `BossDashboard`, `DirektorPult` | Tafsilot paneli + Kanal «Direktor xulosasi» | |
| `hr/*` | Tafsilot paneli (ichki) | |
| `AiAgentlar`, `ai-markaz/*`, `AgentTakliflar` | **Jarvis** | |
| `AkkauntMarkazi`, `Kompaniya*`, `SystemControl*`, `DbHajmPanel` | **Men** (sozlama) | superadmin uchun |
| `bozor/*`, `participants/*`, `tomonlar/Kontragentlar` | Kanallar + ishtirokchilar | |
| `document-center/*` | Suhbat ichidagi fayl lentasi + yagona qidiruv | R2 |
| 6 kabinet (`zakazchik`, `loyihachi`, `nazorat`, `subpudratchi`, `yetkazuvchi`, `laboratoriya`) | Yo'qoladi: bitta qobiq, rolga mos Kutilmoqda | tashqi tomon uchun faqat havola ekrani |

«Yangi menyu» (`useYangiMenyu`) hozir opt-in; sukut qilinadi (S5). Rol → ish joylari: direktor 3, PTO 3, buxgalter 2, prorab 1 (mobil/Telegram), ta'minotchi 2, tashqi 0 (Audit §8).

---

## 4. Hub / marketplace

### 4.1. Asosiy g'oya

Reyting soxtalashtirib bo'lmaydi, chunki u **imzolangan hujjatdan** hosil bo'ladi: bajarilgan obyekt soni, imzolangan F-2 summasi, nuqson da'vosi, to'lov intizomi (Tadqiqot §8.0, §8.3). Bu raqobatchilarda yo'q [T]. Marketplace tushum manbai emas, **tarmoq jalb qilish vositasi**: harakatlari token sarfining ~5–6%, marketplace faolligi ±20% = ±1% tushum (Sim §7, §9 p.8–9).

Umumiy qoida (Tadqiqot §8.0): ko'rish va javob berish BEPUL; kontakt ochish, boost, tezkor to'lov, «tekshirilgan» nishon pulli. Kichik tomon bepul, katta kompaniya to'laydi. Chetlab o'tish xavfi (kontaktdan keyin platformadan tashqarida kelishish) pulli harakat (hujjat, ERI, to'lov izi) ichkarida qolishi bilan kamayadi (Sim §9 p.8).

### 4.2. Bozorlar, holat, tartib

| # | Bozor | Hozir (Audit §9) | Raqobat/holat (Tadqiqot) | Pulli harakatlar (Sim §8) | Tartib | Sabab |
|---|---|---|---|---|---|---|
| 1 | **Material RFQ + narx lentasi** | `t2_birja_*`, `t2_buyurtma_*`, `t2_narx_*` (15 RPC) = P | UZEX asosan yirik lotlar (sement 7 700–110 000 t) [F]; mayda partiya Telegram/telefonda (§9.1D) → to'ldiradi, raqobatlashmaydi | RFQ e'lon 30, RFQ lead 25, kontakt 20 token | **1-faza (S8)** | GP uchun darhol foyda; M-29, ombor bilan bog'liq; narx dinamikasi (#3) asosi |
| 2 | **Qurilish yuki (haydovchi, texnika)** | `t2_yb_*` 40 RPC, `t2_tr_*` = P; haydovchi Telegram kartasi yo'q [T] | LoadMe bepul, komissiyasiz, 400+ guruh; Telegram "gruz_uz" ~2 400 a'zo [F] (§9.1E): umumiy birjada marja past | yuk e'loni 10 token (15 dan tushirilgan), transport tekshiruvi 40 token | **1-faza (S9)** | Faqat qurilish yuki + hujjat + smeta (t·km, ikki marta hisoblanmaydi); LoadMe lentasini import qilish variant [T], huquqiy tekshiruvdan keyin |
| 3 | **Texnika ijarasi** | `t2_texnika_royxat`, `t2_xizmat_taklif` jadvali (ishlatilmagan [T]) = P/M | OLX/Telegram; texnika lizingi bazasi Shaffof qurilish bilan integratsiya [F] (§9.5) | taklif, mashina-soat hujjati, boost | 2-faza (S9 ichida) | yakka egasi bitta mashina bilan kiradi |
| 4 | **Profil + hujjatdan reyting** | `t2_mutaxassis_profil`, `t2_bz_profil`, 3 baho jadvali = P (yagona UI yo'q) | reyting.mc.uz faqat yirik tashkilotlar uchun [F] | tekshirilgan nishon 600 (12 oy, bir martalik), boost 100 | 2-faza (S12) | Ma'lumot bo'lishi uchun 1-bozorlar oldin ishlashi kerak |
| 5 | **Tender (xususiy + radar)** | `t2_tender_*` 23 RPC = P+ | **UzTender**: 489 ming tender, 31 platforma, har 2 soatda [F] (§9.1G): radar mustaqil mahsulot emas | tender taklifi 100, hujjat paketi 200 token | 2-faza oxiri (S13) | Qiymat «tenderdan keyingi oqim»: g'olib → obyekt chati, F-2 oqimi avtomatik (Tadqiqot §9.8) |
| 6 | **Ish topish (brigada, usta)** | Ish joyi taklifi bor (`t2_ish_joyi_taklif*`), lenta yo'q | Telegram/OLX; hh.uz topilmadi (§9.9) | e'lon beruvchi tokenli; ijrochi bepul | 2-faza (S12 bilan) | Ikki tomonlama bozor «tovuq-tuxum»: GP o'z sub/ustalarini olib kiradi |

### 4.3. Indekslar (noyob ma'lumot aktivi)

| Indeks | Nima | Manba ma'lumot | Foyda | Holat |
|---|---|---|---|---|
| **Material narx indeksi** | Resurs bo'yicha smeta narxi / bozor / eng arzon 3 ta | yetkazuvchi prayslari, RFQ takliflari (QURAI ichida) | K hisobi, pereraschet; ikki yo'nalishli signal (sement past, armatura 2026'da o'sgan [F], Tadqiqot §9.1C); 2023–2025 oylik qator topilmadi, QURAI o'zi to'playdi | S8 → S16 |
| **To'lov kechikish indeksi** | F-2 imzo sanasi va to'lov sanasi farqi | F-2 imzo (S2), to'lov yozuvi | Buyurtmachi/GP to'lov intizomi; bank, sub, yetkazuvchi uchun signal; **rasmiy statistika yo'q, shuning uchun noyob** (Tadqiqot §9.1A) | S7 → S16 |
| **Hujjatdan reyting** | 4.1 formulasi | imzolangan hujjatlar | Profil, tender, bank skoringi | S12 |

Indeks ma'lumotini sotish obuna emas, **token so'rovi** (Sim §10). Shaxsiy/kompaniya ma'lumotini ko'rsatish qoidalari yuridik ko'rikdan keyin (8.1).

### 4.4. Tashqi ma'lumot qoidasi

xarid.uzex.uz va boshqa tashqi manbadan ma'lumotni QURAI'ga yuklash **ruxsat/shartnoma aniq bo'lguncha qilinmaydi**; rasmiy API hujjati topilmadi (Tadqiqot §9.1G, §9.5; Audit §13.1 p.2). Radar avvalo foydalanuvchi yuborgan havolani Jarvis o'qishi, yoki QURAI ichidagi xususiy tenderlar bilan boshlanadi.

### 4.5. QURAI Yuk (S9 kengaytmasi)

Umumiy yuk birjasi (LoadMe bilan) emas, **obyektning yuk logistikasi**: talab smeta/grafikdan keladi, reys dalili (foto + 4 voqea nuqtasi) ombor kirimi, M-29, t·km tekshiruvi va ESF'ga o'zi tushadi; haydovchi QURAI Android ilovasining «Haydovchi» rejimida (Telegram bot faqat zaxira/xabarnoma), bepul; **v2 (04.12 egasi: to'liq ilova + realtime): jonli kuzatuv 4 tomonga** (haydovchi, dispetcher, yuboruvchi va qabul qiluvchi hisobsiz havola orqali, GP), jonli joylashuv Postgres'ga yozilmaydi (Cloudflare Durable Objects/WebSocket; bazada faqat voqealar, reys tugagach trek R2 da); reysni boshlagan token to'laydi (~0,3% reys qiymati). Pulni QURAI ushlamaydi (to'g'ridan-to'g'ri to'lov, keyin litsenziyali provayder eskrou). Baza stsenariyda yuk tushumi 5,8 / 25,3 / 65,3 mln so'm/oy (12/24/36-oy, sof, [T]); reyslarning ~92% i GP obyektlaridan. To'liq dizayn, raqobatchilar, huquqiy to'siqlar, DB byudjeti: `docs/architecture/QURAI_YUK_2026-12.md`.

---

## 5. Pul modeli

### 5.1. Tomonlar bo'yicha tushum (sof, QQS'siz, mln so'm/oy; Sim §3–§4)

| Tomon | Pessimistik 12/24/36-oy | **Baza 12 / 24 / 36-oy** | Optimistik 12/24/36-oy |
|---|---|---|---|
| GP | 5,97 / 13,26 / 26,13 | **25,05 / 126,4 / 401,5** | 77,6 / 702,4 / 2 571,9 |
| Loyihachi | 0,21 / 0,80 / 1,77 | **2,19 / 13,2 / 39,4** | 9,7 / 81,2 / 151,2 |
| Yetkazuvchi premium | 0,04 / 0,29 / 0,65 | **0,88 / 6,5 / 21,7** | 5,6 / 55,6 / 152,3 |
| Bank | 0 / 0,17 / 0,78 | **0,41 / 3,9 / 9,2** (1/3/6 bank) | 1,3 / 6,9 / 18,8 (10 bank) |
| UK | — | **0,12 / 1,0 / 4,2** | 0,44 / 6,4 / 41,8 |
| Auditor | (UK bilan 0,06 / 0,28 / 0,59) | **0,43 / 2,7 / 8,9** | 1,7 / 18,5 / 84,9 |
| Sub | ~0,01–0,06 (barcha bepul tomonlar jami) | **0,07 / 0,58 / 2,1** | 0,55 / 6,3 / 27,1 |
| Ishchi + haydovchi + xaridor | | **0,03 / 0,18 / 0,74** | 0,16 / 2,1 / 13,0 (xaridor+ishchi+haydovchi) |
| **Jami** | **6,3 / 14,8 / 30,0** | **29,2 / 154,5 / 487,6** | **97,0 / 879,4 / 3 061** |

Hisoblangan jami 36-oylik sof tushum: pessimistik 448, baza 4 926, optimistik 29 432 mln so'm (Sim §3). Operatsion hissa (infradan keyin, 36 oy): 384 / 4 430 / 26 588. Jamoa maoshi, marketing, qo'llab-quvvatlash, soliq **modelga kirmagan**; shuning uchun «operatsion hissa» foyda emas (Sim §2 oxiri).

**Egasiga bog'liqlik:** pessimistikda 12-oyda tushumning ~52% egasi o'z obyektlaridan (3,3 / 6,3 mln so'm). Bu ichki iste'mol, monetizatsiya isboti emas: isbot = egasidan tashqari GP'lar to'lay boshlashi (Sim §3, §9 p.2). Egasi to'lamasa baza: 23,7 / 149,0 / 482,1 mln so'm/oy.

### 5.2. Token narxi tavsiyasi

| Qaror | Tavsiya | Dalil |
|---|---|---|
| Ro'yxat narxi | **1 token = 100 so'm, QQS bilan**; ekranda faqat QQS bilan narx; paketlar bilan samarali ~93 so'm | Sim §8; repo `token_som`=100 (QQS bilan ekani [T], buxgalter bilan tasdiqlash kerak) |
| Paketlar | 500/50 000; 1 100/100 000; 3 450/300 000; 12 000/1 000 000 saqlanadi; kichik GP uchun +10–20% bonus tuzilmasi o'zgarmaydi | Sim §2, §8 p.4 |
| Global narxni o'zgartirmaslik | Birinchi 6 oy 100 so'm. Elastiklik noma'lum [T]: 0,6 da 60–200 so'm oralig'ida tushum tekis (4,45–5,11 mlrd, 150 so'mda maks.); 1,2 da narx pasaytirish foydali | Sim §8 p.1 |
| Keyin A/B | Bank/UK/auditor harakatlarida (WTP yuqori, soni kam) +20–50% sinov | Sim §8 p.1 |
| Hujjat/F-2 narxi | Tushumning ~62%i (140 va 450 token); o'zgartirishdan oldin 3–5 GP bilan «AOSR boshiga 14 000 so'm» qabulini sinash | Sim §8 p.2 |
| Referral | 200 token (20 000 so'm), faqat taklif qilingan hisob **birinchi pulli harakatni** bajarganda; bonus + sinov yalpi tushumning ~3–4% | Sim §8 p.5 |

### 5.3. Qaysi harakatlar pullanadi (Sim §8 jadvali, token, QQS bilan so'm)

| Guruh | Harakat | Token | So'm | 36-oy ulushi |
|---|---|---|---|---|
| Hajm drayveri | Hujjat (AOSR, M-29, F-3, akt) | 140 | 14 000 | 48,3% |
| | F-2 hujjati | 450 | 45 000 | 13,6% |
| | Obyekt hujjat paketi | 400 | 40 000 | 4,8% |
| AI | AI so'rov / Jarvis vazifasi | 4 / 25 | 400 / 2 500 | 5,0 / 2,3% (tannarx 77%) |
| Transport | t·km / yo'l varaqasi tekshiruvi | 40 | 4 000 | 4,8% |
| Imzo | ERI imzo so'rovi (**so'rov yuboruvchi to'laydi**, imzolovchi bepul) | 15 | 1 500 | 2,7% |
| Tekshiruv | F-2 AI tekshiruv + qizil bayroq | 60 | 6 000 | 1,8% |
| Davlat ko'prik | Shaffof qurilishga yuklash paketi | 150 | 15 000 | 1,4% |
| Sverka | Akt-sverka / pereraschet | 80 / 150 | 8 000 / 15 000 | 1,2 / 0,7% |
| Loyihachi | chizma / RFI / muallif nazorat | 40 / 15 / 20 | 4 000 / 1 500 / 2 000 | 1,6 / 0,8 / 0,5% |
| Bank | dalil hisoboti / API / tranch | 500 / 5 / 300 | 50 000 / 500 / 30 000 | 1,4 / 0,3 / 0,3% |
| Auditor, UK | audit paketi; pasport / nuqson | 400; 100 / 10 | 40 000; 10 000 / 1 000 | 1,3; 0,6 / 0,2% |
| Bozor | tender taklifi / paket; kontakt / RFQ / lead; yuk e'loni | 100/200; 20/30/25; 10 | 10 000/20 000; 2 000/3 000/2 500; 1 000 | 0,8/0,5; 0,9/0,4/1,9; 0,1% |
| Ko'rinish | boost (7 kun) / «tekshirilgan» nishon (12 oy) | 100 / 600 | 10 000 / 60 000 | 0,3 / 0,6% |
| Xaridor | mustaqil tekshiruv (ixtiyoriy) | 800 | 80 000 | 0,1% |

Yangi harakatlar narxi [T] (5–800 token); F-2/hujjat/import narxi repo formulasidan [F] (Sim §2).

**Hech qachon pullanmaydi** (egasi qarori va Sim §8 p.3): ko'rish, javob berish, imzolash, havola bilan kirish, ro'yxatdan o'tish. *Egasi 04.12 tasdiqladi: amalni boshlagan to'laydi, javob/imzo/ko'rish bepul.*

### 5.4. Viral drayverlar (nima o'sishni boshqaradi)

| Drayver | Mexanizm | Ta'sir (Sim §7, ±20%) |
|---|---|---|
| Viral koeffitsiyent | har obyektda 8–15 tashqi tomon (havola), 10–20% hisob ochadi [T] | **−24 / +32%** |
| GP obyekt chuqurligi | har obyektda AOSR/F-2 to'liq QURAI ichida | −22 / +25% |
| Faollik | birlikka harakatlar soni | ±19,5% |
| To'lovchi ulushi | GP 65% [T] | −19,7 / +19% |
| Organik (SEO, Telegram) | profil havolasi, qurai.uz katalog [T] | −11 / +11% |
| Token narxi | | **−3,7 / +2,2% (6 p.p. diapazon)** |
| Referral bonus | | <1 p.p. (oshirish arzon, agar viralni oshirsa) |

Xulosa: **mahsulot ishini «tarmoqni kengaytirish»ga yo'naltiring, narxga emas.** Eng birinchi o'lchanadigan: havola → hisob konversiyasi, GP'ga o'rtacha obyekt soni, to'lovchi ulushi (Sim §9 p.1).

### 5.5. Sezgirlik va xavflar (qisqa)

- Hamma asosiy parametr o'lchanmagan [T]. Eng arzon tekshiruv: 5–10 GP bilan 1–2 oy pilot, har obyektga necha tashqi hisob ochilishini sanash (Sim §9 p.1).
- AI tannarxi USD'da; repo formulasida foyda 30%; AI sarfi +20% bo'lsa AI marjasi nolga yaqin: Jarvis «cheksiz» ochiq bo'lmasin (Sim §9 p.7).
- Qaytarish 1% [T]; to'lov komissiyasi 1,5% [T], sinov va referral yo'qotilgan tushum ~3–4%.
- QQS: sotilganda yoki sarflanganda hisoblanishi buxgalter bilan tasdiqlanadi (Sim §9 p.6); narx «QQS bilan» bo'lsa sof tushum 10,7% kam.

### 5.6. Free → Pro trigger

| Savol | Javob | Manba |
|---|---|---|
| Free chegarasi | DB 500 MB, egress 5 GB, 50 000 MAU; Pro $25/oy + compute, 8 GB DB | Sim §2 [F: supabase.com/pricing 2026-12-04] |
| Modelning majburiy chiqish oyi | **3-oy** (hamma stsenariy), DB sababli; optimistikda egress ham | Sim §5 |
| Sezgirlik | boshlang'ich 150 MB → 3–5 oy; 250 MB → 2–4 oy; 350 MB → 1–2 oy; **420 MB → 1-oy** (hamma stsenariyda) | `free_tarif_chiqish_sezgirlik.csv` |
| **Haqiqiy hozirgi hajm** | Audit **~498 MB** (Audit §11); simulyatsiya 250 MB [T] deb olgan | farq: **nomuvofiqlik, 8.3** |
| Pro xarajati | ~$45/oy (Supabase + Workers + R2) ≈ 570 ming so'm | Sim §5 |
| Pro qoplanishi | egasi o'z obyektlari uchun to'lasa **1-oy**; egasi to'lamasa pessimistik 6-oy, baza 4-oy, optimistik 3-oy; qoplanmagan jami ≤ ~1,0 mln so'm (~$76) | Sim §5 |
| **Trigger (tavsiya)** | 1) DB ≥ **425 MB** (Sim §9 p.3 chegarasi), yoki 2) yangi jadval/RPC S1–S2 reliz kuni, yoki 3) egress > 4 GB/oy, yoki 4) MAU > 1 500 — qaysi biri birinchi | Sim §2 «85% yoki 1 500 MAU» |
| Hozirgi holat | **Trigger allaqachon ishlagan** (498 > 425). «Free'da qolish» qarori Sim §9 p.3 bo'yicha **shartli** bo'lishi kerak | 8.3 |
| Pro'dan keyin masshtab | baza 36-oy: infra $94/oy (DB ~105 GB, R2 ~1,8 TB, MAU ~5 700, Small compute); haqiqiy IO yuki uchun +$50–200/oy zaxira [T]; infra tushumning ~0,2% | Sim §5 |
| Optimistik 36-oy | $519/oy past baho, haqiqiy xarajat bir necha baravar ko'p bo'lishi mumkin; baribir <1% | Sim §5 |

**Tavsiya:** S0 ichida (a) Dashboard'dan haqiqiy hajmni o'qish va `pg_total_relation_size` bilan bir obyekt hajmini o'lchash, (b) `SUPABASE_DIETA_2026-11.md` (masalan `t2_qator_muhr` → R2, ≈45–55 MB tejash) va #848 ni bajarish, (c) tejash yetmasa egasiga **Pro'ga o'tish qarorini bitta savol sifatida** berish. Pro'ga o'tmaslik yangi jadvallarni (6.8) qurishni imkonsiz qiladi.

---

## 6. Tizim arxitekturasi (texnik, qisqa; kengaytma Ilovada)

### 6.1. Qatlamlar

```
Yuzalar:  Sayt (React) | Android | Windows (Compose, paritet) | Telegram bot | Havola/QR ekrani
              |
BFF:      frontend/functions/api/*  (kutilmoqda.ts, havola-amal.ts, ...)  rate limit, auth
              |
RPC:      public.t2_*_v1  (SECURITY DEFINER, tenant/ruxsat tekshiruvi, operation_id)
              |
Yadro:    obyekt | shartnoma | hujjat | smeta/fakt/F-2 | ombor | moliya | token (t2_token_*)
Primitivlar (E7):  P1 topshiriq | P2 tender | P3 buyurtma | P4 izoh | P5 taqdim/qaror
Hodisa:   t2_outbox (+kursor) -> t2_bildirishnoma -> Telegram/push (#831)
Fayl:     R2 (t2_hm_*, hujjat-*.ts); Supabase'da faqat meta + xesh
```

Yangi parallel tizim YO'Q: hammasi mavjud P1–P5, `t2_outbox`, `t2_bildirishnoma`, `t2_imzo_*`, token ustiga quriladi (Audit §0 p.4, §1).

### 6.2. Ikki poydevor

| | **(a) `t2_kutilmoqda_v1`** | **(b) `t2_havola_amal`** |
|---|---|---|
| Nima | Faqat o'qish RPC: `t2_outbox`, `t2_bildirishnoma`, `t2_topshiriq`, `t2_tomon_murojaat`, `t2_tomon_taqdim`, `t2_izoh` UNION; ruxsat `t2_tomon_ruxsat_bor` | Bir martalik amal tokeni: kimga, qaysi hujjatga, qaysi amal, qaysi doira, muddat |
| Yangi jadval | `t2_suhbat_oqilgan` (o'qilganlik kursori: foydalanuvchi, suhbat, oxirgi o'qilgan) | `t2_havola_amal` (token **xeshi**, amal turi, doira, muddat, ishlatilgan, tenant) |
| Mavjud ustiga | mavjud RPC'lar **o'zgarmaydi**; holat adapteri: qoralama → yuborildi → ko'rildi → izoh → tasdiq → arxiv (E7 P1–P5 holatlari bir ko'rinishga) | `hm_havola_ol_v1`, **#853** (`/tekshir/:kod`, C4: boshqa kompaniya nomidan imzo taqiqi), **#840** (kompaniya taklif havolasi), `t2_imzo_*` |
| BFF | `kutilmoqda.ts`; sahifalash, tenant izolyatsiyasi | `havola-amal.ts`; rate limit, IP/qurilma jurnali |
| Chiqish | sayt → Android → Windows; 4 «Bugun» birlashadi | tashqi ekran (hujjat + 2–3 tugma), QR, Telegram deep-link, keyin «hisob ochish» |
| Test (contract) | tenant izolyatsiyasi, takror `operation_id`, ≥5 manba bitta ro'yxatda | muddat, qayta ishlatish, boshqa tenant, C4 qat'iy tekshiruv |
| DB | ≤1–2 MB/yil (90 kundan eskirgan kursor tozalanadi) [T] (Audit §11) | ≤2–3 MB/yil (eskirganlar tozalanadi) [T] |

**Bog'liqlik:** (b) #853 va #840 merge bo'lishiga bog'liq (ikkalasi hozir OCHIQ PR, Audit §1, §11). (a) hech narsaga bog'liq emas va birinchi ketadi.

**Token xavfsizligi (b):** token tasodifiy ≥128 bit, bazada faqat xesh; bir amal uchun; muddat qisqa (soatlar/kunlar, amal turiga qarab); ishlatilgach bekor; takror bosishda xuddi shu natija (idempotent); havola faqat shu hujjat va shu amal uchun, hech qachon umumiy kirish emas. Telegram deep-link tokenni foydalanuvchi chatiga bog'laydi, bot orqali amal shu RPC'dan o'tadi.

### 6.3. Hodisa va outbox

Har amal `_t2_tomon_hodisa_yoz` orqali `t2_outbox`ga yoziladi (mavjud); (a) shuni o'qiydi; yetkazish (Telegram/push) #831. Yangi hodisa turi = yangi karta turi, yangi jadval emas. Outbox kursori at-least-once; kartalar `operation_id` bilan idempotent. Yagona yozish nuqtasi: karta tugmasi → mavjud domen RPC (`t2_tomon_qaror_v1`, `t2_topshiriq_otish_v1`, `t2_imzo_*`) → outbox → boshqa tomonda yangi karta.

### 6.4. Ikki darajali imzo

| Daraja | Usul | Kuchi | Qayerda | Narx |
|---|---|---|---|---|
| **1. Operativ tasdiq** | SMS/ONE-ID yoki Telegram kodi; vaqt tamg'asi; hujjat xeshi; IP/qurilma | **Dalil**, yuridik imzo emas | Kundalik: AOSR tasdig'i, topshiriq, F-2 «ko'rildi/qabul», foto dalil | BEPUL imzolovchiga; SMS 40 so'm/ta [T] (Sim §2), bepul tomon oyiga ~1,5 SMS [T] |
| **2. Yuridik imzo** | ERI / E-IMZO (kuchaytirilgan) | Elektron hujjat qog'ozga teng (611-II, 2004; ERI qonuni, raqamini lex.uz'da tekshirish kerak) [F ikkilamchi] (Tadqiqot §9.1F) | Davlat buyurtmachi, bank, sud dalili, "Shaffof qurilish" kerak bo'lgan joy | so'rov yuboruvchi 15 token; imzolovchi bepul |

Qoida (Tadqiqot §9.2 oxiri, [T]): platforma qog'ozni faqat (a) kuchaytirilgan ERI bilan imzolangan, (b) buyurtmachi/davlat tizimi formatni qabul qilgan, (c) shartnomada elektron aylanish kelishilgan joyda almashtiradi; qolganda «qog'ozga tayyor paket» + «elektron dalil» beradi. UI'da daraja doim ko'rinadi («Tasdiq» / «ERI imzo»); «qonuniy imzo» so'zi faqat 2-darajaga. Huquqiy tasdiq blokeri: 8.1.

### 6.5. Tomon va rol modeli

E1 qarori o'zgarmaydi: yangi «party» jadvali yo'q; tomon = `t2_kompaniya` (shaxs bo'lsa `turi='shaxsiy'`), inson = `t2_foydalanuvchi` (`t2_azolik` orqali), tenantlararo aloqa = `t2_tomon_aloqa` + `t2_tomon_grant`. Hisobsiz tashqi tomon (havola) uchun: **vaqtinchalik ishtirokchi** `t2_havola_amal` ichida (ism/telefon xeshi), hisob ochilganda `t2_azolik` ga o'tkaziladi; bu uchun yangi shaxs jadvali kerak emas. Rol → ko'rinish: `menyuRolYopiq.ts`, `modullarim.ts`. Ruxsat har RPC'da (RLS/RPC chegarasi E2), UI ruxsat berish joyi emas.

### 6.6. Integratsiyalar

| Integratsiya | Maqsad | Holat/xavf | Bo'lak |
|---|---|---|---|
| **Shaffof qurilish** | Qabul dalolatnomasi/ijro hujjatini yuklash paketi (36% obyekt yuklanmagan [F]) | **Rasmiy API hujjati topilmadi**; avval eksport paketi (token 150), keyin rasmiy shartnoma (Tadqiqot §9.5) | S11 |
| **ESF / Didox** | Akt-ESF moslik, eksport; `didox-webhook.ts`, M#857 (1C ОСВ), #858 | ESF aniq hujjati topilmadi (Tadqiqot §9.9 №2) | mavjud, S7 bilan |
| **UZEX / xarid.uzex.uz / UzTender** | Tender manbai, UZEX sement kotirovkasi indeksga | **Ma'lumotni qayta ishlatish ruxsati yo'q**; agregator raqobatchi (§9.1G); ruxsatsiz yuklanmaydi | S13, S8 |
| **E-IMZO / ERI** | Yuridik imzo (2-daraja) | Token xizmati 15; yuridik tasdiq yo'q | S10 |
| **LoadMe lentasi** | Yuk lentasini import | huquqiy tekshiruv [T] | S9 (ixtiyoriy) |
| **Bank** (eskrou, tranch) | Ijro dalili bilan tranch | 2026-01-01 eskrou talabi real [F]; pilot shartnoma shart | S15 |
| **EPIGU / my.gov** (TSh) | Holat o'qish | past ustuvorlik (§9.1B) | backlog |
| **Telegram / Eskiz SMS** | kanal, operativ tasdiq | mavjud (M#804, M#849) | S1–S2 |

### 6.7. Obuna qarama-qarshiligi (olib tashlash)

Repoda `t2_tarif` (free/pto_start 99 000/pto_pro 249 000/pto_expert 449 000; disk tariflari 49–599 ming), `t2_obuna` bor (Sim §1; Audit §1). Egasi qarori: obuna YO'Q. Tavsiya: (1) UI'da obuna narxi ko'rsatilmasin; (2) `t2_tarif` qatorlari «token paketi»ga qayta niyatlanadi yoki o'chiriladi (`t2_token_paket` mavjud); (3) migratsiya expand-contract bilan (avval ishlatilishi yo'qligini tekshirish, keyin olib tashlash); (4) bir foydalanuvchiga ikki xil narx ko'rinmasin (Sim §9 p.5). Bu ish S0'da, DB hajmini ham biroz kamaytiradi.

### 6.8. DB byudjeti (Free 500 MB, hozir ~498 MB)

Qoida: **backfill yo'q, issiq jadvalga trigger yo'q, og'ir fayl R2'da, yangi jadval faqat zarur bo'lganda; har jadvalda yillik o'sish va tozalash muddati.** Baho: qator × o'rtacha bayt, ~50 kompaniya / ~1000 foydalanuvchi [T] (Audit §11).

| Jadval / o'qish-modeli | Bo'lak | Yillik o'sish (MB) [T] | Tozalash / eslatma |
|---|---|---|---|
| `t2_kutilmoqda_v1` (RPC) | S1 | 0 | faqat o'qish |
| `t2_suhbat_oqilgan` | S1 | 1–2 | 90 kundan eskirgan kursor o'chiriladi |
| `t2_havola_amal` | S2 | 2–3 | ishlatilgan/muddati o'tgan 30 kunda o'chiriladi |
| AOSR foto/GPS meta (`meta jsonb`), lab protokol bog'lash | S3 | 1–3 | foto/PDF R2'da |
| F-2 qoidalari (`t2_nazorat_sozlama`) | S4 | 0–1 | yangi jadval yo'q |
| Sub kunlik fakt (`t2_sub_*`, `t2_fakt_yoz`) | S6 | 1–2 | |
| To'lov zanjiri read-model | S7 | 0–1 | |
| Material RFQ → GRN | S8 | 2–4 | 10k GRN qator × ~200 B |
| Yuk/texnika (`t2_yb_*`, `t2_tr_*`) | S9 | 1–3 | |
| ERI imzo yozuvi (`t2_imzo_*` kengaytma) | S10 | ~0–1 | imzo fayli R2'da |
| Shaffof qurilish eksport (paket R2'da) | S11 | 0–1 | |
| Profil/reyting read-model (3 baho jadvali birlashtirilmaydi) | S12 | 2–4 | |
| Tender radar/xususiy tender | S13 | ~1 | |
| Xaridor/nuqson/kafolat | S14 | 1–2 | defekt = P4 izoh turi |
| Bank dalil paneli | S15 | ~1 | |
| Narx dinamikasi/kechikish indeksi | S16 | 1–2 | |
| **Jami yangi tuzilma** | | **~13–29 MB/yil** [T] | |
| **Ish ma'lumoti o'sishi (mavjud jadvallar)** | | **~1,5 MB/obyekt-oy; 25 obyekt ≈ 37 MB/oy** (Sim §2 [T], o'lchanmagan) | **asosiy xavf shu, yangi jadval emas** |

Xulosa: yangi qatlam arzon, lekin 498 MB da hatto 2–3 MB ham ortiqcha; shuning uchun S0 (tejash + Pro qarori) har qanday yangi jadvaldan oldin (Audit §11 bilan mos).

---

## 7. Yo'l xaritasi

### 7.1. Tartib qoidasi

(1) poydevorlar birinchi; (2) har bo'lak mavjud ustiga eng kichik vertikal (migratsiya + rollback + contract test + BFF/ruxsat + UI + i18n; sayt, keyin Android/Windows paritet); (3) har bo'lak tarmoqqa yangi tomon olib kiradi **va** Navoiy obyektlarida darhol foyda beradi (Audit §11); (4) murakkablik byudjeti: har bo'lak qaysi yuzani birlashtirishini yozadi.

Hajm: S = ≤1 hafta, M = 2–4 hafta, L = >1 oy [T].

### 7.2. Bo'laklar

| # | Bo'lak (nima) | Kim yutadi | DB MB/yil | Daromad ta'siri | Bog'liqlik | Hajm |
|---|---|---|---|---|---|---|
| **S0** | **Baza o'lchovi + dieta + Pro qarori + `t2_tarif` tozalash rejasi**: Dashboard hajmi, `pg_total_relation_size` bilan obyekt hajmi, `SUPABASE_DIETA`, #848; obuna UI'ni yashirish | hamma (barqarorlik) | **manfiy** (tejaydi) | to'g'ridan-to'g'ri 0; Pro $45/oy qoplanadi (Sim §5) | — | S |
| **S1** | **«Sizdan kutilmoqda» + suhbatlar ro'yxati + tugmali karta** (a poydevor) | ichki rollar, keyin hamma | 1–2 | Faollik/ushlab qolish; token sarfini bilvosita oshiradi (Faollik ±19,5%) | S0 (hajm) | M |
| **S2** | **Havola orqali bitta amal + QR + Telegram deep-link** (b poydevor), AOSR imzosi birinchi | texnadzor, buyurtmachi, lab, yetkazuvchi, haydovchi, xaridor | 2–3 | Bevosita 0; lekin **viral koeffitsiyent −24/+32%** shu yerda hal bo'ladi | #853, #840 merge; S1 ixtiyoriy | M |
| **S3** | **AOSR + foto/GPS dalil + lab protokoli** | texnadzor, lab, davlat, UK | 1–3 | Hujjat 140 token = 48% ulush; GP asosiy to'lovchi | S2, #834, #845 | M |
| **S4** | **F-2 qizil bayroq + buyurtmachi ko'rinishi** | buyurtmachi, GP, auditor | 0–1 | F-2 450 + tekshiruv 60 token (13,6% + 1,8%) | S1; `t2_nazorat_f2_tekshiruv_v1` | S–M |
| **S5** | **Menyuni qisqartirish**: «Yangi menyu» sukut, 4 «Bugun» → bitta, 6 kabinet → rol filtri | hamma | 0 | Ushlab qolish (churn) | S1 | S |
| **S6** | **Sub/brigada kunlik fakt (ovoz/foto) → sub-akt → to'lov holati** | sub, ishchi, GP | 1–2 | Sub akti hujjat tokeni; ishchi tarmog'i | S2 | M |
| **S7** | **To'lov zanjiri paneli + buyurtmachi obyekt kanali (digest)** | direktor, buyurtmachi, sub, yetkazuvchi | 0–1 | GP ushlab qolish; **to'lov kechikish indeksi ma'lumoti** | S1, #831, #852/#866 | M |
| **S8** | **Material RFQ → taklif → buyurtma → GRN (M-29, ESF) + narx lentasi** | yetkazuvchi, haydovchi, omborchi, GP | 2–4 | RFQ 30/lead 25/kontakt 20 + hujjat; yetkazuvchi premium (4%) | S2, #858, #806/#812 | L |
| **S9** | **Qurilish yuki + texnika buyurtmasi + haydovchi havolasi/Telegram (t·km)** | haydovchi, texnika egasi, GP | 1–3 | transport 40 token (4,8%); yuk e'loni 10 token (0,1%) | S2, #850/#830 | M |
| **S9b** | **QURAI Yuk MVP (≤8 hafta, v2: to'liq ilova + realtime)**: Android «Haydovchi» rejimi (foreground service, offline navbat), dispetcher jonli xaritasi, yuboruvchi/qabul qiluvchi hisobsiz havola + bir tugmali qabul → ombor/M-29/t·km, reys tokeni, to'g'ridan-to'g'ri to'lov; real-time = Cloudflare Durable Objects (~$6–12/oy 1 000–5 000 reys/kun); dizayn: `QURAI_YUK_2026-12.md` (Y0–Y4) | haydovchi, dispetcher, yuboruvchi, qabul qiluvchi, GP, firma | ~24 / 240 / 1 200 (100 / 1 000 / 5 000 reys/kun; 30 kunlik issiq oyna) [T] | yuk 5,8 / 25,3 / 65,3 mln so'm/oy (12/24/36-oy baza) [T] | S9, S2, Pro qarori (S0), Workers Paid | L |
| **S10** | **Ikkinchi daraja: ERI/E-IMZO integratsiya** | buyurtmachi (davlat), bank, GP | ~0–1 | ERI so'rovi 15 token (2,7%) | S2; **huquqiy tasdiq (8.1)** | M |
| **S11** | **Shaffof qurilishga yuklash ko'prigi (eksport paketi)** | davlat, GP | 0–1 | 150 token (1,4%); davlat integratsiyasi ochiladi | S3; API holati noma'lum | M |
| **S12** | **Profil + hujjatdan reyting + ish topish lentasi** (3 baho jadvali read-model orqali) | hamma, sub, ustalar | 2–4 | tekshirilgan nishon 600, boost 100 (0,9%); asosan tarmoq | S3, S8, S9 (ma'lumot bo'lishi uchun) | M |
| **S13** | **Tender: xususiy tender + radar (faqat ruxsatli manba)** | buyurtmachi, GP, kichik pudratchi | ~1 | tender 100/200 token (1,3%); tenderdan keyin avtomatik obyekt chati | S12; **xarid.uzex ruxsati (8.1)** | M |
| **S14** | **Xaridor kanali + nuqson/kafolat + UK raqamli pasport** | xaridor, UK, GP | 1–2 | UK pasport 100/nuqson 10; xaridor tekshiruvi 800 (0,6%+0,2%+0,1%) | S2; shartnoma shabloni (63,6% kafolatsiz [F]) | L |
| **S15** | **Bank dalil paneli + tranch signali (pilot)** | bank, sug'urta, GP | ~1 | 500/5/300 token; 6 bank 36-oyda ≈ 9 mln so'm/oy (baza) | S3, S4, S10; bank pilot shartnomasi | L |
| **S16** | **Narx dinamikasi (pereraschet, K hisobi) + indeks so'rovi** (#806–#818 tugagach) | GP, buyurtmachi, bank | 1–2 | pereraschet 150, sverka 80 token (1,9%); indeks token so'rovi | S8, S7; VMQ-261 amaldagi tahriri tekshiriladi | M |

### 7.3. Uch faza

| Faza | Oy | Bo'laklar | Maqsad | Chiqish o'lchovi (DoD) |
|---|---|---|---|---|
| **1. Poydevor va tarmoq kirishi** | **0–3** | S0, S1, S2, S3, S4, S5 | Navoiy obyektlarida hisobsiz imzo; inbox; menyu qisqarishi | ≥5 manba bitta Kutilmoqda'da; texnadzor/buyurtmachi akkauntsiz imzolaydi; **havola→hisob foizi o'lchanadi**; DB va Pro qarori yopilgan; 4 «Bugun» → 1 |
| **2. Pul zanjiri va hub yadrosi** | **3–6** | S6, S7, S8, S9, S10, S11 | GP'ni chuqurlashtirish (eng katta tushum dastagi), material va yuk bozori, yuridik imzo, Shaffof qurilish ko'prigi | 5–10 GP bilan pilot (Sim §9 p.1); tashqi GP to'lovi isboti; kechikish indeksi yig'ila boshlaydi |
| **3. Reyting, tender, bank, UK** | **6–12** | S12, S13, S14, S15, S16 | Hujjatdan reyting, tender, xaridor/UK, bank pilot | 1 bank pilot (Sim: baza 12-oydan); birinchi hujjat-asosli profil; narx dinamikasi karta |

Qaror nuqtalari: 3-oyda (S2 natijasi) — havola konversiyasi kutilganidan past bo'lsa, S6–S9 oldida S2 ni qayta ko'rish; 6-oyda — pilot raqamlari bilan Sim qayta kalibrlanadi va token A/B (bank/UK) boshlanadi.

### 7.4. Backlog (12-oydan keyin yoki ochiq PR tugagach)

Davlat tomoni (ruxsatnoma/ekspertiza muddat kuzatuvi), RFI/transmittal, kommunal «ulanish tayyorligi», o'zgartirish buyurtmasi/claim, grafik/baseline, HSE/NCR, to'lov taqsimlash (PBA analogi; bank bilan, Tadqiqot §9.6), mikro-sug'urta komissiyasi (modelga kirmagan, Sim §10).

---

## 8. Xavflar va ochiq savollar

### 8.1. Huquqiy

| # | Masala | Holat | Ta'siri | Chora |
|---|---|---|---|---|
| 1 | **ERI vs SMS/ONE-ID**: SMS/ONE-ID kuchaytirilgan ERI emas; ERI qonuni raqami faqat ikkilamchi manbada (ZRU-793?) | lex.uz'da tekshirilmagan (Tadqiqot §9.1F) | «Qonuniy imzo» da'vosi | UI'da 1-daraja «tasdiq/dalil» deb yoziladi; yuridik ko'rik S10 oldidan |
| 2 | **Eskrou / hisob-kitob tranch** (bank bilan): 2026-01-01 dan quruvchi eskrousiz xaridor pulini jalb qila olmaydi [F qidiruv natijasi] | PBA/RERA saboqi (Tadqiqot §9.6); QURAI pulni **ushlamaydi** | Litsenziya/to'lov qonuni | Faqat «dalil signali», pul harakati bankda; yuridik ko'rik S15 oldidan |
| 3 | **xarid.uzex.uz ma'lumotini qayta ishlatish** | Rasmiy API yo'q; agregator mavjud (Tadqiqot §9.1G) | Radar, narx indeksi | Ruxsat/shartnoma bo'lmaguncha yuklanmaydi (Audit §13.1) |
| 4 | **Shaxsiy ma'lumot** (xaridor, haydovchi, ishchi, GPS) | Alohida ko'rik rejalashtirilmagan (Audit §13.1 p.4) | Saqlash va ko'rsatish | foto siqish, saqlash muddati, rozilik; ko'rik S2 oldidan |
| 5 | Qolgan me'yoriy iqtiboslar: F-2 shakli, ShNQ ijro jurnallari, PP-104 va PP-560 matnlari, mehnat xavfsizligi | o'qilmagan (Tadqiqot §9.9 №3, 6, 7) | hujjat shablonlari | Hujjat shablonlarini chiqarishdan oldin tekshirish |
| 6 | Davlat bilan raqobat ko'rinishi | ShaffofAI (2026-05) [F] | integratsiya imkoni | QURAI «yuklash ko'prigi», ekspertiza/ruxsatnoma bilan raqobatlashmaydi (Tadqiqot §9.5) |

### 8.2. Ma'lumot bo'shliqlari (Tadqiqot §9.9)

1. Davlat buyurtmachilarining kreditorlik qarzi rasmiy statistikasi YO'Q → **QURAI to'lov kechikish indeksini o'zi yig'adi** (noyob aktiv, S7/S16).
2. ESF tizimi aniq hujjati va «akt-ESF» tartibi.
3. F-2/KS-2 shaklini belgilovchi aniq me'yor.
4. 2023–2025 armatura oylik narx qatori (QURAI to'playdi, S8).
5. Shaffof qurilish va xarid.uzex.uz rasmiy API/ochiq ma'lumot shartlari.
6. PP-104 (2026-03-13) va PP-560 (2026-10-12) to'liq matni.
7. Mehnatni muhofaza qonuni amaldagi tahriri, majburiy jurnallar.
8. Della/Yandex Cargo O'zbekiston holati; Telegram guruhlar faolligi.
9. hh.uz/OLX.uz vakansiyalari, PTO/stroyka forumlari: kun hayoti jadvali [E/T], intervyu bilan almashtiriladi.
10. «Qulagan bino» 2023–2026: topilmadi.
11. OLX texnika ijarasi bo'yicha firibgarlik statistikasi topilmadi.

### 8.3. Simulyatsiya topgan nomuvofiqliklar (egasiga ko'rsatiladi)

| # | Nomuvofiqlik | Ta'siri | Taklif |
|---|---|---|---|
| 1 | **DB hajmi:** Sim 250 MB [T] oldi, Audit ~498 MB deydi (Audit §11) | Sim «3-oy» natijasi **juda optimistik**; haqiqatda chegara hozir | S0: Dashboard'dan o'qish, bir obyekt hajmini o'lchash, Pro qarori |
| 2 | **Obuna tariflari** `t2_tarif`/`t2_obuna` repoda, egasi qarori: obuna yo'q | foydalanuvchiga ikki xil narx | 6.7 |
| 3 | `docs/architecture/TOKEN_EKOTIZIM_HARAKATLAR_V1.md` ko'rsatilgan yo'lda topilmadi (Sim §1); Audit esa shu faylga havola beradi | token qoidalari uchun yagona hujjat yo'q | Narx jadvali manbasi `supabase/migrations/*t2_token_narx*`; hujjatni tiklash yoki shu hujjat §5.3 asos qilinadi |
| 4 | Token narxi QQS bilan yoki yo'qligi yozilmagan | sof tushum ±10,7% | Buxgalter bilan tasdiqlash |
| 5 | Audit `Tadqiqot §6` bo'laklari «obuna» deydi, qoida token | | Hamma «obuna» = token (Audit §13) |
| 6 | Bo'lak tartibi farqi: Tadqiqot §9.8 tender radar va yuk birjasini pastga tushirgan, Audit esa tender radar'ni 9-bo'lakka qo'ygan; Shaffof qurilish: Tadqiqot 7-o'rin, Audit «10 dan keyin» | | Bu hujjatda: S11 2-fazaga (eksport paketi), S13 3-fazaga |
| 7 | Sim yuk e'lonini 10 token, GP faolligini 3 e'lon/oy deb tuzatgan (LoadMe bepul) | marketplace tushumi minimal | qaror shu bilan mos (4.2) |
| 8 | Simulyatsiya 6–10 bank pilotini [T] oladi; Audit bank tomoni = 0 | | S15 faqat 3-fazada; bank oldidan sotuv sikli ≥12 oy (Sim §9 p.10) |
| 9 | Audit: ochiq PR #853/#840/#834/#845/#831/#851/#854–#866 balga qo'shilmagan; 04.12 holati | S2 (#853, #840) bog'liq | merge kuzatiladi |

### 8.4. Tashqi intervyularsiz tasdiqlab bo'lmaydigan narsalar

- To'lovchi ulushi (GP 65%), WTP (to'lashga tayyorlik) UZS/oy diapazonlari, har obyektga tashqi hisoblar soni, konversiya 10–20% — hammasi [T] (Tadqiqot §5; Sim §2).
- **15 ta intervyu (30–45 daqiqa, «kechagi kuningizni soatma-soat ayting»)**: GP direktor ×3, PTO ×3, texnadzor ×2, buyurtmachi ×2, yetkazuvchi ×2, haydovchi/brigadir ×2, bank ×1 (Tadqiqot §9.3 «Keyingi qadam», §7 oxiri). Bank va UK uchun hozir intervyu bo'lmasa, S14–S15 rejalashtirilmaydi.
- «AOSR boshiga 14 000 so'm» va «F-2 45 000 so'm» qabulini 3–5 GP bilan sinash (Sim §8 p.2).

### 8.5. Egasi uchun savollar (kam, aniq)

1. **«Har harakat pullik» va «ko'rish/javob/imzo bepul»**: bu ikkisi qanday sig'adi? Bu hujjat: **boshlovchi to'laydi, javob beruvchi to'lamaydi** (ERI so'rovi 15 token so'rovchiga). Tasdiqlaysizmi? (Tadqiqot §5 «qabul qiluvchi to'lamaydi», Sim §8 p.3)
2. **Pro'ga o'tish**: S0 natijasi 425 MB dan yuqori bo'lsa (hozir 498 MB), «Free'da qolish» qarorini shartli qilamizmi? Cheklov: DB 425 MB (Sim §9 p.3).
3. `t2_tarif` obuna jadvallari: o'chiramizmi yoki token paketiga aylantiramizmi?
4. ERI/E-IMZO: yuridik ko'rikka kim javobgar, qaysi bo'lakdan oldin?
5. Texnadzor va buyurtmachi imzosi 100% bepul (Sim §6) — tasdiqlanadimi?

### 8.6. Boshqa xavflar (Sim §9 qisqartirilgan)

| Xavf | Himoya |
|---|---|
| Parametrlar o'lchanmagan | pilot 5–10 GP, 1–2 oy, har obyektga tashqi hisob soni |
| Egasiga bog'liqlik (pess. 12-oyda 52%) | tashqi GP to'lovi isbot metrikasi |
| Bepul tomonlar server xarajati (R2 foto, SMS) | foto siqish, saqlash muddati, SMS limiti; foto 10x bo'lsa ham infra ~3% (Sim §9 p.4) |
| Jarvis/AI cheksiz ochiq | kvota, preview→tasdiq |
| Chetlab o'tish (kontaktdan keyin) | hujjat, ERI, to'lov izi, reyting platforma ichida |
| Spam/soxta e'lon | tekshiruv + hujjatdan reyting |
| Hududiy kengayish xarajati modelda yo'q | 36-oy raqamlari (ayniqsa optimistik) yuqori chegara sifatida o'qiladi |
| Attributsiya ustma-ust (Sim §6) | 6-bo'lim jadvalini jami tushum bilan solishtirmang, faqat tartib uchun |
| «IQ 200» UI | 3.6 murakkablik byudjeti, DoD |

---

## 9. Ilova: dasturchilar uchun

### 9.1. `t2_kutilmoqda_v1` (taklif shakli, kod emas)

- Imzo: `t2_kutilmoqda_v1(p_kompaniya_id, p_kursor, p_limit, p_obyekt_id default null)` → `setof` karta (`kartaturi, manba_jadval, manba_id, obyekt_id, sarlavha, summa, muddat, holat, tugmalar jsonb, yaratilgan`).
- Manba UNION: `t2_outbox`, `t2_bildirishnoma`, `t2_topshiriq*`, `t2_tomon_murojaat`, `t2_tomon_taqdim`, `t2_izoh*`. Ruxsat: `t2_tomon_ruxsat_bor` / `_t2_obyekt_doira_ok`. Holat adapteri: har manba o'z holat nomini umumiy 6 holatga map qiladi (qoralama, yuborildi, ko'rildi, izoh, tasdiq, arxiv); mavjud RPC'lar o'zgarmaydi.
- «Kutilmoqda» sharti: `holat in (yuborildi, ko'rildi)` va qabul qiluvchi = men yoki mening rolim; muddat bo'yicha tartib.
- `t2_suhbat_oqilgan(foydalanuvchi_id, suhbat_kaliti, oxirgi_oqilgan_at)` — yagona kichik yozish jadvali; `suhbat_kaliti` = `manba_jadval:manba_id` yoki `obyekt:id`.
- Yozish: tugma bosilsa karta mavjud domen RPC'ni `operation_id` bilan chaqiradi.
- Test: tenant izolyatsiyasi (boshqa kompaniya kartasi ko'rinmaydi), takror `operation_id`, ≥5 manba, sahifalash, ruxsat yo'qotilganda karta yo'qoladi.

### 9.2. `t2_havola_amal` (taklif shakli)

- Ustunlar: `id`, `token_xesh` (unique), `kompaniya_id` (yaratuvchi tenant), `obyekt_id`, `manba_jadval/manba_id`, `amal_turi` (imzo, foto_yuklash, protokol_yuklash, tasdiq, narx_taklif, reys_holat, nuqson), `doira jsonb`, `muddat_at`, `bir_martalik bool`, `ishlatilgan_at`, `ishlatuvchi_meta jsonb` (ism, telefon xeshi, qurilish/IP xeshi, tasdiq usuli), `daraja` (1 tasdiq / 2 ERI), `yaratilgan_at`.
- RPC: `t2_havola_amal_yarat_v1` (faqat tenant a'zosi; token bir marta qaytariladi), `t2_havola_amal_och_v1(token)` (ko'rinish, ma'lumot minimal), `t2_havola_amal_bajar_v1(token, kirish, operation_id)`.
- Xavfsizlik: rate limit BFF'da; muvaffaqiyatsiz urinish jurnali; muddatidan keyin xesh va `ishlatuvchi_meta` 30 kunda o'chiriladi; token URL'da emas, imkon bo'lsa fragmentda; hujjat ko'rinishi faqat shu havola doirasida; **boshqa kompaniya nomidan imzo taqiqi (C4, #853)**.
- Telegram: `https://t.me/<bot>?start=<kod>` qisqa kod, haqiqiy token emas; bot kodni `t2_havola_amal_och_v1` ga almashtiradi.
- QR: shu havola; chop etiladigan yorliq (lab namuna QR) uchun alohida «uzoq muddatli ko'rish» turi, imzo/amal emas.

### 9.3. Karta → RPC xaritasi (mavjud)

| Tugma | RPC | Eslatma |
|---|---|---|
| Imzolash (F-2, AOSR) | `t2_imzo_*`, `t2_tomon_qaror_v1` | C4 qat'iy |
| Topshiriq o'tkazish | `t2_topshiriq_otish_v1` | M#804 |
| To'lov qarori | `t2_tomon_tolov_qaror_v1` | |
| Taklif | `t2_tender_taklif_ber`, `t2_birja_taklif` | token: preview→tasdiq |
| Buyurtma qabul | `t2_buyurtma_qabul_v1` | |
| Nazorat qarori | `t2_nazorat_qaror_v1` | |
| Reys | `t2_yb_*`, `t2_tr_*` | |

### 9.4. Token integratsiyasi

`t2_token_harakat` (faqat INSERT), `t2_token_sarfla_v1`, `t2_token_narx` (qatorlar), preview → tasdiq; #854 (kvitansiya, sinov bonusi bir marta, QQS) (Audit §1, §10). Narx o'zgarishi migratsiya/qator, kod emas. «Bepul takror» (`meta.xesh`) qoidasi taklif qayta yuborishda: ochiq (Audit §10 p. iii).

### 9.5. Contract test ro'yxati (har bo'lak)

Tenant izolyatsiyasi; takror `operation_id`; ruxsat yo'qotilganda ko'rinmaslik; token yo'q → tugma bloklanadi; refund faqat tizim xatosida (24 soat, `YAKUNLANGAN` qaytmaydi); `reestr.golden.test.ts` yangilanadi (S5); i18n (uz, ru); ≤3 bosish testi; DB hajmi hisoboti (pg_total_relation_size) PR'da.

### 9.6. Klient yuzalari

Sayt birinchi (`fz-*` karta komponenti), keyin Android (M#827 bildirishnoma markazi ustiga), Windows = Compose Desktop paritet (#822 ADR). Tauri to'xtatilgan. Haydovchi/prorab mobil kartasi Telegram orqali boshlanadi (Android kutmaydi).

### 9.7. Kuzatuv metrikalari

| Metrika | Qayerda | Nima uchun |
|---|---|---|
| Havola ochildi → amal bajarildi → hisob ochildi | S2 | Viral koeffitsiyent (Sim §7 №1) |
| GP'ga o'rtacha obyekt soni, to'lovchi ulushi | S1+ | Sim §7 №2, №4 |
| Kutilmoqda ochilish/qaytib kelish (kunlik) | S1 | Faollik |
| Bosish soni (asosiy 7 vazifa) | S1–S5 | ≤3 qoidasi |
| Token sarfi: hujjat/F-2/ERI/bozor ulushi | token jurnali | Sim §8 jadvalini haqiqat bilan solishtirish |
| DB MB, egress, MAU | haftalik | Pro trigger (5.6) |
| To'lov kechikish kunlari (F-2 imzo → to'lov) | S7 | indeks |

### 9.8. Hujjat holati va keyingi qadam

Bu hujjat qabul qilinsa: S0 va S1 uchun alohida ADR/PR; `EKOTIZIM_ARXITEKTURA_V2.md` va `CONSTRUCTION_OS_MASTER_ROADMAP.md` ga V3 havolasi qo'shiladi (hozir ikkalasi eskirgan: Roadmap «Subscription: MISSING» o'rniga TOKEN modeli, Audit §4). Master Roadmap domen holat jadvali Audit §4 bilan yangilanadi.

### 9.9. Baza hajmi: qo'shimcha eslatma

Sim: yangi obyektga 12 MB; obyekt-oyga 1,5 MB; hisobga 0,15 MB [T, o'lchanmagan] (Sim §2). Baza hajmi 36-oyda ~105 GB deb hisoblangan (baza stsenariy), shundan 8 GB Pro'ga kiradi, qolgani $0,125/GB (~$12/oy) (Sim §5). Bu darajada R2'ga ko'chirish (muhr, arxiv, foto) va jadvallarni arxivlash 6–12 oyda **majburiy**, optimistikda bo'laklash va read-replica kerak. Shuning uchun S0 o'lchovi butun reja uchun asosiy kirish ma'lumoti.
