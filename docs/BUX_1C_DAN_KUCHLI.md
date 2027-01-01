# Buxgalteriya 1C dan kuchli bo'lishi uchun nima yetishmaydi

Sana: 2026-12-23. Manba: repodagi kod, migratsiyalar va testlar. Haqiqiy bazaga qaralmagan, misollardagi raqamlar o'ylab topilgan.

## 0. Xulosa

1. **Hisob yadrosi bor va to'g'ri yo'lda:** o'zgarmas jurnal, hujjatdan provodka, storno, oy yopish, akt-sverka, ESF holati, amortizatsiya, Forma 1/2. Bu qismda 1C dan ortda emasmiz.
2. **1C dan ustun joyimiz bor:** xarajat smeta qatori, F-2 va M-29 bilan bitta bazada. 1C smetani va bajarilgan hajmni bilmaydi.
3. **Eng katta zaiflik hisobda emas, ta'rifda:** «foyda» uch joyda uch xil chiqadi, chunki material qachon xarajat bo'lishi uch xil tushunilgan. Buni kod hal qilmaydi, rahbar qarori kerak (3-bo'lim).
4. **1C dan aniq orqada joylar:** ombor kartochkasi pul bilan (partiya narxi), avans QQS bilan, soliq deklaratsiyasi va bank/soliq bilan to'g'ridan-to'g'ri almashinuv, kadr hisobining to'liq sikli.
5. Bu ishda pul qoidasi talab qilmaydigan to'rt narsa qurildi (4-bo'lim). **Birorta mavjud raqam o'zgarmadi**, bu test bilan isbotlangan.

## 1. Kundalik ish bo'yicha solishtirish

Belgilar: **To'g'ri** — bor va o'z ta'rifida to'g'ri. **Kelishmaydi** — bor, lekin boshqa joydagi raqam bilan farq qiladi. **Yo'q** — qilib bo'lmaydi yoki qo'lda qilinadi.

