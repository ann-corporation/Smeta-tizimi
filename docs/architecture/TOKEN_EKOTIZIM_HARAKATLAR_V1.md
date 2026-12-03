# TOKEN: EKOTIZIM HARAKATLARI UCHUN YECHISH - DIZAYN (V1)

Holat: TAKLIF (faqat dizayn; kod, migratsiya, narx YO'Q). Vazifa: TOKEN-SENTRY-DIZAYN-20261203 (kecha dasturi 5.4). Muallif: Claude.
Maqsad: tomonlar/ekotizim amallari (taqdim, qaror, murojaat, taklif, F-2 eksport, AOSR paket, laboratoriya bayonnomasi...) token yechishi mumkinmi, kim to'laydi, qanday xavfsiz yechiladi - **yangi daftarsiz**.
Qamrov: narx raqamlari bu hujjatda YO'Q. Hamma narx `egasi belgilaydi` (§10 savollar).

## 1. Mavjud mexanizm (yangi daftar KERAK EMAS)
Kodda tekshirilgan (migratsiya/fayl nomlari bilan):

| Qism | Qayerda | Qoida |
|---|---|---|
| Daftar | `t2_token_harakat` (`20261105270000_t2_pto_tijorat_v1.sql`) | faqat INSERT (trigger `t2_token_harakat_ozgarmas_trg`), `operation_id uuid unique`, `tur in (oylik, toldirish, bonus, sarf, qaytarish, tuzatish)`, `meta jsonb`, `bogliq_operation_id` |
| Balans | `t2_token_balans(kompaniya_id)` = sum(miqdor) | balans **kompaniya** darajasida (tenant), foydalanuvchida emas |
| Narx katalogi | `t2_token_narx` (amal, tur, asos_som, birlik_som, min_som, max_som, foyda_foiz, faol) + `t2_token_sozlama` (token_som, foyda_foiz) | `t2_token_hisobla_v2(amal, n)` - sof hisob, to'liq izoh jsonb |
| Yechish | `t2_token_sarfla_v1(actor, kompaniya, amal, birlik_soni, operation_id, meta)` (v2: `20261105310000`) | a'zolik tekshiruvi, advisory lock, takror operation_id = muvaffaqiyat, bir xil `meta.xesh` qayta = BEPUL (`bepul_takror`), balans yetmasa `TOKEN_YETMAYDI` |
| Qaytarish | `t2_token_qaytar_v1` | bir sarfga bir qaytarish (unique indeks), 24 soat, `YAKUNLANGAN` bo'lsa qaytmaydi |
| Saga | `t2_token_saga` + `t2_token_yakunla_v1` + operator `t2_boshqaruv_token_saga_v1/_hal_v1` (`20261106800000`) | sarf = `band`; 30 daq. natijasiz qolsa operator panelida; audit bilan hal |
| Server majburlash | `functions/_shared/hujjat-sarf.ts` (`serverSarfla`, `serverQaytar`, deterministik `operation_id`), `hujjat-tolov.ts` (dalil tekshiruvi), `imzo.ts` (imzo: sarf, yozilmasa qaytarish) | actor faqat sessiyadan |
| Preview-avval | MCP `f2_excel`: `tasdiq:false` (standart) = narx haqiqiy RPC dan ROLLBACK; `tasdiq:true` yechadi (`mcp/smeta-mcp/src/tools/hujjat.ts`) | token yechilmaydi, fayl yozilmaydi |
| AI | `ai_sarf` (`20261106300000`), AI ustama % | AI orqali billing amallari bajarilmaydi (`amal-hali-yoq.ts`: `token_sarfla_v1` -> «egasi/superadmin sahifasi») |
| Sinov | bonus (`_t2_sinov_bonus`), tariflar `t2_tarif` + `t2_obuna` | oylik token = daftarga `oylik` yozuvi |

Mavjud egasi qonunlari (BUSINESS_MODEL «TOKEN TIZIMI» + `EKOTIZIM_ILOVALAR_V1.md` L15): ma'lumot kiritish BEPUL, pul hujjat chiqqanda; fayl faqat token yechilgandan keyin; bir xil mazmun qayta - bepul; xato - qaytariladi; narx tizim hisoblagan formulali kataklar soniga ko'ra; har sarf uchun to'liq hisob `meta.hisob` da.

**Xulosa:** ekotizim amallari uchun ham `t2_token_sarfla_v1` / `t2_token_narx` / saga ishlatiladi. Faqat (a) `t2_token_narx` ga yangi `amal` kalitlari qatori, (b) `tur` uchun yangi hisoblash turi kerak bo'lsa `qatiy` (allaqachon bor: `tur in ('qatiy','yacheyka','ai')`) - ya'ni **sxema o'zgarishi minimal yoki umuman yo'q**; (c) har chaqiruvchi RPC/shlyuzga chaqiruv. `t2_komissiya` daftari (EKOTIZIM_ILOVALAR_V1 §F taklifi) bu hujjatdan alohida - bozor komissiyasi, token emas.

## 2. Qaysi harakatlar pullik bo'lishi MUMKIN (nomzodlar)
Prinsip: **pul olinadigan joy = tizim tayyor mahsulot chiqargan yoki uchinchi tomonga qiymat yetkazgan joy**; ma'lumot kiritish, o'qish, rad etish, qaytarish, tuzatish - BEPUL (egasi qonuni).

| # | Harakat | Mavjud kirish nuqtasi | Pullik? (tavsiya) | Kim to'laydi | Birlik (narx o'lchovi) |
|---|---|---|---|---|---|
| 1 | F-2 Excel/ko'rish | `hujjatTokenBilan`, `serverSarfla` | **ALLAQACHON pullik** (`f2_hujjat`) | hujjatni yasagan kompaniya | formulali yacheyka |
| 2 | Boshqa rasmiy hujjat/paket (F3, nakopitelniy, `hujjat_paket`, shartnoma oylik paket) | `hujjat` amali | **ALLAQACHON pullik** | yasagan kompaniya | yacheyka |
| 3 | AOSR paketi (AOSR + ilovalar ZIP) | `aosr`, `hujjat_paket` | pullik, `hujjat` yoki alohida `aosr_paket` amali | yasagan kompaniya | AOSR soni yoki yacheyka (egasi) |
| 4 | Taqdim (pudratchi -> zakazchik) `t2_tomon_taqdim_yarat_v1` | `functions/api/tomon.ts` | **faqat agar hujjat yasalmagan bo'lsa** va egasi xohlasa; ko'p hollarda 1-2 allaqachon to'langan hujjatni YUBORADI - ikki marta olmaslik | taqdim qiluvchi (pudratchi) | qatiy / hujjat soni |
| 5 | Qaror (qabul/rad/tuzatish) `t2_tomon_qaror_v1` | tomon | **BEPUL** (zakazchik javobini to'siq qilmaslik; ekotizimni sekinlashtiradi) | - | - |
| 6 | Murojaat (remark/savol) `t2_tomon_murojaat_yarat_v1` | tomon | BEPUL; faqat suiiste'mol limiti (§8) | - | - |
| 7 | Taklif (kompaniya <-> kompaniya `t2_tomon_taklif_v1`, ish joyi taklifi `t2_ish_joyi_taklif`) | tomon | BEPUL; ommaviy yuborish limiti (§8). «Yangi mijoz keltirish» bonusi - alohida egasi qarori (savol 9) | taklif qiluvchi | - |
| 8 | Laboratoriya bayonnomasi yuklash (IJRO_HUJJATLARI_LAB_TOMONLAR) | ijro bloki | o'z faylini yuklash BEPUL (egasi qonuni: foydalanuvchining o'z fayli bepul); tizim PDF/reestr yasasa - pullik | yasagan kompaniya | - |
| 9 | Raqamli imzo (`imzo.ts`) | `/api/imzo yoz` | **ALLAQACHON** serverda yechiladi; ekotizimda imzolovchi boshqa kompaniya bo'lsa - kim to'laydi savoli (§3) | `imzolovchi_kompaniya_id` (mavjud mantiq) | qatiy |
| 10 | Muhrli/QR nashr (`nashr_tayyor`) | imzo | egasi qarori | nashr qiluvchi | - |
| 11 | Disk (R2) arxivlash | `/api/hujjat-yukla` | arxivga saqlash hujjat narxiga kiritilgan | - | - |
| 12 | AI buyruq (Jarvis) | `ai_sarf` | allaqachon (provayder narxi x ustama) | AI chaqirgan kompaniya | LLM token |

Pullik QILINMAYDI (qizil chiziq): rad/qaytarish, tuzatish, xavfsizlik amallari (parol, a'zo o'chirish), audit o'qish, kasaba/qonuniy majburiy yuborish (texnadzorga AOSR yuborish qonun talabi - qiymat hujjatni yasashda olingan).

## 3. Kim to'laydi (inviter / invitee)
Tenant qonuni: balans = `kompaniya_id`. Qoida (taklif):
1. **Amalni boshlagan kompaniya to'laydi** (`p_kompaniya_id` = actor ishlayotgan kompaniya). Taqdim qiluvchi, hujjat yasovchi, imzo qo'yuvchi - har biri o'z kompaniyasi nomidan.
2. **Qabul qiluvchi (invitee/zakazchik) o'qish va javob bilan hech qachon to'lamaydi.** Aks holda zakazchik tomoni (kabinet) o'sishi to'xtaydi; zakazchik kabineti bepul - ekotizim g'oyasi.
3. Taklif (invite): taklif qiluvchi to'lamaydi (bepul); qabul qiluvchi yangi kompaniya bo'lsa - o'zining sinov bonusi (mavjud `_t2_sinov_bonus`) bor. Bonus-o'zaro (referral) - egasi qarori, yangi `bonus` yozuvi bilan, shu daftarda (`tur='bonus'`, `meta.sabab='taklif'`).
4. Bir amalda ikki kompaniya haqi (masalan, ikki tomonlama imzo) - HAR BIRI o'z qismini o'z kompaniyasi balansidan; bitta amal uchun ikkinchi kompaniyadan avtomatik yechish YO'Q (rozilik siz). Mavjud `imzolovchi_kompaniya_id` mantig'i shu qoidaga mos.
5. `nomidan_kompaniya` (kompaniya nomidan imzo, vakolat) bo'lsa - kim to'laydi: egasi qarori (savol 4).
6. Yetmagan balans: taqdim/yasash to'xtaydi (`TOKEN_YETMAYDI`, kerak/balans bilan), lekin **qabul qiluvchining javobi** hech qachon bloklanmaydi.

## 4. Preview-before-charge qoidasi (majburiy)
Har pullik ekotizim amali ikki bosqichli:
1. **Preview (token yechilmaydi):** narx `t2_token_hisobla_v2(amal, n)` dan olingan to'liq izoh (`hisob`) + hozirgi balans + «bepul takror» belgisi (shu xesh to'langanmi). MCP `f2_excel` modeliga o'xshash: `tasdiq:false` standart, `dry_run:true` har doim preview. Yozuvchi buyruq AI ga ham preview bilan beriladi (AGENTS §6.10).
2. **Tasdiq:** foydalanuvchi aniq bosadi (sayt: «X token yechiladi» modal; MCP: `tasdiq:true`; Android: dialog). Preview narxi va tasdiq paytidagi narx farq qilsa (egasi narxni o'zgartirdi) - qayta so'rash (`hisob_xesh` solishtiriladi).
3. Preview yozuv QOLDIRMAYDI (daftarga ham, saga ga ham). Faqat tasdiq `t2_token_sarfla_v1` ni chaqiradi.
4. UI matni `t('...')` + lug'at (kelajakdagi implementatsiya PR da), narx matnida «so'm» va «token» ikkalasi.

## 5. Idempotentlik
- `operation_id` = deterministik UUID: `amal | kompaniya | manba obyekt/hujjat id | davr | mazmun xeshi | urinish` (`sarfOperationId` namunasi, `hujjat-sarf.ts`). Taqdim uchun manba = `taqdim_id`/`manba_id + xesh` (taqdim snapshot xeshi allaqachon bor: butunlik belgisi).
- Qayta bosish / tarmoq qayta urinishi / mobil offline navbat = bir xil `operation_id` -> RPC `takror:true` (yechilmaydi).
- Bir xil mazmun qayta - `bepul_takror` (mavjud `meta.xesh` qoidasi). Taqdim holati: bir xil hujjat xeshi bir xil aloqaga qayta yuborilsa - bepul (egasi tasdig'i, savol 6).
- Qaytarilgan sarfdan keyin yangi urinish: `urinish` raqami oshadi (mavjud `serverSarfla` sikli).
- Mijoz ikki marta chaqirishi sabab ikkilangan to'lov bo'lmasligi sinovi: bir xil `operation_id` bilan 2 marta -> daftarda 1 yozuv.

## 6. Muvaffaqiyatsizlik va qaytarish
Tartib (hammasi mavjud saga bilan):
1. Avval token yechiladi (`sarf`, saga `band`), keyin amal bajariladi (taqdim yozuvi, R2, imzo).
2. Amal xato -> `serverQaytar`/`t2_token_qaytar_v1` darhol (idempotent: qaytarilgan sarfga qayta so'rov = muvaffaqiyat).
3. Amal muvaffaqiyatli -> `t2_token_yakunla_v1` (saga `yakunlandi`; shundan so'ng qaytarish YOQ).
4. Javob yo'qolsa / jarayon o'lsa: saga `band` 30 daq. dan so'ng operator panelida «QAYTARISH KUTILMOQDA» - bir bosishda qaytarish yoki yakunlash, sabab + audit (mavjud).
5. **Ekotizim uchun qo'shimcha holat:** taqdim yuborildi, keyin zakazchik RAD etdi - token QAYTARILMAYDI (hujjat yasalgan va yetkazilgan; rad - mazmunga oid). Taqdim texnik xato bilan yetmadi - qaytariladi. (Savol 7: egasi shu chegarani tasdiqlasin.)
6. Taqdim bekor qilish (`t2_tomon_taqdim_qaytar_v1`, qabuldan oldin) - qaytarish egasi qarori (savol 8).
7. Muddat: 24 soat qoidasi o'zgarmaydi; undan keyingi nizo - operator `tuzatish` (mavjud `t2_token_toldir_v1`, sabab majburiy).

## 7. Audit
- Daftar o'zi audit: har sarf `meta.hisob`, `meta.hujjat`, `meta.obyekt`, `meta.xesh` bilan (mavjud). Ekotizim uchun qo'shiladi: `meta.aloqa_id`, `meta.taqdim_id`, `meta.tomon` (qaysi tomon), `meta.manba='ekotizim'`. **Pul summalari meta ga yozilmaydi** (token miqdori mavjud; hujjat summasi emas).
- `t2_audit_yoz` har operator hal qilishda (mavjud). Bosh panel (superadmin): ekotizim sarflari ro'yxati filtri `meta.manba`.
- Foydalanuvchiga ko'rinish: «Tokenlar» sahifasi (mavjud) - nima uchun, qaysi hujjat/obyekt, qachon (egasi talabi: «nimaga sarflangani ko'rinsin»).
- Reestr: yangi amal `lib/reestr` ga e'lon qilinadi; billing RPC lari AI orqali bajarilmaydi (mavjud `amal-hali-yoq.ts` qoidasi saqlanadi).

## 8. Suiiste'mol cheklovlari
| Xavf | Chora (taklif) |
|---|---|
| Takror yuborib balansni «yeb qo'yish» (o'zi uchun) | `operation_id` + bepul takror |
| Bir kompaniya boshqasini spamlash (taklif/murojaat) | limit: kompaniya/soat/sutka (qiymatlar - egasi), mavjud `KUTILAYOTGAN_KOP` namunasi (kutilayotgan so'rov <= N) |
| Bonus fermasi (soxta kompaniya ochib sinov bonusi) | mavjud `t2_ozi_royxat_log` ip belgisi; bonusni qurilma/telefon bo'yicha bir marta (egasi savoli 10) |
| Zakazchikni to'lovga majburlash | 3-§ qoida: qabul qiluvchi hech qachon to'lamaydi |
| Narxni o'zgartirib ortga qarab hisob | narx faqat KEYINGI sarflarga (mavjud), preview-tasdiq xeshi |
| Minus balans | mavjud: `balans < narx` -> `TOKEN_YETMAYDI`; advisory lock |
| Bepul amal orqali tizimni yuklash | `/api/*` rate limit (Cloudflare WAF qoidasi - egasi/ops; bu hujjatda sozlama YO'Q) |
| Qaytarish zanjiri (sarf-qaytar-sarf) | har sarfga bitta qaytarish (unique indeks); yangi urinish raqami |

## 9. Joriy etish rejasi (kelajak PR lar; bu PR da YO'Q)
1. Egasi §10 ga javob beradi -> amal ro'yxati va birlik tasdiqlanadi.
2. Migratsiya (faqat `t2_token_narx` qatorlari, `tur='qatiy'`), `.rollback.sql`, `.acceptance.sql`; slot egasi beradi.
3. `functions/api/tomon.ts` ga preview/tasdiq (mavjud `serverSarfla` ni umumlashtirish: `turi` -> amal xaritasi).
4. Sayt modal + Android dialog + MCP `tasdiq` parametri.
5. pglite sinovlari: takror, yetmaslik, qaytarish, saga, bepul takror; OLD-vs-NEW ekvivalentlik (mavjud hujjat narxi o'zgarmasin).
6. 2 hafta «faqat ko'rsatish» rejimi: preview narxi chiqadi, yechilmaydi (shadow) - egasi real raqamlarni ko'radi.

AGENTS §6 nuqtai nazaridan: yangi jadval YO'Q; domen = platforma (token) + tomonlar (taqdim); tenant `kompaniya_id`; NULL != 0 (noma'lum hajm uchun narx taxmin qilinmaydi - preview «hisoblab bo'lmadi»); QQS: token narxi so'mda QQS siz tannarx asosida (mavjud formula) - QQS qatlami savol 11.

## 10. Egasiga savollar (raqamli)
1. Qaysi ekotizim harakatlari pullik bo'lsin? (§2 jadvalidagi 3, 4, 8, 10 - ha/yo'q; qolganlari bepul qoladimi?)
2. Narxlar: `egasi belgilaydi` - taqdim, AOSR paketi, nashr uchun asos / birlik / min / max / foyda %. (Hozirgi hujjat narxi o'zgarmaydi - tasdiqlaysizmi?)
3. Taqdim qiluvchi to'laydi, qabul qiluvchi hech qachon to'lamaydi - to'g'rimi?
4. Kompaniya nomidan imzo/taqdimda (vakolat) kim to'laydi: imzolovchi kompaniyami yoki nomidan harakat qilinayotganmi?
5. Allaqachon to'langan hujjat (F-2/AOSR paketi) taqdim qilinganda qo'shimcha haq olinadimi yoki taqdim bepulmi?
6. Bir xil hujjat bir xil zakazchikka qayta (tuzatishdan keyin) yuborilsa - bepulmi? Mazmun o'zgargan (yangi xesh) - yangi to'lovmi?
7. Zakazchik rad etsa token qaytadimi? (taklif: yo'q, texnik xatoda - ha)
8. Qabuldan oldin taqdimni bekor qilsa token qaytadimi?
9. Taklif/referral: yangi kompaniya keltirgan kompaniyaga bonus token beramizmi? Miqdor? Cheklov?
10. Sinov bonusini suiiste'moldan himoya: qurilma/telefon bo'yicha bir marta - kerakmi?
11. Token narxi QQS bilan yoki QQS siz ko'rsatiladimi (hozir: tannarx + foyda, QQS alohida qatlam yo'q)?
12. Limitlar: kompaniya bir sutkada nechta taklif / murojaat / taqdim yuborishi mumkin (spam chegarasi)?
13. Preview-tasdiq: kichik narx (masalan N token dan kam) uchun tasdiq so'ralmasinmi? N - egasi.
14. Zakazchik/texnadzor kabinetida (pudratchisiz) o'z hujjatini yasasa - ularga ham xuddi shu token qoidasimi yoki alohida tarif?
15. Operator hal qilish vakolati: 24 soatdan keyingi qaytarishni faqat superadminmi (hozir shunday)?
