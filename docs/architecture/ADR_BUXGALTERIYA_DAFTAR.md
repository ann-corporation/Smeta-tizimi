# ADR — Buxgalteriya daftari (QURAI ichidagi yagona buxgalteriya moduli)

Holat: QABUL QILISH UCHUN TAKLIF (2026-12-04). Muallif: Claude. Qaror egasi: egasi (2026-12-04: «QURAI ichida to'liq buxgalteriya moduli,
1C dan kuchli; foyda/zarar va haqiqiy tannarx savollariga QURAI o'z daftaridan javob bersin»).
Bu ADR mavjud `BUXGALTERIYA_V1.md` (MVP) va `BUXGALTERIYA_1C_ORNIGA.md` (audit + P1–P4) ustiga quriladi va ularni takrorlamaydi.
Hamroh hujjatlar: `BUXGALTERIYA_YOL_XARITASI.md` (inventar + PR-o'lchamli bo'laklar), `docs/research/BUXGALTERIYA_TADQIQOT_UZ_1C.md` (manbalar).
Hujjatda haqiqiy summa, STIR yoki kompaniya nomi yo'q. «T» = buxgalter/yurist tekshirsin (sozlanadigan qiymat, qonuniy da'vo emas).
Prod DB ga tegilmadi: hamma gap repo (kod, migratsiya, hujjat) dalili; prod holati («qo'llanganmi, nechta qator») TEKSHIRILMAGAN.

## 1. Kontekst: nolga yaqin emas, yarmi allaqachon bor

Repoda buxgalteriya yadrosi mavjud (5 ta forward migratsiya: `20261126500000`, `20261126500100`, `20261216200000`, `…210000` (P2), `…220000` (P3), `…230000` (P4)):
`t2_bux_hisob` (reja), `t2_bux_moslik` + `t2_bux_shablon` (qoidalar = ma'lumot), `t2_bux_provodka` (o'zgarmas jurnal, storno), `t2_bux_davr` + `t2_bux_sozlama` (davr bloki),
`t2_bux_avto_provodka_v1` (delta-sinxron), ОСВ, kartochka, QQS reyestri, kontragent hisob-kitobi, tomonlararo sverka, bank navbati, kassa orderi, ish haqi taqsimoti,
tannarx yopish (9110/2010), balans/foyda-zarar RPC (`t2_bux_hisobot_v1`), boshlang'ich saldo importi, UI (`frontend/src/admin/buxgalteriya/*`, `lib/buxgalteriya/*`).
Hujjatlarga ko'ra migratsiyalar prodga qo'llanmagan va acceptance bazada yurgizilmagan; repoda ularni pglite da tekshiruvchi test yo'q (`supabase/tests/` da `bux` fayli yo'q).
Shuning uchun «noldan daftar qurish» noto'g'ri qaror bo'lardi: xavf — ikkinchi, parallel buxgalteriya yaratish (CODEMAP/AGENTS §6 «NO DUPLICATES»).

## 2. Qaror

### 2.1 Yagona daftar — mavjud `t2_bux_provodka`, qayta yozilmaydi (D1)
Topshiriqdagi «sarlavha + qator» (`t2_provodka` + `t2_provodka_qator`) varianti RAD ETILDI:
- Mavjud model: bir qator = bitta Dt + bitta Kt + bitta summa; murakkab yozuv (realizatsiya + QQS) = bir manbadan bir nechta qator (`qism`). Muvozanat tuzilma bilan (`dt_kod <> kt_kod`).
  Sarlavha jadvali Supabase Free (500 MB, ≈463 MB band) da har yozuvga qo'shimcha qator + indeks bo'lardi, muvozanat esa baribir bir xil.
- 5 migratsiya, ~25 RPC, 14 ekran bu shaklga tayanadi; qayta yozish — yangi xatolar manbai, foyda yo'q.
- Ko'p qatorli «hujjat» ko'rinishi (1C kabi) UI da `manba_tur+manba_id` bo'yicha guruhlab ko'rsatiladi (read-side).
Saqlangan o'zgarmaslar: o'zgarmas jurnal (UPDATE/DELETE trigger), tuzatish faqat storno (minus) yoki yangi provodka; summa `numeric(18,2)` so'mda (tiyinigacha aniq,
float yo'q, `lib/hisob-yadro` va SQL ayirma formulasi bilan bir xil; bigint-tiyin ga o'tish — pul ustunlari bo'ylab yagona qoidani buzadi, shuning uchun qilinmaydi);
QQS alohida qator (`qism`); `null ≠ 0` (summasi NULL hujjat provodka bermaydi, «summasiz» deb sanaladi); kompaniya (`kompaniya_id`) izolyatsiyasi, RLS yoqilgan, huquq faqat `service_role`.

