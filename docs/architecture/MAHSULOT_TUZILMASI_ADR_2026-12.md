# ADR: QURAI mahsulot tuzilmasi — «bitta yadro + rolga mos tor kirish mahsulotlari», 2026-12-04

Holat: **TAKLIF (egasi tasdig'iga)** · kod, migratsiya, commit YO'Q · til: oddiy o'zbekcha.
Bog'liq: `EKOTIZIM_ARXITEKTURA_V3.md` (§2 tomonlar, §3 Telegram modeli, §6.8 DB, §7 bo'laklar), `EKOTIZIM_ILOVALAR_V1.md` (ilovalar modeli), `QURAI_YUK_2026-12.md`, `REYTING_TIZIMI_2026-12.md`, `frontend/src/lib/reestr/sahifa.ts`, `frontend/src/lib/ilova/ilovalar.ts`, `frontend/src/lib/reestr/ishJoyi.ts`.
Eslatma: topshiriqda ko'rsatilgan `EKOTIZIM_QAMROV_2026-12.md` repoda **yo'q**; o'rniga V3, ILOVALAR_V1 va ANDROID_QAMROV.md o'qildi.

---

## 0. Egasi uchun 1 daqiqalik xulosa

**Egasining xavotiri:** Uyqur, Uysot, iQUB har biri tor sohaga bo'lingan; bizda hamma narsa bor, lekin bitta joyda va «hammasi birdan» ko'rinadi. Telegramday sodda bo'lmasa, tizim og'ir bo'lib, hech kim ishlatmaydi.

**Topilma 1 (muhim).** Muammo arxitekturada emas, **nom va birinchi ekranda**. Kodda «Google Workspace» uslubidagi ilovalar modeli allaqachon bor (`ILOVALAR`, 8 ta ishga tushirgich ilovasi, gateway `ILOVA_YOQILMAGAN`). Lekin yangi odam bir vaqtda **uch xil lug'at** ko'radi: 11 menyu guruhi, 7 ish joyi, 8 ilova; hammasi bitta narsani turlicha nomlaydi. Hech biri sotuv nomi emas.

**Topilma 2.** Raqobatchilar bir-biridan ko'ra ancha o'xshash: Uyqur o'zi **rolga bo'lingan oilaviy ilovalar** (Uyqur, Prorab, Sklad, Boss, Analitika) sotadi; Uysot **sotuv bo'limi** uchun; iQUB esa bitta ERP (CRM, obyekt, ombor, moliya). Ya'ni bozor «tor kirish + umumiy asos» uslubiga allaqachon o'tgan. Yo'q narsa: **imzo/tarmoq tomoni** (texnadzor, buyurtmachi, haydovchi, laboratoriya) va hujjatdan reyting.

