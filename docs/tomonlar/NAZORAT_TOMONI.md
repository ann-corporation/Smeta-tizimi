# Nazorat tomoni: joriy holat (2026-12-05)

Tomonlar: buyurtmachi (davlat buyurtmachisi, direksiya), texnadzor, laboratoriya, davlat organlari, «Shaffof qurilish».
Maqsad: `EKOTIZIM_ARXITEKTURA_V3.md` §2.2, §3.5, §6.4, §7 (S2, S3, S4, S10, S11).
Manba: `origin/main` `67df6baed`, hamda ochiq PR'lar #834, #845, #853. Sahifa faqat dalil beradi, reja emas. Yo'llar repo ildizidan.

## 1. Holat jadvali

| Tomon | Asosiy vazifa (V3 maqsadi) | Hozir main'da | Bosish (kirishdan) | Yetishmaydi |
|---|---|---|---|---|
| Buyurtmachi | F-2 tasdiqlash: Telegram kartasi → [Tasdiq], 1–2 bosish | `/admin/zakazchik` → «Qaror chiqarish» → `/admin/taqdimlar?id=` → [Qabul qilish]. Manba: `ZakazchikKabinet.tsx:40`, `TaqdimlarInbox.tsx:119`. RPC: `t2_tomon_qaror_v1` | ~3 | Telegram'da bir bosishli tasdiq yo'q: `[Tasdiqlash]` faqat `hujjat.tasdiq_kutmoqda` uchun (`functions/_shared/telegram-tugma.ts:47`). `tomon.*` xabari taqdimga emas, `/admin/murojaatlar` ga olib boradi (`lib/bildirishnoma-matn.ts:55`). Qarorda imzo yo'q. Direksiya yoki davlat buyurtmachisi profili yo'q: rol erkin matn (`20261106200000_t2_tomon_aloqa_v1.sql:50`) |
| Buyurtmachi | F-2 «qizil bayroq» | Bor: `TaqdimlarInbox.tsx:85` → `KorikPanellari.tsx:67` → `t2_nazorat_f2_tekshiruv_v1`. Bayroqlar: `akt_yoq`, `akt_kutmoqda`, `hajm_oshgan` (`api/t2-nazorat.ts:31`) | taqdim ichida | Bayroq faqat taqdim ochilganda ko'rinadi. Portfel yoki obyekt kesimida ro'yxat yo'q. Kartada (S1 Kutilmoqda) yo'q |
| Buyurtmachi | To'lov qarori | `BugunBolimi.tsx:71,95` («To'lov xabari»), RPC `t2_tomon_tolov_qaror_v1`, `t2_zakazchik_tolov_yoz_v1` | ~2–3 | To'lov qarori kartasi Telegram'da yo'q |
| Texnadzor | AOSR imzolash: havola → hujjat → [Imzolash], 2 bosish | `/admin/nazorat` → «АОСР qarori» → taqdim → [Qabul]. Dalil (`AosrDalillari`, `t2_nazorat_aosr_korik_v1`): protokol, foto, ish qatorlari. Yo'nalish: `TaqdimlarInbox.tsx:84` | 3–4 | Hisobsiz kirish yo'q: `/tekshiruv/:token` sessiya talab qiladi (`tekshiruv/TekshiruvPanel.tsx:6`). AOSR qarori (`t2_tomon_qaror_v1`) imzoga (`t2_imzo_yoz_v1`) bog'lanmagan |
| Texnadzor | Remark va predpisaniya | Tekshiruv `t2_nazorat_tekshiruv_yoz_v1` predpisaniya ochadi. «Mos emas» bo'lsa foto va izoh shart (`api/t2-nazorat.ts:38`). Pudratchida banner: `PredpisaniyaOgohlantirish.tsx` | 3 | Ochiq remark AOSR tasdig'ini to'smaydi. Buni #834 qo'shadi |
| Texnadzor | AOSR foto/GPS dalili | Foto bor: `AosrFotoBiriktir.tsx:18` → `t2_aosr_foto_biriktir_v1` | — | GPS yoki geotag yo'q (`admin/nazorat` da `gps`/`latitude` topilmadi) |
| Texnadzor | Imzolangan hujjatlar reestri | Faqat shaxsiy ro'yxat: `/admin/imzo?bolim=mening` (`t2_imzo_mening_v1`) | — | Obyekt kesimidagi reestr yo'q |
| Laboratoriya | Sinov so'roviga javob: havola → PDF → [Yuborish], 3 bosish | `/admin/laboratoriya` (LabKabinet) → so'rov → `ProtokolForma` → yuborish. RPC: `t2_lab_sorov_natija_v1` (`20261214500000`) | ~3 (hisob bilan) | Hisobsiz havola yo'q: hisob va faol `aloqa` kerak |
| Laboratoriya | Protokol ↔ AOSR bog'lash | Bor: `t2_lab_sinov_sorov.aosr_id`, `_t2_lab_aosr_holat`. «Mos emas» predpisaniya ochadi (`20261214500000:9,82,154`) | — | Namuna QR yorlig'i yo'q. Lab imzosi yo'q |
| Davlat organi | Faqat o'qish paneli, ruxsatnoma muddati | Yo'q. Izlar: `inspeksiya` vakolat roli (`20261218300000:215`), `ekspertiza_javob` zanjir turi (`HujjatAylanish.tsx:37`). Eng yaqin mexanizm: `/ulash/:kod`, faqat o'qish | — | Panel, rol profili va ruxsatnoma muddati kartasi yo'q |
| Shaffof qurilish | Yuklash paketi (S11) | Yo'q. Faqat backlog (`docs/architecture/EKOTIZIM_QAMROV_2026-12.md:435`). Yaqin qism: `functions/api/hujjat-paket.ts` | — | Eksport formati va API hujjati yo'q (V3 §6.6) |
| Hammasi | ERI, ya'ni 2-daraja imzo (S10) | Tizim ichidagi imzo bor (`t2_imzo_yoz_v1`, `/t/:token`). `usul` ustuni `'eri'` ga ruxsat beradi, lekin ishlatilmaydi (`20261218000000:46`). UI o'zi «ERI emas» deydi (`Imzo.tsx:151`) | — | E-IMZO integratsiyasi yo'q |