### 2.2 Analitika kengaytmasi (D2) — yagona additive o'zgarish
Daftarda bugun analitika: kontragent, shartnoma, obyekt. Real tannarx va material savollari uchun YETMAYDI. Qo'shiladi (hammasi NULL ruxsat, eski qatorlar buzilmaydi):
| Ustun | Ma'no | Nega |
|---|---|---|
| `kat text` | xarajat elementi `ЧЕЛ/МАШ/МАТ/ОБ/SUB/NAK` (smeta kat bilan bir xil) | 2010 ni obyekt × element bo'yicha smeta/F-2 bilan solishtirish |
| `material text` | normallashgan material kaliti (`qidiruvKaliti(nomi)`) | `t2_sklad_harakat` da material identifikatori yo'q (faqat `nomi` matn); alohida material katalogi yaratilmaydi |
| `qator_id bigint` | smeta qatori (faqat F-2/M-29 dan kelganda) | «obyekt/smeta qatori bo'yicha 2010» — 1C da yo'q imkoniyat |
Indeks: faqat `(kompaniya_id, obyekt_id, kat, sana) where obyekt_id is not null`. DB hajmi: ustun ≈ +10–25 bayt/qator (NULL bo'lsa deyarli 0), indeks ≈ +30 bayt/qator.
`kat`/`material` qiymatlari manba hujjatdan olinadi (eslatib o'tilgan manbalar §3); qo'lda provodkada ixtiyoriy.

### 2.3 Saldo: har doim so'rovdan hisoblanadi (D3)
ОСВ/kartochka/balans — `sum() group by` (mavjud). Katta jadval/materialized view YO'Q. Faqat bitta ixtiyoriy tezlatgich: `t2_bux_saldo_oy`
(kompaniya, oy, hisob, analitika-xesh, dt, kt) — davr yopilganda yoziladi, o'zgarmas; yaratish sharti: kompaniya >100 ming qator/yil (`BUXGALTERIYA_1C_ORNIGA` §6). Hozir kerak emas.
Sabab-tartib: 1 kompaniya ≈ 20–60 ming qator/yil ≈ 5–15 MB/yil; indekslangan agregat 100 ms atrofida; IO-starved bazada ko'p yozish/indeks qimmatroq kelishi mumkin — shuning uchun yangi indeks soni minimal.

### 2.4 Avto-provodka qoidalari (D4) — ma'lumot jadvali, idempotent
Mavjud mexanizm saqlanadi: `t2_bux_moslik` (kalit → Dt/Kt/param) + `_t2_bux_kerak_v*` «bo'lishi kerak» to'plami + jurnal sof summasi bilan farq (delta) → faqat delta yoziladi.
Idempotentlik kaliti: `(manba_tur, manba_id, qism, Dt, Kt, sana, kontragent, shartnoma, obyekt)` (+ yangi `kat, material` D2 dan); manba hujjat o'zgarsa delta (ixtiyoriy ishorali), bekor bo'lsa storno — «manba + versiya» talabi shu bilan bajariladi (versiya = jurnal sof summasi).
Yangi manbalar (har biri bitta `_t2_bux_kerak_v*` kengaytmasi + `moslik` kaliti, bo'lak S2–S3):
| Manba hujjat | Provodka | Izoh |
|---|---|---|
| Ombor kirimi (prixod, `t2_sklad_harakat.operatsiya='kirim'`, `narx` bor) | Dt 1050/1010 / Kt 6010 (+ QQS Dt 4410 / Kt 6010) | mavjud `xarid.ombor`; qurilish materiali hisobi — 1050 «Строительные материалы» (T, §6) |
| M-29 chiqim (`t2_m29_hujjat` + harakat) | Dt 2010 / Kt 1050/1010, `kat=МАТ`, `material`, `obyekt` | YANGI (S2). Baho = harakat `narx` (QQS siz) yoki o'rtacha; `narx` NULL bo'lsa provodka CHIQMAYDI, «narxsiz sarf» deb hisoblanadi (null ≠ 0) |
| F-2/F-3 → realizatsiya | Dt 4010 / Kt 9010 (+ Kt 6410 QQS) | mavjud, FAQAT Forma-3 dan (egasi qarori, F2 ≠ 1C «Продажа»); F-2 «qabul qilingan taqdim» — xaridor tomon |
| Ustama xarajat (накладные) | Dt 2510 → taqsimot → Dt 2010 | YANGI (S3), §2.6 |
| Transport (yuk berish/reys) | Dt 2010 `kat=МАШ` yoki `Kt 6010` | YANGI (S3+), faqat manba hujjat (`t2_yb_*`) narxli bo'lsa |
| Ish haqi | Dt 2010 / Kt 6710 (+ INPS/NDFL) | mavjud P3/P4 (HR ilgagi) |
Qoida kaliti yo'q yoki Dt/Kt NULL = qoida o'chirilgan: ma'lumot tayyor, provodka yo'q (mavjud tamoyil).

### 2.5 Davr, xavfsizlik, audit (D5)
- Davr: `t2_bux_davr` + qat'iy blok (sukut) — mavjud. Yangi: yopish ro'yxati (checklist) va yil yopilishi (9910 → 8710 «taqsimlanmagan foyda», T) — S9.
- Rollar: yangi ruxsat kodi YO'Q. `accounting.read` (ko'ruvchi, rahbar), `accounting.write` (buxgalter), `accounting.approve` (bosh buxgalter/rahbar: davr, qoida, reja). Rol nomlari: `bugalter`, rahbariyat, ko'ruvchi — `t2_role_permissions_v2` ga bog'langan (mavjud).
- Har yozuvchi RPC: `security definer`, `search_path=public,pg_temp`, a'zolik+ruxsat, `operation_id` (command_log), audit (`t2_audit_yoz`). Tenant: boshqa kompaniya `obyekt_id/shartnoma_id` yozuvga tushmaydi (mavjud tekshiruvlar).
- Jurnaldan hech narsa o'chirilmaydi, hatto kompaniya ma'lumotini arxivlashda ham: eski yillar R2 ga davr yopilgach (S9, arxiv).

### 2.6 Ustama (накладные) va tannarx yopish (D6)
Smetadagi «ustama/nakrutka» — hisoblanuvchi qatlam (`t2_obyekt_nakrutka_v1`), pul manbai emas. Buxgalteriyada ustama xarajat — haqiqiy umumishlab chiqarish xarajati: Dt 2510 (yoki 9410/9420 davr xarajati) /
Kt 6010|6710|... Taqsimot oy oxirida: Dt 2010 / Kt 2510 obyektlarga baza bo'yicha (sukut: shu oy to'g'ri xarajat ustamasiz yig'indisi, `param.ustama_baza`, T), qolgani 9420. 2010 → 9110 yopish: mavjud `tannarx.yopish` (daromad tan olingan obyektning 2010 qoldig'i; ulushli usul — T).
Ustamali va ustamasiz summa AGENTS §2b qoidasi bo'yicha alohida ko'rsatiladi: daftar summalari haqiqiy (ustamasiz = to'g'ri xarajat, 2510 alohida); «ustamali» ko'rinish smetadagi kabi yadro (`SummaJuft`) orqali.

## 3. Ikki ochiq savolga javob

### 3.1 `t2_xarajat` ichida «накладные» bormi?
**YO'Q — to'g'ri xarajat jadvali.** Dalil (repo):
- Migratsiya `20261107030000_t2_xarajat_pul_v1.sql`: `kat` CHECK `ЧЕЛ/МАШ/МАТ/ОБ/SUB/OTK` (smeta resurs kategoriyalari: mehnat, mexanizm, material, uskuna, subpudrat, o'tkazma); `manba` `glavbux_import|qolda`; `obyekt_id`, `shartnoma_id`, `hujjat_ref`, `kat` NULL ruxsat (eski/kategoriyasiz qatorlar). Ustama/umumishlab chiqarish kategoriyasi YO'Q.
- `t2_pul_tahlil_v2` uni smeta KAT bilan solishtiradi (ЧЕЛ/МАШ/МАТ/ОБ); SUB/OTK «hisoblanmagan».
- «Nakladnoy» so'zi omonim: (a) smetadagi «накладные расходы» = ustama (hisoblanuvchi qatlam, jadval emas); (b) yetkazib berish nakladnoyi (hujjat) — u `t2_qarz_asos` (`tur='yetkazib_berish'`, `hujjat_raqam`, `sklad_harakat_id`) va ombor kirimida, `t2_xarajat` da emas.
- Cheklov: `glavbux_import` uchun repoda import kodi YO'Q (faqat CHECK qiymati); `t2_xarajat` prod da 0 qator edi (`BUXGALTERIYA_1C_ORNIGA` §1). Kelajak importida bosh buxgalter xarajati ustama moddalarini ham olib kelishi mumkin — himoya: `kat IS NULL` qatorlar 2010 ga TUSHMAYDI (mavjud `xarajat_kategoriyasiz` ogohlantirishi) va yangi `NAK` kat (S3) orqali 2510 ga ketadi.
Daftar qoidasi: `t2_xarajat` = faqat to'g'ri xarajat; ustama = 2510/9410/9420 va alohida taqsimot; import xaritasi `t2_bux_xarajat_moddasi_xarita` (modda → kat|NAK|davr xarajati) — xaritalanmagan modda kutish navbatida.

### 3.2 MAT tannarxi qoidasi (egasi qarori 04.12): bitta manba tanlanmaydi — IKKALASI va farq
Qoida «MAT-IKKI-OLCHOV»:
- **A — «Buxgalteriya MAT»**: faza 1 (1C hali daftar): `t2_xarajat` (`kat=МАТ`, `faol`, obyekt bo'yicha) — bosh buxgalter xarajati. Faza 2 (QURAI daftar): daftar 2010 (`kat=МАТ`) sof summasi. Almashtirish `t2_bux_sozlama.mat_manba_a` (`xarajat|daftar`).
- **B — «Ombor prixodi MAT»**: narxli ombor kirimlari (`t2_sklad_harakat` kirim, `narx` NOT NULL × `obyomi`, QQS siz), obyekt/material bo'yicha. Narxsiz kirim summaga qo'shilmaydi, alohida soni (`narxsiz_qator`) bilan.
- **Farq** = A − B, FAQAT ikkala tomon ma'lum bo'lsa; aks holda `null` + sabab (`A_yoq`, `B_yoq`, `narxsiz`). Ekranda/hisobotda HAR IKKI summa va farq birga; farq — tekshiruv signali (1C sverkasi kabi: «mos / A ko'p / B ko'p / bir tomon yo'q»), foydalanuvchi obyekt → material → hujjat (`hujjat_ref` yoki harakat id) bo'yicha ochib ko'radi. Foyda ikkala asosda ham ko'rsatiladi (`foyda_A`, `foyda_B`), jim tanlanmaydi.
- Daftarning o'zida 2010 ga material BIR yo'ldan tushadi (qo'sh hisob oldini olish): prixod → 1050/1010 (zaxira), M-29 narxli sarf → 2010. `xarajat.mat` qoidasi O'CHIRILGAN holda qoladi (A faza 1 da faqat solishtirish o'lchovi, daftarga yozilmaydi). Shu bilan «A ham, B ham» o'lchovlarda, «bir marta» daftarda.
- Material kesimi: `t2_xarajat` da material identifikatori yo'q → A tomonda `material=NULL` («materialsiz» chelak, null ≠ 0); B tomonda `nomi` normallashgan kalit. Materialga ochish A faza 2 da (daftar `material`) to'liq bo'ladi.
- Tayyor ishga ta'siri: PR #852 (`t2_rahbar_pult_pnl_v1`) hozir «buxgalteriya bo'lsa o'sha, bo'lmasa prixod» deydi — bu egasi qaroriga zid; kuzatuv bo'lagi S5 uni «ikkala summa + farq»ga o'tkazadi (#852 fayllariga shu ADR PR da TEGILMAYDI).

## 4. Bir manba — bir hisob: ikki marta sanash qulflari
- Realizatsiya faqat Forma-3 (F-2 daromad bermaydi) — mavjud.
- Mehnat: oylik tasdiqlangan bo'lsa naryad ЧЕЛ xarajati chiqariladi (mavjud P3 qoidasi).
- Subpudrat: `xarid.ish` (qarz asosi) bor, `xarajat.sub` o'chirilgan (mavjud).
- Material: yuqoridagi §3.2.
- Yangi qo'riqchi test (S0): bir manba hujjat ikki xil `manba_tur` bilan bir xil Dt/Kt ga tushmasin (pglite).

## 5. 1C dan o'tish
Boshlang'ich saldo: `t2_bux_saldo_import_v1` (mavjud; Dt = Kt tekshiruvi, bitta partiya, storno bilan qaytariladi). Bo'shliq: haqiqiy 1C ОСВ Excel tuzilishini o'qiydigan parser yo'q — `lib/sverka-1c/*` 1C **akt-sverka** (to'lov/sotuv, shartnoma moslash) importi, ОСВ emas; S6 da yangi `osv-parser.ts` (sverka-1c ning `reja.ts` barqaror UUID/dedupe yordamchilarini qayta ishlatadi).
Parallel sverka davri: 1–2 oy QURAI ОСВ ↔ 1C ОСВ farq ekrani; keyin 1C o'chiriladi.

## 6. Qonuniy/hisob ogohlantirishlar (T) — tadqiqotdan
- NSBU № 21 yangi tahriri 2025-01-01 dan (Min. iqt. va moliya buyrug'i 14.11.2024 № 191, MyUz 27.12.2024 № 3593). Repodagi seed 2002/2017 tahriri bilan ham mos (tekshirilgan qismi). To'liq 2025 matni o'qilmadi → hisob kodlari buxgalter tomonidan tasdiqlanadi (mavjud «T» belgisi).
- 2027-01-01 dan NSBU № 1 kuchini yo'qotadi, NSFO (MHXS) bosqichma-bosqich; NSBU № 21 o'rniga NSFO «План счетов» rejalashtirilgan, sanasi aniq emas. Reja ma'lumot (seed) bo'lgani uchun almashtirish migratsiya emas, ma'lumot yangilash.
- Seed da 1010 «materiallar»; qurilish materialiga rasmiy reja 1050 «Строительные материалы» beradi (2002 tahrir). Tavsiya: pudratchi shablonida ombor kirimi 1050 ga (T).
- Seed da 4410 «QQS (zachet)»; 2002 tahrirda 4410 — «byudjetga avans to'lovlar (turlar bo'yicha)»: QQS subhisob sifatida ishlatiladi (amaliyot), T.
- QQS 12%; 2026-01-01 dan har ESF AI xavf darajasi oladi — yuqori xavfli ESF bo'yicha kiruvchi QQS faqat to'langandan keyin hisobga olinadi (`kiruvchi QQS` holati ledgerda alohida: S7).

## 7. Oqibatlar
+ Foyda/zarar, qarz, ОСВ bitta daftardan; ikkinchi buxgalteriya yaratilmaydi; DB o'sishi ≈ 5–15 MB/yil/kompaniya + 3 ta nullable ustun.
+ Real tannarx: obyekt × element × material kesimida, ikki manba va farq signali bilan (1C da yo'q).
− Mavjud migratsiyalar prodga qo'llanmagan: ularni qo'llashdan oldin pglite acceptance (S0) shart.
− `t2_sklad_harakat` da material id yo'qligi sababli material kaliti matnga tayanadi; keyingi qadam — material katalogi (alohida qaror, bu ADR dan tashqari).

## 8. Egasiga savollar (faqat qonun/pul) — standart bilan davom etiladi
1. **Ustama (2510) taqsimot bazasi va 9110 yopish usuli**: sukut — obyektning shu oydagi to'g'ri xarajati (ustamasiz) ulushi; tannarx — F-2 tan olingan daromadga ulushli. Boshqa baza kerakmi? (javob bo'lmasa sukut, T — bosh buxgalter tasdig'i).
2. **NSFO 2027**: yangi reja chiqquncha NSBU № 21 (2025 tahrir) da quramiz; MHXS hisobotlari kerak bo'lgan mijoz paydo bo'lsa — alohida qaror. Hozir javob kerak emas.
