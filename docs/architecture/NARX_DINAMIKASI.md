# NARX DINAMIKASI — resurs narxlari vaqt bo'yicha (dizayn V1)

Holat: DIZAYN · 2026-12-03 · Claude · kod va migratsiya YO'Q (faqat shu hujjat). Prodga hech narsa yozilmagan.
Bog'liq: `SMETA_CONST_KORREKTIROVKA.md`, `CONTROL_SIGNAL_ENGINE_V1.md`, `docs/governance/CONSTITUTION.md`, `AGENTS.md` §2b/§2c/§6.

## 0. Muammo (egasi, 2026-12-03)
«Qurilish bugun boshlansa va 4 yil davom etsa, materiallar va hamma resurslar narxi o'zgarib turadi, lekin bizda bu faqat smetadagi narxlar bilan ishlayapti. Bu katta kamchilik.»

Qisqa javob: tizim narxning **bitta suratini** biladi (smeta narxi). **Vaqt o'qi** (shu resurs 2026-Q1 da qancha, 2027-Q3 da qancha), **haqiqiy xarid narxi** va **shartnomadagi narx o'zgarishi shartlari** yo'q. Quyida: nima bor (§1), nima yo'q (§1.3), qanday qo'shamiz (§2–§8).

---

## 1. AUDIT (2026-12-03, `origin/main` @ cea67aee; prod faqat `sql_oqish`, READ ONLY)

### 1.1. Narx hozir qayerda saqlanadi