## 2. Ochiq PR'lar nima qo'shadi (tungi poezd, 05.12 01:07)

- **#834** (`claude/aosr-fakt-f2-boglanish`).
  - Yuza: AOSR stoli `/admin/nazorat/aosr` (`NazoratAosrStoli.tsx`). Buyurtmachi taqdimida F-2 ↔ AOSR qamrovi va remarklar (`AosrQamrov.tsx`, `AosrRemarklar.tsx`).
  - RPC: `t2_f2_aosr_qamrov_v1`, `t2_aosr_dalil_v1`, `t2_aosr_remarklar_v1`, `t2_aosr_remark_yoz_v1`, `t2_aosr_qayta_yubor_v1`, `t2_nazorat_aosr_stol_v1`.
  - Qo'riqchi: `_t2_aosr_tasdiq_qorovul` (`AOSR_REMARK_OCHIQ`).
- **#845** (`claude/laboratoriya-stol`, #834 ustida).
  - Yuza: `LabStol.tsx`, `LabProtokolYuklash.tsx`, `zakazchik/AosrLabPaneli.tsx`.
  - RPC: `t2_lab_protokol_yukla_v1`, `t2_lab_protokol_qayta_yubor_v1`, `t2_lab_stol_v1`, `t2_lab_obyektlar_v1`, `t2_aosr_lab_v1`.
  - O'zgarishlar: `nomalum` natija qo'shiladi, `namuna` faqat matn. Qo'riqchiga lab sharti qo'shiladi: `AOSR_LAB_MOS_EMAS`, `AOSR_LAB_KUTILMOQDA`.
