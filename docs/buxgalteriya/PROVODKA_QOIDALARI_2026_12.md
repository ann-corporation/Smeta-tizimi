# Provodka qoidalari — 2026 dekabr (prodga qo'llashdan OLDIN egasi tasdiqlaydi)

Migratsiya: `supabase/migrations/20270223120000_t2_bux_provodka_qoidalar_v1.sql` (+ rollback, acceptance).
Test: `supabase/tests/bux-provodka-qoidalar-pglite.mjs` (sintetik summalar).

## Ekspert topgan holat
Mijozdan «Avans» turidagi to'lov keldi (test: 1 000 000). Tizim uni **Dt 5110 Kt 4010** yozdi, buxgalter esa qo'lda **Dt 5110 Kt 6310** yozdi.
Bankda 2 000 000 ko'rindi, debitor manfiy bo'ldi.

## Qoidalar: oldin → keyin

| # | Oldin | Keyin | Nega |
|---|---|---|---|
| 1 | Mijoz avansi Dt 5110 Kt 4010 | Dt 5110 Kt **6310** | olingan avans — majburiyat (21-son BHMS) |
| 1 | Forma-3: faqat realizatsiya | yana **Dt 6310 Kt 4010** (zachet) | avans yopiladi |
| 1 | Berilgan avans Dt 6010 Kt 5110 | Dt **4310** Kt 5110 | berilgan avans — aktiv |
| 1 | Kirim / akt: faqat xarajat | yana **Dt 6010 Kt 4310** | avans yopiladi |
| 2 | Qo'lda 5010/5110/1010 yozuvi erkin | izoh majburiy (`DALIL_KERAK`); shu sana+summa+shartnomada avtomatik yozuv bo'lsa `DUBLIKAT_OGOH`, tasdiq bilan o'tadi | ikki marta sanalmasin |
| 3 | Kontragent / obyekt ko'pincha «—» | hujjatdan to'ldiriladi (tomon STIR, F-2 aktlari, to'lov akti, ombor kirimi, shartnomaning yagona obyekti) | akt sverka va obyekt hisoboti uchun |
| 4 | Tasdiqlangan F-2 F-3 siz qolsa ko'rinmaydi | o'qish: `t2_kesh_bux_fakturalanmagan_v1` (F-3/ESF **yaratilmaydi**) | |
| 5 | Juftlik topilmasa 0/0 «Farq yo'q»; F-3 yo'q bo'lsa «Mos» | `tekshirib_bolmadi` + sabab; farq = null | yolg'on yashil bo'lmasin |
| 5 | Balansda manfiy 4010 / 6710 | 4010 kredit qoldig'i passivda, 6710 debet qoldig'i aktivda | |
| 5 | — | o'z daftaridan akt sverka: `t2_bux_akt_sverka_v1` (ochilish, hujjatlar, aylanma, yopilish) | |
| 6 | Hisoblanmagan oylik to'lovi jim o'tadi | `OYLIK_HISOBLANMAGAN`, tasdiq bilan o'tadi (qo'lda yozuv va kassa) | |

**Zachet summasi:** hujjat summasi (QQS bilan) x shartnomadagi `avans_zachet_foiz`; foiz yozilmagan bo'lsa **100%**; lekin shu sanagacha yopilmagan avansdan oshmaydi.
Egasi tasdiqlagan (25.12): foiz yozilmagan bo'lsa 100%, ochiq avans bilan cheklangan. Qo'llangan foiz o'qishlarda ko'rinadi: `manba: SHARTNOMA | SUKUT_100` + `xabar`.
Hujjatlar sana tartibida yopiladi. Faqat yangi qoida bilan 6310/4310 ga tushgan avans zachet qilinadi.

**Avans qayerdan bilinadi:** `t2_tolov.tur = 'avans'`. Bank ko'chirmasidan qabul qilishda buxgalter «avans» deb belgilaydi (`p_avans`); belgilanmasa avvalgidek «tolov».