| Qatlam | Joyi | Holat (prod o'lchovi) | Vaqt o'qi? |
|---|---|---|---|
| Smeta qatori narxi | `t2_qator.narx` (+`kod`,`birlik`,`kat`; tur `rs/mat/ob/bl`) | faol 87 793 resurs/ob qatori, 81 813 ida narx bor; `kod` deyarli to'liq (МАШ 37 789/37 790, МАТ 25 007/25 078). **4 802 ta noyob (kod,birlik)**, 36 obyekt | Yo'q — bitta narx |
| Asl smeta muhri | `t2_smeta_revision` (seq 0 = asl, jsonb snapshot), `t2_qator_muhr` (dizayn: `SMETA_CONST_KORREKTIROVKA.md`) | 31 revision | Faqat smeta tuzatishlari, bozor emas |
| F2 qatorida narx | `t2_akt_qator`: `baseline_narx` (A, muzlatilgan), `narx`/`certified_unit_price` (B), `actual_narx` (C, haqiqiy), `narx_manba`, `basis_approved_price_snapshot` | 73 381 qator: `baseline_narx` 57 442; **`actual_narx` = 0; `basis_approved_price_snapshot` = 0** | A/B/C ajratilgan, lekin C hech qachon to'ldirilmagan |
| Narx protokoli (kelishilgan narx) | `t2_price_basis` + `t2_price_basis_line` (`approved_price`, `valid_from`, `valid_to`, `eski_narx`); `t2_price_basis_resolve_v1(qator_id, sana)`; F2 yaratishda `current_date` bo'yicha | 1 protokol (holat `bekor`), 21 qator | **Bor** (valid_from/to) — lekin qator darajasida, qo'lda, resurs kaliti bo'yicha emas |
| Narx dalili | `t2_narx_manba`(+`_qator`), `t2_narx_dalil` (smeta qatori ↔ manba pozitsiyasi, ikkala narx snapshot) | manba 1, manba_qator 0 (platforma katalogi R2 ga chiqarilgan), dalil 0 | Manbada `sana/yil/kvartal` bor, lekin dalil bir martalik |
| Platforma narx katalogi | R2 `narx-katalog/677dbac888ba440f` (213 691 qator; `yil`,`kvartal`,`hudud`,`nds_holati`,`narx_varianti`), `lib/narx-katalog/*` | o'qish tayyor; `CatalogMigration PRICE` = Construct-2 bazasi, 20 706 qator (`KOD,KODM,CENA,TRANSP`), **sanasiz bitta baza** | Kvartal nashrlari bor (R2), PRICE bazasi — yo'q |
| Kompaniya narx sanasi | `t2_narx_sana` (nom, birlik, **sana**, narx, manba) — migratsiya `20260925130000_t2_narx_sana_qosh_v1` | **0 qator** — g'oya bor, ishlatilmaydi | Mo'ljallangan, bo'sh |
| Obyekt narxi | `t2_narx` (obyekt, nom_key, narx, `belgilangan`) | 0 qator | Yo'q |
| Tajriba | `t2_narx_tanlov_tajriba` | 1 qator | Yo'q |
| MCP | `narx_tuzat` (qatorning narxini yozadi), `narx_manba_royxat`/`narx_manba` (`t2_narx_manba_yoz_v1`) | ishlaydi | Faqat joriy qiymat |

### 1.2. Hisoblar narxni qanday ishlatadi
- **`pereraschet`** (MCP + `lib/pereraschet-yagona.ts`): bu **narx qayta hisobi EMAS**. 2026-11-14 dan u slichitelniy modeli: `(fakt hajm − tasdiqlangan F-2 hajm) × F-2 birlik narxi` (`doplataSumma`). Narx har doim F-2 dagi narx. Ya'ni «narx farqi» (`BandTur.narx_farqi`) faqat hajmsiz summa farqini bildiradi, bozor narxi o'zgarishini emas. Smeta tuzatish: `t2_smeta_ozgarish` → revision.
- **F2**: narx = smeta narxi yoki tasdiqlangan protokol narxi (`t2_price_basis_resolve_v1(qator, current_date)`); tasdiqlangan F2 muzlaydi (`ROLE_TRUST_MODEL` §5). Narx o'zgarsa — «yangi baza» (qo'lda).
- **Transport**: smeta qatoriga 3 usulda (`transport_belgila`), narx smetaniki; bozor yoqilg'i narxi (`t2_tr_yoqilgi_narx`) alohida mexanizm.
- **Ombor/prixod/M-29**: `t2_sklad_harakat` 9 103 prixod + 1 rasxod, 2025-01-03…2026-11-18; **`narx` ustuni bor, lekin 0 qatorda to'ldirilgan**; `t2_ombor_narx_keyin` (keyin kiritilgan narx) 0; `t2_faktura` 0; `t2_xarajat` 0. Ya'ni **haqiqiy xarid narxi tizimda yo'q**.
- **Rentabellik**: `t2_pul_tahlil_v1` (smeta vs F2 × kategoriya, xarajat bilan), `tender-oferta.ts`; Navoiyuran R0–R5 rejasi (IDEA_INBOX 2026-12-01: R1 «material indeksi» qo'lda, R2 narxlar reestri, R3 ssenariy/sezgirlik). Hammasi **bitta sana** va qo'lda parametr.
- **Shartnoma**: `t2_shartnoma` (summa, nds, asosiy/turi), `t2_shartnoma_ds` (qo'shimcha kelishuv summasi). **Narx o'zgarishi sharti (eskalatsiya, indeks, qat'iy narx) uchun maydon yo'q.**
- **Tezlik naqshi**: `t2_obyekt_kesh` (39 qator, paket jsonb) + statement-darajali «iflos» triggerlar + pg_cron (`20261214400000_t2_direktor_pult_kesh_v1`) — qayta ishlatiladi.
- **Hajm**: DB 491 MB / 500 MB. `t2_qator` 112 MB, `t2_ozgarish` 9,9 MB, `t2_sklad_harakat` 6,3 MB.

### 1.3. Kamchilik (nima yo'q)
1. Resurs narxining **vaqt qatori yo'q** (kod+birlik+hudud+sana). `t2_narx_sana` bor, bo'sh.
2. Haqiqiy xarid narxi **ushlanmaydi** (`sklad_harakat.narx`, `akt_qator.actual_narx`, faktura — hammasi bo'sh).
3. «Smeta narxi» va «joriy narx» **bir-biriga qarshi qo'yilmaydi**; qolgan ish (smeta − F2) joriy narxda **qayta baholanmaydi**.
4. Rasmiy/ichki **indeks** tushunchasi yo'q (R1 da faqat «material indeksi» qo'lda parametr).
5. Shartnoma narx-o'zgarish sharti saqlanmaydi → kim narx o'sishini ko'tarishi noma'lum.
6. Rahbar/Jarvis «narx oshsa foyda qancha kamayadi?» savoliga javob bera olmaydi.

---

## 2. O'zbekiston amaliyoti — NOANIQLIKLAR (uydirmaymiz)
Ichki internet qidiruvi (2026-12-03) O'zbekiston hujjatini **topmadi** (faqat RF Minstroy `ИФ/…` choraklik indekslari va Qozog'iston НДЦС РК topildi — ular O'zbekistonga qo'llanmaydi). Shuning uchun quyidagilar **tasdiqlanmagan**:

| Savol | Holat | Kim aniqlaydi |
|---|---|---|
| O'zbekistonda rasmiy choraklik/oylik «qurilish narxlari indekslari» (resurs guruhi/hudud bo'yicha) bormi, kim nashr etadi, qayerda | NOMA'LUM | Egasi/PTO (norma bo'yicha: `normativ` agenti) |
| ShNQ resurs usuli: joriy narxlarda qayta hisob tartibi (qaysi resurslar, qaysi sanadan) | NOMA'LUM (katalog nashrlari R2 da kvartal bilan; qoida matni tekshirilmagan) | `normativ` agenti + egasi |
| Davlat buyurtmasida (tender/budjet) narxni qayta ko'rish chegarasi va tartibi | NOMA'LUM | Shartnoma/DS matnlari |
| Material qiymati o'zgarganda ustama (накладные/плановые накопления) qaysi bazaga hisoblanadi (faqat ish haqiga yoki to'g'ri xarajatga) | NOMA'LUM — hozir `t2_nakrutka_koef` kategoriya bo'yicha | PTO + egasi |
| Subpudratchi/ta'minotchi bilan shartnomalardagi «qat'iy narx» / «indeksli» bandlar | Shartnoma matniga bog'liq | Shartnomalar (`shartnoma-yozishma` agenti) |

