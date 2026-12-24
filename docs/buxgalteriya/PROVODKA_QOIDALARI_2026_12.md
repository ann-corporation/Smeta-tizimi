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
Hujjatlar sana tartibida yopiladi. Faqat yangi qoida bilan 6310/4310 ga tushgan avans zachet qilinadi.

**Avans qayerdan bilinadi:** `t2_tolov.tur = 'avans'`. Bank ko'chirmasidan qabul qilingan to'lov turi hozir «tolov» — u avans sifatida hisoblanmaydi.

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

## Bu ishga kirmagan
QQS stavkalari, soliq shakllari, token narxlari, ruxsatlarni kengaytirish, UI (tasdiqlash tugmasi, yangi o'qishlar uchun ekranlar),
`/api/sb` va `/api/sb-yoz` ga yangi RPC larni ulash (faqat `tasdiq` parametri uzatiladi), avansni qaytarish (`qaytarim`) ning 6310 dan ayirilishi,
buyurtmachi tomonida qabul qilingan F-2 (taqdim) bo'yicha zachet (unda shartnoma yo'q).