- **#853** (`claude/imzo-hash`).
  - Yuza: ochiq `/tekshir/:kod` (`ImzoKodTekshiruv.tsx`, `functions/api/imzo-kod.ts`).
  - RPC: `t2_imzo_kod_ochiq_v1`.
  - C4: boshqa kompaniya nomidan imzo taqiqlanadi (`IMZO_BOSHQA_KOMPANIYA`).
  - ERI qo'shilmaydi.

## 3. Mobil va Windows

- Android: `feature/nazorat/NazoratScreen.kt` va `core/data/Nazorat.kt:63-80` bor. Ular inbox, `f2_tekshiruv` va `nazorat_qaror` ni qamraydi.
- Androidda yo'q: tekshiruv formasi, AOSR dalili, lab, buyurtmachi kabineti.
- Windows (Compose, `android-native/desktop`): nazorat, lab va buyurtmachi ekrani yo'q.

## 4. Platformadan (Q1–Q3) kerak bo'lganlar

| # | Nima | Qatlam | Kim uchun | Bo'lak |
|---|---|---|---|---|
| P1 | `t2_havola_amal_yarat_v1`, `_och_v1`, `_bajar_v1` va BFF `havola-amal.ts`. Amal turlari: `imzo` (AOSR, F-2), `tasdiq`, `protokol_yuklash`. Daraja 1/2 | Q2 + Q3 | texnadzor, buyurtmachi, lab | S2 |
| P2 | Tomon qarori ↔ imzo bog'lanishi: `t2_tomon_qaror_v1` va `t2_nazorat_qaror_v1` qabul qilinganda `t2_imzo_*` yozuvi va operativ tasdiq (SMS/Telegram kodi, hujjat xeshi) | Q2 | texnadzor, buyurtmachi | S2/S3 |
| P3 | `t2_kutilmoqda_v1` da tomon kartalari: `tomon_taqdim` (AOSR, F-2, `lab_protokol`), `nazorat` predpisaniya, lab so'rovi, F-2 qizil bayroq (`t2_nazorat_f2_tekshiruv_v1` natijasi) | Q2 + Q3 | hammasi | S1/S4 |
| P4 | Telegram: `tomon.taqdim` uchun [Tasdiq]/[Rad] tugmasi (`telegram-tugma.ts`) va xabar havolasini `/admin/taqdimlar?id=` ga to'g'rilash (`bildirishnoma-matn.ts:55`, bu sayt fayli bo'lgani uchun men qilaman) | Q3 | buyurtmachi, texnadzor | S4 |
| P5 | AOSR foto meta: `t2_aosr_foto_biriktir_v1` ga `meta jsonb` (lat, lon, aniqlik, olingan vaqt, qurilma), qo'shimcha jadval yo'q (V3 §6.8: 1–3 MB/yil) | Q2 | texnadzor, GP | S3 |
| P6 | Lab namuna QR: `t2_havola_amal` ning uzoq muddatli «ko'rish» turi (V3 §9.2) | Q2 | lab | S3 |
| P7 | Portfel yoki obyekt kesimida F-2 bayroqlari: `t2_nazorat_f2_tekshiruv_v1` ning ko'p aktli o'qish varianti, faqat o'qish | Q2 | buyurtmachi, direksiya | S4 |
| P8 | Davlat organi va direksiya profili: tomon roli enum yoki ma'lumotnoma (`buyurtmachi_davlat`, `direksiya`, `inspeksiya`, `ekspertiza`) | Q1 | davlat, direksiya | S4/S11 |
| P9 | Obyekt kesimidagi imzolangan hujjatlar reestri: `t2_imzo_*` dan obyekt bo'yicha faqat o'qish RPC | Q2 | texnadzor, davlat | S3 |

Keyingi qadam (2-faza, V3 §7.3): S10 ERI va S11 Shaffof eksport, huquqiy tasdiq (V3 §8.1) va API hujjatidan keyin.