**Qaror (tavsiya): C variant, D orqali boshlanadi.**
- Yadro bitta (hisob, kompaniya, obyekt, hujjat, Kutilmoqda, token, reyting, imzo, Jarvis).
- Ustida **8 ta tor kirish mahsulot** (QURAI Smeta, Ijro, Ombor, Bux, Yuk, Bozor, Sotuv, Imzo), har biri ≤5 asosiy ekran, o'z sotuv sahifasi, rolga qarab yoqiladi.
- Bitta hisob, bitta ilova (veb, Android, Windows), tepada Telegram «papkalari» kabi mahsulot chiplari. Alohida do'kon ilovasi yo'q. Haydovchi: shu Android ilovadagi «Haydovchi» rejimi, reys paytida fonli real-vaqt GPS (egasi 04.12: «bot bilan bitmaydi, to'liq dastur va realtime»; QURAI_YUK_2026-12.md v2).
- Birinchi qadam yangi kod emas: bitta lug'at + rolga mos birinchi ekran + sotuv sahifalari (feature flag ortida).

---

## 1. Raqobat tahlili

Usul: WebSearch/WebFetch (standard). Cheklov: Uyqur rasmiy sayti (uyqur.uz, app.uyqur.uz) botga bo'sh sahifa qaytardi (JS sayt), shuning uchun Uyqur uchun faqat Google Play/App Store ro'yxatlari ishlatildi. O'zbek raqobatchilarning narxi ochiq emas (demo/maslahat). Hamma narx [T] yoki uchinchi manba.

### 1.1. Xulosa jadvali

| Mahsulot | Nima (modul) | Kim uchun | Alohida / bitta | Narx modeli | Mobil | Birinchi ko'rinadigan | Shior / tavsif |
|---|---|---|---|---|---|---|---|
| **Uyqur** (SOFTEX) | Quruvchi ERP: qurilish, ishlab chiqarish, xizmat; obyekt, ombor, tahlil | Quruvchi kompaniya | **Alohida do'kon ilovalari oilasi:** Uyqur, Uyqur Prorab, Uyqur Sklad, Uyqur Analitika, Uyqur boss (5 ta) | Ochiq emas | **Ko'p** (rolga 1 ilova) | Veb `app.uyqur.uz` kirish; ilovada rolga mos | «Uy qurilishini avtomatlashtirish» (Play ro'yxati) |
| **Uysot** (SOFTEX) | Sotuv, mijozlar bazasi, qarzdorlik+SMS, shartnoma, to'lov, hisobot, AI prognoz | Uy sotish bo'limi, egasi, marketing | **Alohida:** Uysot CRM va «Uysot: Yangi uylar bozori» (xaridor ilovasi) | Ochiq emas; «bepul sozlash 1 haftada» | 2 ta (CRM + bozor) + Telegram bot | Demo / «Ariza qoldiring» | «Ko'proq sotuv, oson boshqaruv» |
| **iQUB** | CRM, obyektlar (sotilgan/sotilmagan xonadon), ombor, moliya (kassa, bank), kadrlar, hisobot | Ko'p qavatli uy quruvchi | **Bitta ERP** (modullar bitta ichida) | Ochiq emas, «Get demo» | Google Play'da bitta CRM ilovasi | Demo + 3 qadam (ulanish, monitoring, qaror) | «Ko'p qavatli qurilishni avtomatlashtiring» |
| **Гранд-Смета** | Smeta hisoblash + normativ bazalar, alohida baza mahsulotlari | Smetachi | Alohida mahsulotlar (smeta, baza, material katalog) | Doimiy litsenziya ~20–35 ming ₽ / ish joyi; bazani yangilash alohida pullik | Yo'q (Windows) | O'rnatish, smeta ochish | Smeta dasturi |
| **1C:Подрядчик строительства** | Alohida konfiguratsiyalar: «Ishlab chiqarishni boshqarish» 3.0, «Moliya» 4.0; +1C:Smeta, 1C:ERP | Quruvchi tashkilot (buxgalter, PTO) | **Alohida konfiguratsiyalar**, o'zaro integratsiya | Quti ~51 900 ₽ yoki bulut ~1 798 ₽/oy (bitta reseller) | Veb-interfeys | Franchayzi/hamkor orqali joriy etish | Qurilish uchun 1C |
| **Procore** | Loyiha boshqaruvi, Moliya, Sifat va xavfsizlik, BIM, Analitika | Bosh pudratchi, egasi, sub | **Alohida mahsulotlar** (modul sotuvi) | Yillik qurilish hajmiga (ACV) qarab, **cheksiz foydalanuvchi**; narx ochiq emas | Bitta ilova | Sotuv orqali joriy etish | Qurilish bitta platformada |
| **PlanRadar** | Obyektdagi nuqson/vazifa, chizma, hisobot | Sayt muhandisi, nazorat | Bitta ilova, **4 ta tarif** (Basic, Starter, Pro, Enterprise) | ~€26–149 / foydalanuvchi / oy (mintaqaga qarab) | Bitta | 30 kunlik sinov | Obyekt hujjatlashtirish |
| **Bitrix24** | CRM, loyiha, vazifa, chat (umumiy) | Har qanday jamoa | Bitta, tarif foydalanuvchi soniga qarab | Basic 5, Standard 50, Pro 100 foydalanuvchi; Standard ~6 990 ₽/oy (2023 aksiya) | Bitta | Tayyor shablonlar | Umumiy ish maydoni |

Manbalar:
- Uyqur: Google Play ro'yxatlari: https://play.google.com/store/apps/details?id=uz.softex.uyqur.uyqur_app , https://play.google.com/store/apps/details?id=uz.uyqur.warehouse , https://play.google.com/store/apps/details?id=uz.softex.uyqur.boss , https://play.google.com/store/apps/details?id=uz.uyqur.analytics ; App Store: https://apps.apple.com/uz/app/uyqur-prorab/id6473716595 ; veb: https://app.uyqur.uz/
- Uysot: https://business.uysot.uz/uz , https://b2b.uysot.uz/en , https://apps.apple.com/uz/app/uysot-crm/id6446247055 , https://apps.apple.com/uz/app/uysot-yangi-uylar-bozori/id6451233026
- iQUB: https://iqub.uz/en , https://play.google.com/store/apps/details?id=com.iqub
- Гранд-Смета: https://toolfox.ru/services/s/grand-smeta
- 1С:Подрядчик: https://www.1cbit.kz/1csoft/1s-podryadchik-stroitelstva-4-0-upravlenie-finansami/ (ikkinchi nashr: its.1c.ru/db/mngbuilenterprisered25)
- Procore: https://www.procore.com/pricing , https://www.procore.com/jobsite/understanding-procores-pricing-model
- PlanRadar: https://www.planradar.com/pricing/ , https://capterra.com/p/156698/PlanRadar/pricing/
- Bitrix24: https://www.bitrix24.ru/journal/sravnenie-tarifov-bitriks24/

### 1.2. Naqshlar (nimani o'rgandik)

| # | Naqsh | Kimda | Bizga saboq |
|---|---|---|---|
| 1 | **Rolga bitta ilova** (Prorab, Sklad, Boss) | Uyqur | Usta va omborchi uchun «bitta kichik ilova» sotuv uchun ham, o'rgatish uchun ham oson. Kamchilik: har ilova alohida do'kon yangilanishi, alohida kirish |
| 2 | **Tor sotuv sohasi** (faqat uy sotish) | Uysot | «Sotuv bo'limi nima oladi?» savoliga bir jumla javob. QURAI Sotuv buni qiladi, lekin ustiga qurilish ma'lumoti bor (Uysot'da yo'q) |
| 3 | **Bitta ERP, modullar ichida** | iQUB | Bizning hozirgi holatga yaqin. Birinchi ko'rinish «demo» orqali, ya'ni kirish eshigi soddaligi sotuvchiga tushgan |
| 4 | **Alohida konfiguratsiyalar** | 1C | Bir sohaga bitta mahsulot, lekin joriy etish og'ir, hamkor kerak. Biz buning teskarisi bo'lishimiz kerak: o'zi ro'yxatdan o'tadi |
| 5 | **Modul sotuvi + cheksiz foydalanuvchi** | Procore | «Foydalanuvchi soni» emas, «ish hajmi» bo'yicha narx. QURAI'da bu **token** (harakat bo'yicha) |
| 6 | **Bitta ilova, tarif zinapoyasi** | PlanRadar, Bitrix24 | Obuna/o'rindiq modeli: bizda egasi qarori bilan **yo'q** |

**Hech bir raqobatchida yo'q (dalil: ro'yxatlarda ko'rinmadi, [T]):** havola bilan hisobsiz imzo (texnadzor/buyurtmachi), hujjatdan hosil bo'ladigan reyting, kompaniyalararo «Kutilmoqda». Tarmoq effekti shu yerda.

---

## 2. QURAI bugun: yangi odam nimani ko'radi

Manba: `sahifa.ts` (81 yozuv), `ilovalar.ts`, `ishJoyi.ts`, V3 §3.

### 2.1. Raqamlar

| Ko'rsatkich | Qiymat | Izoh |
|---|---|---|
| Reestrdagi sahifa yozuvlari | **81** | holat: **44 tayyor**, **33 beta**, **4 texnik** |
| Eski menyu guruhlari (`NAV_GURUH_META`) | **11** (obyekt, smeta, fakt, f2, moliya, hujjat, taminot, sotuv, kompaniya, shaxsiy, platforma) | 48 band |
| Yangi menyu: ish joylari | **9** (7 asosiy + sotuv + platforma) | bugun, obyekt, hujjatlar, taminot, moliya, tomonlar, kompaniya |
| Ilova kodlari | **11** (8 ishga tushirgichda) | pto 14 sahifa, ff 9, moliya 6, sotuv 1, xarid 6, hr 2, logistika 5, hujjat 15, yadro 19, platforma 4 |
| «Qo'shimcha» / «Yana…» belgili | 23 / 4 | menyuda yig'iladi |
| «Bugun» sahifalari (rol bosh sahifasi) | 4 (Bugun, Loyihachi, Yetkazuvchi, Subpudratchi) | V3: 4 → 1 |
| Alohida tashqi kabinetlar | 6 (zakazchik, loyihachi, nazorat, subpudratchi, yetkazuvchi, laboratoriya) | V3: bitta qobiq |
| Android | bitta `:app`; P0: kirish (parol, Google, Telegram), qurilma, **ish joyi/rol almashtirish**, pastki navigatsiya; obyekt, fakt, «bugun» keyingi bosqich | `android-native/README.md` |
| Windows | Compose Desktop, oflayn obyekt paketi (Tauri to'xtatilgan) | egasi qarori |

### 2.2. Yangi foydalanuvchi bir vaqtda nechta «yuqori daraja narsa» ko'radi

| Kim | Ko'radigan yuqori daraja narsalar | Muammo |
|---|---|---|
| Ichki xodim (eski menyu) | 11 guruh yoki ~35 ikonka | «Qayerdan boshlayman?» javobi yo'q |
| Ichki xodim (yangi menyu) | 7 ish joyi + «Yana…» + 8 ilova ishga tushirgichi | **Uch tuzilma bir vaqtda**: guruh, ish joyi, ilova |
| Direktor | Pult + Bugun + 5–6 ish joyi + moliya | Hamma narsa «biznesim» emas, «dasturim» ko'rinadi |
| Tashqi tomon | Hozir 6 alohida kabinet; V3 bo'yicha: havola → 1 ekran | Havola yo'li S2'da qurilmoqda, hali umumiy emas |

**Xulosa:** bugun yangi odamga **11 + 7 + 8 = 3 xil ro'yxat, jami 26 ta yuqori daraja nom** ko'rinadi (bir-biri bilan qisman ustma-ust). Maqsad (V3 §3.2): **5 pastki tugma**, oddiy a'zoda ≤7 yon band. Bu hujjat shu 5 tugma ustiga **«mahsulot»** qatlamini qo'shadi (yangi tugma emas).

### 2.3. Kuchli va zaif tomon

| Kuchli | Zaif |
|---|---|
| Modul/ilova mexanizmi kodda tayyor (`t2_capability`, gateway rad etish) | Ilovalarning nomi sotuv nomi emas: «PTO va Smeta», «Fakt va F2» |
| Telegram modeli (V3 §3) aniq loyihalangan | 33/81 sahifa beta: «tor mahsulot» deb sotish uchun ishonch yetishmaydi |
| Smeta → fakt → F-2 → to'lov zanjiri yadro, hozir ishlaydi | Rol → birinchi ekran qoidasi yo'q (3 ta «bosh» belgi bor) |
| Token, reyting, imzo bir joyda loyihalangan | Tashqi tomon uchun hali bitta havola-ekran yo'q |

---

## 3. Variantlar

| Variant | Mohiyat |
|---|---|
| **A. Hammasi bitta ilova** (hozirgi) | Bitta brend, bitta menyu, hamma modul. Faqat ichki ilova bo'linishi, mijozga ko'rinmaydi |
| **B. Alohida mahsulotlar** (Uyqur/1C kabi) | Har mahsulot alohida hisob, alohida ma'lumot, alohida do'kon ilovasi |
| **C. Bitta yadro + rolga mos tor kirish mahsulotlari** | Bir hisob, bir kompaniya, bir ma'lumot. Ustida nomli mahsulotlar: har biri ≤5 asosiy ekran, o'z sotuv sahifasi, rolga qarab yoqiladi; bitta ilovada «ish maydoni» chiplari; faqat asoslangan joyda yupqa alohida ilova |
| **D. C-lite** (bu hujjat topdi) | C dan faqat «ko'rinish qatlami»: bitta brend va bitta ilova, mahsulot = **rol oldindan sozlamasi + sotuv sahifasi + birinchi ekran**. Yangi binar yo'q, yangi jadval yo'q. C ning birinchi bosqichi |

### 3.1. Baholash (1 = yomon, 5 = yaxshi; «xavf» ustunida 5 = past xavf)

Vazn: birinchi foydalanuvchi soddaligi ×3, tarmoq effekti ×2, sotuv aniqligi ×2, qolgan ×1.

| Mezon | Vazn | A | B | C | D |
|---|---|---|---|---|---|
| Birinchi foydalanuvchi soddaligi (rollar bo'yicha o'rtacha, 3.2) | ×3 | 2 | 5 | 4 | 3 |
| Tarmoq effekti (bitta hisob, tomonlar bir-birini ko'radi) | ×2 | 3 | 1 | 5 | 5 |
| Sotuv/marketing aniqligi | ×2 | 2 | 5 | 4 | 3 |
| Ishlab chiqish narxi (5 = arzon) | ×1 | 5 | 1 | 3 | 5 |
| DB/infra (Free ~498 MB; 5 = yengil) | ×1 | 5 | 1 | 5 | 5 |
| Xavf (mavjud foydalanuvchini buzmaslik, qo'llab-quvvatlash) | ×1 | 3 | 2 | 3 | 4 |
| **Vaznli jami (maks 50)** | | **29** | **31** | **41** | **39** |

Hisob: A = 2·3+3·2+2·2+5+5+3 = 29; B = 15+2+10+1+1+2 = 31; C = 12+10+8+3+5+3 = 41; D = 9+10+6+5+5+4 = 39.

Nima uchun B uchinchi: sodda va aniq sotiladi, lekin **tarmoq effektini o'ldiradi** (texnadzor ikki hisob oladi, Kutilmoqda bo'linadi), Free DB'da ikkinchi baza imkonsiz, ikki marta ishlab chiqish.

### 3.2. Rollar bo'yicha birinchi foydalanuvchi soddaligi (1–5)

| Rol | A (hozir) | B | C | Sabab C uchun |
|---|---|---|---|---|
| Texnadzor / buyurtmachi (havola) | 3 | 5 | 5 | Havola → 1 ekran → [Imzolash]; mahsulot = QURAI Imzo |
| PTO muhandis | 2 | 4 | 4 | Smeta+Ijro chiplari, qolgani yashirin |
| Prorab / usta | 2 | 5 | 5 | Faqat Kutilmoqda + fakt kartasi (Telegram/Android) |
| Buxgalter | 2 | 4 | 4 | Bux chipi, qolgani yo'q |
| Direktor | 2 | 2 | 4 | B'da bir nechta ilovaga kirish kerak; C'da bitta Pult + digest |
| Haydovchi | 1 | 5 | 5 | Android ilova «Haydovchi» rejimi (real-vaqt); Telegram faqat bildirishnoma |
| Xaridor | 3 | 5 | 5 | «Mening kvartiram» havolasi |
| O'rtacha | 2,1 | 4,3 | 4,6 | |

Jadvalda C 4 deb qo'yildi (o'rtacha 4,6 emas): direktor/PTO uchun «chiplar» yangi tushuncha, sinov kerak (yuqorida kichiklashtirilgan; [T] — oddiy foydalanuvchi testi hali o'tkazilmagan, V3 §3.5).

### 3.3. Nima uchun C, D emas va B emas

- **B ni rad etamiz:** egasining «hammasi bitta joyda» qiymati yo'qoladi; reyting va token bo'linadi.
- **A ni rad etamiz:** egasi aytgan muammoni hal qilmaydi: raqobatchilar tor, biz keng ko'rinamiz.
- **D ni to'xtab qolish nuqtasi qilmaymiz:** faqat nom va sahifa bilan tor ko'rinish yetarli emas bo'lishi mumkin (birinchi ekran va menyu haqiqatan qisqarmasa, «aldov» bo'ladi). Shuning uchun D ni **C ning 1–3-bo'laklari** deb olamiz (7-bo'lim), C esa sinovdan keyin to'liq yoqiladi.

---

## 4. Qaror: C (D orqali boshlanadi)

### 4.1. Qoida: «Yadro» va «Mahsulot»

**Yadro** = bitta tizim, hamma mahsulot uchun umumiy. **Mahsulot** = bitta rol uchun tor ish oqimi.

Sinov savoli (har bo'lak uchun): **«Bu bo'lmasa, ikkita mahsulot buziladimi, yoki bu pul/ishonch/shaxsni boshqaradimi?»** Ha bo'lsa yadro. Yo'q bo'lsa mahsulot.

| Belgisi | Yadro | Mahsulot |
|---|---|---|
| Ishlatuvchilar | Hamma rol | Bitta asosiy rol (+ qo'shni) |
| Ma'lumot | Hisob, kompaniya, obyekt, shartnoma, hujjat, imzo, token, reyting | O'z ish oqimi (smeta qatori, reys, lot) |
| O'chirsa | Tizim buziladi | Mahsulot yashirinadi, ma'lumot qoladi |
| Ekran soni | Yo'q chegara (ammo 5 pastki tugma) | **≤5 asosiy ekran** (DoD) |
| Yangi jadval | Faqat zarurat bilan | Odatda mavjud jadval ustida |
| Narx | Yadro harakatlari ham tokenli (imzo, hujjat) | Mahsulot harakatlari tokenli |

**Yadroga kiradi (13):** hisob/kirish, kompaniya, a'zolar va rollar, obyekt, shartnoma va kontragent, hujjat (Disk), Kutilmoqda, izoh/suhbat, token hisobi, reyting, imzo (ikki daraja), Jarvis, universal qidiruv.

**Mahsulotga kiradi:** smeta/narx, fakt/F-2/AOSR, ombor/M-29, buxgalteriya/qarzdorlik, yuk/reys, bozor/tender, uy sotish, tashqi imzo yo'li.

Mavjud qoida bilan mos: `ilovalar.ts` da «PTO yadrosi, shartnoma/loyiha, token sotib olish, hujjat biriktirish ilova o'chirilgani uchun hech qachon to'xtamaydi». Ya'ni **ma'lumot yadroda, ko'rinish mahsulotda**: Ijro Smeta ilovasi o'chiq bo'lsa ham smeta ma'lumotini o'qiydi.

### 4.2. Sakkiz mahsulot

| # | Mahsulot (brend) | Maqsadli foydalanuvchi | Bir jumlada | Asosiy ekranlar (≤5) | Mavjud ilova kodi | Kirish turi |
|---|---|---|---|---|---|---|
| 1 | **QURAI Smeta** | Smetachi, PTO muhandis | «Smetani yuklang, narxlang, o'zgarishini kuzating» | Obyektlar; Smeta studiyasi; Narxlash; Holat (smeta/fakt); Loyiha↔smeta | `pto` | H (hisob) |
| 2 | **QURAI Ijro** | PTO, prorab, usta | «F-2 va AOSR tayyor: faktdan hujjatgacha» | Bugungi fakt; F-2 tayyorlash; F-2 tarixi/tasdiq; AOSR; Nakopitelniy va F-3 | `ff` + `hujjat` (AOSR, nazorat) | H; usta: L (Telegram) |
| 3 | **QURAI Ombor** | Omborchi, ta'minotchi | «Material kirdi-chiqdi, M-29 o'zi chiqadi» | Ombor qoldig'i; Zayavkalar; Kirim (GRN); M-29; Yetkazuvchi buyurtmalari | `logistika` + `xarid` (zayavka) | H |
| 4 | **QURAI Bux** | Buxgalter, moliyachi, direktor | «To'lov, qarz, solishtiruv bir joyda» | Moliya; Shartnomalar; Qarzdorlik; Solishtiruv; Buxgalteriya (+kadr/tabel) | `moliya` + `hr` | H |
| 5 | **QURAI Yuk** | Haydovchi, yuk egasi, GP | «Qurilish yuki: reys, foto, to'lov holati» | Reys qabul; Yuk chaqirish; Reys tarixi; To'lov holati | `logistika` (yuk) | **H (Android «Haydovchi» rejimi, real-vaqt)**; logist: veb/Windows panel; yuboruvchi/qabul qiluvchi: L (jonli kuzatuv havolasi); GP: H |
| 6 | **QURAI Bozor** | Yetkazuvchi, GP xarid | «Material narxi va tender: taklif, taqqos» | Narx so'rash (RFQ); Tender; Takliflar taqqosi; Mening e'lonlarim; Moderatsiya | `xarid` | L → H |
| 7 | **QURAI Sotuv** (Uy) | Sotuv bo'limi, xaridor | «Shaxmatka, bron, bitim; xaridorga qurilish holati» | Shaxmatka; Bitim; To'lov grafigi; Xaridor kanali («Mening kvartiram»); Qarzdorlik eslatma | `sotuv` | H; xaridor: **L** |
| 8 | **QURAI Imzo** | Texnadzor, buyurtmachi, lab, davlat, sub | «Havolani oching, imzolang yoki rad eting» | Hujjat+tugmalar (1 ekran); Mening obyektlarim; Imzolanganlar reestri | `hujjat` (tashqi) | **L** → H |

Kuzatuvlar:
- «Direktor» uchun alohida mahsulot **yo'q**: u yadrodagi **Pult + kunlik digest kanali** + Bux ko'radi. Direktorga «ilova tanlash» kerak emas.
- QURAI Sotuv nomi: iste'molchiga «Uy» (Uysot bilan solishtirish oson). Ichki kodi `sotuv`, qolgani o'zgarmaydi.
- QURAI Yuk va QURAI Imzo **hisobsiz kirish** mahsulotlari: ular tarmoqni boshlaydi.
- «5 ekran» chegarasi: ro'yxatdagi nomlar **qaysi mavjud sahifa** bo'lishini 4.4 da xaritalaymiz; qolgan sahifalar tafsilot paneli ichiga yoki «Yana…» ga ketadi (yangi sahifa YOZILMAYDI).

### 4.3. Kirish oqimi (rol bo'yicha): birinchi ekran va ≤3 bosish

Umumiy qoida: yangi hisob ochilganda **bitta savol**: «Siz kimsiz?» (6 tugma: Smetachi/PTO, Prorab/usta, Omborchi/ta'minotchi, Buxgalter, Direktor, Boshqa). Javob rol oldindan sozlamasini yoqadi (mahsulotlar), birinchi ekranni belgilaydi. Keyin kirish **Kutilmoqda** (V3 §3.2) bilan boshlanadi.

| Rol | Qanday kiradi | Birinchi ekran | Asosiy vazifa | Bosish |
|---|---|---|---|---|
| Texnadzor | Telegram/havola (hisobsiz) | AOSR kartasi + [Imzolash][Rad] | AOSR imzolash | **2** |
| Buyurtmachi | Telegram/havola | F-2 kartasi [Tasdiq] | F-2 tasdiq | **1–2** |
| Haydovchi | Android «Haydovchi» rejimi | Reys kartasi [Yukladim][Yetkazdim] | Reysni yopish (foto) | **2** |
| Xaridor | Havola | «Mening kvartiram» haftalik foto | Qabul chek-listi | 1–2 |
| Usta/prorab | Telegram yoki Android | Kutilmoqda → «Topshiriq» | Fakt: foto+hajm [Bajarildi] | **3** |
| Smetachi/PTO | Veb, Android, Windows | Obyektlar → Smeta | Smeta yuklash/narxlash | 3 |
| PTO (Ijro) | Veb/Windows | Kutilmoqda → F-2 tayyorlash | F-2 chiqarish | 3 |
| Omborchi | Android/veb | Ombor qoldig'i + Kutilmoqda | Kirim yozish | 3 |
| Buxgalter | Veb | Bux: Kutilmoqda (to'lov/qarz) | To'lov tasdiq | 2–3 |
| Direktor | Veb/Telegram digest | Pult + kunlik xulosa kanali | Qaror [Tasdiq/Kechiktir] | 2–3 |
| Yetkazuvchi | Havola (RFQ) → hisob | RFQ kartasi → narx | Taklif yuborish | 3 |

Bu jadval V3 §3.5 bilan mos (u yerda 7 vazifa, shu hujjatda mahsulot qatlami qo'shildi).

### 4.4. Menyu qanday qisqaradi: `sahifa.ts` → mahsulot

Qoida: reestrga bitta yangi maydon `mahsulot` (hosila qiymat, `ilova`dan chiqadi; yangi menyu mexanizmi o'zgarmaydi). Eski yo'llar saqlanadi.

| Hozirgi `ilova` (sahifa soni) | Menyu guruhlari (eski) | Mahsulot | Izoh |
|---|---|---|---|
| `pto` (14): obyektlar, loyiha, mindmap, grafik, smeta-studio, holat, loyiha-smeta, narx* (7) | obyekt, smeta | **Smeta** | 14 sahifa → 5 asosiy; qolgani (nakrutka, narx-dalil, narx-manbalari, oferta, narx-tekshiruv, mindmap, grafik) «Yana…» |
| `ff` (9): fakt, naryad, foto, m29, f2-tayyorlash, f2, f2-tarix, f2-reestr, nakopitelniy | fakt, f2 | **Ijro** | 9 → 5; M-29 Ombor bilan umumiy (bitta sahifa, ikki chip) |
| `hujjat` (15): aosr, nazorat*, hujjat-nazorat, chizmalar, hujjat-aylanish, subpudrat*, zakazchik, taqdimlar, murojaatlar, laboratoriya, participants, loyihachi | hujjat | **Ijro** (AOSR, nazorat, aylanish) va **Imzo** (zakazchik, taqdimlar, murojaatlar, laboratoriya) | tashqi 6 kabinet → Imzo bitta qobiq |
| `moliya` (6): moliya, solishtiruv, shartnoma-liniya, qarzdorlik, buxgalteriya, kontragentlar | moliya | **Bux** (kontragent va shartnoma yadro) | |
| `hr` (2): erp, hr | taminot | **Bux** (kadr/tabel/ish haqi) | |
| `logistika` (5): logistika, yuk-birjasi, yuk-chaqirish, yetkazuvchi, haydovchi | taminot | **Ombor** (logistika) va **Yuk** (yuk-*, haydovchi) | |
| `xarid` (6): zayavka, tender, tender-ochiq, bozor-sorov, bozor-kabinet, bozor-moderatsiya | taminot | **Bozor** (zayavka: Ombor) | |
| `sotuv` (1) | sotuv | **Sotuv** | |
| `yadro` (19): documents, kompaniya, tokenlar, ai-agentlar, korzinka, akkaunt, bugun, ish-joylarim, kurs, imzo… | kompaniya, shaxsiy | **Yadro** (Men tab, Disk, Jarvis, Imzo) | 5 pastki tugma |
| `platforma` (4) | platforma | Yashirin (faqat superadmin) | |

Natija (maqsad): oddiy a'zo 1–2 mahsulot ko'radi, har biri ≤5 band + «Yana…»; **yuqori daraja nomlar: 26 → 5 pastki tugma + 1–3 chip**.

### 4.5. «Ish maydoni» chiplari (Telegram papkalari kabi)

- Tepada: `Hammasi | Smeta | Ijro | Bux` (faqat foydalanuvchiga yoqilgan mahsulotlar). **Bitta mahsulot bo'lsa chip ko'rinmaydi.** Hech qachon 3–4 tadan ko'p chip bir vaqtda (qolgani «…»).
- Chip nima qiladi: **Kutilmoqda va Suhbatlar ro'yxatini filtrlaydi**, tafsilot panelida shu mahsulot bo'limlarini oldinga chiqaradi. Yangi pastki tugma qo'shmaydi.
- Android: mavjud «ish joyi/rol almashtirish» (README: shell + workplace/role switch) shu chipga ulanadi.
- Windows (Compose Desktop): bir xil chiplar; Smeta+Ijro uchun oflayn obyekt paketi asosiy sotuv argumenti. Tauri yo'q.
- Alohida do'kon ilovalari: **yo'q** (Uyqur'ning 5 ilova modeli bizga to'g'ri kelmaydi: bitta hisob va bitta Kutilmoqda kerak). Haydovchi alohida APK emas: mavjud Android ilovada «Haydovchi» rejimi (fonli GPS faqat reys paytida). Egasi 04.12 qarori: logistika to'liq ilova va real-vaqtda.

### 4.6. Tokenlar va reyting qanday umumiy

| Nima | Qoida |
|---|---|
| Hamyon | **Bitta** kompaniya hamyoni (mavjud token daftari, `t2_token_sarfla_v1`). Mahsulot hamyoni YO'Q |
| Kim to'laydi | **Boshlovchi** to'laydi (egasi 04.12). Texnadzor/buyurtmachi/haydovchi javob bersa bepul |
| Narx | Bitta token narxi (100 so'm, QQS bilan). Har mahsulotning o'z harakat narxi (V3 §5.3), bitta ro'yxatda «Narxlar» deb ko'rsatiladi |
| Obuna | **Yo'q** (mahsulot tarifi, «Smeta Pro» kabi oylik to'lov taqiqlanadi). `t2_tarif` tozalash V3 §6.7 bilan |
| Hisobot | «Qaysi mahsulot qancha token sarfladi» = mavjud sarf yozuvlarini harakat turi bo'yicha guruhlash. [T] yangi jadval kerak emas; daftarda harakat turi maydoni bor-yo'qligi migratsiyadan oldin tekshiriladi |
| Reyting | **Bitta profil, bitta ball** (REYTING §1). Mahsulotlar voqea beradi: Ijro → F-2 muddati, AOSR sifati; Bux → to'lov intizomi; Yuk → reys isboti; Bozor → yetkazuvchi ishonchi. Mahsulot bo'yicha alohida ball YO'Q (faqat o'lchovlar) |
| Sinov | Bitta hisobga bitta sinov (V3 §2), mahsulotga emas |

### 4.7. Nom va brend

- Yagona soyabon: **QURAI**. Mahsulotlar: `QURAI Smeta`, `QURAI Ijro`, `QURAI Ombor`, `QURAI Bux`, `QURAI Yuk`, `QURAI Bozor`, `QURAI Sotuv`, `QURAI Imzo`.
- Bitta ilova nomi: «QURAI» (Android, Windows). Chiplar mahsulot nomini ko'rsatadi, ikonka emas.
- Domen tuzilmasi: `qurai.uz/smeta`, `/ijro`, `/yuk` ... (sotuv sahifalari; ilovaga bitta kirish). Hozirgi `qurai.uz` API asosi o'zgarmaydi.
- «Bux» nomi 1C bilan raqobat «1C dan kuchli» pozitsiyasi (egasi 04.12): sotuv sahifasida «1C o'rniga» emas, «qurilish buxgalteriyasi obyektga bog'liq» deb yoziladi. [T] nomni foydalanuvchi testida tekshirish.
- Taqiq: yangi mahsulotga 5-dan ortiq bosh ekran va alohida logo tizimi.

### 4.8. Qanday sotamiz: tor kirish, keyin kross-sotuv

| Qadam | Nima | Nega |
|---|---|---|
| 1. **Ponasi** (wedge) | **QURAI Ijro** (F-2 + AOSR) PTO muhandisga: «F-2 ni qo'lda yig'masdan 10 daqiqada»; sinov tokeni bepul | Eng og'ir va aniq og'riq; V3: F-2 450 token, hujjat 140 token = tushumning asosiy ulushi; Navoiy'da ishlayapti |
| 2. **Tarmoq haydovchisi** | **QURAI Imzo** texnadzor va buyurtmachiga **bepul**, havola bilan | GP'dan keladigan har havola yangi tashqi hisob (~3,65/obyekt [T]) |
| 3. **Ichkaridan kross-sotuv** | Ijro → Smeta (manba) → Ombor (M-29) → Bux (F-3, to'lov) | Har biri allaqachon mavjud ma'lumotga tayanadi; bitta tugma «Smeta yoqish» |
| 4. **Bozor tomoni** | Yuk, Bozor (yetkazuvchi/haydovchi havola) | S8/S9; GP obyektlari asosida |
| 5. **Sotuv** | QURAI Sotuv uy sotuvchi quruvchilarga | Uysot/iQUB bilan to'g'ridan-to'g'ri raqobat; keyinroq, qurilish ma'lumoti bilan ustunlik |

Har mahsulot sahifasi: 1 jumla, 3 ta ekran skrinshoti, narx kartasi («bu harakat shuncha token»), «Boshlash» tugmasi (Telegram yoki Google bilan). Uysot/Uyqur kabi «ariza qoldiring» orqali emas: o'zi ro'yxatdan o'tadi (jonli demo obyekt bilan).

Kross-sotuv tugmasi hozirgi «Barcha bo'limlar» emas, **kontekstli**: Ijro'da F-2 tayyorlayotganda smeta manbasi yo'q bo'lsa «QURAI Smeta yoqish» (bepul yoqish, harakat tokenli).

### 4.9. Raqobatchi bilan qiyoslash (nimada ustunmiz)

| | Uyqur | Uysot | iQUB | QURAI |
|---|---|---|---|---|
| Rolga alohida ilova | Ha (5) | CRM + bozor | Yo'q | Bitta ilova + chip; haydovchi = Android rejimi (real-vaqt) |
| Smeta, F-2, AOSR (PTO zanjiri) | Ko'rinmadi [T] | Yo'q | Yo'q | **Ha** |
| Tashqi tomon hisobsiz imzo | Ko'rinmadi [T] | Yo'q | Yo'q | **Ha (S2)** |
| Uy sotish | Ko'rinmadi [T] | **Ha** | Ha | Ha (kuchi: qurilishga ulangan) |
| Hujjatdan reyting | Yo'q [T] | Yo'q | Yo'q | **Ha (loyiha)** |
| Narx modeli | Ochiq emas | Ochiq emas | Ochiq emas | Token, obuna yo'q |

---

## 5. Xavflar va qarshi chora

| Xavf | Ehtimol | Chora |
|---|---|---|
| «Tor» ko'rinish aldov bo'ladi (menyu aslida kichraymasa) | O'rta | Har mahsulot DoD: ≤5 asosiy ekran, qolgani «Yana…»; oddiy foydalanuvchi testi (V3 §6 qoida 9) |
| Bir odamda bir nechta rol (direktor + PTO) | Yuqori | Chip faqat filtr; «Hammasi» doim bor; rol oldindan sozlamasi o'zgartiriladi |
| 33/81 beta sahifa | Yuqori | Beta sahifa mahsulotning asosiy ekrani bo'lmaydi; tayyor (44) birinchi |
| Brend bo'linishi, SEO | O'rta | Soyabon QURAI saqlanadi; sahifalar bitta domen ostida |
| Mahsulot sonini ko'paytirish vasvasasi | Yuqori | Qoida: yangi imkoniyat mavjud mahsulotga karta/panel bo'ladi (V3 §3.6); yangi mahsulot faqat yangi rol + yangi ish oqimi bo'lsa |
| DB (Free ~498 MB) | Yuqori | Hech bir mahsulot yangi jadval talab qilmaydi; sarf hisobot = guruhlash |
| Token hisoboti mahsulot bo'yicha kerak bo'ladi | Past | Mavjud yozuv turini guruhlash; aks holda keyin |
| Raqobatchi ma'lumoti to'liq emas | O'rta | 1.1 dagi kamchiliklar yozilgan; sotuv oldidan 3–5 mijoz intervyusi |

---

## 6. Nima QURILMAYDI (aniq ro'yxat)

| # | Qurilmaydi | Sabab |
|---|---|---|
| 1 | Mahsulot uchun **alohida hisob/baza** | Tarmoq effektini va DB'ni o'ldiradi |
| 2 | **Alohida Play/App Store ilovalari** (Uyqur modeli) | Bitta kirish va Kutilmoqda kerak; qo'llab-quvvatlash ko'payadi |
| 3 | **Mahsulot obunasi** («Smeta Pro 99 000/oy») | Egasi: faqat token; `t2_tarif` olib tashlanadi |
| 4 | Mahsulot bo'yicha alohida **hamyon/ball/rol tizimi** | Bitta yadro |
| 5 | Yangi **pastki tugma** yoki ish joyi | V3 §3.6: 5 tugma |
| 6 | **9 nuqtali ilovalar to'ri** (Google Workspace kabi) hamma uchun | Bitta mahsulotli foydalanuvchida chip ham ko'rinmasin |
| 7 | **Yangi sahifa** mahsulot uchun | Faqat reestr maydoni va rol oldindan sozlamasi |
| 8 | **Uchinchi tomon ilova do'koni** | Yadro barqaror bo'lmaguncha ahamiyatsiz |
| 9 | Tauri, qo'shimcha desktop texnologiyasi | Egasi: Compose Desktop |
| 10 | Mahsulot bo'yicha alohida **marshrut o'zgartirish** | `/admin/*` yo'llari saqlanadi |
| 11 | «Direktor» alohida mahsulot | Pult + digest yadroda |
| 12 | Kadr (HR) alohida mahsulot | Bux ichida |

---

## 7. Migratsiya: bo'laklar (mavjud foydalanuvchini buzmasdan)

Umumiy qoidalar: **barcha o'zgarish feature flag ortida, sukut o'chiq**; eski `/admin/*` yo'llari va eski menyu (`useYangiMenyu` opt-in) saqlanadi; mavjud golden test (menyu xulqi) yashil qolishi shart; yangi jadval yo'q; har bo'lak DoD'ida «qaysi yuza yashirildi/birlashtirildi?» javobi.

V3 yo'l xaritasi bilan bog'lanish: bu bo'laklar V3 **S1 (Kutilmoqda)**, **S2 (havola)** va **S5 (menyu qisqarishi)** bilan parallel/ustma-ust; ular o'rnini bosmaydi.

| Bo'lak | Nima | Flag | O'lchov | Hajm [T] |
|---|---|---|---|---|
| **M1. Bitta lug'at** | 11 guruh, 7 ish joyi, 8 ilova ro'yxatini **bitta katalogga** keltirish: `ilovalar.ts` ga sotuv nomi va mahsulot kaliti, `sahifa.ts` ga hosila `mahsulot`; 4.4 jadvali kod bilan tasdiqlanadi (har 81 sahifa bitta mahsulotga yoki yadroga); golden test: hech bir sahifa yo'qolmaydi | yo'q (ko'rinmaydi) | 81/81 xaritalangan; tushuntirilmagan sahifa 0 | S |
| **M2. Rol → mahsulot → birinchi ekran** | Birinchi kirishda «Siz kimsiz?» bitta savol; rol oldindan sozlamasi (mavjud modul override orqali, `t2_capability`/`t2_modul_holat_v1`); chip filtri Kutilmoqda/Suhbatlarda; bitta mahsulotda chip yo'q | `mahsulot_rejimi` (kompaniya override), sukut o'chiq; avval Navoiy kompaniyasi + 1 pilot | Birinchi vazifagacha bosish ≤3; «Siz kimsiz?» o'tkazib yuborish foizi | M |
| **M3. Sotuv sahifalari (2 ponasi)** | `/ijro` va `/imzo` sahifalari: jumla, 3 skrinshot, narx kartasi, «Boshlash» (Telegram/Google); keyin Smeta | statik, flagsiz (yangi marshrut, eskiga tegmaydi) | Sahifa → hisob foizi; havola → hisob (V3 §2.3) | S |
| M4. Mahsulot narx kartasi | Har mahsulot uchun «bu harakat necha token» ro'yxati (mavjud V3 §5.3 dan), Tokenlar sahifasida bitta ko'rinish | yo'q | Sarf bo'yicha so'rov soni | S |
| M5. Menyu qisqartirish | Mahsulotga o'tgan foydalanuvchida eski guruhli menyu «Boshqa joydan» ichiga (V3 §3.2); «Yana…» qoidasi 4.4 bo'yicha | M2 flagi | Yon bandlar ≤7; menyu qidiruvi | S |
| M6. Android/Windows paritet | Chiplar ikkala klientda; Windows: Smeta+Ijro oflayn paket sotuv nuqtasi | klient flagi | | M |
| M7. Tashqi tomon (Imzo) umumiy | V3 S2 bilan birga: 6 kabinet → havola ekrani | V3 S2 flagi | Imzo vaqti | V3 |
| M8. Kross-sotuv tugmalari | Kontekstli «Smeta/Ombor/Bux yoqish» | M2 flagi | Yoqilgan mahsulot / kompaniya | S |

### 7.1. Birinchi uchta bo'lak (batafsil)

**M1 (1-hafta).** Faqat ma'lumot: katalogni bir qatorga keltirish. Yutuq: kod va hujjatda yagona nom. Xavf: nol (ko'rinish o'zgarmaydi). Tekshiruv: har sahifa bitta mahsulot; yo'q sahifa va ikki mahsulotli sahifa ro'yxati egasiga ko'rsatiladi (masalan `m29`: Ijro yoki Ombor; qaror: Ijro, Ombor chipida ham ko'rinadi).

**M2 (2–4 hafta).** «Siz kimsiz?» + chip + rol oldindan sozlamasi. Faqat flag yoqilgan kompaniyada. Qaytarish: flag o'chiriladi, eski menyu ishlaydi. Oldidan 5 ta real foydalanuvchi bilan test (smetachi, prorab, buxgalter, direktor, texnadzor), maqsad: birinchi vazifagacha ≤3 bosish.

**M3 (1-hafta, M1 bilan parallel).** Ijro va Imzo sahifalari. Metrika: sahifa → hisob; Navoiy obyektlaridagi texnadzor/buyurtmachi bilan havola sinovi. Qaror nuqtasi: 6 hafta ichida ≥N ta (pilotdan keyin belgilanadi) yangi hisob bo'lmasa, sotuv matnini qayta yozamiz (arxitektura emas).

### 7.2. Qaror nuqtalari

| Qachon | Savol | Agar «yo'q» bo'lsa |
|---|---|---|
| M2 pilotidan keyin | Birinchi vazifagacha ≤3 bosishmi? Foydalanuvchi chipni tushunadimi? | Chipni olib tashlab, faqat rol → birinchi ekran qoldiramiz (D) |
| M3 dan 6 hafta | Sahifa → hisob ishlayaptimi? | Ponasini almashtiramiz (Smeta ↔ Ijro) |
| 3-oy | Havola → hisob foizi (V3 S2) | Imzo mahsuloti matnini va oqimni tuzatamiz |

---

## 8. Egasiga savollar (qisqa, tavsiya bilan)

| # | Savol | Tavsiyam |
|---|---|---|
| 1 | Birinchi ponasi mahsulot: **Ijro** (F-2/AOSR) rozimi? | Ha, Imzo bilan birga (Imzo bepul) |
| 2 | Brend: «QURAI Ijro», «QURAI Bux» nomlari yaroqlimi? | Ha; 3–5 foydalanuvchida sinab, keyin qotirish |
| 3 | Sotuv mahsuloti nomi: «Sotuv» yoki «Uy»? | «QURAI Sotuv» ichki, sotuv sahifasida «Uy sotish» |

Boshqa mayda savol qo'yilmadi (egasi: mayda savol berma). Qolgan tafsilotlar yuqoridagi qoidalar bilan hal bo'ladi.

---

## 9. Tekshirilmagan / cheklovlar

| Narsa | Holat |
|---|---|
| Uyqur rasmiy sayti mazmuni | Olinmadi (JS sayt); faqat do'kon ro'yxatlari |
| O'zbek raqobatchilar narxi | Ochiq emas, demo orqali |
| iQUB ilovalari soni | Play'da bitta CRM; boshqasi aniqlanmadi |
| 1C va Гранд-Смета narxi | Bitta reseller/uchinchi manba, valyuta va sana noaniq |
| Smeta.ru rasmiy sahifasi | Alohida fetch qilinmadi (toolfox qiyosi orqali) |
| Procore/PlanRadar/Bitrix24 narxi | Uchinchi manba, mintaqaga qarab farq qiladi |
| «Hech bir raqobatchida yo'q» da'volari | Faqat ommaviy ro'yxatlardan; [T] |
| Token daftarida mahsulot bo'yicha guruhlash maydoni | Kod/baza tekshirilmadi (DB'ga tegilmadi) |
| Foydalanuvchi testi (chip, «Siz kimsiz?») | O'tkazilmagan; M2 oldidan majburiy |
| `EKOTIZIM_QAMROV_2026-12.md` | Repoda yo'q |
