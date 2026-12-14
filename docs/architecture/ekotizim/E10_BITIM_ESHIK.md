# E10 — Bitim eshigi: ikkinchi tomon havola/Telegram orqali kiradi (F7)

Holat: 2027-02-14, PR `claude/f7-bitim`. Asos: E9 (bitim reestri, #965), egasi qarorlari 08.12.

## 1. Muammo
42 ta ikkinchi-tomon kabinet sahifasi bor, lekin ikkinchi tomonning kirish yo'li yo'q. Bitim reestri (E9) prodda BOR (5 bitim / 10 tomon, NEW TIMES zanjiri), lekin qarshi tomon `kutilmoqda` holatida.

## 2. Yechim (qisqa)
- **Eshik**: bitim egasi (hozircha superadmin eshigi orqasida) taklif yaratadi -> imzolangan havola `/bitim-eshik/<token>` yoki bot havolasi `t.me/<bot>?start=bk_<token>`.
- Qarshi tomon **hisobsiz** kiradi (ism yoziladi; Telegramda `telegram_user_id`), **faqat shu bitimning** suhbatini ko'radi: nom, tomonlar, holat chizig'i, kartalar. **Summa va boshqa bitimlar yo'q.**
- Hammasi **bepul** (token yechilmaydi; pul modeli v2). Mehmon karta turlari: `xabar`, `yuklama`, `javob`; imzolash / ko'rdim amali.
- Keyin mehmon kompaniya hisobiga kirib «Kompaniyamga bog'lash» (da'vo) qiladi: tomon o'rni `kutilmoqda` -> `faol`, taklif `ishlatildi`.

## 3. Xavfsizlik
- Token = `HMAC(SESSIYA_KALIT, operation_id)` (takror chaqiruv o'sha havola); bazada FAQAT `sha256` xesh. Sessiya siri 24 bayt tasodifiy, bazada xesh; Telegram havolasida sir `#fragment` da (serverga/referer ga ketmaydi).
- Taklif muddati 7 kun, bitta faol taklif tomonga, bekor qilinsa mehmonlar chiqadi; sessiya 90 kun.
- Limit bazada (`_t2_kirish_limit_v1`: token, IP-belgi), mehmon soni cheklangan (20/tomon). `/api/bitim-eshik` SCOPED emas, lekin qat'iy 3 amal, tana <= 16 KB, ixtiyoriy RPC nomi yo'q.
- Yaratish tomoni (`yangi`, `taklif`, `taklif_bekor`) serverda superadmin yoki `BITIM_YOZISH_HAMMA=1`; baza `company.member.manage` ni ham talab qiladi.

## 4. Fayllar
Migratsiya `20270212003900_t2_bitim_eshik_v1` (+rollback, acceptance), pglite testi `supabase/tests/bitim-eshik-pglite.mjs`, workflow `tomon-katalog-sql.yml`; BFF `functions/api/bitim.ts` (POST), `functions/api/bitim-eshik.ts`, `functions/_shared/bitim-eshik.ts`, bot `bk_` tarmog'i (`webhook.ts`); UI `admin/bitim/{YangiBitim,BitimSuhbatPanel,KartaLenta,MehmonDavo}.tsx`, `bitim-eshik/BitimEshik.tsx`.

## 5. Backfill (NEW TIMES zanjiri, kompaniya 123)
Backfill `t2_bitim_backfill_v1` E9 migratsiyasida va prodda allaqachon ishlagan. Dry-run (prod, o'qish): jami 5, yangi 0, tomon qatori 0, turi pudrat 5, o'tkazib yuborilgan 8 (SINOV). Idempotentlik acceptance'da rollback ichida ko'rsatiladi (dry-run yozmaydi; 2-yurish yangi=0).

## 6. 42 ta bo'sh kabinet sahifasi
| Guruh | Sahifalar (08_A xaritasi #) | Qaror |
|---|---|---|
| Eshik orqali (bitim turi/rol bo'yicha) | 34 yetkazuvchi, 35 subpudratchi, 36 subpudrat, 40/41/42/86 nazorat (buyurtmachi vakili), 43/87 buyurtmachi, 44 taqdimlar, 45 murojaatlar, 46 chizmalar, 47 loyihachi, 48 laboratoriya, 49 hujjat-aylanish, 51 zayavka, 5 ishtirokchilar | Suhbat kartalari (hujjat/imzo/javob/yuklama) va ASBOB havolalari orqali ochiladi; sahifaning o'zi keyingi PR da kartaga bog'lanadi |
| Tarmoq (bitim katalogida yo'q) | 52/57 tender, 53/58 yuk, 54/55 bozor, 59 haydovchi | Saqlanadi, kechiktirilgan |
| Superadmin Pult | 56 bozor-moderatsiya | Pultga |
| O'chirish | 17 narx-indekslari | Xarita «olib tashlanadi» deydi; kodda hozircha o'chirilmadi |
| Ichki (ikkinchi tomon emas) | 7, 10, 12, 13, 16, 18, 20, 21, 31, 32, 61, 62, 72, 73, 74, 76 | O'zgarmaydi |

## 7. Keyingi ishlar
Real-vaqt suhbat (Suhbat DO), fayl yuklash (R2), Telegram push, SMS usuli, `t2_obyekt_bosqich_ozgartir_v1` (bosqichni pudratchi + buyurtmachi o'zgartiradi), Compose (Android/Windows) ro'yxat+suhbat, 42 sahifani kartaga bog'lash.
