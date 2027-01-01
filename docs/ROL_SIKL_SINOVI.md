# Har rol, butun qurilish sikli: sinov

Har rol o'z ishini boshidan oxirigacha bosadi: haqiqiy shlyuz (`frontend/functions`) va haqiqiy SQL ustida. Ma'lumot uydirma, prodga va tashqi tarmoqqa chiqilmaydi, AI chaqirilmaydi.

## Yuritish
```bash
cd frontend && npm ci && cd ..
npm install --prefix /tmp/baza --ignore-scripts @electric-sql/pglite@0.3.14
export PGLITE_DIR=/tmp/baza/node_modules/@electric-sql/pglite
node supabase/tests/rol-sikl.mjs              # hamma rol, ~1 daqiqa
node supabase/tests/rol-sikl.mjs omborchi     # bitta rol (rollar/ dagi fayl nomi)
SINOV_REJIM=prod node supabase/tests/rol-sikl.mjs   # kutayotgan migratsiyalarsiz: bugungi prod
cd frontend && npx vite build && npx playwright test -c e2e/rollar/playwright.config.ts   # ekranlar
```
Har PR da o'zi yuradi: baza va shlyuz `tomon-rol-contract-sql.yml` da, ekranlar `e2e.yml` da. `SINOV_BATAFSIL=1` o'tgan tekshiruvlarni ham chiqaradi.