| 1C dagi ish | Bizda | Holat | Izoh |
|---|---|---|---|
| Provodkalar jurnali | `t2_bux_provodka` | To'g'ri | O'zgarmas; tuzatish faqat storno. Hujjat o'zgarsa farq o'zi topiladi |
| Hisoblar rejasi, qoidalar | `t2_bux_hisob`, `t2_bux_moslik` | To'g'ri | Qoida kompaniya darajasida; buxgalter tasdiqlaydi |
| Oborot-saldo, hisob kartochkasi | OSV, Kartochka | To'g'ri | Subkonto: kontragent, shartnoma, obyekt, material |
| Hujjatning o'zi provodka qilishi | «Hujjatlardan yangilash» | To'g'ri, qo'lda | Bosilmasa jurnal eskiradi. Endi nechta hujjat kutayotgani ko'rinadi |
| Ombor: miqdor | `t2_sklad_harakat`, `t2_sklad_qoldiq` | **Kelishmaydi** | Ikki manba: harakatlar yig'indisi va alohida qoldiq jadvali. Ularni solishtiradigan ekran yo'q |
| Ombor kartochkasi **pul bilan** | yo'q | **Yo'q** | 1C da har materialning kirim, chiqim va qoldiq summasi bitta kartochkada. Bizda qoldiq summasi alohida hisoblanadi |
| Material chiqim narxi | M-29 | **Kelishmaydi** | Jurnal M-29 ni *o'rtacha* kirim narxida yozadi, qoldiq esa *oxirgi* kirim narxida baholanadi. Kirim = sarf + qoldiq tengligi pulda yopilmaydi |
| Haqiqiy narx | `t2_haqiqiy_narx_yoz_v1` | To'g'ri | Bitta yo'l. Narxsiz kirim nol deb olinmaydi |
| Obyektlararo ko'chirish | bu ishda qo'shildi | Miqdor to'g'ri, xarajat **qaror kutmoqda** | 3.3 |
| Inventarizatsiya (sanash, kamomad, ortiqcha) | faqat hujjat turi katalogda bor | **Yo'q** | Sanash, farqni chiqarish va yozish jarayoni yo'q |
| Yetkazib beruvchi qarzi | `t2_qarz_asos`, 6010 | To'g'ri | Kirim narxsiz bo'lsa qarz ham noma'lum |
| Buyurtmachi qarzi | F-3, to'lov, 4010 | To'g'ri | |
| Akt-sverka | bir tomonlama va ikki kompaniya orasida | To'g'ri, 1C dan ustun | Ikki tomon ham tizimda bo'lsa farq hujjatigacha ko'rinadi |
| Avans | `t2_tolov.tur = avans` | **Kelishmaydi** | QQS stavkasi saqlanmaydi. Avans QQS bilan, bajarilgan ish QQS siz bo'lsa qoldiq noto'g'ri o'qiladi. 3.2 |
| Avansni qarzga o'tkazish (зачет аванса) | to'lov zanjirida hisoblanadi (`t2_avans_zachet_v1`) | Qisman | Shartnoma foizi bo'yicha ko'rsatadi, lekin jurnalga (4310 dan 6010 ga) o'zi yozmaydi. 1C yozadi |
| QQS: chiqarilgan, qabul qilingan | QQS ESF holati, 6410 | To'g'ri | ESF holati qo'lda belgilanadi |
| ESF almashinuvi, QQS deklaratsiyasi | ESF uchun ulanish joyi tayyor, operator ulanmagan | **Yo'q** | ESF fayli bilan qo'lda. Deklaratsiya umuman yo'q |
| Oylik | HR oylik, ish haqi hujjati | To'g'ri | Obyektga ulush kiritilmasa ish haqi obyekt foydasiga tushmaydi |
| Ta'til, kasallik, qayta hisob, soliq hisobotlari | yo'q | **Yo'q** | Oddiy oylikdan narisi qo'lda |
| Asosiy vositalar | `t2_bux_os`, amortizatsiya | To'g'ri | Qiymat yoki muddat yo'q bo'lsa yozilmaydi va aytiladi |
| Ustama taqsimoti | 2510 dan 2010 ga | To'g'ri, qo'lda | Rahbar paneli foydasiga kirmaydi |
| Tannarx yopish | ulushli 9110 | To'g'ri, qo'lda | |
| Oy yopish | `t2_bux_davr`, blok | Bor edi, sababini kam aytardi | Avval ikki ogohlantirish, endi 23 band (4.4) |
| Forma 1, Forma 2 | hisobotlar | To'g'ri | Shakl va qatorlarni buxgalter tasdiqlashi kerak |
| **Obyekt foydasi** | uch joyda | **Kelishmaydi** | 2 va 3.1 |
| Bank ko'chirmasi | fayl yuklash, aniqlash | To'g'ri | Bankdan to'g'ridan-to'g'ri kelmaydi |
| 1C hisobotidan narx olish | fayl moslash | To'g'ri | Endi qo'lda bitta-bitta yozilmaydi, lekin faylni odam yuklaydi |

## 2. Uch foyda nimani o'lchaydi

