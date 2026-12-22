# Android paritet: veb qobig'i va sahifa reestri (2026-12-22, wave 10)

Manba: `frontend/src/qobiq/qobiq-reestr.json` (bo'limlar, Asboblar katalogi, bitim kabinetlari, obyekt sahifasi, sozlama qatlamlari) va
`frontend/src/lib/reestr/sahifa.ts` (SAHIFALAR, 81 sahifa). Android tomoni: `android-native/app` (marshrutlar `MainActivity.kt`,
modullar `core/data/Modules.kt`) va umumiy jadvallar `:shared` (`QobiqIlova.ANDROID_MODUL`, `AsbobKatalog.NATIV`, `QobiqPlatforma.ANDROID`).

Belgilar: **N** — Android'da o'z ekrani bor; **V** — ilova ichidagi veb ko'rinishda ochiladi (bir martalik bilet `POST /api/mobil/web-bilet`
→ `/admin/<kalit>`, shu sessiya; tashqi brauzer emas); **—** — Android'da yo'q (sabab yozilgan).

## 1. Qobiq bo'limlari (7)

| Bo'lim | Android |
| --- | --- |
| Bosh, Suhbat, Asboblar, AI, Men | N |
| Kompaniya | N (7 bo'limning hammasi `KompaniyaBolimi`) |
| Pult | — (reestrda `platforma: ["veb"]`, faqat superadmin — ataylab) |

Jami: N 6, V 0, — 1.

## 2. Asboblar katalogi (36)

| Holat | Asboblar |
| --- | --- |
| N (22) | smeta-fakt, narx, zamena, fakt, foto, f2, aosr, nakop, paket, aylanish, naryad, disk, rahbar, pul, svod, qarzdor, sotuv, buxg, ombor, m29, taminot, xodim |
| N — AI (3) | ai-f2, ai-aosr, ai-kunlik → Jarvis (AI bo'limi) |
| V (8) | smeta-studiya, versiya, sverka, f3, kontragent, transport, tabel, ishhaqi |
| — (3) | normativ, kalk, sxema — reestrda `keyin: true`, saytda ham sahifasi yo'q |

Izoh: narx, pul, buxg, sotuv, taminot (tender) — `ModuleScreen` (server lentasi, faqat o'qish); yozish saytda.

## 3. Bitim kabinetlari (13)

Hammasi N (`QobiqIlova.BITIM_NATIV_HAMMASI`: 10 ta `KabinetScreen`, taqdimlar / murojaatlar / loyihachi — `BitimScreen` ichida).
Egasi ruxsat bermagan yozuvlar (`taqdim_yarat`, `qaror`, `sub_akt`, bitim `yangi`/`taklif*` …) — kabinet ichida «saytda» tugmasi.

## 4. Obyekt sahifasi

| Joy | Android |
| --- | --- |
| Tablar: Smeta va fakt, Fakt, Hujjatlar; «Boshqa»: F-2, Pul, Ombor | N (6) |
| Tab «Bitimlar» (`sahifa: null`) | V |
| Hujjat tugmalari: AOSR, F-2 reestri, Nakopitelniy, Disk | N (4) |
| Hujjat tugmalari: Hujjat nazorati, Chizmalar | V (2) |

## 5. Sozlama qatlamlari

| Qatlam | N | V | — |
| --- | --- | --- | --- |
| Men (12) | profil, pin, seans, korinish, bildirish, kompaniyalarim (6) | kirish, imzo, maxfiylik, xizmatlar, token, korzinka (6) | 0 |
| Kompaniya (7) | hammasi (7) | 0 | 0 |
| Pult (7) | 0 | 0 | 7 (faqat veb, superadmin) |

## 6. Sahifa reestri `SAHIFALAR` (81)

- **N (44):** dashboard, obyektlar, holat, narxlar, fakt, naryad, foto, m29, f2-tayyorlash, f2, f2-reestr, nakopitelniy, moliya, shartnoma-liniya,
  qarzdorlik, buxgalteriya, yetkazuvchi, subpudratchi, subpudrat, documents, aosr, nazorat, nazorat/tekshiruv, nazorat/jurnal, zakazchik, taqdimlar,
  murojaatlar, loyihachi, laboratoriya, hujjat-aylanish, logistika, tender, tender-ochiq, haydovchi, erp, hr, sotuv, kompaniya, kutilmoqda,
  ish-joylarim, akkaunt, sozlamalar, suhbatlar, bugun.
- **V (37):** loyiha, mindmap, grafik, smeta-studio, loyiha-smeta, begona-smeta, smeta-narxlash, narx-dalil, narx-tekshiruv, nakrutka, narx-manbalari,
  narx-indekslari, oferta, f2-tarix, solishtiruv, kontragentlar, hujjat-nazorat, chizmalar, xarid, yuk-birjasi, bozor-sorov, bozor-kabinet,
  bozor-moderatsiya, system-control, hujjat-dizayn, tokenlar, ai-agentlar, korzinka, kurs, topshiriqlar, mutaxassis, osuvchi, imzo, tomonlar-katalog,
  ruxsatlar-jadvali, boshqaruv, tizim-xaritasi.
- **— (0):** qobiqdan ochiladigan har sahifa kamida veb ko'rinishda ochiladi (`QobiqNav.hal` → `QobiqNishon.Veb`).

Wave 10 dan keyin ham shu sonlar (yangi ekran — «Mehnat muhofazasi» — HR sahifasining bo'limi, alohida reestr kaliti emas).

## 7. Obyektdagi ish oqimlari (quruvchi: prorab, usta, PTO, omborchi, haydovchi)

Kirish: Bosh → **Bugun** → «Obyektda» bloki (rolga qarab tartiblangan katta tugmalar, 56 dp) → amal ekrani. Har amal Bosh'dan ≤ 3 bosish.

| # | Oqim | Oldin | Keyin | Oflayn | Izoh |
| --- | --- | --- | --- | --- | --- |
| a | Bugungi vazifalar (rolim) | N (Bugun: Holat, Sizdan kutilmoqda) | N + «Obyektda» tez amallari | kesh | `/api/kutilmoqda` |
| b | Fakt (hajm) + foto | N | N (Bugun'dan 1 bosish) | outbox | FaktScreen + PhotoScreen (foto navbati) |
| c | Ish jurnali | — (hujjat aylanishi ekranida tab yo'q) | V (Bugun'dan 1 bosish, `/admin/hujjat-aylanish` → «Ish jurnali») | — | Jurnal saytda fakt/tabel/reys/ombor/AOSR dan YIG'ILADI; kunlik qo'shimchalar (ob-havo, to'xtash) faqat brauzer xotirasida — server yozuvchisi yo'q |
| d | Ombor kirimi + brigadaga berish | N (kirim, berdim) | N (Bugun → Ombor) | outbox | Nakladnaya fotosi: **yo'q** — server'da ombor yozuviga foto bog'lash funksiyasi yo'q (tugma «tez orada» bo'lib turibdi) |
| e | Ta'minot so'rovi | N (Zayavka) | N (Bugun'dan 1 bosish → yangi so'rov) | outbox | |
| f | AOSR imzo navbati | N (`AosrBolimi`, texnadzor: nazorat kabineti) | N | onlayn | |
| g | Mehnat muhofazasi: instruktaj | — | **N (yangi)** `feature/hse` | kesh + outbox | o'qish `/api/sb hr_hse_royxat_v1`, yozish `/api/sb-yoz hse_instruktaj_yoz_v1`; Excel hujjatlari (jurnal, ruxsatnoma) saytda |
| h | Haydovchi qadamlari | N | N (o'zgarmadi) | outbox | |
| i | AI (joriy ekran konteksti) | N (Jarvis tugmasi, obyekt ekranlarida obyekt id) | N | — | |
| j | Bildirishnomalar | N (tasdiq zanjiri, xat — chuqur havola) | N | kesh | boshqa turdagilar faqat «o'qildi» |
