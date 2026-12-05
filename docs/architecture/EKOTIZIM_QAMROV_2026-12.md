# EKOTIZIM QAMROV AUDITI — HOZIRGI HOLAT BAHOSI (tomonlar × hayot sikli, 2026-12-04)

Holat: AUDIT + REJA (faqat hujjat; kod, migratsiya, prod so'rovi YO'Q) · Muallif: Claude · Vazifa: EKOTIZIM-QAMROV-20261204
Asos: egasi 04.12: «qurilishni qamrab olmayapdiku hozir hamma tarafdan», «faqat quruvchi tarafidan qarayapsan», «hozir hammasini tiqsang … ish 200 ikonka bo'ladi», «telegramday oddiy … lekin ko'p maqsadli kuchli va aniq», «har kimdan pul ishlash», «hamma uchun mukammal markaz».
Dalil manbasi: faqat repo (`supabase/migrations` dagi `create function public.t2_*` va `create table public.t2_*`, `frontend/src`, `frontend/functions/api`, `docs/architecture`) va `gh pr list`. Prod bazaga so'rov yuborilmagan. Prod qator sonlari bu yerda YO'Q: «ishlatilmoqda / bo'sh» deyilgan joy repo hujjatiga (sanasi bilan) tayanadi yoki «taxmin» deb belgilangan.

Belgilar: **L** = LIVE (RPC + ekran repoda bor, ishlaydi) · **P** = PARTIAL (bir qismi bor yoki faqat bitta yuza) · **M** = MISSING (RPC/jadval/ekran repoda topilmadi) · **–** = shu bosqichda tomon qatnashmaydi. «#N» = ochiq (open) PR, «M#N» = main'ga merge bo'lgan PR.

---

## HOZIRGI HOLAT BAHOSI (0–5 ball)

