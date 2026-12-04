# Buyurtmachi va nazorat tomoni: joriy holat (2026-12-05)

Tomonlar:
- buyurtmachi, ya'ni investor, davlat buyurtmachisi va direksiya, 7 bo'limi bilan;
- texnadzor;
- laboratoriya;
- davlat organlari;
- «Shaffof qurilish».

Asos:
- `EKOTIZIM_EGASI_QARORLARI_2026-12-05.md` (#877). U V3 dan ustun.
- `EKOTIZIM_ARXITEKTURA_V3.md` §3.5, §6.4, §7 (S2, S3, S4, S10, S11).

Manba: `origin/main` `67df6baed` va ochiq PR'lar #834, #845, #853. Sahifa faqat dalil beradi. Fayl yo'llari repo ildizidan, migratsiyalar `supabase/migrations/` ichida.

Holat belgilari:
- **bor**: vazifa ishlaydi, buyurtmachi unga yetib boradi.
- **qisman**: mexanizm bor, lekin buyurtmachiga yopiq yoki chala.
- **yo'q**: vazifa yo'q.

Bosish soni kirishdan boshlab baholangan.

## 0. Umumiy cheklovlar (har bo'limga ta'sir qiladi)

- **Bo'lim tushunchasi yo'q.** Buyurtmachi xodimining roli `t2_azolik.rol` dan olinadi: boss, rahbar, pto, bugalter, kuzatuvchi, buyurtmachi va boshqalar (`docs/architecture/ekotizim/E1_TOMON_MODELI.md:105`). `lavozim` faqat obyekt imzochisida bor (`20261111500000_t2_obyekt_imzochi_v1.sql:55`). «Direksiya» faqat hujjatlarda uchraydi.
- **Tomon amaliga rol ruxsati** (`_t2_tomon_rol_ok`, `20261214990000_t2_tomon_rol_murojaat_tiklash_v1.sql:3-12`):
  - `qaror`: boss, rahbar, director, admin, buyurtmachi, inspektor.
  - `murojaat`: bulardan tashqari loyihachi va pto ham.
  - Natija: buyurtmachining **buxgalteri** to'lov xabarini yoza olmaydi va qaror chiqara olmaydi.
- **`buyurtmachi` rolining ruxsatlari**: `company.read, project.read, object.read, document.read, financial.read` (`20261216800000_t2_ruxsat_yadro_rollar_v1.acceptance.sql:68`). Unda `procurement.*`, `accounting.*`, `financial.write` yo'q.
- **Grant katalogi** (`20261106200000_t2_tomon_aloqa_v1.sql:32-42`): obyekt_holat, shartnoma_xulosa, f2, hujjat, aosr, remark, grafik, tolov_holati, foto, fakt, lab_natija, sub_akt.
  - `smeta` resursi **yo'q**, shuning uchun buyurtmachi pudratchi smetasini ko'ra olmaydi.
  - `remark` granti nofaol (`:38`).
- **Kirish sahifasi**: boss/rahbar `RolBoshSahifa` ga tushadi, kabinetga emas (`frontend/src/App.tsx:190-192`). Bu buyurtmachi rahbariga +1 bosish.

## 1. Buyurtmachi: bo'limlar va vazifalar

| Bo'lim | Vazifa | Holat | Bosish | Dalil (yuza → RPC) | Yetishmaydi |
|---|---|---|---|---|---|
| Rahbariyat | Portfel: shartnoma, smeta, F-2, F-3, to'langan, qarz | bor | 1–2 | `/admin/zakazchik` (`BugunBolimi.tsx:65-73`, `ZakazchikKabinet.tsx:88-131`) → `t2_zakazchik_bugun_v1` (`20261214000000:81-135`) | Raqamlar pudratchi bergan grant bilan cheklangan |
| Rahbariyat | Obyekt holati | bor | 2 | `/admin/zakazchik/obyekt/:aloqa/:obyekt` (`ObyektPortali.tsx:57-110`) → `t2_zakazchik_obyektlar_v2` | — |
| Rahbariyat | F-2, F-3, AOSR bo'yicha qaror | bor | 3 | `ZakazchikKabinet.tsx:40` → `TaqdimlarInbox.tsx:119` → `t2_tomon_qaror_v1` | Telegram'da bir bosishli tasdiq yo'q: `[Tasdiqlash]` faqat `hujjat.tasdiq_kutmoqda` uchun (`functions/_shared/telegram-tugma.ts:47`). Qaror imzoga bog'lanmagan |
| Rahbariyat | Texnadzor tayinlash (o'z xodimi yoki yollangan) | bor | 1–2 | `NazoratTayinlash.tsx` → `t2_nazorat_tayinlash_v1`, `t2_tomon_vakolat_ber_v1` (`20261218300000:174,204`) | — |
| Rahbariyat | Oylik hisobot yoki digest | qisman | 2 | Excel, token `hujjat` (`BugunBolimi.tsx:51-57`) | Push digest yo'q. Buyurtmachi tomonidagi F-2 tasdig'i `t2_outbox` ga yozilmaydi (`EKOTIZIM_ILOVALAR_V1.md:13`) |
| Rahbariyat | Pudratchilar va grantlar | qisman | 2 | `/admin/kontragentlar` (`sahifa.ts:124`) → `t2_tomon_grant_*` | `buyurtmachi` rolida menyu yo'q (RAHBARIYAT, financial.write yoki ICHKI_ISH kerak) |
| Texnik nazorat | Obyektda tekshiruv: chek-list, foto, avtomatik predpisaniya | bor | 3 | `/admin/nazorat/tekshiruv` (`TekshiruvForma.tsx`) → `t2_nazorat_tekshiruv_yoz_v1` (`20261214100000:135`) | GPS yo'q (`admin/nazorat` da `gps`/`latitude` topilmadi) |
| Texnik nazorat | AOSR qabuli: dalil (protokol, foto), keyin qabul, tuzatish yoki rad | bor | 3–4 | `TaqdimlarInbox.tsx:84` (`AosrDalillari`) → `t2_nazorat_aosr_korik_v1`, `t2_nazorat_qaror_v1` | Ochiq remark tasdiqni to'smaydi (#834 qo'shadi). Imzo yo'q |
| Texnik nazorat | Predpisaniya: berish, tuzatish fotosi, yopish | bor | 3 | `/admin/murojaatlar?yangi=predpisaniya` → `t2_tomon_murojaat_*` (`20261106240000`) | — |
| Texnik nazorat | F-2 tekshiruvi («qizil bayroq»: akt_yoq, akt_kutmoqda, hajm_oshgan) | qisman | 3 | `TaqdimlarInbox.tsx:85` → `KorikPanellari.tsx:67` → `t2_nazorat_f2_tekshiruv_v1` | Bayroq faqat taqdim ichida. Portfel yoki obyekt kesimi yo'q. Smeta bilan solishtirilmaydi |
| PTO / smeta ekspertizasi | Pudratchi smetasini ko'rish | yo'q | — | `obyekt-paket.ts:54-59` faqat o'z kompaniyasiga ochiq | `smeta` grant resursi yo'q |
| PTO / smeta ekspertizasi | Yuborilgan F-2 qatorlarini ko'rish | bor | 3 | `TaqdimlarInbox.tsx:87-100` → `t2_tomon_taqdim_tafsilot_v1` (snapshot va xesh) | — |
| PTO / smeta ekspertizasi | Qatorga izoh va javob sikli | bor | 4 | `QatorIzohlari.tsx` → `t2_izoh_yoz_v1`, `t2_izoh_hal_v1` (`20261108100000`) | 3 bosishdan ko'p |
| PTO / smeta ekspertizasi | F-2 ni smeta yoki shartnoma limiti bilan solishtirish, narx tekshiruvi | yo'q | — | `/admin/narx-tekshiruv` ichki (`sahifa.ts:104`) | Buyurtmachi uchun yo'q |
| PTO / smeta ekspertizasi | O'zgarish yoki qo'shimcha ish so'rovi, ekspertiza izohi | qisman | 3–4 | `ObyektSorovlari.tsx` → `t2_tomon_murojaat_yarat_v1`. Zanjir: `ekspertiza_javob` (`HujjatAylanish.tsx:37`) | Izoh smeta qatoriga bog'lanmagan |
| Tender komissiyasi | Tender yaratish, e'lon | qisman | 3–4 | `/admin/tender` (`TenderSahifa.tsx`) → `t2_tender_saqla_v1`, `t2_tender_otish_v1` (`20261122000200:228,340`) | `procurement.*` kerak, `buyurtmachi` rolida yo'q. «Bosh pudrat» turi yo'q (`20261108000000:348-354`) |
| Tender komissiyasi | Takliflarni yig'ish: yopiq, savol-javob, raund | bor | — | Ochiq `/tender` (`functions/api/tender-ochiq.ts`) → `t2_tender_taklif_v2`, `savol_ber`, `raund` | — |
| Tender komissiyasi | Takliflarni solishtirish (narx 60, muddat 20, reyting 20) | bor | 3 | `TenderTaqqos.tsx:126` → `t2_tender_baholash_saqla_v1` (`:545`) | Yaratish bilan bir xil ruxsat to'sig'i |
| Tender komissiyasi | G'olib → shartnoma va quruvchi aloqasi | qisman | 4–5 | `t2_tender_golib_v2` (`:587`) `t2_buyurtma` yaratadi | G'olib → `t2_tomon_aloqa`/shartnoma qadami yo'q (`EKOTIZIM_ILOVALAR_V1.md:126`) |
| Tender komissiyasi | Loyihachi tanlash | yo'q | — | Faqat `loyihalash` tender turi bor (`20261108000000:353`) | Loyihachi oqimi va mezonlari yo'q |
| Tender komissiyasi | Quruvchi profili va reytingi | qisman | — | `t2_tender_yetkazuvchilar_v1` (`t2_baho` o'rtachasi), `t2_reyting_baho` (`20261216500000`) | Profil va portfel yo'q (litsenziya, o'tgan obyektlar) |
| Tender komissiyasi | Tender bayonnomasi | bor | 3 | `TenderOchiqBoshqaruv.tsx:136` → `t2_tn_bayonnoma_v1` (token `hujjat`) | — |
| Moliya | Pudratchiga qarz (F-3 − to'langan) | bor | 1 | `BugunBolimi.tsx:128-131` → `t2_zakazchik_bugun_v1` | `tolov_holati` granti bo'lmasa NULL |
| Moliya | To'lovni qayd etish → pudratchi tasdiqlaydi | qisman | 2–3 | `TolovXabarlari.tsx` → `t2_zakazchik_tolov_yoz_v1`, `t2_tomon_tolov_qaror_v1` (`20261214000000:138-220`) | Buxgalter `qaror` ro'yxatida emas |
| Moliya | Akt-sverka | qisman | 3–4 | `/admin/buxgalteriya` (`SverkaTomon.tsx`) → `t2_bux_sverka_v1` (`20261216220000`) | Kabinetdan havola yo'q. `accounting.*` va module.erp kerak |
| Moliya | Ichki to'lov tasdig'i, byudjet va reja | yo'q | — | Faqat portfel ustunlari bor | Byudjet, limit va to'lov grafigi yo'q |
| Yuridik | Shartnomalar reestri (raqam, summa, %) | qisman | 2 | `ZakazchikKabinet.tsx:124-126`, `ObyektPortali.tsx:76-82` → grant `shartnoma_xulosa` | Faqat xulosa |
| Yuridik | Shartnoma kartasi, DS va fayllar | yo'q | — | `t2_shartnoma_hujjat_*_v1` faqat o'z kompaniyasiga ochiq (`20261203000900:42-105`). `/admin/shartnoma-liniya` ichki (`sahifa.ts:120`) | Qarshi tomon uchun o'qish yo'li yo'q |
| Yuridik | Xat, talabnoma, ogohlantirish reestri | bor | 3 | `/admin/hujjat-aylanish` → `t2_xat_yubor_v1`, `t2_xat_qabul_v1` (`20261127000000:109-112`) | — |
| Yuridik | Pretenziya, jarima, DS kelishuvi oqimi | yo'q | — | `EKOTIZIM_QAMROV_2026-12.md:78` | — |
| Ekspluatatsiyaga qabul | Yakuniy qabul dalolatnomasi (KS-11/KS-14 turi) | yo'q | — | Jadval va RPC yo'q (`EKOTIZIM_QAMROV_2026-12.md:229-230`) | — |
| Ekspluatatsiyaga qabul | Ijro hujjatlari paketi buyurtmachiga | qisman | — | `functions/api/hujjat-paket.ts:1-9` faqat o'z kompaniyasiga. Yuborish UI faqat f2/aosr (`ZakazchigaYuborish.tsx:20`) | Paket buyurtmachiga bormaydi |
| Ekspluatatsiyaga qabul | Qabul qilingan AOSR arxivi | bor | 2–3 | `TaqdimlarInbox.tsx:169` (holat `qabul`) | — |
| Ekspluatatsiyaga qabul | Nuqson ro'yxati, kafolat muddati, obyekt pasporti | yo'q | — | Faqat remark va predpisaniya bor. `kafolat` faqat tender bahosida uchraydi (`20261122000200:70`) | — |

## 2. Texnadzor, laboratoriya, davlat, Shaffof

| Tomon | Vazifa | Holat | Bosish | Dalil | Yetishmaydi |
|---|---|---|---|---|---|
| Texnadzor | AOSR imzolash: havola → hujjat → [Imzolash] | qisman | 3–4 | `/admin/nazorat` → taqdim → [Qabul]. Mobil: `feature/nazorat/NazoratScreen.kt` | Hisobsiz kirish yo'q: `/tekshiruv/:token` sessiya talab qiladi (`tekshiruv/TekshiruvPanel.tsx:6`). Qaror va `t2_imzo_yoz_v1` bog'lanmagan |
| Texnadzor | Imzolangan hujjatlar reestri (obyekt kesimida) | qisman | — | Faqat shaxsiy ro'yxat: `/admin/imzo?bolim=mening` | Obyekt reestri yo'q |
| Laboratoriya | Sinov so'roviga javob | bor | ~3 | `/admin/laboratoriya` → `ProtokolForma` → `t2_lab_sorov_natija_v1` (`20261214500000`) | Hisobsiz havola yo'q: hisob va `aloqa` kerak |
| Laboratoriya | Protokolni AOSR'ga bog'lash | bor | — | `t2_lab_sinov_sorov.aosr_id`, `_t2_lab_aosr_holat` (`20261214500000:82,154`) | Namuna QR va lab imzosi yo'q |
| Davlat | Faqat o'qish paneli, ruxsatnoma muddati | yo'q | — | Faqat izlar bor: `inspeksiya` vakolati (`20261218300000:215`) va `/ulash/:kod` | Panel va profil yo'q |
| Shaffof qurilish | Yuklash paketi (S11) | yo'q | — | Faqat backlog (`EKOTIZIM_QAMROV_2026-12.md:435`). Yaqin qism: `hujjat-paket.ts` | Format va API yo'q (V3 §6.6) |
| Hammasi | ERI, ya'ni 2-daraja imzo (S10) | yo'q | — | `usul` ustunida `'eri'` qiymati bor, lekin ishlatilmaydi (`20261218000000:46`). UI «ERI emas» deydi (`Imzo.tsx:151`) | E-IMZO yo'q |

## 3. Ochiq PR'lar (tungi poezd, 05.12 01:07)

- **#834**:
  - `NazoratAosrStoli.tsx` (`/admin/nazorat/aosr`), `AosrQamrov.tsx`, `AosrRemarklar.tsx`.
  - `t2_f2_aosr_qamrov_v1`, `t2_aosr_dalil_v1`, `t2_aosr_remark_*`, `t2_aosr_qayta_yubor_v1`, `t2_nazorat_aosr_stol_v1`.
  - Qo'riqchi `_t2_aosr_tasdiq_qorovul` (`AOSR_REMARK_OCHIQ`).
- **#845**:
  - `LabStol.tsx`, `LabProtokolYuklash.tsx`, `AosrLabPaneli.tsx`.
  - `t2_lab_protokol_yukla_v1`, `t2_lab_stol_v1`, `t2_aosr_lab_v1`.
  - Qo'riqchiga `AOSR_LAB_MOS_EMAS` va `AOSR_LAB_KUTILMOQDA` qo'shiladi.
- **#853**:
  - Ochiq `/tekshir/:kod`.
  - C4: boshqa kompaniya nomidan imzo taqiqi.
  - ERI yo'q.

Mobil:
- Androidda faqat texnadzor inbox, `f2_tekshiruv` va `nazorat_qaror` bor (`core/data/Nazorat.kt:63-80`).
- Windows (Compose) ilovasida bu tomonlar uchun ekran yo'q.

## 4. Platformadan (Q1–Q3) so'rovlar

| # | Nima | Qatlam | Bo'lak |
|---|---|---|---|
| P1 | `t2_havola_amal_*` va `havola-amal.ts`. Amallar: imzo, tasdiq, protokol_yuklash | Q2+Q3 | S2 |
| P2 | Tomon qarori (`t2_tomon_qaror_v1`, `t2_nazorat_qaror_v1`) → `t2_imzo_*` va operativ tasdiq | Q2 | S2/S3 |
| P3 | `t2_kutilmoqda_v1` da tomon kartalari: taqdim, predpisaniya, lab so'rovi, F-2 bayrog'i | Q2+Q3 | S1/S4 |
| P4 | Telegram'da `tomon.taqdim` uchun [Tasdiq]/[Rad] tugmalari | Q3 | S4 |
| P5 | `t2_aosr_foto_biriktir_v1` ga `meta jsonb` (GPS) | Q2 | S3 |
| P6 | Lab namuna QR: `t2_havola_amal` ning «ko'rish» turi | Q2 | S3 |
| P7 | `t2_nazorat_f2_tekshiruv_v1` ning portfel kesimi | Q2 | S4 |
| P8 | Tomon roli ma'lumotnomasi: buyurtmachi_davlat, direksiya, inspeksiya, ekspertiza | Q1 | S4 |
| P9 | Obyekt kesimidagi imzo reestri | Q2 | S3 |
| P10 | Buyurtmachi bo'limlari (E1 ustida): rol yoki bo'lim → ruxsat to'plami. Masalan, buxgalter `tolov` amaliga, tender komissiyasi `procurement.*` ga | Q1 | — |
| P11 | `smeta` grant resursi va pudratchi smetasining faqat o'qish ko'rinishi; F-2 ↔ smeta farqi | Q1+Q2 | S4 |
| P12 | Tender g'olibi → `t2_tomon_aloqa` va shartnoma; tender turlari `bosh_pudrat`, `loyihalash` (loyihachi tanlash) | Q2 | S13 |
| P13 | Qarshi tomon uchun shartnoma va DS fayllarini o'qish (grant `shartnoma_hujjat`) | Q2 | — |
| P14 | Ijro paketi va yakuniy qabul dalolatnomasi taqdim resursi sifatida; nuqson = P4 izoh turi, kafolat muddati | Q2 | S14 |

## 5. Pullik amal kodlari (egasi qarori §1.4, sukut narxi 0, `tasdiqlanmagan`)

Hozir `t2_token_narx` jadvalida faqat quyidagi kodlar bor: smeta_import, f2_import, katalog_import, f2_qoralama, hujjat, f2_hujjat, ai_kirish, ai_chiqish, hujjat_xotira, hujjat_trafik.
- Tender bayonnomasi ham, kabinet hisoboti ham `hujjat` kodi bilan yechiladi.
- Imzo `hujjat` ni imzolovchi kompaniyadan yechadi (`functions/api/imzo.ts:212`).

Kerakli yangi kodlar:

| Kod | Kim to'laydi | Qayerda yechiladi |
|---|---|---|
| `buyurtmachi_nazorat_panel` | buyurtmachi | portfel paneli; obyekt-oy uchun |
| `buyurtmachi_hisobot` | buyurtmachi | kabinet Excel hisoboti (hozir `hujjat`) |
| `f2_tekshiruv` | buyurtmachi | F-2 qizil bayroq tekshiruvi (`t2_nazorat_f2_tekshiruv_v1`) |
| `tender_elon` | buyurtmachi | tender e'loni (`t2_tender_otish_v1` → e'lon) |
| `tender_bayonnoma` | buyurtmachi | bayonnoma (hozir `hujjat`) |
| `pudratchi_tanlash` | buyurtmachi | g'olibni tanlash va quruvchi/loyihachi bilan aloqa ochish |
| `profil_korish` | buyurtmachi | quruvchi yoki loyihachi profili va reytingini ochish |
| `lab_buyurtma_olish` | laboratoriya | QURAI orqali sinov so'rovini qabul qilish |
| `lab_protokol` | laboratoriya | protokol topshirish (`t2_lab_sorov_natija_v1`, `t2_lab_protokol_yukla_v1`) |
| `texnadzor_shartnoma` | texnadzor | vakolat yoki shartnoma olish (`t2_tomon_vakolat_ber_v1`) |
| `texnadzor_hisobot` | texnadzor | nazorat hisoboti (jurnal eksporti) |
| `eri_imzo_sorov` | so'rovchi | ERI so'rovi (S10) |
| `shaffof_eksport` | quruvchi yoki buyurtmachi | Shaffof qurilish paketi (S11) |

Davlat organlari o'z vositalari uchun to'lamaydi (egasi qarori §1.3).