| | Daromad | Material qachon xarajat | Ustama xarajat |
|---|---|---|---|
| **Rahbar paneli** | tasdiqlangan F-2 | **olinganda**, omborda tursa ham | kirmaydi |
| **«Foyda / zarar» sahifasi** | F-3 (jurnal bo'sh bo'lsa F-2) | **M-29 bilan ishlatilganda** (jurnal bo'sh bo'lsa hech qachon o'zi tushmaydi) | kiradi |
| **Buxgalteriya: obyekt foydasi** | F-3 | buxgalteriya yozuvidan, u yo'q bo'lsa **olinganda** | alohida ko'rsatiladi |

Misol (o'ylab topilgan). F-2 1 200, F-3 1 000. Beton 1 000 ga olingan: 400 lik ishlatilgan, 400 lik omborda, 200 lik boshqa obyektga ko'chirilgan. Ish haqi 300. Mashina 50, provodkasi hali yo'q.

| Qator | Summa |
|---|---:|
| Rahbar paneli: 1 200 − 300 − 50 − 1 000 | **−150** |
| F-2 bor, F-3 hali yo'q | −200 |
| Omborda turgan material | +400 |
| Boshqa obyektga ko'chirilgan material | +200 |
| Mashina xarajatining provodkasi yo'q | +50 |
| «Foyda / zarar»: 1 000 − 300 − 400 | **+300** |

Bir obyekt bir joyda zararda, boshqasida foydada. Ikkisi ham o'z ta'rifida to'g'ri.

## 3. Rahbar qarori kerak bo'lgan savollar

Bularning birortasi kodda hal qilinmadi. Tavsiya — faqat tavsiya.

### 3.1. Qaysi foyda asosiy?

| Variant | Oqibati |
|---|---|
| A. Rahbar paneli (F-2 minus hamma xarajat) | Bajarilgan ish darrov ko'rinadi. Oldindan material olgan obyekt zararda ko'rinadi |
| B. Daftar (F-3 minus jurnal) | Soliq va hisobot bilan bir xil. F-3 kechiksa yoki M-29 qilinmasa noto'g'ri ko'rinadi |
| C. Ikkita nomli raqam: «Ish foydasi» (F-2 bo'yicha) va «Rasmiy foyda» (jurnal bo'yicha), uchinchisi yo'qoladi | Rahbar va buxgalter o'ziga keragini ko'radi, farqi har doim ochiq. Nomlarni o'rganish kerak |

**Tavsiya: C**, rahbar ekranida «Ish foydasi» birinchi. 3.4 bilan birga ma'no beradi.

### 3.2. Subpudrat avansida QQS stavkasi

| Variant | Oqibati |
|---|---|
| A. Har to'lovda stavka yoziladi (shartnomadan o'zi to'ladi, o'zgartirish mumkin) | Aniq. Eski to'lovlarda stavka noma'lum bo'lib qoladi, bir marta belgilash kerak |
| B. Stavka faqat shartnomada | Kiritish yo'q. Subpudratchi soliq holati o'rtada o'zgarsa eski to'lovlar noto'g'ri |
| C. Hammasi QQS bilan deb olinadi | Eng oson. QQS to'lamaydigan subpudratchida xato |

**Tavsiya: A**, shartnomadagi stavka o'zi qo'yiladi. Eski yozuvlar «noma'lum» bo'lib turadi, taxmin qilinmaydi.

### 3.3. Material boshqa obyektga ko'chsa, xarajati ham ko'chadimi?

| Variant | Oqibati |
|---|---|
| A. Yo'q, beruvchi obyektda qoladi (hozirgi holat) | Beruvchi obyekt birovning materiali uchun to'laydi, qabul qilgan obyekt yolg'on foydada |
| B. Ha, haqiqiy kirim narxida | Har obyekt o'zi ishlatganini to'laydi. Narxsiz kirim ko'chirilsa ikkalasida ham noma'lum bo'ladi |
| C. Ha, kelishilgan ichki narxda | Obyektlar orasida sun'iy foyda chiqadi, kompaniya jamida uni ayirish kerak |

**Tavsiya: B.** Kompaniya jami o'zgarmaydi. Ko'chirish «yangi olingan» bo'lib ko'rinmasligi uchun alohida tur bo'ladi, hozirgi hujjat shunga tayyor.

### 3.4. Omborda turgan material xarajatmi?

| Variant | Oqibati |
|---|---|
| A. Ha, olingan kuni (rahbar paneli hozir shunday) | Pul chiqib ketgani ko'rinadi. Material g'amlagan obyekt zararda ko'rinadi |
| B. Yo'q, M-29 bilan ishlatilganda | Foyda bajarilgan ishga to'g'ri keladi. M-29 qilinmasa xarajat kam, foyda yolg'on ko'p ko'rinadi |
| C. B, lekin qoldiq foyda yonida alohida qatorda va M-29 siz obyektda foyda «to'liq emas» deb chiqadi | B ning xavfi yopiladi. M-29 intizomi kerak |

**Tavsiya: C.** O'zgarish bitta joyda bo'ladi (`t2_rahbar_pult_pnl_v1`), lekin hamma obyektning foydasi bir kunda o'zgaradi. Shuning uchun avval «Uch foyda» sahifasida ta'sirini ko'rib olish kerak.

### 3.5. Chiqim qaysi narxda?

M-29 jurnalga o'rtacha kirim narxida, qoldiq oxirgi kirim narxida baholanadi. Narx o'zgargan materialda kirim summasi sarf va qoldiqqa to'liq bo'linmaydi. Variantlar: ikkalasi o'rtacha (1C da eng ko'p ishlatiladigani); ikkalasi partiya bo'yicha (birinchi kelgan birinchi ketadi, aniqroq, tushuntirish qiyinroq); hozirgidek qoldirish.