**Dizayn shunday qurilganki, bu savollarga javob kelguncha ham foydali bo'ladi:** indeks manbai ixtiyoriy (bo'sh bo'lishi mumkin); asosiy manba — **haqiqiy kuzatuvlar** (prixod/faktura/KP/katalog nashri). Hech qaysi indeks qiymati yoki chegara (masalan «5% dan ko'p») egasi tasdig'isiz kodga yozilmaydi.

---

## 3. Ma'lumot modeli

Tamoyil: **mavjud uch narsani qayta ishlatamiz** (qator narxi = «smeta narxi», `t2_price_basis` = kelishilgan narx, R2 katalog = kvartal nashrlari) va ularning ustiga **bitta siyrak (sparse) kuzatuv jadvali** qo'shamiz. Parallel «narx tizimi» yaratilmaydi (§6 domen qoidasi, 3-band).

### 3.1. Narx qatlamlari (nomlar qat'iy)
| Qatlam | Ma'nosi | Manba |
|---|---|---|
| **Baza (smeta) narxi** | Smeta tuzilgan paytdagi narx, MUZLATILGAN | `t2_qator.narx` + `t2_smeta_revision` seq 0..N (o'zgarmaydi) |
| **Shartnoma narxi** | F2 da tasdiqlanadigan narx (smeta yoki protokol) | `t2_price_basis_line`, `t2_akt_qator.certified_unit_price` (o'zgarmaydi) |
| **Joriy (bozor) narx** | Resursning shu sanadagi kuzatilgan narxi | **YANGI** `t2_narx_kuzatuv` |
| **Haqiqiy xarid narxi** | Biz aslida to'lagan (prixod/faktura) | `t2_sklad_harakat.narx` / `t2_faktura` → kuzatuv (`manba_tur='prixod'`) |
| **Taxminiy (indeks)** | Baza narx × indeks nisbati — faqat kuzatuv yo'q bo'lsa, «TAXMINIY» deb | **YANGI** `t2_narx_indeks` (ixtiyoriy) |

### 3.2. Yangi jadvallar (faqat additiv; migratsiya fayllari F1–F3 da)
**`t2_narx_kuzatuv`** — resurs narxi kuzatuvi (append-only, siyrak: faqat narx o'zgargan yoki yangi manba kelganda yoziladi).
| Ustun | Izoh |
|---|---|
| `id`, `kompaniya_id`, `operation_id uuid unique`, `kim`, `yaratildi` | konstitutsiya: tenant, idempotentlik, aktor |
| `resurs_kod_key`, `birlik_key`, `nom_key` | kalit = `kod_key` (bo'lmasa `nom_key`) + `birlik_key` (`t2_narx_manba_qator` kalit qoidasi qayta ishlatiladi; 4 802 noyob kalit) |
| `kat` | МАТ/ЧЕЛ/МАШ/ОБ/… |
| `hudud` | region (NULL = hudud noma'lum) |
| `sana date` | narx amal qilgan sana (kuzatuv sanasi, kiritilgan sana EMAS) |
| `narx numeric NOT NULL check (narx >= 0)` | **QQS siz**, birlikka. Narx noma'lum bo'lsa — qator YOZILMAYDI (NULL ≠ 0) |
| `nds_holati` | `nds_siz`/`nds_bilan`/`nomalum`; `nds_bilan` bo'lsa QQS siz narx ham alohida saqlanadi (`narx` har doim QQS siz; asl qiymat `narx_xom`) |
| `manba_tur` | `prixod` · `faktura` · `kp` · `katalog_nashr` · `protokol` · `qol` |
| `manba_id`, `manba_snapshot jsonb` | prixod: `harakat_id`; faktura/KP: `t2_narx_manba.id`; katalog: R2 `{revision,id,yil,kvartal}` snapshot (R2 qatori Supabase ga nusxalanmaydi — faqat ishlatilgan) |
| `ishonch` | `tasdiqlangan` (hujjat+inson) / `kuzatilgan` / `taxminiy` |
| `holat`, `versiya` | `faol`/`bekor` (o'chirish yo'q, bekor) |
Indekslar: `(kompaniya_id, resurs_kod_key, birlik_key, sana desc)`; unique `operation_id`.

**`t2_narx_davr`** — hosila (qayta hisoblanadi, manba emas): `(kompaniya_id, kalit, birlik_key, hudud, oy)` → `n, min, o'rtacha (hajm bo'yicha vaznli bo'lsa — hajm manbasi aniq), max, oxirgi_sana, oxirgi_narx`. Faqat kuzatuv bor oylar saqlanadi.

**`t2_narx_indeks`** (F3, ixtiyoriy) — `guruh` (kat yoki resurs guruhi), `hudud`, `davr` (oy/kvartal), `koef numeric` (baza davriga nisbatan; baza davr ustunda), `manba_tur` (`rasmiy` | `ichki`), `hujjat_ref`/`document_id`, `tasdiqladi`, `holat`. «Rasmiy» faqat egasi hujjatni biriktirganda; «ichki» — kompaniyaning o'z kuzatuvlaridan hisoblangan. **Hech qanday son oldindan to'ldirilmaydi.**

**`t2_shartnoma_narx_shart`** (F3) — shartnoma bo'yicha narx o'zgarishi sharti: `shartnoma_id`, `rejim` (`qat'iy` | `indeksli` | `fakt_boyicha` | `protokol` | `noma'lum` — **boshlang'ich qiymat `noma'lum`**), `chegara_foiz numeric NULL`, `davr_tur`, `formula_izoh`, `hujjat_band` (matn/bet), `tasdiqladi`. Shartnoma matnidan AI faqat nomzod taklif qiladi; yozish — inson tasdig'i.

**`t2_obyekt_narx_kesh`** (F4) — `t2_obyekt_kesh` naqshi: `(obyekt_id, hisob_sana)` → `paket jsonb` (jami + kat kesimi + top-N resurs), `iflos` belgisi triggerlari, pg_cron. Bitta obyekt ≈ 20–60 KB.

### 3.3. «Joriy narx» qanday aniqlanadi — `t2_narx_joriy_v1(kalit, birlik, hudud, sana)`
Ustuvorlik (birinchi topilgani; HAR DOIM manba va daraja qaytariladi):
1. **Protokol** (`t2_price_basis_resolve_v1`, `valid_from ≤ sana ≤ valid_to`) — shartnoma uchun majburiy qatlam (faqat qator darajasida).
2. **Haqiqiy xarid**: `prixod`/`faktura` kuzatuvi `sana − N kun` ichida (N — sozlama, egasi belgilaydi).
3. **KP / katalog nashri** (eng yaqin `sana`, hudud mos).
4. **Taxminiy**: baza narx × `indeks(sana)/indeks(baza_sana)` — faqat `t2_narx_indeks` bor bo'lsa, `ishonch='taxminiy'`.
5. Hech biri → **NULL** («noma'lum»), smeta narxi jimgina o'rniga qo'yilmaydi.
Qaytish: `{narx, manba_tur, manba_id, sana, ishonch}`. Kuzatuvlari yo'q resurs hisobotda «joriy narx noma'lum — smeta narxi bazada» deb alohida ko'rinadi.

---

## 4. Hisoblar (barchasi o'qiydi; smeta, F2, protokol O'ZGARMAYDI)
Kalit: mavjud yadro — `_t2_summa_paket_v1`/`lib/hisob-yadro` (ustama, QQS tartibi) **qayta yozilmaydi**; narx dinamikasi unga «narx o'rniga qo'yish» (override) sifatida kiradi.

| # | Hisob | Formula (resurs qatori `r`, faol versiya) | Izoh |
|---|---|---|---|
| H1 | Smeta @ baza | mavjud: `Σ hajm × narx` | o'zgarmaydi |
| H2 | Smeta @ sana X | `Σ hajm × joriy_narx(r, X)`; joriy noma'lum bo'lsa shu qator `narx` bilan (bazada) qoladi va **«taxminiy/noma'lum» hisoblagichi** bilan belgilanadi | ustamasiz Δ asosiy; ustamali Δ yadro orqali |
| H3 | **Qolgan ish narxi** | `Σ (smeta_hajm − f2_hajm)⁺ × (joriy − baza)` (`t2_qator_holat.smeta_hajm/f2_hajm`; manfiy qoldiq alohida) | «kutilayotgan o'sish» — asosiy rahbar raqami |
| H4 | Bajarilgan ish: F2 vs haqiqiy xarajat | `Σ f2_hajm × baza` (daromad) va `Σ fakt_hajm × haqiqiy_narx` (xarajat) — haqiqiy narx bor qatorlar uchun | `actual_narx` to'ldirilgach |
| H5 | Resurs bo'yicha «narx farqi» hisoboti | resurs: baza, joriy, Δ%, qolgan hajm, ΔSumma(ustamasiz), manba/daraja, oxirgi kuzatuv sanasi | Excel/ekran; narx farqi 3 xil: (a) bozor−smeta, (b) haqiqiy−F2, (c) protokol−smeta — **aralashtirilmaydi** |
| H6 | Prognoz (loyiha oxirigacha) | resurs yoki kat bo'yicha: ≥4 kuzatuv bo'lsa OLS chiziqli trend → qolgan hajm taqsimoti (hajm jadvali bo'lsa) bo'yicha; aks holda «ma'lumot yetarli emas» | **«PROGNOZ»** yorlig'i, diapazon (past/baza/yuqori), hech qachon `fakt` sifatida saqlanmaydi |
| H7 | Rentabellik ta'siri | daromad = shartnoma narxi bo'yicha F2+qolgan (o'zgarmas, agar `rejim ≠ indeksli`); xarajat = H4 + H3 asosida; `foyda_Δ = −(Δqolgan_xarajat) + eskalatsiya_kompensatsiya` (rejim `indeksli`/`protokol` bo'lsa va shart tasdiqlangan bo'lsa) | sezgirlik: «resurs/kat +X%» → foyda Δ (X — foydalanuvchi kiritadi, taxmin emas) |

**Ustama masalasi (§2 4-qator):** material narxi o'zgarganda ustama bazasi noma'lum. Shuning uchun: H2/H3 **ustamasiz** Δ ni asosiy qilib beradi; ustamali Δ `t2_nakrutka_koef` kategoriya koeffitsientlari bilan **«taxminiy»** yorlig'ida; egasi qoidani tasdiqlagach yorliq olinadi (§9, Q4).

**Pul qoidalari (qat'iy):**
- Narxlar QQS siz; QQS faqat alohida yorliq bilan, summa tartibi QQS → ustamali → ustamasiz faqat yadro orqali (AGENTS §2b, §6-7). `1.12`/`round(pul,2)` yozilmaydi.
- Har summa USTAMALI (asosiy) + ustamasiz (kichik); kategoriyasi noma'lum → «taxminiy (kat noma'lum: N)».
- NULL ≠ 0: kuzatuvsiz narx «noma'lum»; jami = ma'lumlarning yig'indisi + «N qator joriy narxsiz» belgisi (`narx-bildirishnoma` qoidasiga mos).
- Har raqam bosilsa — manba qatorlar (kuzatuv `manba_id`, hujjat/R2 snapshot) ochiladi.
- Hech narx/indeks/chegara egasi tasdig'isiz o'ylab topilmaydi; AI faqat nomzod taklif qiladi (Konstitutsiya «AI integrity»).
- Asl smeta, tasdiqlangan F2, protokol — o'zgarmaydi (muhr/CONST).

---

## 5. UI / MCP / Jarvis / Telegram

**Ekranlar** (`lib/reestr` da e'lon qilinadi, AGENTS §5):
1. **Obyekt sahifasi → «Narx dinamikasi»**: yuqorida 3 plitka — Smeta bazada · Joriy narxda (taxminiy belgisi bilan) · **Qolgan ish o'sishi (H3)**; jadval: resurs · baza · joriy · Δ% · qolgan hajm · ΔSumma · manba/sana; filtr: kat, «faqat tasdiqlangan manba», «narxi eskirgan (N kundan eski)». Resurs tarixi — mini grafik (kuzatuvlar + «PROGNOZ» punktir).
2. **Rahbar paneli**: bitta plitka «Narx xavfi» (obyektlar bo'yicha H3 ustamali + ustamasiz, top-3 resurs). Keshdan (§7).
3. **Prixod kiritish**: narx maydoni (hozir bo'sh) + «faktura/KP biriktirish»; narx kiritilganda kuzatuv avtomatik.
4. **Shartnoma sahifasi**: «Narx o'zgarishi sharti» bloki (rejim, chegara, band).
5. **Narx indekslari** (sozlamalar): jadval, hujjat biriktirish, «rasmiy/ichki» ajratish.

**MCP/Jarvis tool'lari** (o'qish — read; yozuvchilar `dry_run` bilan): `narx_dinamika(obyekt, sana?)`, `narx_tarix(resurs, davr?)`, `narx_sezgirlik(obyekt, resurs|kat, foiz)` — «sement narxi 10% oshsa foydamiz qancha kamayadi?» → `H7`: «qolgan sement hajmi × joriy narx × 10% = X (ustamasiz); shartnoma rejimi `noma'lum` bo'lgani uchun kompensatsiya hisobga olinmadi»; `narx_kuzatuv_yoz` (yozuvchi, operation_id). Jarvis javobida har son manba va «taxminiy/prognoz» yorlig'i bilan.

**Telegram/signal** (mavjud `t2_signal` + `bildirishnoma-yetkaz` — yangi kanal yaratilmaydi): signal turlari — (a) bitta resurs kuzatuvi oldingisidan egasi belgilagan chegaradan ko'p farq (chegara — sozlama, **boshlang'ich qiymat yo'q**, egasi kiritmaguncha signal o'chiq); (b) qolgan ish o'sishi (H3) obyekt smetasining egasi belgilagan foizidan oshdi; (c) joriy narxi `N` kundan eski, lekin hajmi katta resurs. Dedupe: resurs+oy bo'yicha bitta signal.

---

## 6. Domen qoidalari (AGENTS §6, 12 qator qisqartma)
Domen: narx/moliya (`t2_narx_*` prefiksi mavjud; `t2_narx_kuzatuv/_davr/_indeks`, `t2_shartnoma_narx_shart` — `domen.ts` ga sabab bilan). OTORITET: summa/ustama — `_t2_summa_paket_v1`; fakt — mavjud; ruxsat — `t2_role_permissions_v2` (yangi capability `narx.dinamika.read/yoz`). Nega mavjudlar yetmaydi: `t2_narx_sana` bo'sh va faqat nom/sana (hudud/manba/ishonch yo'q) — **F1 da `t2_narx_sana` ni kengaytirish yoki almashtirish qarori** (Q7); `t2_narx_dalil` smeta qatoriga bog'liq (resurs kalitiga emas); `t2_price_basis` — shartnoma narxi, bozor narxi emas. Yozuv: `operation_id` + `command_log`. Tenant + faol versiya (`versiya_holat='faol'`) hisobga olinadi.

---

## 7. Samaradorlik va saqlash byudjeti
Cheklov: **491/500 MB** — erkin joy ≈ 9 MB. Reja:
- **Siyrak saqlash.** Kuzatuv faqat o'zgarish/yangi manba bo'lganda: 4 802 kalit × o'rtacha 6 kuzatuv (4 yil) ≈ 29 000 qator × ~160 B (indeks bilan ~300 B) ≈ **~9 MB eng yomon**, odatda 1–3 MB (hammasi birdan kelmaydi). `t2_narx_davr` ≤ 30 000 qator ≈ 3 MB (faqat kuzatuvli oylar). Kesh ≈ 39 × 40 KB ≈ 1,6 MB. **Yig'indi ~5–14 MB — 9 MB zaxiraga sig'maydi.**
- Shuning uchun **F0-shart (egasi qarori):** (a) tarifni oshirish **yoki** (b) joy bo'shatish: `t2_ozgarish` (9,9 MB) arxivi → R2, `t2_sklad_harakat` `c11_*` ustunlari arxivi, `t2_qator` 112 MB dan «almashtirilgan» versiya qatorlarini R2 arxivga. Bu hujjat joy bo'shatishni **amalga oshirmaydi**, faqat F1 oldidan o'lchov talab qiladi.
- **Katalog nashrlari R2 da qoladi** (213 691 qator Supabase ga ko'chirilmaydi) — kuzatuvga faqat ishlatilgan qatorning snapshoti (manba_snapshot) yoziladi; kuzatuv `katalog_nashr` ga faqat «tasdiqlash/ishlatish» paytida.
- **Jonli og'ir hisob yo'q.** H2/H3/H5 — `t2_obyekt_narx_kesh` dan; «iflos» faqat `t2_qator`, kuzatuv, protokol, `t2_akt_qator` o'zgarganda (statement-darajali trigger, `t2_obyekt_kesh` naqshi); tunda to'liq qayta hisob.
- Byudjet (maqsad): obyekt «Narx dinamikasi» ekrani keshdan **< 300 ms** (server), birinchi to'ldirish < 2 s; Jarvis `narx_sezgirlik` < 1 s (kesh + ko'paytirish; DB qayta skan yo'q); kuzatuv yozish < 100 ms; kesh yangilash — pg_cron, obyekt boshiga ≤ 5 s (o'lchov F4 acceptance'da, `BEGIN…ROLLBACK`).
- Resurs tarixi so'rovi — indeksli (`kalit, birlik, sana desc`), `limit`, hech qachon `t2_qator` bo'ylab skan.

---

## 8. Bosqichlar (har biri alohida PR; faqat migratsiya FAYLLARI — qo'llash egasi qarori)

| # | Nomi | Mazmun | Tegadigan fayllar (asosiy) | Qabul testlari |
|---|---|---|---|---|
| **F0** | O'lchov va qarorlar | Prod hajm/zaxira o'lchovi, Q1–Q8 javoblari, normativ tekshiruv (§2) | faqat `docs/arxitektura/NARX_DINAMIKASI.md` (yangilash) | egasi savollarga javob berdi |
| **F1** | Yadro: kuzatuv + hosila + `t2_narx_joriy_v1` | `t2_narx_kuzatuv`, `t2_narx_davr`, yozish RPC (`t2_narx_kuzatuv_yoz_v1`, operation_id), `t2_narx_joriy_v1`, RLS/tenant, `.rollback.sql`, `.acceptance.sql` | `supabase/migrations/2027…_t2_narx_kuzatuv_v1*.sql`, `frontend/src/lib/narx-dinamika/{tiplar,joriy}.ts` (+test), `lib/reestr/domen.ts`, `domen-katalog.snapshot.json`, `frontend/src/lib/narx-dinamika/oracle.test.ts` | NULL≠0 (narxsiz kuzatuv rad), idempotent qayta yuborish, tenant izolyatsiya, ustuvorlik tartibi (5 holat), `t2_versiya_xabardorlik_audit_v1()` bo'sh |
| **F2** | Haqiqiy xarid narxi | prixodda narx kiritish (UI + MCP `taminot/ombor`), prixod/faktura → kuzatuv, `akt_qator.actual_narx` bog'lash (faqat tasdiqlangan manbadan), eski 9 103 prixod uchun «narx yo'q» ro'yxati (backfill YO'Q) | `frontend/src/admin/sahifalar/Ombor*`, `mcp/smeta-mcp/src/tools/ombor-m29.ts`, `…/taminot-smeta.ts`, yangi migratsiya `…_t2_prixod_narx_kuzatuv_v1.sql`, i18n qism fayli | prixod narx → kuzatuv yoziladi; narxsiz prixod kuzatuv yozmaydi; M-29 summalari o'zgarmaydi |
| **F3** | Indekslar + shartnoma shartlari | `t2_narx_indeks`, `t2_shartnoma_narx_shart` + sozlamalar ekrani, shartnoma sahifasida blok | yangi migratsiya `…_t2_narx_indeks_shart_v1.sql`, `frontend/src/admin/sahifalar/NarxIndeks*`, `…/Shartnoma*` (faqat blok), `mcp/…/tools/shartnoma-moliya.ts` | boshlang'ich `rejim='noma'lum'`; indeks bo'sh bo'lsa joriy narx taxminiy bermaydi; hujjatsiz «rasmiy» rad |
| **F4** | Hisob dvigateli + kesh | H2–H5, `t2_obyekt_narx_kesh` (+iflos triggerlar, cron), `t2_narx_dinamika_v1(obyekt, sana)` RPC; yadro orqali override | yangi migratsiya `…_t2_narx_dinamika_hisob_v1.sql`, `frontend/src/lib/narx-dinamika/hisob.ts` (+oracle test), `lib/hisob-yadro` (faqat override kirishi, kelishilgan) | smeta@baza = mavjud jami (tiyin); H3 qo'lda hisob bilan mos; tezlik byudjeti (`BEGIN…ROLLBACK`); keshsiz/iflos holatda ham to'g'ri |
| **F5** | UI | Obyekt «Narx dinamikasi», rahbar plitkasi, resurs tarixi grafigi, H5 Excel | `frontend/src/admin/sahifalar/NarxDinamika*.tsx`, `frontend/src/lib/reestr/*`, `i18n/lugat/qism/narx-dinamika.json`, `frontend/yangiliklar/*.json`, yangi Excel eksport | owner vertical smoke (CONSTITUTION release gate), 4 til, SummaJuft qoidasi |
| **F6** | MCP/Jarvis + signal + prognoz + rentabellik | `narx_dinamika/narx_tarix/narx_sezgirlik/narx_kuzatuv_yoz`, signal turlari (a–c), H6 prognoz, H7 sezgirlik, Navoiyuran R3/R5 bilan ulash | `mcp/smeta-mcp/src/tools/narx-dinamika.ts`, `frontend/functions/_shared/jarvis/*` (tool-registry), signal migratsiyasi, `lib/pul-tahlil.ts` (faqat chaqiruv) | Jarvis javobida manba+yorliq; chegarasiz signal yuborilmaydi; prognoz `fakt` sifatida yozilmaydi |

### 8.1. Parallel ishlash (fayl to'qnashuvisiz)
```
F0 (egasi) ─► F1 (yadro, yagona; imzo/tiplar muzlaydi)
                 ├─► [Guruh B — parallel, boshqa-boshqa agentlar]
                 │     F2 (ombor/prixod fayllari)
                 │     F3 (indeks/shartnoma fayllari)
                 │     F4 (hisob/kesh fayllari; F2/F3 ma'lumotisiz ham ishlaydi — joriy_v1 bo'sh qatlamlarni o'tkazadi)
                 └─► [Guruh C — F4 imzosi muzlagach, parallel]
                       F5 (UI fayllari) ∥ F6 (MCP/Jarvis/signal fayllari)
```
- B guruhi fayllari kesishmaydi: F2 = ombor/prixod + `ombor-m29.ts`; F3 = indeks sahifa + `shartnoma-moliya.ts`; F4 = faqat yangi `narx-dinamika` lib + migratsiya. Umumiy `domen.ts`/`domen-katalog.snapshot.json`/`reestr` — **faqat F1 va F5 tegadi**; F2/F3/F4 ularga o'z qatorini F1 da oldindan ajratilgan joydan qo'shadi (yoki F1 shu uchala domen yozuvini oldindan e'lon qiladi).
- Migratsiya vaqt tamg'alari F1 da band qilinadi (bir xil timestamp to'qnashuvi bo'lmasin).
- Har PR: `ops/ACTIVE_TASKS.json` da o'z `owns` ro'yxati.

---

## 9. Egasiga savollar (qisqa)
1. **Rasmiy indeks:** O'zbekistonda siz foydalanadigan choraklik/oylik narx indeksi bormi (kim chiqaradi)? Bor bo'lsa hujjat nusxasi; yo'q bo'lsa — faqat o'z kuzatuvlarimiz asosida ishlaymizmi?
2. **Shartnomalar:** hozirgi 6 shartnoma (Navoiyuran dahil) narx o'zgarishi bo'yicha nima deydi — qat'iy, indeksli, fakt bo'yicha? Qaysi biridan boshlaymiz?
3. **Haqiqiy narx manbai:** prixodda narx kim va qachon kiritadi (ombor/ta'minot/bux), faktura bilan birgami?
4. **Ustama:** material narxi oshganda ustama (накладные/плановые) qaysi bazaga o'zgaradi — PTO qoidasi yoki shartnoma sharti? (Shu vaqtgacha faqat ustamasiz Δ asosiy.)
5. **Chegaralar:** signal uchun «katta sakrash» foizi va «narx eskirdi» kunlari — qancha (biz taxmin qilmaymiz)?
6. **Hudud:** narxlar hudud bo'yicha ajratilsinmi (Navoiy/Toshkent) yoki bitta narx?
7. **`t2_narx_sana` (bo'sh):** kengaytirib `t2_narx_kuzatuv` ga aylantiramizmi yoki yangi jadval (tavsiya: yangi, sababi §6)?
8. **Joy:** 9 MB zaxira yetmaydi — tarif oshiriladimi yoki avval `t2_ozgarish`/versiya qatorlari arxivi (R2) qilinadimi?