Shkala (inspektor): **0** = yo'q · **1** = faqat hujjat/dizayn · **2** = DB/RPC bor, UI yo'q · **3** = sayt UI ishlaydi (qisman) · **4** = sayt to'liq + test/guard · **5** = sayt + mobil/desktop paritet + tashqi tomon kirishi.
Qoida: ball repo dalili bilan (fayl, RPC, sahifa, ochiq PR). Ochiq PR (#N) balga QO'SHILMAYDI (merge bo'lmaguncha). «Taxmin» = kod ichida tasdiqlanmagan. Hech bir katak 5 emas: tashqi tomon kirishi (havola, #853/#840 ochiq) va Windows/Android paritet hali to'liq emas.
Bu hujjat inspektorning maqsadli arxitekturasi (EKOTIZIM_ARXITEKTURA_V3) uchun uch manbadan biri.

### A. Tomonlar × ball (o'rtacha 2,25 / 5)

| # | Tomon | Ball | Asos (dalil) |
|---|---|---|---|
| 1 | Buyurtmachi/investor/direksiya | **3** | `admin/zakazchik/*`, `t2_tomon_taqdimlar_v1/_qaror_v1`; test `tomon.test.ts`; mobil yo'q; (#840 ochiq) |
| 2 | Bosh pudratchi | **4** | F-2/fakt/AOSR/M-29 sayt to'liq: `F2*.test.tsx`, M#826, M#846 (e2e); Android fakt/ombor M#736; Windows qisman (#832/#833/#843 ochiq) → 5 emas |
| 3 | Sub/brigada/ishchi | **3** | `t2_sub_*` (11), `admin/subpudratchi/*`, `SubpudratchiBugun.test.tsx`, `tomon-subpudratchi.test.ts`; mobil/havola yo'q |
| 4 | Loyihachi/mualliflik nazorati | **3** | `t2_chizma_*` (13), `ChizmaReestri`, `loyihachi.test.ts`; RFI/transmittal yo'q |
| 5 | Texnadzor | **3** | `t2_nazorat_*` (16), `TekshiruvForma`, `tomon-nazorat.test.ts`; remark sikli #834 ochiq; havola yo'q |
| 6 | Davlat organlari | **0** | ekspertiza/ruxsatnoma/GASN/kadastr bo'yicha RPC/jadval/ekran = 0; E1 katalogida rol nomi (hujjat) |
| 7 | Kommunal/tarmoq | **0** | `kommunal`, `tu_` = 0 |
| 8 | Yetkazuvchi/ishlab chiqaruvchi | **3** | `t2_birja_*`, `t2_buyurtma_*` (6), `YetkazuvchiBugun.tsx`; uzluksiz PR→PO→GRN va tashqi kirish yo'q |
| 9 | Logistika/haydovchi | **3** | `t2_yb_*` (40), `t2_tr_*`, `YukBirjasiSahifa`, `HaydovchiSahifa`; haydovchi Telegram/mobil kartasi topilmadi (taxmin) |
| 10 | Texnika ijarasi/mexanik | **2** | `t2_tr_mashina_saqla_v1`, `t2_xizmat_taklif` jadvali, texnika ro'yxati; ijara bozori UI topilmadi (taxmin) |
| 11 | Laboratoriya/sinov markazi | **3** | `t2_lab_*` (11), `LabKabinet`, `ProtokolForma`, `laboratoriya.test.ts`; #845 ochiq |
| 12 | Bank/moliyalashtiruvchi/sug'urta | **0** | bank TOMON yo'q; `t2_bux_bank_*` — ichki ko'chirma importi; sug'urta/kafolat xati = 0 |
| 13 | Uy xaridorlari/notarius | **2** | `t2_sotuv_*` (16) + `admin/sotuv/*` sotuvchi UI (3 daraja), lekin xaridor yuzasi/kabineti yo'q → xaridor tomoni uchun 2 |
| 14 | UK/TSJ | **0** | topshirish/defekt/kafolat tomoni = 0 |
| 15 | Soliq/statistika/auditor | **3** | `Buxgalteriya*.tsx`, M#857 (1C ОСВ), `didox-webhook.ts`; #858/#859 ochiq; auditor kirishi yo'q |
| 16 | Ichki rollar | **4** | `RolBoshSahifa`, `BossDashboard`, `hr/*`, `buxgalteriya/*`, `permission-middleware.test.ts`, `sb-roles.test.ts`, golden/guard testlar; mobil prorab/omborchi qisman (M#736, M#499) |

### B. Domenlar × ball (o'rtacha 2,56 / 5)

| Domen | Ball | Asos (dalil) |
|---|---|---|
| Auth / tenancy / a'zolik | **4** | `t2_kompaniya`, `t2_azolik_*` (9), `sessiya.ts`, `permission-middleware.test.ts`, `sb-roles.test.ts` |
| Tender/RFQ | **3** | `t2_tender_*` (23), `admin/tender/*` (`tender-ui.test.tsx`) |
| Shartnoma | **3** | `t2_shartnoma_*` (15), `contract-scope.ts` (+test) |
| O'zgartirish buyurtmasi / claim / RFI | **0** | RPC=0 |
| Loyiha hujjatlari, chizma revizyasi | **3** | `t2_chizma_*` (13), `admin/loyihachi/*` |
| Transmittal | **0** | RPC=0 |
| Grafik / baseline | **2** | `t2_grafik_reja_v1`, `t2_grafik_sozlama`, `functions/api/grafik.ts`; loyiha grafigi UI yo'q (taxmin) |
| Ta'minot (PR→RFQ→PO→GRN) | **3** | `t2_buyurtma_*`, `t2_birja_*`; zanjir uzluksiz emas (roadmap «PARTIAL») |
| Ombor | **4** | `t2_ombor_*`, `ombor-buyruq.test.ts`, `ombor-ovoz.test.ts`; Android M#736 (1:1), oflayn M#499; Windows ombor — topilmadi |
| Ijro (M-29, AOSR) | **3** | `t2_m29_*`, `t2_aosr_*`; Windows M-29 faqat o'qish (#833 ochiq), #834 ochiq |
| Sifat/xavfsizlik (inspeksiya, NCR, defekt, HSE) | **2** | inspeksiya `t2_nazorat_tekshiruv_*` + UI (3); NCR/defekt/HSE = 0 → birlashgan baho 2 |
| Texnika va kadr (tabel, ish haqi) | **3** | `t2_hr_*` (14), `admin/hr/*`; ish haqi hujjatlari #862 ochiq |
| Moliya (F-2→faktura→to'lov) | **4** | `t2_f2_*` (29), `t2_bux_*` (35), M#826 (pglite), M#846 (e2e); avans/retention entiteti yo'q (taxmin); Windows F-2 #843 ochiq |
| Topshirish, kafolat, arxiv | **0** | `defekt`, `kafolat` tomon, topshirish paketi = 0 (`t2_arxiv_*` — baza arxivi) |
| Tomonlar kabinetlari | **3** | `admin/zakazchik, loyihachi, nazorat, subpudratchi, yetkazuvchi, laboratoriya` — 6 alohida kabinet |
| Mobil (prorab, ombor, haydovchi) | **3** | Android ombor/oflayn/bildirishnoma (M#736, M#499, M#844, M#827); haydovchi/prorab yo'q |
| Bildirishnomalar | **3** | `t2_outbox*`, `t2_bildirishnoma*` (L), M#827 (Android); yetkazish #831, sayt filtri #851 ochiq |
| Token/billing | **4** | `t2_token_*` (11), `t2_obuna`, `hujjat-sarf.test.ts`, `hujjat-tolov.test.ts`; #854 ochiq |
| Imzo | **3** | `t2_imzo_*` (9), `imzo.test.ts`; ochiq tekshiruv va C4 kengaytma #853 ochiq |
| Hujjat markazi / fayl (R2) | **4** | `t2_hm_*` (34), `hujjat-*.test.ts` (ko'p), `/admin/documents` |
| Menyu/navigatsiya | **3** | `navReestr.ts`, `ishJoyiMenyu.ts` (opt-in), `navFiltr.test.ts`, `menyuRolYopiq.test.ts`; sukut emas |
| Telegram bot / Jarvis | **3** | M#804, M#849, `t2_telegram_*` (11), `t2_jarvis_*` (19); suhbat/karta modeli yo'q |
| Yuk birjasi | **3** | `t2_yb_*`, `admin/yuk-birjasi/*` (jadval-forma) |
| Profil va reyting | **2** | `t2_mutaxassis_profil`, `t2_bz_profil`, 3 ta baho jadvali (`t2_baho`, `t2_tender_baho`, `t2_yb_baho`) RPC bor; yagona UI yo'q (taxmin) |
| Material narxlari | **2** | `t2_narx_*` (15), `narx-katalog.ts`; ko'rinish UI cheklangan; narx dinamikasi #806–#818 ochiq |
| 1C / Didox | **2** | `didox-webhook.ts`, M#857 (parser/sverka) — UI qisman, #858 ochiq → 2 |
| «Sizdan kutilmoqda» / universal hujjat oqimi | **0** | bunday RPC/sahifa yo'q (§6 qoida 2–3) |

**O'qish:** o'rtacha 2,25 (tomon) va 2,56 (domen): 5 va yagona 4+ tizim — ichki qurilish (2, 16, F-2/moliya/ombor/token/fayl). Eng past: davlat, kommunal, bank, UK (0), RFI/claim, transmittal, topshirish-kafolat, «Sizdan kutilmoqda» (0). 5 ball uchun umumiy to'siq: tashqi tomon kirishi (#853, #840) va Windows/Android paritet.

---

## 0. Qisqa xulosa

1. QURAI hozir **ichki tomon (16) + pudratchi (2,3) + texnadzor/laboratoriya/loyihachi (4,5,11) + yetkazuvchi/logistika (8,9)** uchun real RPC va ekranlarga ega; qolgan tomonlarning katta qismi — MISSING.
2. Eng katta bo'shliqlar: **davlat organlari (6)**, **kommunal/tarmoq (7)**, **bank/sug'urta (12)**, **UK/TSJ (14)**, **uy xaridorlari kabineti (13)**, va **hayot siklining ikki uchi** — investitsiya/yer/ruxsatnoma/ekspertiza (boshi) va topshirish/kafolat/ekspluatatsiya (oxiri). Grep: `ekspertiza`, `ruxsatnoma`, `gasn`, `kadastr`, `kommunal`, `sugurta`, `defekt`, `ncr`, `rfi`, `kafolat` (smeta kafolati bundan mustasno) bo'yicha RPC/jadval = 0.
3. Domen darajasida MISSING: o'zgartirish buyurtmasi/claim/RFI, transmittal, grafik/baseline (reja), sifat-xavfsizlik (NCR, defekt, HSE), topshirish-kafolat-arxiv, 1C/Didox xaritasi (qisman: Didox webhook, #857/#858).
4. Platforma asoslari TAYYOR va ustiga quriladi (yangi parallel tizim YO'Q): `t2_outbox`, `t2_bildirishnoma`, Telegram bot (M#804), `t2_tomon_*` (32 RPC), `t2_topshiriq*`, `t2_izoh*`, `t2_imzo_*`, token (`t2_token_*`, `t2_obuna`), Jarvis (`t2_jarvis_*`), «Yangi menyu» ish joylari (`ishJoyiMenyu.ts`).
5. Asosiy muammo — **murakkablik**: reestrda ~81 sahifa yozuvi, har tomon uchun alohida kabinet papkasi (`admin/zakazchik`, `loyihachi`, `nazorat`, …) va **«Sizdan kutilmoqda» ro'yxati YO'Q**: ish modullar orasida aylanib topiladi.
6. **Poydevor (a)**: suhbatlar ro'yxati + universal «Sizdan kutilmoqda» + tugmali kartalar — mavjud `t2_outbox/t2_bildirishnoma/t2_topshiriq/t2_tomon_murojaat/t2_tomon_taqdim/t2_izoh` ustidagi YAGONA o'qish-modeli (read model), yangi hujjat jadvali emas.
7. **Poydevor (b)**: tashqi tomon uchun havola/QR/Telegram orqali ro'yxatdan o'tmasdan bitta amal (imzo, foto/protokol, tasdiq); C4 imzo qoidasi + #853 (`/tekshir/:kod`) + #840 (taklif havolasi) + `hm_havola_ol_v1` ustiga.
8. **Tarmoq effekti** hozir faqat «pudratchi → buyurtmachi/sub» yo'nalishida kodlangan; boshqa yo'nalishlar (yetkazuvchi, haydovchi, texnadzor, lab → ro'yxatdan o'tmagan) (b) ga bog'liq.
9. Bozor (tender, yuk birjasi, profil/reyting, xizmatlar, material narxi) — kod katta (`t2_tender_*` 23, `t2_yb_*` 40, `t2_bz_*` 22 RPC), lekin **bitta kirish eshigi va «tender = kanal» ko'rinishi yo'q**; reyting faqat `t2_baho`/`t2_tender_baho` yozuvlari.
10. Keyingi 10 bo'lak (§11): (a) Sizdan kutilmoqda, (b) havola orqali tashqi imzo, AOSR+foto/GPS+lab, F-2 qizil bayroq, sub/brigada kunlik fakt, hub material RFQ, hub yuk/texnika buyurtmasi, to'lov zanjiri+buyurtmachi kanali, profil+reyting+tender radar, xaridor+kafolat+UK.
11. Tashqi tadqiqot fayli bilan solishtirildi (§13); `[T]` taxminlar fakt sifatida ishlatilmadi, «obuna» → token; huquqiy tekshiruv kutayotganlar §13.1.

---

## 1. Mavjud tayanch (hozirgi main, `61633f609`)

| Qism | Dalil (fayl / RPC) | Holat |
|---|---|---|
| Tenancy, a'zolik, rol | `t2_kompaniya`, `t2_azolik`; E2 `docs/architecture/ekotizim/E2_TENANCY_RUXSAT.md`; `t2_azolik_*` (9 RPC) | L |
| Tomon modeli | E1; `t2_yonalish`, `t2_kompaniya_faoliyat` (jadval bor), `t2_kontragent_tomon_bog_v1` | L (katalog); UI qisman |
| Tomonlararo aloqa/grant | `t2_tomon_taklif_v1`, `_javob_v1`, `_kod_qabul_v1`, `_grant_saqla_v1`, `_grant_shablon_v1`, `_ruxsat_bor`, `_vakolat_ber_v1` | L |
| Taqdim/qaror (P5) | `t2_tomon_taqdim_yarat_v1`, `_taqdimlar_v1`, `_tomon_qaror_v1`, `t2_hm_taqdim_*` (6) | L |
| Murojaat/izoh (P4) | `t2_tomon_murojaat_*` (8), `t2_izoh_yoz_v1`, `t2_izohlar_v1`, `t2_tomon_izoh_v1` | L |
| Topshiriq (P1) | `t2_topshiriq_ber_v1`, `_otish_v1`, `t2_topshiriqlar_v1` (yo'nalish menga/mendan) | L |
| Tender/buyurtma (P2, P3) | `t2_tender_*` (23), `t2_buyurtma_*` (6), jadvallar `t2_birja_rfq*`, `t2_birja_taklif*` | P (§9) |
| Hodisa/bildirishnoma | `t2_outbox`, `t2_outbox_kursor`, `t2_outbox_yoz`, `t2_outbox_ishlov_v1`, `t2_bildirishnoma`, `t2_bildirishnomalar_v1`, `t2_bildirishnoma_oqildi_v1`; #831 (outbox → Telegram/push yetkazish, ochiq); #851 (obyekt filtri, ochiq); M#827 (Android markaz) | L (asos), yetkazish P |
| Telegram | `t2_telegram_*` (11 RPC), `frontend/functions/api/telegram/`, `src/telegram/*`, M#804 (bir xabarda topshiriq, `/topshiriqlar`), M#849 (bot himoyasi) | L (bot); suhbat/karta modeli YO'Q |
| Jarvis (AI kirish) | `t2_jarvis_*` (19), `src/admin/ai-markaz/*`, `docs/architecture/JARVIS_*.md` | L (preview→confirm) |
| Imzo | `t2_imzo_*` (9), `functions/api/imzo.ts`, `imzo-ochiq.ts`; #853 (`/tekshir/:kod`, boshqa kompaniya nomidan imzo taqiqi C4) | L / #853 ochiq |
| Token | `t2_token_*` (11), `t2_token_narx`, `t2_obuna`, `t2_tarif`; `docs/architecture/TOKEN_EKOTIZIM_HARAKATLAR_V1.md`; #854 (kvitansiya, sinov bonusi bir marta, QQS, ochiq) | L / #854 ochiq |
| Fayl | `t2_document_registry`, `t2_hm_*` (34 RPC: yuklash/ulashish/havola), R2; `functions/api/hujjat-*.ts` | L |
| Menyu | `frontend/src/lib/nav/navReestr.ts`, `ishJoyiMenyu.ts`, `lib/reestr/ishJoyi.ts` (Bugun, Obyekt, Hujjatlar, Ta'minot, Moliya, Tomonlar, Kompaniya, Uy sotish, Platforma), `lib/nav/menyuRolYopiq.ts`, `functions/api/modullarim.ts` | L (opt-in «Yangi menyu») |
| Mobil | `android-native/`; Windows=Compose (M#555, #822 ADR); oflayn M#499, M#844; #832/#833 | P (paritet davom etmoqda) |

---

## 2. Asosiy matritsa: tomon × bosqich

Bosqichlar (ustun kodi): **G** investitsiya g'oyasi · **Y** yer va ruxsatnomalar · **L** loyiha va ekspertiza · **T** tender · **S** shartnoma · **M** mobilizatsiya · **Q** qurilish (ta'minot, ijro, nazorat, moliya) · **N** sinovlar · **H** topshirish · **X** sotish va ijara · **K** kafolat davri · **E** ekspluatatsiya.

| # | Tomon | G | Y | L | T | S | M | Q | N | H | X | K | E |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Buyurtmachi/investor/direksiya | M | M | M | P | P | M | P | – | M | P | M | – |
| 2 | Bosh pudratchi | – | – | – | P | P | P | **L** | P | M | – | M | – |
| 3 | Sub/brigada/ishchi | – | – | – | P | P | P | P | – | M | – | M | – |
| 4 | Loyihachi / mualliflik nazorati | – | – | P | P | – | – | P | – | M | – | – | – |
| 5 | Texnadzor | – | – | – | – | – | – | P | P | M | – | M | – |
| 6 | Davlat organlari | M | M | M | – | – | M | M | M | M | M | – | M |
| 7 | Kommunal/tarmoq | – | M | M | – | – | M | M | M | M | – | – | M |
| 8 | Yetkazuvchi/ishlab chiqaruvchi | – | – | – | P | P | – | P | – | – | – | – | – |
| 9 | Logistika/haydovchi | – | – | – | P | – | – | P | – | – | – | – | – |
| 10 | Texnika/uskuna ijarasi | – | – | – | P | P | P | P | – | – | – | – | – |
| 11 | Laboratoriya/sinov markazi | – | – | M | – | – | – | P | P | M | – | – | – |
| 12 | Bank/moliyalashtiruvchi/sug'urta | M | M | – | – | M | M | M | – | – | M | – | – |
| 13 | Uy xaridorlari/ijarachilar/notarius | – | – | – | – | – | – | – | – | P | P | M | M |
| 14 | Ekspluatatsiya (UK/TSJ) | – | – | – | – | – | – | – | – | M | – | M | M |
| 15 | Soliq/statistika/auditor | – | – | – | – | M | – | P | – | – | P | – | P |
| 16 | Ichki rollar (direktor, PTO, smetachi, prorab, omborchi, buxgalter, kadr, ta'minotchi) | M | – | – | P | P | P | **L** | P | M | P | M | – |

Katak dalillari — §3 dagi har tomon bo'limida. Umumiy kuzatuv: **L faqat Q (qurilish) ustunida va faqat 2 va 16 qatorda**. Boshqa hamma katak P yoki M — ya'ni qamrov hozir «quruvchi + ichki» bilan chegaralangan; egasi tanqidi to'g'ri.

---

## 3. Har tomon bo'yicha bo'lim

Tuzilma: **Beradi · Oladi · Hodisa/hujjat · QURAI hozir (dalil) · Yuza · Token · 3 bosish**. Token: egasi C qarori — har harakat pullik, narx QQS bilan ko'rsatiladi, refund faqat tizim xatosi isbotlanganda (24 soat, `YAKUNLANGAN` qaytmaydi); qabul qiluvchi o'qish/javob uchun to'lamaydi (TOKEN_EKOTIZIM §3 taklifi, #854 bilan mustahkamlanmoqda).

### 3.1 Buyurtmachi / investor / direksiya (ДКС)
- **Beradi:** tender e'loni, texnik topshiriq, shartnoma, ruxsatnoma nusxasi, to'lov, aktlarni imzolash/qaror. **Oladi:** obyekt holati, F-2/AOSR taqdimlari, to'lov so'rovlari, hisobotlar.
- **Hodisa:** inspeksiya→buyurtmachi ruxsatnoma; pudratchi→buyurtmachi taqdim (F-2, AOSR); buyurtmachi→pudratchi qaror/izoh.
- **Hozir: P.** `frontend/src/admin/zakazchik/*` (ObyektPortali, TaqdimlarInbox, Murojaatlar, TolovXabarlari, NazoratTayinlash, IchkiNazorat); RPC `t2_tomon_taqdimlar_v1`, `t2_tomon_qaror_v1`, `t2_tomon_murojaat_*`, `t2_tomon_tolov_qaror_v1`, `t2_nazorat_tayinlash_v1`. MISSING: investitsiya/yer/ruxsatnoma bosqichi, ДКС yagona xizmati, topshirish (H) va kafolat (K). Yagona-buyurtmachi (direksiya) holati faqat taqdim/qaror darajasida.
- **Yuza:** veb-kabinet; Telegram faqat bildirishnoma (#831 ochiq); taklif havolasi (#840). **Token:** kabinet va javob BEPUL (tarmoqqa kirish ilmog'i); tender e'loni va rasmiy hujjat paketi pullik.
- **3 bosish:** Telegram/Bugun → «Sizdan kutilmoqda: F-2 №N» kartasi → [Imzolash/Izoh/Rad]. *Hozir:* Taqdimlar sahifasi → taqdim tafsiloti → qaror (4–5 bosish, taxmin).

### 3.2 Bosh pudratchi
- **Beradi:** F-2, AOSR, fakt, M-29, topshiriqlar, buyurtmalar. **Oladi:** shartnoma, to'lov, remark, chizma revizyasi.
- **Hodisa:** loyihachi→pudratchi chizma revizyasi; texnadzor→pudratchi predpisaniya.
- **Hozir: L (qurilish).** `t2_f2_*` (29), `t2_fakt_*`, `t2_m29_*`, `t2_aosr_*`, `t2_shartnoma_*` (15), `t2_hr_*`, `t2_bux_*` (+ ochiq #855–#866 buxgalteriya seriyasi), `t2_forma3_*`. P: o'zgartirish buyurtmalari/claim/RFI (M), grafik (`t2_grafik_reja_v1` — qisman), topshirish/kafolat (M).
- **Yuza:** sayt + Windows + Android (fakt/ombor). **Token:** hujjat chiqqanda (F-2 Excel, paket) — mavjud `f2_hujjat`.
- **3 bosish:** Bugun → «Sizdan kutilmoqda: texnadzor remarki» → [Qabul/Javob yozish].

### 3.3 Subpudratchi, brigada, alohida ishchi
- **Beradi:** bajarilgan ish dalili (foto), sub-akt. **Oladi:** topshiriq, to'lov holati.
- **Hodisa:** bosh pudratchi→sub topshiriq; sub→pudratchi akt (`sub_akt_yubor_v1`).
- **Hozir: P.** `t2_sub_*` (11: `sub_akt_*`, `sub_ishlarim_v1`, `sub_tolov_holati_v1`, `sub_topshir_v1`), `admin/subpudratchi/*`, `t2_topshiriq*`; M#804 (Telegram orqali topshiriq). E1 `t2_brigada` rejasi: repo migratsiyalarida jadval topilmadi (taxmin: hali yo'q). Usta uchun havola-kirish (b) yo'q.
- **Yuza:** veb + Telegram (topshiriq); mobil prorab keyingi. **Token:** sub o'z aktini chiqarsa — hujjat tokeni; topshiriq qabul qilish BEPUL.
- **3 bosish:** Telegram «Sizga topshiriq» kartasi → [Qabul] → foto yuborish → [Bajarildi].

### 3.4 Loyihachi va mualliflik nazorati
- **Beradi:** chizma, revizya, transmittal, mualliflik nazorati yozuvi. **Oladi:** RFI, o'zgartirish so'rovi, qurilish holati.
- **Hodisa:** loyihachi→quruvchi chizma revizyasi; quruvchi→loyihachi RFI.
- **Hozir: P.** `t2_chizma_*` (13: `chizma_revizya_yarat_v1`, `chizma_chiqar_v1`, `chizma_qaror_v1`, `chizma_taasir_v1`, `chizma_taklif_*`), jadvallar `t2_chizma_revizya/_boglanish/_taklif/_toplam`, `admin/loyihachi/*` (ChizmaReestri, LoyihachiBugun), `functions/api/loyihachi.ts`. MISSING: RFI (`rfi` bo'yicha RPC=0), transmittal, mualliflik nazorati jurnali (taxmin).
- **Yuza:** veb. **Token:** revizya chiqarish va paket — pullik (egasi narx belgilaydi); qabul qilish BEPUL.
- **3 bosish:** «Sizdan kutilmoqda: RFI №N» → javob matni + chizma → [Yuborish].

### 3.5 Texnik nazorat (texnadzor)
- **Beradi:** AOSR imzosi, remark/predpisaniya, tekshiruv yozuvi. **Oladi:** AOSR taqdimi, ijro dalillari, fotolar.
- **Hodisa:** texnadzor→quruvchi remark; quruvchi→texnadzor AOSR imzo so'rovi.
- **Hozir: P.** `t2_nazorat_*` (16: `nazorat_tekshiruv_yoz_v1`, `nazorat_aosr_korik_v1`, `nazorat_f2_tekshiruv_v1`, `nazorat_qaror_v1`, `nazorat_tayinlar_v1`), `admin/nazorat/*` (TekshiruvForma, KorikPanellari, PredpisaniyaOgohlantirish), M#804 emas; **#834** (AOSR↔fakt↔F-2, remark sikli, texnadzor stoli) ochiq — shu tomonni to'ldiradi. Ro'yxatdan o'tmagan texnadzor uchun havola (b) yo'q.
- **Yuza:** veb; (b) dan keyin havola + Telegram. **Token:** imzolash/ko'rish BEPUL (qonuniy majburiy); hujjatni yasagan pudratchi to'laydi.
- **3 bosish:** havola → AOSR ko'rish → [Imzolash] (C4 qat'iy tekshiruv).

### 3.6 Davlat organlari (ekspertiza, GASN, hokimiyat/APZ, kadastr, yong'in, SES, ekologiya)
- **Beradi:** ruxsatnoma, xulosa, ko'rsatma, qabul dalolatnomasi. **Oladi:** hujjatlar paketi, topshirish dalillari.
- **Hodisa:** inspeksiya→buyurtmachi ruxsatnoma; ekspertiza→loyihachi xulosa; GASN→pudratchi ko'rsatma.
- **Hozir: M.** `ekspertiza|ruxsatnoma|gasn|kadastr|apz` bo'yicha RPC/jadval = 0. `t2_yonalish` E1 katalogida `ekspertiza`, `inspeksiya` rollari rejalangan (E1 §3); amaldagi `t2_nazorat_*` davlat inspeksiyasi uchun moslashtirilmagan (taxmin). `smeta ekspertiza svodi` — smeta tomoni, davlat tomoni emas.
- **Yuza:** davlat organi ro'yxatdan o'tmaydi → **faqat havola** (b) + «ruxsatnoma yozuvi» (buyurtmachi/pudratchi kiritadi, muddat nazorati). **Token:** davlat organi uchun BEPUL; ruxsatnoma paketini yig'ish pullik hujjat.
- **3 bosish:** ruxsatnoma kartasi «muddati 14 kunda tugaydi» → [Hujjatni ko'rish] → [Yangilash topshirig'i].

### 3.7 Kommunal/tarmoq (elektr, gaz, suv, kanalizatsiya, aloqa)
- **Beradi:** TU, ulanish shartnomasi, qabul akti. **Oladi:** loyiha ulanish bo'limi, bajarilgan ulanish dalili.
- **Hozir: M** (`kommunal`, `tu_` bo'yicha RPC=0). **Yuza:** faqat havola. **Token:** BEPUL (tarmoq a'zosi emas); pudratchi/buyurtmachi to'laydi.
- **3 bosish:** TU kartasi → [Muddat topshirig'i] → [Akt yuklash].

### 3.8 Yetkazib beruvchi / ishlab chiqaruvchi
- **Beradi:** taklif (KP), buyurtma tasdig'i, TTN, sifat pasporti. **Oladi:** RFQ, buyurtma, to'lov.
- **Hodisa:** pudratchi→yetkazuvchi buyurtma; yetkazuvchi→ombor yuk.
- **Hozir: P.** `t2_birja_rfq/_taklif`, `t2_tender_yetkazuvchilar_v1`, `t2_buyurtma_yarat_v1/_qabul_v1/_otish_v1/_olib_yoz_v1`, `admin/yetkazuvchi/YetkazuvchiBugun.tsx`, `functions/api/tender-p1.ts`, `bozor.ts`; narx kuzatuvi (#806, #812 ochiq). MISSING: PR→RFQ→PO→GRN uzluksiz zanjir va uch tomonli moslash (Master Roadmap «Procurement: PARTIAL»).
- **Yuza:** havola (b) + Telegram + veb. **Token:** taklif berish/kontakt ochish token bilan; profil va qidirish BEPUL (§9).
- **3 bosish:** Telegram «RFQ: beton B25, 30 m³» → [Taklif berish] narx → [Yuborish].

### 3.9 Logistika, tashuvchi, haydovchi
- **Beradi:** reys holati, foto/TTN, geo-nuqta. **Oladi:** reys, t·km tarif (A10), to'lov.
- **Hozir: P.** `t2_yb_*` (40 RPC), `t2_tr_*` (reys/mashina/haydovchi/tarif), jadvallar `t2_yb_yuk/_tashuvchi/_bron/_taklif/_dalil/_nizo/_tolov`, `admin/yuk-birjasi/*`, `admin/yuk-tashish/HaydovchiSahifa.tsx`, `functions/api/yuk-tashish.ts`, `yuk-marshrut.ts`; transport (A10) #850, #830. `docs/architecture/BOZOR_TENDER_LOGISTIKA.md` (2026-11-12 holati): yuk birjasi baza/UI qurilgan, haydovchi yuzi va Telegram bot yo'q edi — hozirgi main'da haydovchi Telegram kartasi topilmadi (taxmin).
- **Yuza:** mobil + Telegram (asosiy), veb dispetcher. **Token:** haydovchi uchun reys topish/qabul BEPUL, kontakt ochish (yuk egasining telefoni) tokenli; dispetcher reys yaratish pullik.
- **3 bosish:** Telegram «Yaqin yuk: Navoiy→…, 38 t·km» → [Qabul] → [Yetkazdim + foto].

### 3.10 Texnika/uskuna ijarachilari, mexaniklar
- **Beradi:** texnika, ish soati, jurnal. **Oladi:** ijara buyurtmasi, to'lov.
- **Hozir: P/M.** `t2_texnika_royxat` (Master Roadmap «Equipment: PARTIAL»), `t2_tr_mashina_saqla_v1`; ijara bozori/xizmatlar katalogi — `ijara` bo'yicha RPC=0, `t2_xizmat_taklif` jadvali bor (taxmin: ishlatilmagan). Mexanik uchun `/m/mexanik` E6 F4 rejasida; mobil yuzasi topilmadi.
- **Yuza:** mobil + Telegram. **Token:** e'lon va taklif berish tokenli; ro'yxatga turish BEPUL.
- **3 bosish:** «Ekskavator kerak» tenderi kartasi → [Taklif] → [Tasdiq].

### 3.11 Laboratoriyalar, sinov markazlari
- **Beradi:** sinov bayonnomasi (protokol). **Oladi:** namuna/sinov so'rovi.
- **Hodisa:** quruvchi→lab so'rov; lab→quruvchi protokol (AOSR ga ilova).
- **Hozir: P.** `t2_lab_*` (11 RPC), jadvallar `t2_lab_protokol/_bog/_sinov_sorov/_sinov_turi`, `admin/laboratoriya/*` (LabKabinet, ProtokolForma, SinovSorovYubor), `functions/api/laboratoriya.ts`, `laboratoriya-natija`; **#845** (lab kompaniya protokol yuklaydi + lab stoli, ochiq).
- **Yuza:** veb; (b) dan keyin havola. **Token:** o'z faylini yuklash BEPUL (egasi qonuni); so'rov yuborish — so'rovchi pullik hujjat; xizmatlar katalogida joylashish BEPUL.
- **3 bosish:** havola «Sinov so'rovi» → [Protokol PDF yuklash] → [Yuborish].

### 3.12 Bank, moliyalashtiruvchi, sug'urta
- **Beradi:** kredit/kafolat/akkreditiv tasdig'i, polis. **Oladi:** shartnoma, F-2, qarz grafigi.
- **Hozir: M.** `t2_bux_bank_*` (4 RPC) — kompaniyaning O'Z bank ko'chirmasi importi, bank TOMON emas; `sugurta`, kafolat xati (bank garantiyasi) bo'yicha RPC=0.
- **Yuza:** faqat havola/PDF (taxmin: yaqin muddatda bank integratsiyasi yo'q). **Token:** bank uchun BEPUL; kafolat paketi yig'ish pullik.
- **3 bosish:** kafolat kartasi «muddati tugaydi» → [Yangilash] → [Fayl yuklash].

### 3.13 Uy xaridorlari, ijarachilar, notarius
- **Beradi:** bron, to'lov, shartnoma imzosi. **Oladi:** shaxmatka, narx, to'lov grafigi, topshirish/kafolat holati.
- **Hozir: P.** `t2_sotuv_*` (16: `sotuv_bitim_*`, `sotuv_bron_v1`, `sotuv_shaxmatka_v1`, `sotuv_mijozlar_v1`, `sotuv_tolov_yoz_v1`, `sotuv_grafik_saqla_v1`), `admin/sotuv/*` (Shaxmatka, Kanban, BitimKarta, Mijozlar; menyuda «Uy sotish»), `t2_nazorat_uy_v1`/`NazoratUy.tsx`. MISSING: xaridor o'z kabineti/havolasi, kafolat-defekt murojaati, notarius tomoni (xaridor ma'lumoti faqat sotuvchi tomonida — taxmin).
- **Yuza:** xaridor — faqat havola/QR + Telegram. **Token:** xaridor uchun BEPUL; sotuvchi shartnoma/grafik hujjatiga to'laydi.
- **3 bosish:** xaridor havolasi → to'lov grafigi → [Defekt haqida xabar + foto].

### 3.14 Ekspluatatsiya tashkiloti (UK/TSJ)
- **Beradi:** defekt arizasi, qabul akti. **Oladi:** topshirish paketi (as-built, pasportlar), kafolat shartlari.
- **Hozir: M** (`defekt`, `kafolat` tomon, `topshirish paketi` bo'yicha RPC=0; `t2_arxiv_*` — baza arxivi, obyekt arxivi emas). **Yuza:** havola + Telegram. **Token:** UK/TSJ uchun BEPUL; topshirish paketi pullik hujjat (pudratchi).
- **3 bosish:** defekt kartasi → [Foto] → [Pudratchiga yuborish].

### 3.15 Soliq, statistika, auditor
- **Beradi:** ESF holati, tekshiruv so'rovi. **Oladi:** ESF, hisobotlar, 1C jurnali.
- **Hozir: P.** `functions/didox-webhook.ts`, M#857 (1C ОСВ parseri + QURAI↔1C sverka), #858 (QQS/ESF holatlari), #859 (Forma №1/№2), `docs/architecture/BUXGALTERIYA_1C_ORNIGA.md`. MISSING: auditor tomoni (faqat-o'qish havola), statistika hisoboti.
- **Yuza:** sayt + Windows; auditor uchun havola. **Token:** hisobot hujjati pullik; auditor ko'rishi BEPUL.
- **3 bosish:** auditor havolasi → hisobot → [Izoh/Tasdiq].

### 3.16 Ichki rollar
- **Hozir: L/P.** Direktor: `BossDashboard.tsx`, `DirektorPult.tsx`, `t2_boss_dashboard_v1`, #852/#869 (pult). PTO/smetachi: smeta/F-2 (`t2_smeta_*` 41, `t2_f2_*` 29). Prorab/omborchi: `t2_hr_*`, ombor (M#736 Android). Buxgalter: `admin/buxgalteriya/*` + #855–#866. Kadr: `t2_hr_*` (14). Ta'minotchi: tender/buyurtma.
- **Yuza:** `RolBoshSahifa.tsx` (rolga mos bosh sahifa mavjud). **Token:** har harakat pullik (C).
- **3 bosish:** direktor: Telegram kunlik xulosa → [Pult] → [Qaror]; prorab: Telegram → [Fakt] → foto.

---

## 4. Domen holatlari (Master Roadmap «Domain status» jadvali bilan yangilangan solishtirish)

Roadmap (noyabr) holati → hozirgi main + ochiq PR dalili. «Yangilandi» = roadmap eskirgan.

| Domen | Roadmap | Hozir | Dalil |
|---|---|---|---|
| Tender/RFQ | PARTIAL | **P+** (UI + 23 RPC) | `t2_tender_*`, `admin/tender/*` (8 fayl) |
| Shartnoma | PARTIAL | P | `t2_shartnoma_*` (15) |
| O'zgartirish buyurtmasi / claim / RFI | MISSING | **M** | RPC=0 |
| Loyiha hujjatlari, chizma revizyasi | MISSING | **P (yangilandi)** | `t2_chizma_*` (13), `admin/loyihachi/*` |
| Transmittal | MISSING | M | RPC=0 |
| Grafik / baseline | MISSING | M/P | `t2_grafik_reja_v1`, `t2_grafik_sozlama` (smeta grafigi); `t2_smeta_baseline_*` — smeta bazasi, loyiha jadvali emas |
| Ta'minot PR→RFQ→PO→GRN | PARTIAL | P | `t2_buyurtma_*`, `t2_birja_*`, ombor; uzluksiz zanjir yo'q |
| Ombor | PARTIAL | P | `t2_ombor_*`, M#736 |
| Ijro (kunlik hisobot, M-29, AOSR) | PARTIAL | **P+ / L** | `t2_m29_*`, `t2_aosr_*` (#834 ochiq) |
| Sifat/xavfsizlik (inspeksiya, NCR, defekt, HSE) | MISSING | **P (yangilandi: inspeksiya)** / M (NCR, defekt, HSE) | `t2_nazorat_tekshiruv_*`; NCR/defekt/HSE=0 |
| Texnika, kadr (tabel, ish haqi) | PARTIAL | **P+** | `t2_hr_*` (14), #862 (ish haqi hujjatlari ochiq) |
| Moliya (F-2→faktura→to'lov, avans, retention) | PARTIAL | P+ | `t2_bux_*` (35), #856–#866 ochiq seriya; avans/retention entiteti — taxmin: hali yo'q |
| Topshirish, kafolat, arxiv | MISSING | **M** | §3.14 |
| Tomonlar kabinetlari | PARTIAL | P | `admin/zakazchik, loyihachi, nazorat, subpudratchi, yetkazuvchi, laboratoriya` |
| Mobil (prorab, ombor, haydovchi) | MISSING (F4) | P | Android ombor (M#736), oflayn (M#499/M#844); haydovchi kartasi yo'q |
| Bildirishnomalar | MISSING | **L (yangilandi)** | `t2_bildirishnoma*`, `t2_outbox*`, M#827, #831, #851 |
| Token/billing (roadmapda «Subscription» — endi TOKEN modeli, obuna emas) | MISSING | **L (yangilandi)** | `t2_tarif`, `t2_obuna`, `t2_token_*`, #854 |
| 1C/Didox | MISSING | P | `didox-webhook.ts`, M#857, #858 |

---

## 5. Tarmoq effekti

**Tamoyil (E1, E2, E3):** har tomon O'Z kompaniyasi (`t2_kompaniya`, shaxs bo'lsa `turi='shaxsiy'`) bilan kiradi; boshqalar bilan faqat `t2_tomon_aloqa` + `t2_tomon_grant` + shartnoma/obyekt doirasi orqali hujjat almashadi; ma'lumot yadroda bitta, tenant chegarasi RLS/RPC bilan.

**O'sish zanjirlari (kim kimni olib kiradi):**

| Olib kiruvchi | Olib kiriladigan | Mexanizm (hozir → kerak) |
|---|---|---|
| Buyurtmachi | pudratchilar, loyihachi, texnadzor | tender e'loni (`t2_tender_elon_v1`) → taklif havolasi (#840) → ro'yxatdan o'tish |
| Bosh pudratchi | subpudratchi, brigada, ustalar | `t2_tomon_taklif_v1`, `t2_ish_joyi_taklif*` → (b) havola-topshiriq |
| Bosh pudratchi | yetkazuvchilar, tashuvchi | RFQ/buyurtma → havola orqali bitta taklif (b) |
| Pudratchi | texnadzor, laboratoriya, davlat organi | AOSR imzo havolasi (b) — ro'yxatdan o'tmay, keyin taklif |
| Yetkazuvchi/dispetcher | haydovchi | reys havolasi/Telegram kartasi (b) |
| Sotuvchi (uy) | xaridor | shaxmatka/to'lov grafigi havolasi, defekt havolasi |
| Direksiya | butun obyekt tarmog'i | obyekt kanali (§7) |

**Tarmoq effekti hozir sust bo'lishining sabablari (dalilli):** (1) tashqi tomon uchun «bitta amal, ro'yxatdan o'tmasdan» yo'q — #853/#840 hali ochiq PR; (2) tomonlararo hujjat holati bir xil emas (taqdim/murojaat/topshiriq/izoh — 4 ta oqim, 4 ta ro'yxat); (3) «Sizdan kutilmoqda» yo'q, shuning uchun qabul qiluvchi qaytib kelish sababiga ega emas. **Kuchaytirish:** poydevor (a) + (b) (§11).

---

## 6. Majburiy dizayn qoidalari — audit natijasi

| # | Qoida | Hozir | Xulosa |
|---|---|---|---|
| 1 | Bitta yadro, ko'p oddiy yuza | Yadro bor (obyekt, hujjat, `t2_outbox`), lekin har tomon uchun alohida papka; `RolBoshSahifa.tsx` bor | P |
| 2 | Ish odamga keladi («Sizdan kutilmoqda») | `Bugun.tsx` (ichki), `topshiriqlar_v1`; barcha tomonlar bo'yicha yagona ro'yxat YO'Q | **M** → (a) |
| 3 | Bitta universal hujjat oqimi | P1–P5 primitivlar bor (E7), lekin holat nomlari har birida o'zicha; yagona «qoralama→yuborildi→ko'rildi→izoh→tasdiq→arxiv» ko'rinish YO'Q | P → (a) |
| 4 | Avval havola | `hm_havola_ol_v1`, `tomon_kod_qabul_v1`, #853, #840 (ochiq) | P → (b) |
| 5 | Kanal rolga mos | Telegram bot (M#804), Android/Windows, direktor pulti; haydovchi/prorab Telegram kartasi yo'q | P |
| 6 | Modullar sukut bo'yicha yopiq | `modullarim.ts`, `menyuRolYopiq.ts`, «Ko'proq» (qoshimcha/yana) bor | L (menyu darajasida) |
| 7 | Jarvis kirish eshigi | `t2_jarvis_*`, `ai-markaz`; amalga olib borish (deep-link) — taxmin: qisman | P |
| 8 | Bitta dizayn tizimi | `docs/dizayn/`, `SummaJuft`, `fz-*` klasslar; Compose paritet davom etmoqda (#822) | P |
| 9 | Murakkablik byudjeti (≤3 bosish) | o'lchanmagan; reliz oldidan «oddiy foydalanuvchi» testi yo'q | **M** (har bo'lak DoD ga qo'shiladi) |

Har «keyingi bo'lak» (§11) shu 9 qoidaga tekshiriladi; yangi funksiya qo'shilsa, bir yuza birlashtiriladi yoki yashiriladi.

---

## 7. Telegram metaforasi xaritasi

Model: **Suhbat (thread)** = obyekt, shartnoma, hujjat (akt, RFI, remark, buyurtma) · **Ishtirokchilar** = tomonlar (E2 ruxsatlari) · **Xabar** = hodisa/hujjat kartasi · **Tugmali karta** = amal (Imzolash/Tasdiqlash/Izoh/Rad) · **Qidiruv** = yagona · **Bot** = Jarvis · **Kanal** = direktor xulosasi / buyurtmachi obyekt holati / **tender** · **Tafsilot paneli** = smeta, F-2, P&L (tiyinigacha).

**Mavjud qismlar (yangi parallel tizim YO'Q):**

| Qism | Hozirgi holat | Dalil |
|---|---|---|
| `t2_outbox` (hodisa lentasi) | L, o'qish kursori bor | `t2_outbox`, `t2_outbox_kursor`, `t2_outbox_yoz`, `t2_outbox_ishlov_v1` |
| `t2_bildirishnoma` (o'qilmagan) | L | `t2_bildirishnomalar_v1`, `t2_bildirishnoma_oqildi_v1`; #851 obyekt filtri |
| Telegram bot | L (topshiriq, `/topshiriqlar`), yetkazish #831 ochiq | M#804, M#849, `t2_telegram_*` |
| AiHelper / Jarvis | L | `t2_jarvis_*`, `AiAgentlar`, `ai-markaz/*` |
| E7 primitivlar | L (P1, P4, P5), P2/P3 P | `t2_topshiriq*`, `t2_izoh*`, `t2_tomon_taqdim*`, `t2_tender_*`, `t2_buyurtma_*` |
| Palitra/qidiruv | L | `palitra:och` (AdminShell), `t2_hm_qidir_v1`, `t2_katalog_qidir` (E7 §2, taxmin: qisman) |

**Sahifalar → model (`frontend/src/admin/sahifalar` va kabinet papkalari):**

| Sahifa/papka | Modelda | Izoh |
|---|---|---|
| `Bugun.tsx`, `BugunBolimi.tsx`, `*Bugun.tsx` (Loyihachi/Subpudratchi/Yetkazuvchi) | **Suhbatlar ro'yxati + «Sizdan kutilmoqda»** | 4 ta alohida «Bugun» → bitta (a) |
| `zakazchik/TaqdimlarInbox`, `Murojaatlar`, `TolovXabarlari`, `QatorIzohlari` | **Karta** (taqdim, murojaat, to'lov, izoh) | tugmali kartaga aylanadi |
| `zakazchik/ObyektPortali`, `AosrTaqdimKorinish` | **Kanal** (obyekt holati) + tafsilot paneli | |
| `nazorat/TekshiruvForma`, `PredpisaniyaOgohlantirish`, `KorikPanellari` | **Karta** (remark, tekshiruv) | |
| `loyihachi/ChizmaReestri` | Suhbat (chizma) + **karta** (revizya) | |
| `subpudratchi/SubpudratBoshqaruv`, `sub-ui` | Suhbat (shartnoma/akt) + karta (sub-akt) | |
| `tender/*` (Sahifa, Tafsilot, TaklifForma, Taqqos) | **Kanal** (tender) + **tugmali karta** (taklif) + tafsilot (taqqos) | |
| `yuk-birjasi/*`, `yuk-tashish/HaydovchiSahifa` | Kanal (yuk e'loni) + karta (reys) | haydovchi uchun Telegram |
| `laboratoriya/*` | Karta (sinov so'rovi/protokol) | |
| `sotuv/*` | Suhbat (bitim) + tafsilot paneli (shaxmatka) | xaridor suhbatga havola bilan qo'shiladi |
| `F2*`, `Fakt*`, `Smeta*`, `Nakopitelniy*`, `F2Portfel` | **Tafsilot paneli** (kuch va aniqlik) | suhbat ichidan ochiladi |
| `Buxgalteriya.tsx`, `buxgalteriya/*`, `DebitorPanel`, `BossDashboard`, `DirektorPult` | Tafsilot paneli + **Kanal** (direktor kunlik xulosa) | |
| `hr/*` | Tafsilot paneli (ichki) | |
| `AiAgentlar`, `ai-markaz/*`, `AgentTakliflar` | **Bot** (Jarvis) | |
| `AkkauntMarkazi`, `Kompaniya*`, `SystemControl*`, `DbHajmPanel` | Sozlama (suhbat emas) | «Kompaniya» ish joyida qoladi |
| `bozor/*`, `participants/*`, `tomonlar/Kontragentlar` | Kanal (bozor), ishtirokchilar | §9 |
| `document-center/*` (`/admin/documents`) | Fayl lentasi + qidiruv | R2 |

**Bozor ↔ metafora:** tender = kanal (e'lon qiluvchi muallif); taklif = tugmali karta (Qabul/Rad/Savol); shartnoma tuzilgach tender suhbati avtomatik obyekt/shartnoma suhbatiga aylanadi (`t2_tender_golib_v2` → `t2_buyurtma_yarat_v1` → shartnoma bog'lash; avtomatik suhbat ko'chishi — yangi, (b)-keyingi bo'lak).

---

## 8. Menyuni qisqartirish rejasi (~35 ikonka → rolga ko'ra ish joylari)

**Hozirgi holat (dalil):** `AdminShell.tsx` → `lib/nav/navReestr.ts` (`NAV_GURUHLAR`), `lib/reestr/sahifa.ts` (`SAHIFALAR`, ~81 `yol:` yozuvi), `lib/nav/ishJoyiMenyu.ts` + `lib/reestr/ishJoyi.ts` («Yangi menyu», `useYangiMenyu` — o'chirib-yoqiladigan opt-in), `lib/nav/menyuRolYopiq.ts`, `KUNDALIK_ISHLAR` (7 kundalik ish). `ISH_JOYI_META`: **Bugun, Obyekt, Hujjatlar, Ta'minot, Moliya, Tomonlar, Kompaniya** + Uy sotish (modul) + Platforma (superadmin). `TASHQI_ROLLAR = buyurtmachi, inspektor, pudratchi, kuzatuvchi` uchun alohida tashqi menyu mavjud.

**Reja (3 qadam, yangi sahifa yozilmaydi):**
1. «Yangi menyu»ni SUKUT qilish (hozir opt-in); eski guruhli sidebar faqat superadmin va «Boshqa joydan» ichida.
2. Rol → ish joylari (har rolda ko'rinadigan eng ko'pi 3–5 band):

| Rol | Ko'rinadigan ish joylari | Bosh ekran |
|---|---|---|
| Direktor | Bugun (kunlik xulosa), Moliya, Obyekt | `DirektorPult` + «Sizdan kutilmoqda» |
| PTO/smetachi | Bugun, Obyekt, Hujjatlar | Bugun → F-2 navbati |
| Buxgalter | Bugun, Moliya | Moliya |
| Prorab/omborchi | Bugun (mobil/Telegram birinchi) | Fakt/ombor |
| Ta'minotchi | Bugun, Ta'minot (tender, buyurtma) | Ta'minot |
| Kadr | Bugun, Kompaniya (HR) | HR |
| Tashqi tomonlar (buyurtmachi, texnadzor, loyihachi, lab, yetkazuvchi, haydovchi) | **Faqat «Sizdan kutilmoqda» + o'z obyektlari** (3–5 amal); menyu yo'q | (a)/(b) |

3. «Tomonlar» va «Hujjatlar» ish joylari suhbatlar ro'yxatiga (a) birlashadi (`TaqdimlarInbox`, `Murojaatlar`, `NazoratUy`, `TolovXabarlari`, 4 ta «Bugun» → bitta). Reestr `SAHIFALAR` dan faqat `ishJoyi`/`tashqiAsosiy` maydonlari o'zgaradi; `reestr.golden.test.ts` yangilanadi. Maqsad: oddiy a'zoda ≤7 yon band, ≤3 bosishda asosiy vazifa.

---

## 9. Markaz / bozor o'lchovi

Egasi: QURAI hujjat almashish joyigina emas, ISH TOPISH joyi ham — quruvchi, buyurtmachi, loyihachi, logist, oddiy yuk mashina haydovchisi; bitta odamdan kompaniyagacha.

| Yo'nalish | Hozirgi holat (dalil) | Holat | Kim to'laydi / bepul | Tarmoq o'sishi | Metafora |
|---|---|---|---|---|---|
| **Tender/buyurtmalar** | `t2_birja_rfq`, `_rfq_qator`, `_rfq_oluvchi`, `_taklif`, `_taklif_qator`; `t2_royxat_sorov` (onboarding emas, zayavka — `20260905120000`); `t2_tender_*` (23 RPC: elon, taklif_ber, golib_v2, savol_ber, taqqos/tahlil, raund); `t2_buyurtma_*` (6); UI `admin/tender/*` (8 fayl), `src/tender/`, `functions/api/tender-p1.ts`, `tender-ochiq.ts`; E7 P2/P3 | P (kod katta, tomon kirishi yo'q) | e'lon qilish — e'lon qiluvchi tokenli; ko'rish, savol berish BEPUL; **taklif berish tokenli** | buyurtmachi → pudratchi/sub/loyihachi (havola (b) bilan ro'yxatdan o'tmay ko'rish) | **Kanal** + **taklif = tugmali karta** |
| **Profillar** (haydovchi, usta, mexanik, loyihachi, brigada, kompaniya) | `t2_mutaxassis_profil`, `t2_bz_profil`, `t2_kompaniya_faoliyat`, `t2_yonalish`; `mutaxassis.ts`; E7 §1–2 (`t2_shaxs_yonalish`, `t2_katalog_qidir_v1` — repo migratsiyalarida shu nomli jadval/RPC topilmadi: taxmin, rejada) | P | profil va qidirish BEPUL; kontakt ochish tokenli | profil → tenderda ko'rinish → havola | Ishtirokchi kartasi |
| **Reyting** (faqat yakunlangan hujjatdan) | `t2_baho`, `t2_tender_baho`, `t2_yb_baho`, RPC `t2_tender_baho_ber_v1`, `t2_yb_yuk_baho_v1`, `t2_yb_tashuvchi_baho_v1`; E7 §2 qoidasi (`manba_jadval/manba_id` unique) | P (3 ta alohida baho jadvali — birlashtirish kerak) | BEPUL (yaxshi reyting tarmoq signali) | yakunlangan ish → ko'rinadigan reyting | Profil kartasi |
| **Xizmatlar katalogi** (texnika ijarasi, laboratoriya, logistika, loyihalash) | `t2_xizmat_taklif` (jadval), `t2_lab_sinov_turi`, `t2_yb_tashuvchi`; ijara/loyihalash katalogi — RPC=0 | P/M | joylashish BEPUL; kontakt/taklif tokenli | lab/ijarachi → quruvchi qidiruvi | Kanal-katalog |
| **Yuk birjasi** | `t2_yb_*` (40 RPC, 15 jadval: yuk, tashuvchi, bron, taklif, dalil, nizo, tolov), `admin/yuk-birjasi/*`, `HaydovchiSahifa`, `functions/api/yuk-tashish.ts`, A10 (t·km) transport #850/#830; E6 F3b | P (UI jadval-forma; haydovchi/Telegram yuzasi yo'q — taxmin, `BOZOR_TENDER_LOGISTIKA.md` 12.11 holatiga ko'ra) | haydovchi uchun reys topish BEPUL; yuk e'lon/kontakt ochish tokenli | dispetcher → haydovchi (Telegram havola) | Kanal (yuk) + karta (reys) |
| **Material narxlari** | `t2_narx_*` (15 RPC), `functions/api/narx-katalog.ts`, `narx-katalog-nashr.ts`; B qarori (choraklik katalog); #806/#812/#818 (narx dinamikasi, ochiq); birja takliflari (`t2_birja_taklif`) | P | narx ko'rish katalogi BEPUL (asosiy qism); narx indeksi/prognoz tokenli | yetkazuvchi taklifi → narx kuzatuvi → pudratchiga signal | Kanal (narx lentasi) |

**Qoidalar:** bozor ham «bitta yadro» (§6 #1): alohida bozor tizimi emas — tender/buyurtma P2/P3 primitivlari; shartnoma tuzilgach suhbat obyektga ulanadi; reyting faqat QURAI'da yakunlangan hujjatdan, soxta reyting yo'q (NULL = baho yo'q, E7).

---

## 10. Monetizatsiya matritsasi

Egasi C qarorlari doirasida (o'zgartirilmaydi): har amal pullik; narx QQS bilan ko'rsatiladi; trial har akkauntga bir marta; referal foydalanuvchidan foydalanuvchiga; refund faqat tizim xatosi isbotlanganda; qoida hamma uchun bitta (C14). Mexanizm mavjud (yangi daftar KERAK EMAS): `t2_token_harakat` (faqat INSERT), `t2_token_sarfla_v1`, `t2_token_narx` (qatorlar), preview→tasdiq (TOKEN_EKOTIZIM §4); #854 (kvitansiya, QQS, bonus bir marta). Narx raqamlari bu hujjatda YO'Q — egasi belgilaydi.

| # | Tomon | Nima uchun to'laydi (token: amal/katak/hujjat) | Bepul ilmoq (tarmoqqa kirish) | Kim kimni olib kiradi |
|---|---|---|---|---|
| 1 | Buyurtmachi | tender e'loni, rasmiy hujjat paketi | kabinet, ko'rish, javob/qaror, obyekt kanali | → pudratchilar, loyihachi, texnadzor |
| 2 | Bosh pudratchi | F-2/AOSR/paket (hujjat/katak), tender e'loni, imzo | sinov bonusi (bir marta), fakt kiritish | → sub, yetkazuvchi, texnadzor, lab |
| 3 | Sub/brigada | o'z akti (hujjat), taklif berish | topshiriq qabuli, foto yuklash | → ustalar, brigadir |
| 4 | Loyihachi | revizya/transmittal paketi, tender taklifi | chizma qabul/ko'rish, RFI javobi | → o'z sub-loyihachilari |
| 5 | Texnadzor | — (qonuniy majburiy) | imzolash/remark BEPUL | → buyurtmachini o'z ishiga |
| 6 | Davlat organi | — | BEPUL (faqat havola) | — |
| 7 | Kommunal | — | BEPUL | — |
| 8 | Yetkazuvchi | taklif berish, kontakt ochish | profil, qidirish, buyurtmani qabul qilish | → o'z mijozlari (qurilish kompaniyalari) |
| 9 | Haydovchi/tashuvchi | kontakt ochish (kam) | reys topish/qabul, Telegram | → boshqa haydovchilar (referal) |
| 10 | Texnika ijarasi | taklif berish | ro'yxatga turish | → quruvchilar |
| 11 | Laboratoriya | tizim PDF/reestri yasasa | o'z faylini yuklash (egasi qonuni), katalogda turish | → quruvchilar |
| 12 | Bank/sug'urta | — | BEPUL | — |
| 13 | Xaridor | — | BEPUL (kabinet/havola) | sotuvchi → xaridor |
| 14 | UK/TSJ | — | BEPUL | pudratchi → UK |
| 15 | Auditor | — | ko'rish BEPUL | buxgalter → auditor |
| 16 | Ichki | har harakat (C): hujjat, AI (provayder×ustama), imzo | sinov bonusi | referal (foydalanuvchi→foydalanuvchi) |

**Bozor bilan bog'lanish (§9):** profil va qidirish bepul; **taklif berish va kontakt ochish tokenli**; tender e'loni e'lon qiluvchi to'laydi; qabul qiluvchi hech qachon to'lamaydi (zakazchik tomoni o'sishi to'xtamasin). **Taxmin / egasi tasdig'i kerak:** (i) yetkazuvchi taklifining narxi va bir tender uchun taklif limiti; (ii) reys kontaktini ochish narxi haydovchi uchun nolga yaqin bo'lishi; (iii) «bepul takror» (`meta.xesh`) qoidasi taklif qayta yuborishda; (iv) referal bonus miqdori — C bo'yicha bor, miqdor ochiq (TOKEN_EKOTIZIM §10 savol 9, 12).

---

## 11. Keyingi 10 bo'lak

Tartib: 1–7 inspektor belgilagan (tadqiqot §6 + §8 va shu audit bilan mos), 8–10 audit va tadqiqot asosida tanlandi (turli tomonlar). Mezon: (1) tarmoqqa yangi tomon olib kiradi, (2) Navoiy obyektlarida darhol foyda. Har bo'lak = eng kichik vertikal: migratsiya + rollback + contract test + BFF/ruxsat + UI + i18n; sayt birinchi, so'ng Android va Windows paritet (yoki mobil keyingi bo'lak). **Daromad modeli: faqat TOKEN (har amal/katak pullik, QQS bilan, obuna YO'Q)** — tadqiqotdagi «obuna» so'zlari (§6 ning 6, 8, 10) token deb o'qiladi.

**Baza hajmi** (Free 500 MB, hozir 498 MB): backfill YO'Q, issiq jadvalga trigger YO'Q, fayl R2'da. Baho — **taxmin** (qator × o'rtacha bayt, 1 yilgi o'sish, ~50 kompaniya / ~1000 foydalanuvchi). Har bo'lak o'qish-modeli (RPC/view) bilan boshlanadi; yangi jadval faqat zarur bo'lganda; umumiy byudjet `docs/architecture/SUPABASE_DIETA_2026-11.md` va #848 (baza tozalash) bilan kelishiladi.

| # | Bo'lak | Tomon(lar) | Eng kichik vertikal (mavjud ustiga) | Navoiy foydasi | Baza bahosi |
|---|---|---|---|---|---|
| **1 (a)** | **Poydevor: «Sizdan kutilmoqda» + suhbatlar ro'yxati + tugmali kartalar (bitta hujjat oqimi)** | 16, keyin hamma | `t2_kutilmoqda_v1` (faqat o'qish: `t2_outbox`/`t2_bildirishnoma`/`t2_topshiriq`/`t2_tomon_murojaat`/`t2_tomon_taqdim`/`t2_izoh` UNION, ruxsat `t2_tomon_ruxsat_bor`) + kichik kursor jadvali `t2_suhbat_oqilgan`; holat adapteri (qoralama→yuborildi→ko'rildi→izoh→tasdiq→arxiv) mavjud RPC'larga TEGMASDAN; BFF `kutilmoqda.ts`; tugmalar mavjud RPC'larni chaqiradi (`t2_tomon_qaror_v1`, `t2_topshiriq_otish_v1`, `t2_imzo_*`); i18n; contract test (tenant izolyatsiyasi, takror `operation_id`) | PTO/direktor: F-2, remark, to'lov, topshiriq bitta ro'yxatda | ≤1–2 MB/yil (eskirgan kursor 90 kundan keyin tozalanadi) |
| **2 (b)** | **Poydevor: havola orqali tashqi imzo / bitta amal (C4)** | 5, 11, 1, 8, 9, 13 | `t2_havola_amal` (token xeshi, amal turi, doira, muddat, bir/ko'p martalik) — kichik jadval; `hm_havola_ol_v1`, #853 (`/tekshir/:kod`, C4), #840 (taklif havolasi) ustiga; BFF rate limit; bitta ekran: imzo / foto / tasdiq; QR, Telegram deep-link; keyin «ro'yxatdan o'tish» taklifi; contract test (muddat, qayta ishlatish, boshqa tenant) | texnadzor va buyurtmachi imzosi | ≤2–3 MB/yil (eskirganlar tozalanadi) |
| 3 | **AOSR + foto/GPS dalil + laboratoriya protokoli** | 5, 11, 2, 1 | `t2_aosr_*`, `t2_aosr_foto`, `functions/api/foto-dalil.ts`, `t2_lab_*`, #834, #845; AOSR kartasi (a) da, imzo (b) orqali; GPS — foto metadatasi `meta jsonb` ichida (taxmin: alohida ustun kerak emas; soxta koordinata yo'q, NULL = yo'q); protokol PDF R2'da | Navoiy AOSR + lab protokoli, F-2 uchun ijro dalili | ~1–3 MB/yil (taxmin; fayl R2'da) |
| 4 | **F-2 «qizil bayroq» tekshiruvi + buyurtmachi ko'rinishi** | 1, 2, 15, 5 | mavjud: `t2_nazorat_f2_tekshiruv_v1`, `t2_f2_tekshiruv_ruxsat`, `F2TekshiringRoyxat.tsx`, `F2MoslashHisoboti.tsx`, #823 (`t2_pto_nazorat_v1`); kerak: qoida to'plami (hajm>fakt, narxsiz qator, dublikat, storno) → karta (a) ga; yangi jadval YO'Q (qoida `t2_nazorat_sozlama`) | F-2 ↔ direksiya sverkasi, A2 storno reestrda | ~0–1 MB |
| 5 | **Subpudrat/brigada kunlik fakt (telefon/ovoz) → sub-akt → to'lov holati** | 3, 2 | `t2_sub_*` (11), `t2_fakt_yoz`, `functions/api/ombor-ovoz.ts` uslubidagi ovoz; M#804 Telegram kartasi; brigadir (b) havola bilan; E1 `t2_brigada` faqat kerak bo'lsa | obyekt subpudratchilari aktlari | ~1–2 MB/yil |
| 6 | **Hub: material RFQ → taklif → buyurtma → GRN (M-29, ESF)** | 8, 9, 2, 16 | `t2_birja_rfq*`, `t2_tender_*`, `t2_buyurtma_*`, `t2_m29_*`, #858 (ESF), #806/#812 (narx kuzatuvi); tender = kanal, taklif = tugmali karta; yetkazuvchi (b) havola bilan; narx lentasi (B qarori: choraklik katalog) | beton/PGS/armatura narx va prixod | ~2–4 MB/yil (taxmin; 10k GRN qator × ~200 B) |
| 7 | **Hub: yuk va texnika buyurtmasi + haydovchi havolasi/Telegram (t·km, A10)** | 9, 10, 2 | `t2_yb_*` (40 RPC), `t2_tr_*`, #850/#830; haydovchi Telegram kartasi (M#804 uslubi); texnika ijarasi `t2_xizmat_taklif` + `t2_tr_mashina_saqla_v1`; yangi tur = `t2_yonalish`/`t2_primitiv_tur` qatori | karyer/beton/shcheben tashish, ekskavator ijarasi | ~1–3 MB/yil |
| 8 | **To'lov zanjiri paneli + buyurtmachi obyekt kanali** (kutilayotgan to'lovlar, kechikish; direksiya kunlik xulosa) | 1, 2, 3, 8, 12 | `t2_tomon_tolov_qaror_v1`, `t2_bux_*`, `t2_boss_dashboard_v1`, #852/#866; kanal kartasi; Telegram #831; narxlash — token (obuna emas) | Direksiya (ДКС) sverka/to'lov, qarzdorlar | ~0–1 MB |
| 9 | **Profil + hujjatdan reyting + tender radar** (yagona reyting read-model) | hamma, 1, 2, 3, 4 | `t2_mutaxassis_profil`, `t2_bz_profil`, 3 baho jadvali (`t2_baho`, `t2_tender_baho`, `t2_yb_baho`) read-model orqali, JADVALLARNI BIRLASHTIRMASDAN; reyting faqat yakunlangan hujjatdan (NULL = baho yo'q); tender kanali; shartnoma tuzilgach suhbat obyektga ko'chadi | subpudrat tanlash | ~2–4 MB/yil |
| 10 | **Xaridor kanali + nuqson/kafolat + UK raqamli pasport** | 13, 14, 2 | `t2_sotuv_*` (xaridor havolasi, to'lov grafigi) + defekt = P4 izoh turi (`t2_primitiv_tur`), kafolat muddati; yangi jadval YO'Q; (b) havola; keyin «Shaffof qurilish» eksport paketi (tadqiqot §6/9) | Navoiy uy sotish/topshirish (agar modul yoqilgan) | ~1–2 MB/yil |

**Poydevor (a) va (b) reja:**
- **(a):** adapter RPC (faqat o'qish) → sayt suhbatlar ro'yxati → bitta tugmali karta komponenti (`fz-*`) → Android → Windows (Compose paritet, #822) → 4 ta «Bugun» sahifasini bittaga birlashtirish. DoD: ≥5 manba turi bitta ro'yxatda, 3 bosish testi, mavjud sahifalar ishlaydi.
- **(b):** `t2_havola_amal` + BFF → AOSR imzo (C4) → foto/protokol yuklash → tasdiq → Telegram deep-link va QR → ro'yxatdan o'tish taklifi (#840). DoD: tashqi tomon akkauntsiz amalni bajaradi; muddat/qayta ishlatish/tenant testlari yashil.

**Backlog (10 dan keyin):** davlat tomoni (ruxsatnoma/ekspertiza muddat kuzatuvi, RFI/transmittal — P5/P4 turlari), bank kafolati (12), kommunal TU (7), o'zgartirish buyurtmasi/claim, grafik/baseline, HSE/NCR, narx dinamikasi pereraschet kartasi (#806–#818 tugagach).

---

## 12. Ochiq savollar / taxminlar

1. «Yangi menyu»ni sukut qilish — UI sozlamasi, schema o'zgarishi yo'q (taxmin: egasi qarori shart emas).
2. Taklif berish/kontakt ochish narxi va limitlari — egasi belgilaydi (TOKEN_EKOTIZIM §10).
3. Tashqi imzo (b): shaxsni tasdiqlash usuli (Telegram kodi vs SMS — SMS pullik, E1/E7 ⚠ egasi tasdig'i). Imzoning huquqiy kuchi — §13.1.
4. Hujjatdagi «taxmin» belgilari (haydovchi Telegram kartasi, `t2_brigada`, `t2_katalog_qidir_v1`, xizmat katalogi ishlatilmaganligi) kod yoki prod bilan keyingi PR'da tasdiqlanadi.
5. Ochiq PR raqamlari (#831, #834, #840, #845, #851, #853–#866) 04.12 holati; merge bo'lsa, holat L ga o'zgaradi.

---

## 13. Tashqi tadqiqot bilan solishtirish

Manba: `QURILISH_MUAMMOLAR_TADQIQOT_2026-12.md` (inspektor, 04.12; §1 top-15, §5, §6, §8). Web-qidiruv bu auditda qilinmadi; tadqiqot raqamlari shu fayldan, `[F]` belgisi bilan u yerda manbalangan.

**Qoida:** tadqiqotdagi `[T]` (taxmin) va «tekshirilsin» joylari FAKT sifatida ishlatilmadi (jumladan to'lashga tayyorlik UZS/oy diapazonlari, konversiya 10–20%, birinchi quriladigan bozor tartibi). Tuzatish: tadqiqot §6 ning 6, 8, 10-bandlaridagi «obuna» → **token** (C1).

**Mos keladigan xulosalar (audit ↔ tadqiqot):**
- Eng ko'p tomonni birlashtiradigan muammo — «bitta haqiqat manbai yo'qligi» (tadqiqot §1 xulosa, #9) = audit §6 qoida 2–3 (yagona «Sizdan kutilmoqda» va yagona hujjat oqimi): poydevor (a).
- Tarmoq effekti: GP bitta suhbatga 8–15 tashqi tomonni bepul havola bilan qo'shadi (tadqiqot §5) = audit §5 va poydevor (b).
- Qog'ozdagi ish/priписки (#2) va yashirin ishlar/AOSR (#8) → bo'lak 3 va 4; to'lov kechikishi (#1) → bo'lak 8; yetkazish/M-29 (#13) → bo'lak 6; narx o'zgarishi (#3) → backlog/#806–#818.
- Audit bo'shliqlari (davlat 6, kommunal 7, UK 14, bank 12) tadqiqotda ham «drayver/uzoq» rolida; ular birinchi 10 ga kirmadi (faqat havola (b) orqali yengil kirish, bo'lak 10 — UK).

**Farqlar va qaror:**
| Mavzu | Tadqiqot | Bu audit | Izoh |
|---|---|---|---|
| Bo'lak tartibi | 1 inbox, 2 havola, 3 AOSR, 4 F-2 flag, 5 sub fakt, 6 pul oqimi, 7 material zanjiri, 8 narx dinamikasi, 9 Shaffof qurilish, 10 xaridor+UK | 1–7 inspektor tartibi (hub 6–7: material RFQ, yuk/texnika); 8 to'lov zanjiri (tadqiqot 6), 9 profil/reyting/tender radar (tadqiqot §8: 13–14), 10 xaridor+UK (tadqiqot 10) | narx dinamikasi (tadqiqot 8) #806–#818 ochiq PR'lar tugaguncha backlog; «Shaffof qurilish» eksporti bo'lak 10 dan keyin |
| Bozor tartibi | haydovchi/texnika va material RFQ birinchi, keyin ish topish va tender `[T]` | material RFQ (6), yuk/texnika (7), tender radar/profil (9) | tartib `[T]` — taxmin sifatida; mavjud kod (`t2_tender_*` 23 RPC) tender uchun eng yaqin; bo'lak 9 o'zgarishi mumkin |
| Daromad | obuna (UK, bo'lak 6/8/10) | faqat token | C1 |
| Narx diapazonlari | UZS/oy `[T]` | ishlatilmadi | egasi belgilaydi |

### 13.1 Huquqiy tekshiruv kutayotganlar (fakt emas — keyingi bo'lakda blokerlar)

1. **ERI / ONE-ID imzosining qonuniy kuchi** (tadqiqot §6 «xavflar», lex.uz matnlari to'liq o'qilmagan): QURAI imzosi (`t2_imzo_*`, C4 qat'iy tekshiruv, #853) va tashqi tomon havolasi (b) hujjat sifatida qanday kuchga ega — tekshirilmagan. (b) bo'lagining TA'MINOTI shu javobsiz «ichki tasdiq» sifatida ishlaydi; «qonuniy imzo» deb e'lon qilinmaydi.
2. **xarid.uzex.uz ma'lumotlarini qayta ishlatish** (tadqiqot §8.1/8.6): tender radar (bo'lak 9) va material narx lentasi (6) uchun uchinchi tomon ma'lumotidan foydalanish huquqi/ommaviy oferta/skreyping cheklovlari — tekshirilmagan; shu javobgacha tashqi manba ma'lumoti QURAI'ga yuklanmaydi (faqat QURAI ichidagi RFQ/takliflar).
3. Tadqiqotdagi qolgan `[T]` huquqiy masalalar (me'yoriy iqtiboslar «tekshirilsin»): ShNQ/KMK iqtiboslari, texnik shartlar muddati, mehnat xavfsizligi hisobotlari — ushbu auditda ishlatilmadi.
4. Shaxsiy ma'lumot (xaridor, haydovchi, ishchi): saqlash va uchinchi tomonga ko'rsatish qoidalari — alohida huquqiy ko'rik (taxmin: «Shaxsiy ma'lumotlar to'g'risida» qonun talablari).