**Tavsiya: ikkalasi bitta usulda, partiya bo'yicha.** Buxgalterning hisob siyosati bilan tekshirilsin.

## 4. Shu ishda qurilgani

Hammasi o'qiydi yoki miqdorni ko'chiradi. Foyda, xarajat va jurnal raqamlari ko'chirishdan oldin va keyin aynan bir xil (`supabase/tests/bux-kuchli-pglite.mjs`, 4-tekshiruv).

1. **«Uch foyda: nega farq qiladi»** (Moliya). Obyekt bo'yicha uch raqam yonma-yon va farqning har qatori, tiyinigacha. Noma'lum raqam noma'lum bo'lib qoladi. Mavjud funksiyalardan o'qiydi, yangi foyda formulasi yo'q.
2. **Omborda turgan material alohida qatorda**, haqiqiy kirim narxida. Obyektlar yig'indisi va markaziy ombor «Pul qayerda qotgan» dagi summaga teng; farqi faqat ko'chirilgan material va u ham ko'rsatiladi. Bir xil material bir necha obyektda ikki xil narxda va oldin ko'p chiqim yozilgan bo'lsa, kompaniya bo'yicha umumiy hisob bilan farq chiqishi mumkin, chunki u obyektlarni ajratmaydi.
3. **Obyektlararo ko'chirish hujjati** (Ombor, «Obyekt qoldiqlari»): bitta raqam, chiqim va kirim jufti, sabab, kim va qachon. Tahrirlanmaydi va o'chirilmaydi, faqat sabab bilan bekor qilinadi. Qoldiqdan ko'p, rad etilgan partiya va yopiq oy to'siladi. **Xarajat ko'chmaydi**, ekranda ham shunday yozilgan. Qabul qilgan obyekt uni M-29 bilan ishlatsa, narxi yo'q bo'lib chiqadi: 3.3 hal bo'lguncha bu to'g'ri xulq.
4. **Oyni yopishdan oldin** (Buxgalteriya, «Davrni yopish»): provodkasiz hujjat, F-3 siz F-2, narxsiz kirim, M-29 siz obyekt, aniqlanmagan bank qatori, qabul qilinmagan ESF va boshqalar. Tekshirib bo'lmagan band «toza» deyilmaydi. Yopishni o'zi to'xtatmaydi.

## 5. Bosqichlar, eng foydalisi birinchi

| № | Ish | Nima beradi | Shart |
|---|---|---|---|
| 1 | 3.1 va 3.4 qarori, so'ng bitta foyda ta'rifi hamma ekranda | «Qaysi biriga ishonay» savoli yo'qoladi | rahbar qarori |
| 2 | 3.3: ko'chirishda xarajat ham ko'chishi, provodkasi bilan | Obyekt foydasi haqiqiy bo'ladi | rahbar qarori |
| 3 | Ombor kartochkasi pul bilan: kirim, chiqim, qoldiq bitta usulda (3.5) | 1C dan hisobot olish kerak bo'lmaydi | rahbar va buxgalter |
| 4 | Avansda QQS (3.2) va avans zachotini jurnalga ham yozish | Subpudrat bilan sverka to'g'ri chiqadi | rahbar qarori |
| 5 | Harakatlar va qoldiq jadvalini solishtirish, inventarizatsiya hujjati | Kamomad vaqtida ko'rinadi | qarorsiz |
| 6 | «Hujjatlardan yangilash»ni o'zi ishlaydigan qilish | Provodkasiz hujjat qolmaydi | tizim yuki o'lchovi |
| 7 | Bank ko'chirmasi va ESF to'g'ridan-to'g'ri | Qo'l mehnati kamayadi | tashqi xizmat shartnomasi |
| 8 | QQS deklaratsiyasi va soliq hisobotlari | 1C dan butunlay chiqish | buxgalter bilan shakllar |
| 9 | Ta'til, kasallik, qayta hisob | Kadr hisobi to'liq | buxgalter bilan qoidalar |

