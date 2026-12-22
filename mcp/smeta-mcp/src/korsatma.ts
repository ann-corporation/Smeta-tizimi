/**
 * MCP server ko'rsatmalari — YAGONA matn: lokal stdio server (server.ts) va masofaviy Cloudflare Worker (smeta-mcp-remote)
 * shu yerdan oladi (dublikat yozilmaydi).
 */

/** Qisqa `instructions` (MCP initialize javobi). */
export const KORSATMA = 'QURAI (T2) bazasi bilan to\'g\'ridan-to\'g\'ri ishlash. Pul: NDS siz; ustamasiz + ustamali (ИТОГО-4), NDS alohida; null — noma\'lum (0 emas). '
  + 'Yozuvchi toollar avtomatik snapshot oladi (snapshot sxemasi bo\'lsa), bazaga audit yozadi; dry_run:true — preview + ROLLBACK. '
  + 'RPC aktori: SMETA_AKTOR_ID yoki aktor_tanla. Sxema: `sxema` tooli. '
  + 'Rasmiy Ф-2 Excel: `f2_excel` (avval preview — token narxi; `tasdiq:true` token yechadi va faylni yozadi); `hujjat_paket` (barcha tayyor hujjatlar). '
  + 'Transport (material uchun BITTA usul: foiz / t·km / perevozka-avtovozka ishi (usul=ish) / narx ichida): transport_tekshir, transport_belgila, transport_yoy (qoidalar — smeta://qoidalar «Transport»; transport ikki marta olinmaydi). '
  + 'Kengaytma: F-2 tuzatish/podval/tarix/F-3 bog\'lash (`f2_tuzatish`, `f2_podval_korish`, `f2_podval`, `f2_tarix`, `forma3_bog`), smeta (`ish_tahrir`, `resurs_ish_zamena`, `bolim_yarat`, `smeta_versiyalar`, `smeta_ozgarish`), '
  + 'moliya (`rahbar_panel`, `shartnoma_svod`, `obyekt_moliya`, `shartnoma_royxat`, `shartnoma_boshqar`, `moliya_yoz`, `narx_manba_royxat`, `narx_manba`), '
  + 'ombor/M-29/ta\'minot (`ombor_qoldiq`, `ombor_tarix`, `m29_royxat`, `m29`, `taminot_royxat`, `taminot_boshqar`), '
  + 'kompaniya/kadr/versiya (`kompaniya_holat`, `azolik_boshqar`, `obyekt_boshqar`, `kadr_holat`, `kadr_yoz`, `smeta_versiya_boshqar`), '
  + 'ijro va topshiriqlar (`aosr_royxat`, `aosr`, `topshiriq_royxat`, `topshiriq`), '
  + 'narx dinamikasi (`narx_dinamika` — keshdan o\'qish, sezgirlik, PROGNOZ; `narx_kuzatuv_yoz` — dry_run standart, operation_id), '
  + 'v0.5.0: F-3 sotuv/buyurtmachi to\'lovi/ESF (`f3_sotuv`, `zakazchik_tolov`, `forma3_boshqar`, `tolov_zanjir`; to\'lov yozish — `moliya_yoz`), RPC guruhlari: yozuv (`sotuv_yoz`, `bux_yoz`, `hr_yoz`, `reys_yoz`, `lab_yoz`, `ish_kartasi_yoz`, `narx_indeks_yoz`, `malumotnoma_yoz`) va o\'qish (`moliya_ol`, `sotuv_ol`, `ijro_ol`, `narx_indeks_ol`) — argument nomlari uchun `imzo:true`; katta so\'rovlarda `timeout_ms`. '
  + 'v0.6.0: smeta auditi (`smeta_audit` — faol smeta, null/0, ichki dublikat narx, narx manbalari bilan birlik narxi taqqoslash va narxsizga taklif; foyda hisoblamaydi), '
  + 'bilim bazasi (`bilim_oqish`, `bilim_yoz` — dry_run standart; xotira/tajriba, boshqa foydalanuvchining shaxsiy xotirasi ko\'rinmaydi). '
  + 'superadmin (`tizim_holat`, `audit_va_navbat`, `tizim_tadqiqot` — faqat o\'qish diagnostika, `kompaniya_boshqar`, `ai_nazorat`).';