## Qanday ishlaydi
- **Baza** (`supabase/tests/lib/quruvchi-bootstrap.mjs`): repo inventari, migratsiyalar, so'ng prod tuzilmasi (`supabase/baseline/inventory/prod_tuzilma_2026-12-30.json`, faqat tuzilma, ma'lumot yo'q). Prodga hali qo'llanmagan migratsiyalar prod tuzilmasi ustida butun fayl bo'lib qo'llanadi: bu ayni paytda ularning mashqi.
- **Sahna** (`lib/rol-sahna.mjs`): K pudratchi (28 rol, har biri alohida odam), B buyurtmachi, T texnik nazorat, P subpudratchi, L laboratoriya, X begona kompaniya. Obyekt, shartnoma, smeta, ombor, F-2 va Forma-3 tayyor.
- **Rol fayllari** (`supabase/tests/rollar/*.mjs`): `mumkin` (qila olishi shart), `taqiq` (rad etilishi shart; 5xx va shakl xatosi rad hisoblanmaydi), `radKod` (aniq biznes rad), `teng` (raqam qo'lda hisoblangan).
- `begona-tomon.mjs`: `/api/tomon` va `/api/laboratoriya` ning HAMMA amalini aloqasi yo'q kompaniya nomidan bosadi. Obyekt egasi so'ralmaydigan amallar aniq ro'yxatda (`_shared/tomon-nishon.ts`, 10 ta yozuv). Sinov ro'yxatni shu fayldan o'qiydi va har birini o'z faol aloqasi bor begona nomidan ham, K ning haqiqiy yozuvi ustida bosadi: RPC rad etmasa yiqiladi. Yangi amal ro'yxatga yozilmaguncha umumiy qoidada (yopiq) turadi.
- `hamkor-kalit.mjs`: hamkor yozuvlari **sukut bo'yicha yopiq**. Yagona kalit: `frontend/wrangler.toml` `[vars]` `HAMKOR_YOZISH`, faqat `"1"` ochadi (egasi ruxsati bilan). Sinov haqiqiy hamkorni bir xil so'rovlar bilan ikki holatda yurgizadi: yopiqda har yozuv 403 va baza o'zgarmaydi, o'qishlar ishlaydi; ochiqda hamma yozuv o'tadi. Qolgan rol fayllari ochiq holatda yuradi, begona tomon sinovi shu bois to'liq.
- `hamkor-doira.mjs`: haqiqiy hamkor o'z chegarasidan chiqa olmaydi (yozuvlar kaliti ochiq). Har yozuv: ochilmagan boshqa obyekt, to'xtatilgan va yopilgan aloqa, past rol. Loyiha darajasidagi imzochi faqat egasi yoki loyihaning o'zi ochilgan hamkorga. Yagona istisno: aloqa yopilsa ham texnika egasi IMZOLANGAN kunlar aktini topshiradi. Sahna `hamkor-kalit.mjs` bilan bitta (`lib/hamkor-sahna.mjs`): ro'yxatga yangi yozuv qo'shilsa namunasiz sinov yiqiladi.
- `f2-muzlatish.mjs`: F-2 summasi tasdiqdan keyin o'zgarmaydi (pastda «Qabul qilingan F-2 summasi»). Migratsiyalarning o'zi: `f2-muzlatish-pglite.mjs`, `f2-imzo-pglite.mjs`.
- `teshiklar.mjs`, `idora.mjs`: ruxsat teshiklari va to'rt yangi idora roli (rol bazada paydo bo'lsa sinov o'zi yoqiladi).

## Ma'lum nuqson belgisi
`{ nuqson: 'R-XXX-n sabab' }` hozir yiqilishi kutilgan tekshiruv. Nuqson tuzalsa sinov uni `TUZALGAN` deb nomma-nom chiqaradi, lekin yiqilmaydi (parallel ishlar bir-birini qizil qilmasin): tuzatgan PR yoki undan keyingisi belgini olib tashlaydi, shundan keyin orqaga qaytsa sinov yiqiladi. Tuzatish boshqa PR da bo'lsa `yopadi: '<migratsiya raqami>'` ham yoziladi: o'sha migratsiya repoga tushgach belgi o'z-o'zidan kuchini yo'qotadi va tekshiruv qat'iy bo'ladi (15 ta belgi #1360 ning 20270303180000 iga bog'langan, qo'lda olib tashlash shart emas). Yangi yiqilishni belgi bilan yashirmang: yo tuzating, yo egasiga topilma qilib yozing.

## Shu ishda tuzatildi
| Nima edi | Qayerda |
|---|---|
| Buyurtmachi, texnik nazorat, subpudratchi va laboratoriya pudratchi obyekti bo'yicha hech narsa ocholmas va yubora olmasdi (403) | `api/_middleware.ts`, `_shared/tomon-nishon.ts` |
| Ta'minotchi, omborchi, buxgalter, kadr, brigadir, dispetcher, haydovchi, mexanik o'z buyrug'ini bosa olmasdi: ikkinchi tekshiruv boshqa ruxsat so'rardi | `api/sb-yoz.ts`, `_shared/role-authority.ts` |
| Ishchi, qorovul, haydovchi «Mening oyligim»ni, buxgalter obyekt summalarini ocholmasdi | `_shared/permission-policy.ts` |
| Umumiy xarajat boshqa kompaniyaga yozilishi mumkin edi | `api/sb-yoz.ts` |
| Texnika ijarasi aktini yuborib bo'lmasdi (400) | `api/tomon.ts`, `src/api/t2-texnika-ijara.ts` |
| Storno va yangi hajmli F-2 ning ko'rigi chiqmasdi; Forma-3 radining sababi yo'qolardi | `api/f2-qoralama-preview.ts`, `api/hujjat-nazorat.ts` |
| Ombor tuzatilsa narx yo'qolardi; kam kelgan mol zayavkasi qulflanib qolardi; nazoratchi qabul qilgan АОСР o'zgarardi; shartnoma koeffitsienti ikkinchi marta saqlanmasdi; to'lov tahrirda manfiy bo'lardi; faktura raqami begonaga qaytardi; laboratoriya sayt tekshiruvi yoza olardi; laboratoriya namunasiga istalgan begona obyekt raqami yozilardi, yopilgan aloqadagi eski so'rov ham yo'l ochardi; bitta obyekt ochilgan hamkor imzochisini butun loyihaga qo'ya olardi | `20270303150000_t2_rol_sikl_tuzatish_v1` |

Migratsiya mavjud funksiyalarning joriy ta'rifidagi faqat kerakli parchani almashtiradi: `t2_ombor_tuzat_v1`, `t2_zayavka_xarid_oldim_v1`, `t2_zayavka_navbatim_v1`, `t2_aosr_yoz_v2`, `t2_aosr_yoz`, `t2_nakrutka_koef_saqla_v1`, `t2_f2_qoralama_preview_v1`, `t2_tolov_tahrir`, `t2_faktura_yoz`, `t2_nazorat_tekshiruv_yoz_v1`, `t2_lab_namuna_yoz_v1`, `t2_object_financials_v1`, `t2_object_ostatka_paket_v1`, `t2_kesh_financials_v1`, `t2_kesh_ostatka_paket_v1`, `t2_obyekt_imzochi_saqla_v1`.

## Ochiq qolgan nuqsonlar
Ro'yxat sinovning o'zida: `grep -rho "R-[A-Z0-9-]*-[0-9]*" supabase/tests/rollar frontend/e2e/rollar | sort | uniq -c`. Guruhlari:
- **Ruxsat yadrosi** (idora ishi): R-IDORA-1..12, R-RUXSAT-1..3, R-OMBORCHI-3. Eng og'iri: kompaniya Diski va topshiriqlar har rolga ochiq, pul ruxsati yo'q rolga summa keladi.
- **Hamkor roli** (#1360): R-HAMKOR-ROL-1 (predpisaniyani laboratoriya va subpudratchi ham yozadi), R-HAMKOR-ROL-2 (to'lov xabarini subpudratchi ham yozadi); ikkalasini, R-KUZATUVCHI-1 va R-BUYURTMACHI-2 ni #1360 yopadi. Yozuvlar kaliti yopiq, prodda bosilmaydi.
- **Maydon:** R-DOIRA-1, R-PRORAB-1..2, R-USTA-2, R-LABORATORIYA-2. **Subpudrat:** R-BPSUB-2..5, R-SUB-2..4. **Logistika:** R-HAYDOVCHI-1..3. **Ombor:** R-OMBORCHI-2.
- **Pul ko'rinishi:** R-BUGALTER-4, R-BOSS-1, R-BUYURTMACHI-2.
- **Egasi qaror qiladi:** R-PTO-3 (pul ish qatorida bo'lsa ikki xil jami), R-RAHBAR-1 (rahbar F-2 yubora oladimi).

## Qabul qilingan F-2 summasi
Egasi qarori (2026-12-31): F-2 qabul qilingach, summasi o'zgarmaydi; tasdiqlangan F-2 ham, buyurtmachi tizimda bo'lmasa ham. `20270303150100_t2_f2_muzlatish_v1`.
- **Sababi:** F-2 o'z foizini `t2_akt_podval` da saqlaydi, lekin yozuv faqat smeta podvali bor obyektda ochilardi. Podvali yo'q obyektda tasdiqlangan F-2 har safar joriy shartnoma foizidan hisoblanardi.
- **Endi:** foiz tasdiqlash onida shu jadvalga yoziladi. F-2, nakopitelniy, Forma-3, rahbar pulti, buyurtmachi ekrani allaqachon shu yozuvdan o'qiydi; moliya va pul tahlili ham har aktning o'z foizidan hisoblaydi. Formula o'zgarmadi.
- **Eski F-2:** migratsiya bugun ko'rinib turgan summasini muzlatadi, lekin avval F-2 reestridagi har faol yozuv bilan (qo'lda kiritilgani ham) solishtiradi. 1000 so'mdan ortiq farq qilgan F-2 **muzlamaydi**, ikkala raqami bilan `reestr_farq` ro'yxatida qoladi (migratsiya xabari va audit `f2_muzlatish`): qaysi raqam imzolanganini egasi aytadi. Uning stornosi ham birga kutadi, buyurtmachi esa javobgacha uni qabul qila olmaydi (`F2_SUMMA_ANIQLANMAGAN`; rad etish va tuzatish so'rash ochiq). Reestrda yozuvi yo'q F-2 muzlaydi va `reestrsiz` da aytiladi.
- **Egasi javobidan keyin:** hozirgi raqam to'g'ri bo'lsa `select _t2_f2_muzlat_toldir_v1(null, array[<akt id>])`; reestrdagi (imzolangan) to'g'ri bo'lsa «Imzolangan jamini tiklash» (pastda).
- **O'z podvali bor, lekin summasi reestrdan 1000 so'mdan ortiq farq qiladigan F-2** ham `podvalli_farq` da aytiladi (ilgari «allaqachon muzlagan» bo'lib jim o'tardi).
- **Hamma tasdiqlangan F-2 himoyada** (egasi 2026-12-31, 7-qoida), buyurtmachi tizimda bo'lmasa ham: undagi materialning transport usuli, kategoriyasi va bo'lim belgisi o'zgarmaydi, ishi «ustamasiz» kabi belgili bo'limga ko'chmaydi, fayldan podval tiklash ham tegmaydi (`F2_QABUL_QILINGAN`; rad javobi qator nomi va F-2 raqamini aytadi). Ommaviy amalda bitta shunday qator bo'lsa hammasi bekor bo'ladi.
- **Ochiq qoladigani:** summasi hali aniqlanmagan F-2 (noto'g'ri raqam qulflanmaydi) va eski aktda bugungi summasi vaqtincha muzlagan, buyurtmachi qabul qilmagan F-2 ni asl fayldan tiklash. Himoyani faqat qabul qilinganlarga qaytarish: `t2_platforma_sozlama` da `f2_himoya_tasdiqlangan = false`.
- **Puli tasdiqlangan F-2 da turgan resurssiz ishga** birinchi resurs qo'shilmaydi: aks holda ish «ota» bo'lib, summasi F-2 jamisidan chiqib ketardi.
- **Teskarisi ham yopiq:** resursli ishning o'z puli jamiga kirmaydi; uning oxirgi resursi o'chirilmaydi va ko'chirilmaydi, aks holda shu pul tasdiqlangan F-2 ga qo'shilib ketardi. Oxirgisi bo'lmagan resurs va F-2 da yo'q ish erkin.
- **Storno manbasi:** asl F-2 ning foizi hali muzlamagan bo'lsa storno tasdiqlanmaydi (`F2_SUMMA_ANIQLANMAGAN`), stornoning stornosi yo'q (`STORNO_MANBA_NOTOGRI`), bitta F-2 ning ikki stornosi bir vaqtda tasdiqlansa ikkinchisi birinchisini kutadi.
- **«Ustamasiz» va subpudrat bo'limidagi mehnat (ЧЕЛ/МАШ)** saytda ham ustamasiz, server bilan bir xil; mehnat istisnosi faqat «svod» belgisida.
- **Qayta ochilishi:** qatorning hamma tasdiqlangan F-2 lari storno bilan to'liq qaytarilgan bo'lsa transport usuli, kategoriya va belgi yana o'zgaradi. Ochishdan oldin o'sha F-2 va stornolarining jamisi muhrlanadi, shuning uchun ularning summasi qimirlamaydi. Yarim qaytarilgani yopiq qoladi.
- **Storno:** har qator manba F-2 ni aytadi, summasi manba qatorining ulushi bo'ladi, foizi tasdiqda manbadan qayta olinadi, bir F-2 jami bir martadan ortiq qaytarilmaydi (`STORNO_ORTIQCHA`, `STORNO_MANBA_NOTOGRI`).
- **Pul belgisining manbasi brauzer emas:** podvaldagi xizmat belgilari (`imzo`, `toldirildi`, `muzlatildi`, `svod_qoida`, `avto`, `storno_manba`, `hujjat_asl`) so'rovdan olib tashlanadi, `smeta` manbali foizni server o'zi hisoblaydi, tasdiqlangan F-2 ga fayldan tiklash faqat reestrda qo'lda yozilgan summaga 1 so'm aniqlikda teng chiqsa o'tadi (`F2_REESTRGA_MOS_EMAS`). Sinov: `supabase/tests/rollar/f2-brauzer-belgi.mjs`.
- **Tuzatish yo'li:** storno asl foiz bilan qaytaradi (summa aynan teskarisi). Korrektirovka F-2 yangi hujjat: joriy foizda tuziladi va qayta tasdiqlanadi, asl F-2 o'z summasida qoladi.
- **Qoralama** avvalgidek joriy foiz bilan birga o'zgaradi.

## Imzolangan jamini tiklash
`20270303150200_t2_f2_imzolangan_jami_v1`. Egasi (2026-12-31): imzolangan qog'ozdagi raqam reestrdagi raqam.
- **Nega siljiydi:** F-2 jamisi har o'qilganda akt qatorlari, smeta qatorining hozirgi kategoriyasi, hozirgi «svod» belgisi va foizdan yig'iladi. Topilgan sabablar: (1) F-2 tasdiqlangandan keyin bo'limga «svod, ustama hisoblanmaydi» belgisi qo'yilgan; (2) tuproq tashish ishiga kategoriya berilmagan, unga прочие va страхование qo'shilmaydi; (3) hujjatda suvga 2% ombor haqi olinmagan; (4) import boshqa fayldan yoki narxsiz qatorlar bilan qilingan. Narx, hajm va foizlar o'zgarmagan.
- **Yechim:** aktning `t2_akt_podval` yozuviga imzolangan jami (`hujjat_itogo4/nds/vsego`) va `tekshiruv.imzo` belgisi yoziladi, yagona paket (`_t2_summa_paket_v1`) va ekran yadrosi (`f2Baholash`) shuni oladi. Akt va smeta qatorlariga tegilmaydi. Belgisiz F-2 natijasi aynan avvalgi. Qatorlar jami imzolangan paytdagidan boshqa bo'lsa belgi ishlamaydi.
- **Storno:** to'liq storno imzolangan summani aynan qaytaradi (eskisi ham, keyin tasdiqlangan qoralama ham); qisman storno o'z qatorlari va foizidan, hammasi birga to'liq qaytarsa oxirgisi qoldiqni oladi va jami aynan nol bo'ladi.
- **Ф-2 fayli:** farq yashirilmaydi, «Корректировка до суммы подписанного документа» satri bilan chiqadi. Pul tahlilida kategoriya kesimi hisoblangan holicha qoladi, jami imzolangani.
- **Ishlatish:** `select _t2_f2_imzo_tikla_v1(array[<akt id>])` faqat ko'rsatadi (oldin, keyin, stornolari, rad sabablari). Yozish faqat egasining alohida «ha» sidan keyin: `select _t2_f2_imzo_tikla_v1(array[<akt id>], true, '{"kim": "<kim>", "summa": {"<akt id>": <QQS bilan>}, "tuzatuvchi": [<id>]}')`. Egasi tasdiqlagan summa reestrdagidan farq qilsa yozilmaydi, tuzatuvchi F-2 alohida sanab o'tiladi, F-2 ning o'zini yoki stornosini buyurtmachi qabul qilgan bo'lsa rad etiladi. Summa qo'lda kiritilmaydi: reestrning qo'lda yozilgan qatoridan olinadi. Migratsiyaning o'zi hech bir F-2 ni o'zgartirmaydi.
- **Xizmat belgilari** (`imzo`, `toldirildi`, `svod_qoida`, `avto`, `muzlatildi`) faqat server ichida qo'yiladi: `t2_akt_podval_yoz_v1` ga tashqaridan yuborilgani olinmaydi.

## Svod bo'limi qoidasi: avval muzlatish, keyin tuzatish
`20270303150300_t2_f2_svod_qoida_v1`. Egasi (2026-11-14): fayldan import qilingan F-2 o'z podvali bilan, imzolangan hujjatdagidek hisoblanadi.
- **Kamchilik:** `20261219200000` shu qoidani kiritgan, `20270120200000` (transport turi) `_t2_summa_agg_v1` ni undan oldingi matndan qayta yozib o'chirib yuborgan. «Svod» bo'limidagi material va uskunaga прочие qo'shilmay, import F-2 jami imzolanganidan kam chiqardi.
- **Belgi:** `t2_akt_podval.tekshiruv.svod_qoida`: `hujjat` (foiz faylning o'z podvalidan) yoki `smeta` (foiz smeta podvalidan). Uni `t2_akt_podval_svod_qoida_trg` yozuv yaratilganda qo'yadi, storno manba aktnikini oladi.
- **Tasdiqlangan F-2 lar:** belgisiz, eski qoidada muzlagan. Migratsiya har birining summasini oldin va keyin solishtiradi, bittasi ham farq qilsa o'zini bekor qiladi. Ular faqat «Imzolangan jamini tiklash» bilan, egasining «ha» sidan keyin o'zgaradi.
- **Smetadan tuzilgan F-2** avvalgidek svod qoidasida, tasdiqda summasi siljimaydi.
- **Shu yangilanish yana ikki tuzatishni o'chirgan, ular bu yerda QAYTARILMAGAN** (summa ko'rinishi o'zgaradi, alohida qaror kerak): `20261219030100` (svod bo'limida fakt F-2 bilan bir usulda) va `20261221620000` ning `_t2_summa_agg_v1` qismi (smetadan tashqari bo'lim obyekt qiymatiga kirmaydi).

## Qator summasi hajm × narxga teng bo'lmasa
`20270303150400_t2_f2_qator_farq_ogoh_v1`. Egasi (2026-12-31): faqat ogohlantirilsin, tasdiqlash to'xtamasin.
- **Tasdiqdan oldin:** F-2 tarixida hujjat ostida va tasdiq oynasida qator nomi, hujjatdagi summa, hajm × narx va farqi chiqadi (`lib/f2-summa-farq.ts`). Yordamchi orqali tasdiqlashda ham karta shuni aytadi. Server javobida ham bor: `ogohlantirishlar`, `SUMMA_HAJM_NARX_FARQ`.
- **Aytilmaydi:** 1 so'mgacha yoki narx tiyinga yaxlitlanganda chiqadigan farq (hajm × yarim tiyin), storno qatori (summasi manba F-2 dan) va narxsiz qator (u alohida aytiladi).
- Hujjatdagi summa o'zgartirilmaydi, tasdiqlangan F-2 larga tegilmaydi.

## Sinalmaydi
Didox va bank ulanishi, Telegram va SMS yetkazish, haqiqiy fayl ombori (R2 xotirada), AI javoblari, telefon ilovalari, yuklama ostidagi tezlik.

## Ekranda topilib tuzatilganlar

| Belgi | Edi | Bo'ldi |
|---|---|---|
| R-EKRAN-4 | PTO va prorabning «Obyektlar» sahifasi rahbar panelini (`financial.read`) so'rab 403 olardi, bosilsa ishlamaydigan tugma ko'rsatardi | So'rov ham, tugma ham yo'q; smeta summasi darhol zaxira hisobdan chiqadi |
| R-EKRAN-5 | Omborchining M-29 sahifasi «Smeta o'qilmadi» bilan to'xtardi, kirim tasdig'i va spisaniya imzosi ham ko'rinmasdi | Pulsiz ko'rinish (`M29Ombor.tsx`): bajarilgan ish bo'yicha norma, obyektga kelgan, sarflangan, keyin o'z qadamlari. «Me'yor va chiqim» ham shu yo'l bilan ochiladi. Yangi ruxsat berilmadi |
| R-EKRAN-6 | Omborda «Ish doirasi» loyiha va F-2 ro'yxatini huquqsiz so'rab qizil xato berardi, obyekt tanlagichi o'chiq turardi | Huquqi yo'q ro'yxat so'ralmaydi, obyekt tanlanadi |
| R-EKRAN-7 | Usta ekranida «qoldi» = smeta − F-2 (beton 10, fakt 9: 4 ko'rsatardi) | Bajarilgan hajm ayiriladi (1). Bazadagi `qoldiq_hajm` va pul hisobi o'zgarmadi |