**Avansni qaytarish** (`t2_tolov.tur = 'qaytarim'`): avval shartnomaning ochiq avansi kamayadi (mijozga qaytarildi: 5110/6310 minus; yetkazuvchi qaytardi: 4310/5110 minus),
ortig'i avvalgidek 4010 / 6010 da. Qaytarim aniq qaysi to'lovga tegishli ekani saqlanmaydi, shuning uchun ochiq avans birinchi olinadi.
Eski avansni qayta o'tkazsangiz, shu shartnomaning qaytarim va hujjatlarini ham birga tanlang.

## Oldin yozilgan provodkalar
Migratsiya jurnalga hech narsa yozmaydi. Oldin provodkasi bor hujjatlar `t2_bux_eski_qoida` ro'yxatiga olinadi va **eski qoida bilan qoladi**
(«Hujjatlardan yangilash» ham, fon sinxroni ham o'zgartirmaydi). Yangi qoidaga o'tkazish ikki qadam:

1. **Quruq hisobot** `t2_bux_qayta_otkazish_korish_v1(kompaniya, aktor)` — hech narsa yozmaydi. Har hujjat: hozirgi yozuvlar, yangi yozuvlar,
   yopiq oy belgisi, va `qolda_dublikat` (shu pul qo'lda ham yozilgan bo'lsa — qayta o'tkazgandan keyin o'sha yozuvni **storno** qilish kerak; tizim o'zi qilmaydi).
2. **Buyruq** `t2_bux_qayta_otkazish_v1(aktor, kompaniya, [{manba_tur, manba_id}], dry, operation_id)` — `accounting.approve` ruxsati.
   `dry=true` sonini ko'rsatadi. `dry=false`: eski yozuvga teskari summa + yangi yozuv (jurnal o'zgarmas), auditga yoziladi.
   Yopiq oy hujjati bo'lsa `DAVR_YOPIQ`, hech narsa o'zgarmaydi. Diqqat: buyruq oddiy sinxronni ham bajaradi — hali provodkasi yo'q hujjatlar ham yoziladi.

Migratsiya va fon jarayoni bu buyruqni o'zi ishga tushirmaydi.

## Orqaga qaytarish
`.rollback.sql` eski qoidani qaytaradi. Yangi qoida bilan yozilgan hujjatlar bo'lsa, keyingi sinxron ularni eski hisobga qaytaradi — avval buxgalter bilan kelishilsin.

## UI shartnomasi

Yozish: `POST /api/sb-yoz`. Baza rad javobi HTTP 200 bilan `{ ok:false, code, xabar, ... , amal, ms }` bo'lib keladi (`yozAmali` uni o'zgartirmay qaytaradi).

**Qo'lda yozuv** `amal: 'bux_qolda_v1'` (maydonlar avvalgidek + `tasdiq?: true`) va **kassa orderi** `amal: 'bux_kassa_yoz_v1'` (+ `tasdiq?: true`):

