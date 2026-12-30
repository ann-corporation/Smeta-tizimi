# Quruvchi yo'li sinovi (PGlite, haqiqiy SQL, uydirma ma'lumot)

Quruvchining to'liq yo'li bitta kompaniya ichida: kompaniya, a'zolar, obyekt, shartnoma, smeta, reja, ta'minot, ombor, fakt, АОСР, F-2 va tasdiq, M-29,
nakopitelniy, Forma-3, to'lov, solishtirma, 2-oy (zamena va storno), subpudrat, yuk. Prodga ulanmaydi. Har rolning o'z yo'li shlyuz orqali alohida:
`supabase/tests/rol-sikl-pglite.mjs` (hujjati: `docs/ROL_SIKL_SINOVI.md`).

```
PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/quruvchi-yoli-pglite.mjs     # ~10 s; FAIL yoki CANNOT bo'lsa chiqish kodi 1
SINOV_REJIM=prod  node supabase/tests/quruvchi-yoli-pglite.mjs    # faqat prodga qo'llangan migratsiyalar bilan
SINOV_FIXTURE_YOZ=1 node supabase/tests/quruvchi-yoli-pglite.mjs  # mijoz sinovi fixture larini ataylab yangilash
(cd frontend && npx vitest run src/api/quruvchi-yoli-fixtures.test.ts)   # server javobi mijoz kodidan o'tadi
```

Baza `supabase/tests/lib/quruvchi-bootstrap.mjs` da quriladi: asos jadvallar (`supabase/baseline/inventory`), hamma migratsiya, so'ng prod tuzilmasining surati
(`prod_tuzilma_2026-12-30.json`: funksiya, trigger, view; ma'lumotsiz) va prodga hali qo'llanmagan migratsiyalar butun fayl holida.

## Natija (2026-12-31)

| Rejim | PASS | FAIL | CANNOT | Prod kutadi |
|---|---|---|---|---|
| main (174 tekshiruv) | 21 | 0 | 0 | |
| bugungi prod | 19 | 0 | 0 | 12 va 18: `20270212014400_t2_f2_qaror_v1` prodga qo'llanmagan |

| # | Qadam | Tekshiruv | Asosiy sonlar |
|---|---|---|---|
| 01-03 | kompaniya, a'zolar, loyiha va obyekt | 21 | huquqsiz odam va begona kompaniya rad, takror so'rov ikkinchi yozuv qilmaydi |
| 04 | shartnoma | 6 | 1 000 000 000 + QQS 120 000 000 = 1 120 000 000 |
| 05 | smeta | 13 | A 10 m3 = 17 600 000 (qoplama narxsiz: null, 0 emas), B 20 m2 = 20 000 000 |
| 06 | kalendar reja | 4 | ruxsat, begona rad |
| 07 | ta'minot: so'rov, tasdiq, xarid, keldi | 9 | 10.2 m3 x 500 000; PTO «keldi» belgilay olmaydi |
| 08 | ombor | 14 | «keldi» obyektga 10.2; markazga kirim 10.2; obyektga berish 6 = markazdan rasxod 6 + obyektga kirim 6; qoldiq markazda 4.2, obyektda 16.2; 100 m3 berish rad |
| 09-11 | fakt, ish jurnali, АОСР | 16 | A 6, B 12; kuzatuvchi yoza olmaydi; muallif o'zi «tasdiqlangan» qo'ya olmaydi |
| 12-13 | F-2 qoralama va tasdiq | 24 | ish qatori narxsiz, pul resurslarda: 10 560 000 + 12 000 000 = 22 560 000; oyiga bitta F-2; tasdiqlangan qator o'zgarmaydi |
| 14 | M-29 | 9 | obyekt qoldig'i 16.2 - 6 = 10.2; 50 m3 sarf `QOLDIQ_YETMAYDI` |
| 15 | nakopitelniy | 5 | jami 22 560 000, narx farqi 0 |
| 16-17 | Forma-3, to'lov, svod | 20 | uchalasida F-2 22 560 000; to'lov 10 000 000; sotuv noma'lum bo'lsa qarz ham noma'lum; manfiy to'lov rad |
| 18 | 2-oy: zamena va storno | 14 | 5 760 000 - 2 000 000 = 3 760 000; jami 26 320 000; bekordan keyin aynan 22 560 000 |
| 19-20 | solishtirma, subpudrat | 14 | DS 56 000 000; sub akt yuboriladi va qabul qilinadi |
| 21 | yuk egasi tomoni | 5 | tashuvchi bilan to'liq yo'l: `rollar/yuk-birja.mjs`, o'z parki: `rollar/yuk-reys.mjs` |

## Oldingi nuqsonlar

Avvalgi ro'yxatning hammasi yopilgan yoki sinovning o'zi eskirgan ekan:

- **Tuzatilgan:** Q-F1 (F-2 takrori), Q-F2 (oyiga bitta F-2), Q-F3 (tasdiqlangan qator qulfi), Q-F4 (belgisiz storno), Q-T1 (manfiy to'lov), Q-P1 (SQL da ruxsat), Q-A1 (rad kodi),
  Q-Z1 (noma'lum sotuvda qarz), Q-N1 (`davr_muhr` turi), Q-O1 (ombordan berish obyekt qoldig'iga tushadi). Q-F2 va Q-F4 prodga `20270212014400` bilan boradi.
- **Sinov shakli xato edi:** Q-S1 (Forma-3 = 0) va Q-N2 (baza summasi 0). F-2 da pul ish qatoriga yozilgandi; ekran esa ishni narxsiz, pulni resurslarda yuboradi. Shu shaklda sonlar to'g'ri.
- **Repo to'liqsizligi:** Q-M1 (`t2_skladga_yozish` ta'rifi repoda yo'q) endi prod tuzilmasi surati bilan yopiladi.

Ochiq, kichik: `t2_akt_yarat_v2` javobidagi `narxsiz` va `toliq` narxi resurslarida turgan oddiy ish qatorini ham «narxsiz» deb sanaydi, shuning uchun hamma narxi bor F-2 da ham
«JAMI TO'LIQ EMAS» izohi keladi (jami summaning o'zi to'g'ri).

## Bu yerda sinalmaydi

Shlyuz va ekranlar (ular rol sinovlarida), Excel/PDF hujjat chiqarish, RLS, juda katta obyekt, Windows va Android ilovalari.