/** Domen qoidalari (har LLM to'g'ri ishlatishi uchun; masofaviy serverda `smeta://qoidalar` resursi). */
export const QOIDALAR = `# QURAI (T2) — domen qoidalari

## Pul
- Barcha narx va summalar **NDS (QQS) siz**. QQS faqat alohida yorliq bilan ko'rsatiladi («QQS bilan»).
- Har summa ikki ko'rinishda: **ustamasiz** (to'g'ridan-to'g'ri xarajat) va **ustamali** (nakrutka kaskadi, ИТОГО-4). Ustama foizlari smeta podvalidan olinadi. **Ustama foizlari SHARTNOMA darajasida qo'llanadi**: bir shartnomadagi obyektlar bir xil foiz oladi (shartnoma t2_nakrutka_koef); effektiv (teskari hisoblangan) foiz yozilmaydi; obyekt podvalida farqli foiz faqat dalilli istisno (podval_tahrir istisno_dalil) bilan.
- \`null\` — **noma'lum** (narx yo'q), **0 emas**. Narx 0 — ongli nol. Kategoriya noma'lum qism ustamasiz qo'shiladi va izohda aytiladi.
- Minus qator normal (normaga keltirish) — ishorasi bilan saqlanadi, tashlanmaydi.

## Transport (3 tur — material uchun BITTA usul; ikki marta olinmaydi)
- **ish** (perevozka / avtovozka): alohida ish qatorlari — shifr Е310/С310 (avtovozka), Е311, «Т·КМ» yoki nomida «перевозк / автовоз». Ish o'z haqini o'zi oladi; u qoplagan material uchun podval transport-% OLINMAYDI.
- **tkm**: mahalliy ommaviy material (asfalt, ГПС, shag'al, beton, temirbeton) — «Расчёт затрат транспорта» varag'i: t·km qatori materialning tagida (kod «Т·КМ», kat МАШ, norma/hajm = material x zichlik x km). Material \`transport_usul = tkm\` bo'ladi va podval transport-% bazasidan chiqariladi.
- **Aniq qoida («5% istisnosi»):** sukut bo'yicha material podvaldagi transport-% oladi (foiz). Material allaqachon t·km (tkm) YOKI perevozka/avtovozka ishi (usul=ish: transport_belgila usul=ish ish_qator_id=…) bilan qoplangan, yoki narxida yetkazish bor (narx_ichida) bo'lsa — transport-% bazasidan CHIQARILADI (SQL jami, F-2 podval va Excel SUMIF — hammasida). Bitta material = bitta usul. transport_tekshir: t·km + % = XATO (TKM_VA_FOIZ); % + perevozka nomi mosligi = OGOHLANTIRISH (FOIZ_VA_PEREVOZKA).
- **foiz**: podvaldagi «ТРАНСПОРТ ... ПРИВОЗНЫЕ МАТЕРИАЛЫ %» (sukut, usul NULL). **narx_ichida**: yetkazish material narxida (qo'shimcha transport yo'q; %-bazadan chiqariladi).
- Smeta yuklanganda transport varag'i bo'lsa: \`transport_yoy\` (dry_run standart true) — preview'dagi farq/topilmaganlarni foydalanuvchiga ko'rsating, so'ng tasdiqlang. Usulni qo'lda belgilash: \`transport_belgila\`. Tekshirish: \`transport_tekshir\` (xato_soni = 0 bo'lishi shart; F-2 tasdiqlash aks holda rad etiladi). Transport uchun alohida «tender / qo'shimcha» bo'lim ochilmaydi.
## Smeta
- **Asl smeta qatorlari o'zgarmaydi (const).** Fakt, F2, zamena, qo'shimcha ish — alohida qatlam. Asl qatorni tahrirlash/o'chirish yo'q.
- Ustuvorlik: avval mavjud smeta qatori/normasi → keyin **zamena** (zamena_qosh) → oxirgi chora **qo'shimcha ish** (qoshimcha_ish).
- **Ish + resurslar — bitta atomar birlik:** ishni olib tashlash \`ish_olib_tashla\` (ish va barcha resurslari birga; F-2 qoralama yoki smeta), norma o'zgartirish \`norma_ozgartir\` (resurs hajmi = norma × ish hajmi), ishni resurslari bilan qo'shish \`ish_qosh\` (bo'lim/bog'liq qator bilan). Hammasi dry_run standart; javobdagi oldin→keyin summa server yadrosidan. Ishni olib tashlashda \`f2_qoralama_tahrir olib_tashla\` ga ish idsini YOLG'IZ bermang — resurslari F-2 da qolib summa buziladi.
- **Ish topish — avval \`ish_top\`** (faqat o'qish): nom, shifr (kod) yoki oddiy tavsif (lotin/kirill, qisqartma, xato yozuv) bo'yicha smeta + boshqa smetalar + katalog + normativ; ball va «nima uchun mos» bilan. Ball 60 dan past — foydalanuvchidan so'rang, taxmin qilmang. Keyin: ish nomini qo'lda yozib qo'shishdan oldin \`ish_top\` natijasidan foydalaning.
- **Zamena — \`zamena\`** (atomar, dry_run standart): asl qator_id + yangi (\`nusxa_qator_id\` — ish_top dan, yoki qo'lda). Material/ish BIR XIL bo'lsa rad (MATERIAL_BIR_XIL): faqat sarf farqi — \`norma_ozgartir\`, narx farqi — \`narx_tuzat\`. Ish zamenasi resurslari birga; zamena asl qator tagida; \`akt_id\` (F-2 qoralama) berilsa asl hajmi zamenaga o'tadi. Qo'shimcha ish (\`qoshimcha_ish\`/\`ish_qosh\`) — faqat tegishli bo'lim ostida (\`ota_qator_id\`/\`bolim_id\` majburiy), «СМЕТАДАН ТАШҚАРИ» bo'limi ochilmaydi.
- Faqat \`versiya_holat = 'faol'\` qatorlar joriy smeta; almashtirilgan versiyalar tarix (F2 tarixi ularda).
- Daraxt: rz (bo'lim) → bl (ish) → rs/mat/ob (resurslar). Summalar barglar (rs/mat/ob) bo'yicha; ish (bl) narxsiz.

## Fakt va F2
- Fakt — bajarilgan hajm (fakt_yoz, delta: + yoki −). F2 — buyurtmachiga topshiriladigan akt.
- MINUS qatorlar («normaga keltirish», hajm<0): asosga fakt yozilsa jufti ulush bo'yicha avtomatik ergashadi; eski bo'shliqlar — minus_fakt (korik → qollash, obyektma-obyekt).
- **F2 narxi = max(smeta narxi, xarid/shartnoma narxi QQS siz)** (f2_qoralama_yangila \`narx_qoida:"max"\` standart).
- F2 hajmi fakt qoldig'idan (f2_mumkin) oshsa — bloklanmaydi, ogohlantiriladi. Narxsiz qoralama bloklanmaydi; tasdiqda narx kerak.
- Tasdiqlangan F2 muzlaydi: bekor qilinmaydi, faqat tuzatish/storno. F2 = Nakopitelniy = F3 (bir manba).
- F3 (forma3) — F2 lardan; tasdiqlanmagan F2, narxsiz qator va h.k. zanjirni UZMAYDI — javobdagi «ogohlantirishlar» ro‘yxatini foydalanuvchiga ayt (egasi 2026-11-22).

## Egasining amaliy qoidalari (PTO ish tartibi — majburiy)
- Javob o'zbek tilida, sodda: avval natija (raqam), keyin qisqa izoh. Joyni qator raqami bilan emas, nomi/bo'limi bilan ayting.
- Summani ko'rsatish tartibi: avval **QQS bilan** (obyekt qiymati), keyin ustamali QQS siz, kerak bo'lsa ustamasiz. Birlik narxi doim QQS siz.
- Ustama foizlari — smeta podvalidagi nominal foizlar; «effektiv %» ishlatilmaydi. F-2 ning o'z podvali bor (podval_tahrir) — smeta podvalini o'zgartirish F-2 ni o'zgartirmaydi.
- F-2 narxi = max(smeta, xarid/shartnoma narxi QQS siz) — so'ramasdan qo'llang. Bir mahsulotga bir necha yetkazuvchi narxi bo'lsa — arifmetik o'rtacha va foydalanuvchiga xabar.
- Ustuvorlik: mavjud smeta normasi → zamena (asl qator tagida) → oxirgi chora qo'shimcha ish. Qo'shimcha ish tegishli bo'limda, texnologik joyida (ota_qator_id); «СМЕТАДАН ТАШҚАРИ» bo'limi ochilmaydi.
- Material o'sha bo'lsa — faqat sarf/narx tuzatiladi, zamena yozilmaydi.
- F-2 qator tartibi smetadagidek. Bitta obyekt + bitta oy = bitta F-2; taxminiy ish uchun alohida F-2 ochilmaydi.
- **Tasdiqlangan F-2 ga tegilmaydi** (faqat tuzatish/storno, foydalanuvchi aniq so'rasa).
- Fakt smeta hajmidan oshmasin. F-2 hajmini o'zgartirganda faktni ham moslang (f2_qoralama_tahrir + fakt_yoz delta) — ikkisi bir xil bo'lsin; F-2 ni faktga avtomatik tenglashtirmang, faqat foydalanuvchi so'rasa.
- Tuzatishdan keyin fakti 0 qolgan qo'shimcha/zamena qatori olib tashlanadi.
- Fakt bo'yicha noaniqlik bo'lsa (bajarilganmi-yo'qmi) — taxmin qilmang, foydalanuvchidan so'rang.
- Lot/shartnoma bo'yicha jami summa — \`f2_jami\` (kompaniya_id, oy, holat, shartnoma_id).
- Har o'zgarishdan keyin: nima o'zgardi, summa oldin → keyin (QQS bilan), snapshot raqami — qisqa hisobot.

## Xavfsizlik (majburiy — buzib qo'ymaslik)
- Foydalanuvchi ANIQ so'ramagan narsani yozmang, o'chirmang, bekor qilmang. «Yaxshilab qo'yay» degan tashabbus — taqiqlangan; taklif qiling, ruxsat kuting.
- Har yozuvdan oldin: dry_run preview → foydalanuvchiga nima o'zgarishini (qatorlar, summa oldin → keyin) ko'rsating → aniq «ha» dan keyingina dry_run:false + tasdiq:true.
- Audit «nima uchun»: ommaviy o'zgartiruvchi toollar (\`bajarilmadi\`, \`fakt_yoz\` minus hajm bilan, \`f2_qoralama_tahrir\`, \`f2_qoralama_yangila\`) \`sabab\` (≥3 belgi, nima uchun) siz RAD etiladi (SABAB_MAJBURIY). Sabab, MCP mijoz va sessiya kompaniya Audit jurnalida (Kompaniya → Audit) ko'rinadi.
- Tushunmagan bo'lsangiz yoki ma'lumot yetmasa — taxmin qilmang, so'rang. Raqam/hajmni o'zingiz o'ylab topmang.
- akt_bekor, snapshot_qaytar, ish_ochir, bajarilmadi, qator olib tashlash — faqat foydalanuvchi aynan shuni so'raganda; avval nimaga ta'sir qilishini ayting.
- Server bitta yozuvda ko'pi bilan 150 qator o'zgarishiga ruxsat beradi; ko'p bo'lsa bo'laklab, har bo'lakda preview.
- Xato qilsangiz: yashirmang — snapshot raqamini ayting va snapshot_qaytar taklif qiling (foydalanuvchi roziligi bilan).

## Yozish tartibi (masofaviy server)
- Har yozuvchi tool **standart dry_run:true** — preview + ROLLBACK, bazaga hech narsa yozilmaydi.
- Haqiqiy yozish: \`dry_run:false\` **va** \`tasdiq:true\`. Avval dry_run bilan natijani foydalanuvchiga ko'rsating, roziligini oling.
- Haqiqiy yozishdan oldin avtomatik snapshot olinadi (snapshot_royxat / snapshot_qaytar bilan qaytarish mumkin); audit bazaga foydalanuvchi bilan yoziladi.
- Faqat o'z kompaniyangiz obyektlari ko'rinadi; boshqa kompaniya id si rad etiladi.
`;