| code | javob maydonlari | ekran nima qiladi |
|---|---|---|
| `DALIL_KERAK` (faqat `bux_qolda_v1`, 5010/5110/1010) | `xabar` | tasdiqlab bo'lmaydi: izohga (kamida 3 belgi) hujjat raqami yoki sabab yozdirib, qayta yuboradi |
| `DUBLIKAT_OGOH` | `tasdiq_kerak:true`, `xabar`, `hujjatlar:[{manba_tur, manba_id, hujjat}]` (ko'pi 5) | ro'yxatni ko'rsatib so'raydi; «Baribir yozish» = shu tana + `tasdiq:true` |
| `OYLIK_HISOBLANMAGAN` | `tasdiq_kerak:true`, `xabar`, `hisoblangan_qoldiq` (son) | xuddi shunday tasdiq |

Tasdiqlashda `operation_id` o'sha qoladi (ogohlantirish buyruq jurnaliga yozilmaydi). `tasdiq` faqat `true` bo'lganda yuboriladi.
Muvaffaqiyat: qo'lda `{ok:true, id, yopiq_davr_ogohlantirish}`; kassa `{ok:true, id, yil, raqam, tur, qoldiq, manfiy_qoldiq}`.

**Bank qatorini qabul qilish** `amal: 'bux_bank_qabul_v1'` + `avans?: true` (faqat `shartnoma_id` bilan). Yangi xato: `TOLOV_AVANS_EMAS` `{tolov_id, xabar}` — shu to'lov avval boshqa tur bilan yozilgan.

**O'qishlar** (`/api/sb`, `oqi(...)`):
- `bux_akt_sverka_v1` — `kompaniya_id, kontragent_id, dan?, gacha?` → `{ok, holat:'hisoblandi'|'tekshirib_bolmadi', sabab?, kontragent, dan, gacha, ochilish, aylanma_dt, aylanma_kt, yopilish, hujjatlar:[{sana, manba_tur, manba_id, hujjat, dt, kt}], avans_zachet}`; rad: `KONTRAGENT_YOQ`, `DAVR_NOTOGRI`.
  `tekshirib_bolmadi` da summalar `null` (0 emas).
- `bux_qayta_otkazish_korish_v1` — `kompaniya_id, limit?` → `{ok, dry:true, jami, hujjatlar:[{manba_tur, manba_id, sana, hujjat, hozir:[...], keyin:[...], eski_qoida, yopiq_oy, qolda_dublikat:[id]}], avans_zachet}`.
- `avans_zachet: [{shartnoma_id, shartnoma, foiz, manba:'SHARTNOMA'|'SUKUT_100', xabar, ochiq_olingan_avans, ochiq_berilgan_avans}]`.
- `bux_sverka_v1` endi `holat:'mos'|'farq'|'tekshirib_bolmadi'`; oxirgisida `farq`, `farqli_soni` = `null`.

**Keshli o'qish** `POST /api/kesh` `{rpc:'t2_kesh_bux_fakturalanmagan_v1', kompaniya_id}` → `{ok, qatorlar:[{shartnoma_id, shartnoma, obyekt_id, obyekt, f2_soni, fakturalangan_soni, fakturalanmagan_soni, f2_tasdiqlangan, fakturalanmagan, f3_soni, f3_qqs_bilan, avans_zachet:{foiz, manba, xabar}}]}` (`f2_*`, `fakturalanmagan` — yadro summa paketi yoki `null`).

**Qayta o'tkazish buyrug'i** `amal: 'bux_qayta_otkazish_v1'`: `kompaniya_id, hujjatlar:[{manba_tur, manba_id}]` (1 dan 500 gacha), `dry` (majburiy true/false), `operation_id`. Ruxsat `accounting.approve` (har bir buxgalter, egasi 25.12). `dry:false` PIN so'raydi (`STEP_UP_KERAK`), `dry:true` so'ramaydi.
Javob `{ok, dry, hujjat_soni, yangi, storno}`; rad: `HUJJATLAR_NOTOGRI`, `HUJJAT_TOPILMADI` `{topildi, soralgan}`, `DAVR_YOPIQ` `{xabar}`.

## Og'irlik
- Akt sverka: `t2_bux_provodka(kompaniya_id, kontragent_id, sana)` indeksi; ochiq avans bitta guruhlangan o'qish.
- Qo'lda yozuv ogohlantirishi: `(kompaniya_id, sana)` indeksi.
- Fakturalanmagan: keshli (hujjat o'zgarmaguncha qayta hisoblanmaydi); yangi indeks qo'shilmagan.
- Quruq hisobot OG'IR: butun «bo'lishi kerak» to'plami ikki marta hisoblanadi (taxminan 2 ta sinxron). Sahifa ochilganda emas, faqat tugma bosilganda chaqirilsin.
- Sinxron: yangi hujjatda kontragent/obyekt yetishmasa har biri uchun bir necha kichik qidiruv. Prod hajmida o'lchanmagan.

## Bu ishga kirmagan
QQS stavkalari, soliq shakllari, token narxlari, ruxsatlarni kengaytirish, UI ekranlari (alohida ish),
buyurtmachi tomonida qabul qilingan F-2 (taqdim) bo'yicha zachet (unda shartnoma yo'q).