1–4 bajarilsa obyekt foydasi bo'yicha 1C dan aniqroq bo'lamiz. 7–9 bajarilmaguncha soliq hisoboti uchun 1C yoki shunga o'xshash dastur kerak bo'ladi.

## 6. Bitta oyni boshidan oxirigacha yopish

Sinov: `supabase/tests/oy-yopilishi-pglite.mjs` (to'qima ma'lumot). Tabel va naryaddan oylik, ushlanma, obyektga taqsimot, material kirimi va M-29, texnika ijarasi akti, subpudrat akti, F-3 daromadi, jurnal, tekshiruv va yopish haqiqiy funksiyalar bilan yuradi. Oxirida har obyektning tannarxi («Narx va tannarx») jurnalning 2010 hisobi bilan solishtiriladi.

**Natija.** Ikki raqam teng emas va teng bo'lishi ham shart emas: ular boshqa narsani o'lchaydi (3.1, 3.4). Lekin farqning har tiyini nomlanadi, nomsiz qoldiq yo'q. Buni «Oy yopish» ustasidagi «Tannarx va jurnal» ko'rsatadi (`t2_bux_oy_solishtir_v1`, faqat o'qiydi).

| Sabab | Nega | Nima qilinadi |
|---|---|---|
| Xodimlar oyligi | Jurnalda bor, tannarx sahifasida yo'q | 6-savol |
| Material | Tannarx kelganini, jurnal ishlatilganini oladi | 3.4 |
| Shtatdagi usta naryadi | Oyligi tasdiqlangach naryadi jurnalga yozilmaydi | 1-savol |
| Jurnalga tushmaydigan xarajat | Subpudrat akti shartnomasiz yoki xarajat turining qoidasi yo'q | Topshiriqda shartnoma tanlanadi |
| Provodkasi yozilmagan | Hujjat bor, jurnal yangilanmagan | «Hujjatlardan yangilash» |

**Eski tekshiruv ko'rmagan joylar endi ro'yxatda:** tabeli bor, oyligi hisoblanmagan xodim; obyektga taqsimlanmagan oylik; oylikka ham, jurnalga ham tushmagan naryad; hisoblanmagan yoki boshqa oyga yozilgan naryad; xarajatga yozilmagan mashina hujjati; jurnalga tushmaydigan xarajat; narxi keyin kiritilgan M-29 materiali; qaror kutayotgan subpudrat akti.

### Buxgalter va rahbar hal qiladigan savollar

Quyidagilar hisob yoki soliq qoidasi, shuning uchun kodda taxmin qilinmadi.

1. **Shtatdagi usta naryadi qayerga yoziladi?** Hozir naryad kunlari oylik bazasidan chiqariladi, naryad summasi esa oylikka qo'shilmaydi va jurnalga ham tushmaydi. Oylikka qo'shilsa undan ushlanma ham hisoblanadi.
2. **Naryad qaysi oyga yoziladi?** Hozir hisoblangan kun sanasi bilan. Noyabr ishi dekabrda hisoblansa, noyabr oyligi to'liq chiqadi va o'sha kunlar ikki marta to'lanishi mumkin.
3. **Narxi keyin kiritilgan material M-29 da shu narxda baholansinmi?** Hozir jurnal faqat kirim hujjatidagi narxni o'qiydi, keyin kiritilgani xarajatga tushmaydi. Yoqilsa ochiq oylarning summasi o'zgaradi.
4. **Ofis xodimlarining oyligi qaysi hisobga?** Hozir obyekti ko'rsatilmagan oylik ham 2010 ga tushadi va hech qaysi obyekt tannarxiga kirmaydi.
5. **Umumiy xarajat (ofis ijarasi, aloqa) qo'lda kiritilsinmi?** Hozir faqat 1C dan import qilinadi, import bo'lmasa ustama taqsimoti bo'sh qoladi.
6. **«Narx va tannarx» sahifasi oylikni qo'shsinmi?** Hozir faqat naryad va qo'lda yozilgan mehnat xarajatini oladi.
7. **Obyekt ulushi oyma-oy saqlansinmi?** Hozir xodimning ulushi bitta: o'zgartirilsa yopilmagan eski oylar ham qayta taqsimlanadi. Yopiq oy o'zgarmaydi (sinalgan).
8. **Shartnomasiz subpudrat akti qabul qilinsinmi?** Hozir qabul qilinadi, tannarxga kiradi, lekin qarzga ham, jurnalga ham tushmaydi.

## 7. Xodimga berilgan naqd pul (подотчёт)

Migratsiya: `20270304110500_t2_bux_hisobdor_v1`. Sinov: `supabase/tests/hisobdor-pglite.mjs` (to'qima ma'lumot). Ekran: «Buxgalteriya» → «Xodimdagi naqd pul».

| Qadam | Nima bo'ladi | Jurnal |
|---|---|---|
| Kassadan berish | Oddiy kassa orderi, faqat xodimi ko'rsatiladi | Dt 4230 / Kt 5010 |
| Qaytarish | Kirim orderi, qo'lidagidan ko'p bo'lsa so'raladi | Dt 5010 / Kt 4230 |
| Chek: oldin yozilgan xarajat | Yangi xarajat ochilmaydi, uning to'lov tomoni yopiladi | Dt 6010 / Kt 4230 |
| Chek: ombor kirimi, yetkazib beruvchi qarzida | Qarz yopiladi, material qayta kirim qilinmaydi | Dt 6010 / Kt 4230 |
| Chek: ombor kirimi, qarzga yozilmagan | Material omborga bir marta kiradi | Dt 1010 / Kt 4230 |
| Chek: obyektning yangi xarajati | Xarajat shu yerda ochiladi, tannarxga bir marta tushadi | Dt 2010 / Kt 6010, keyin Dt 6010 / Kt 4230 |
| Chek: ofis xarajati | 25xx yoki 94xx hisobi tanlanadi | Dt tanlangan / Kt 4230 |

**Ikki marta tushmasligi uchun.** Ish haqi, material va subpudrat puli bu yerdan yangi xarajat bo'lib yozilmaydi. Bitta hujjat bir necha chek bilan yopilsa, jami hujjat summasidan oshmaydi. Takror chek, o'xshash xarajat, kirim bilan farq va qo'lidagidan ko'p sarf odamdan so'raladi, jimgina o'tmaydi. Xodimlardagi qoldiqlar yig'indisi 4230 hisobi bilan solishtiriladi, farqi bo'lsa ekranda aytiladi.

**Bekor qilish.** Hisobot storno bilan bekor bo'ladi, o'zi ochgan xarajatni qaytaradi, oldin yozilgan hujjatga tegmaydi. Yopiq oyda yozilmaydi va bekor qilinmaydi.

**Hozircha yo'q.** Chek rasmini biriktirish, avans hisobotining bosma shakli, xodimning o'zi telefondan topshirishi (6-savol).

### Buxgalter va rahbar hal qiladigan savollar

1. **Hisobot muddati necha kun?** Hozir muddat yo'q, ekran faqat necha kundan beri turganini ko'rsatadi.
2. **Qaytmagan pul oylikdan ushlansinmi?** Hozir ushlanmaydi. Ushlash uchun xodimning yozma roziligi kerak bo'lishi mumkin, buni huquqshunos aytadi.
3. **Chekdagi QQS alohida olinsinmi?** Hozir chek summasi to'liq xarajatga yoki omborga yoziladi, QQS ajratilmaydi.
4. **Xizmat safari puli qaysi hisobda?** Hozir 4220 tizimda oylik avansi uchun ishlatiladi, kassir ekranidagi tugma esa «Xizmat safariga» deydi.
5. **Cheksiz xarajat qabul qilinadimi?** Hozir chek raqami majburiy.
6. **Xodim hisobotni telefondan o'zi yuborsinmi?** Hozir faqat buxgalter yozadi.
7. **Obyektning «boshqa» xarajati qaysi hisobga?** Bu turning qoidasi belgilanmagan, shuning uchun chek shu tur bilan yozilmaydi.
