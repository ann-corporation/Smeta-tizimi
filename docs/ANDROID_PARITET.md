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
| Men (12) | profil, pin, seans, korinish, bildirish, kompaniyalarim, maxfiylik, token (8) | kirish, imzo, xizmatlar, korzinka (4) | 0 |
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

**Wave 12 (2026-12-22): reestr sonlari 44 N / 37 V → 44 N / 37 V (o'zgarmadi).** Yangi «Qurilish maydoni» ekrani (`feature/maydon`,
Bugun / Hafta rejasi / Brigadalar / Remarklar / Ish jurnali) reestr kaliti emas: u Bugun → «Obyektda» → «Ish jurnali» dan ochiladi.
`grafik` sahifasi menyudan hamon veb ochiladi: ilova faqat MEHNAT bo'yicha reja sanalarini ko'rsatadi; bajarilish foizi va kechikish saytda
smeta summasi bilan tortiladi (pul) — telefonda hisoblanmaydi, shuning uchun to'liq sahifa veb'da qoladi va «Saytda ochish» tugmasi bor.
O'zgargan narsa — quyidagi §7 oqimlar jadvali (quruvchi tomoni).

## 7. Obyektdagi ish oqimlari (quruvchi: prorab, usta, PTO, omborchi, haydovchi)

Kirish: Bosh → **Bugun** → «Obyektda» bloki (rolga qarab tartiblangan katta tugmalar, 56 dp) → amal ekrani. Har amal Bosh'dan ≤ 3 bosish.

| # | Oqim | Oldin | Keyin | Oflayn | Izoh |
| --- | --- | --- | --- | --- | --- |
| a | Bugungi vazifalar (rolim) | N (Bugun: Holat, Sizdan kutilmoqda) | N + «Obyektda» tez amallari | kesh | `/api/kutilmoqda` |
| b | Fakt (hajm) + foto | N | N (Bugun'dan 1 bosish) | outbox | FaktScreen + PhotoScreen (foto navbati) |
| c | Ish jurnali | V (wave 10) | **N (wave 12)** `feature/maydon` «Ish jurnali» tab: hafta bo'yicha kunlar, manba o'qilmasa «Ma'lumot yo'q (sabab)» | kesh (oxirgi javob) | Saytdagi `jurnalYigish` ning porti (shared `MaydonModel.kt`), o'qish saytdagidek 9 manbadan. Kunlik izoh **faqat telefonda** saqlanadi — server yozuvchisi yo'q (ekranda aytilgan) |
| d | Ombor kirimi + brigadaga berish | N (kirim, berdim) | N (Bugun → Ombor) | outbox | Nakladnaya fotosi: **yo'q** — server'da ombor yozuviga foto bog'lash funksiyasi yo'q. Wave 12: foto ekranida «Ombor kirimiga biriktirish» tugmasi o'chiq turadi va sababi yozilgan (`FOTO_OMBOR_KIRIM_YOZUVCHI = false`) |
| k | Prorab «Bugun» (reja, material, odam, imzo kutayotgan aktlar) | V (sayt «Qurilish maydoni», main'da hali yo'q) | **N (wave 12)** «Bugun» tab | kesh | Saytdagi `bugunTaxta` porti; reja = mehnat sanasi (pul tortilgan 100 % filtri telefonda yo'q — ekranda aytilgan) |
| l | Hafta rejasi (kalendar) | V (`grafik`) | **N qisman (wave 12)** «Hafta rejasi» tab | kesh | `GET /api/grafik` — shlyuzga qo'shildi (faqat GET, `obyekt_id` majburiy, `beruvchi_kompaniya_id` rad). Foiz/kechikish saytda |
| m | Brigada kunlik hisoboti | V | **N (wave 12)** «Brigadalar» tab | kesh | Saytdagi `brigadaHisoboti` porti: ish brigadaga FAQAT faol naryad orqali bog'lanadi; ikki naryaddagi ish alohida ko'rsatiladi |
| n | Remark / predpisaniya muddatlari | V (murojaatlar ro'yxati) | **N (wave 12)** «Remarklar» tab, sahifalab (40) | kesh | `/api/tomon?bolim=eslatmalar` — shlyuz o'qish ro'yxatiga qo'shildi. Bitim nuqsonlari manbasi portlanmagan (saytda) |
| o | Foto: EXIF sana, joylashuv, fakt yozuviga bog'lash | N (foto + qator) | **N (wave 12)** | outbox | Sana = EXIF `DateTimeOriginal` (kelajak emas); joylashuv — yoqilganda ruxsat so'raladi, ruxsatsiz ham ishlaydi; fakt yozuvi = `manba_turi:'fakt'`, `manba_id = t2_akt_qator.id` (server tekshiradi) |
| p | Eslatmalar (lokal bildirishnoma) | — | **N (wave 12)** `core/eslatma` | kesh | WorkManager ~2 soatda: «Sizdan kutilmoqda» + kechikkan remarklar; faqat YANGI narsa; Sozlamalardagi o'chirilgan guruhlar hisobga olinadi; bosilganda tegishli sahifa (tasdiq zanjiri, taqdim, xat, remark). AOSR imzo navbati faqat u «Sizdan kutilmoqda» ga taqdim/zanjir bo'lib tushsa eslatiladi — alohida AOSR havolasi yo'q |
| q | Naryad qabuli (prorab) | V | **N** | onlayn | `naryad_yoz_v1` 'qabul', `fakt_hozir` bilan. Fakt jonli o'qilmasa qabul to'xtaydi (eski nusxadagi fakt yuborilmaydi); «Bajardim» outbox orqali |
| e | Ta'minot so'rovi | N (Zayavka) | N (Bugun'dan 1 bosish → yangi so'rov) | outbox | |
| f | AOSR imzo navbati | N (`AosrBolimi`, texnadzor: nazorat kabineti) | N | o'qish: kesh (qisman), imzo: onlayn | |
| g | Mehnat muhofazasi: instruktaj | — | **N (yangi)** `feature/hse` | kesh + outbox | o'qish `/api/sb hr_hse_royxat_v1`, yozish `/api/sb-yoz hse_instruktaj_yoz_v1`; Excel hujjatlari (jurnal, ruxsatnoma) saytda |
| h | Haydovchi qadamlari | N | N (o'zgarmadi) | outbox | |
| i | AI (joriy ekran konteksti) | N (Jarvis tugmasi, obyekt ekranlarida obyekt id) | N | — | |
| j | Bildirishnomalar | N (tasdiq zanjiri, xat — chuqur havola) | N | kesh | boshqa turdagilar faqat «o'qildi» |

Wave 12, shu 17 oqim bo'yicha: oldin N 10, telefonda o'z ekrani yo'q 7 (c, k, l, m, n, p, q) → keyin N 15 + 1 qisman (l), V 1 (q: naryad qabuli). 2026-12-30: q ham N, V 0.
Kompilyatsiya va birlik testlari bilan tekshirilgan; ekranlar qurilmada/emulyatorda KO'RILMAGAN. Allaqachon N bo'lib qolganlar:
M-29 (omborchi), shartnoma kartasi (`shartnoma-liniya`), qarzdorlik (rahbar), hujjat paketi (ochish/ulashish).

## 8. Wave 13 (23.12)

AOSR (umumiy `ui-common`): avto qoralamalarni tasdiqlash, halol imzo holati, o'tkazish va nusxa, to'liqlik, «Hujjat qarzi»
(o'qish), «Sifat va geodeziya» (kirish nazorati yozish/yopish onlayn; sxema va geodeziya o'qish). Skaner: yuborishdan oldin
bet soni va hajmi; ekran mantig'i `SkanBoshqaruv` (test bor). Suhbatga fayl biriktirish yo'q: `/api/suhbat` shlyuzida
fayl amali yo'q. Bu ekranlar qurilmada/emulyatorda KO'RILMAGAN.

## 9. 2026-12-30: asboblar katalogi (52)

| Holat | Asboblar |
| --- | --- |
| O'z ekrani (43) | modullar (25), kabinet va havola orqali ochiladiganlar (9), umumiy ekranlar: versiya, sub-ajratish, subchilar, chizma, sverka, f3, kontragent, taminot-nazorat; bitimlar |
| AI (3) | Jarvis |
| Sayt (3) | smeta-studiya, darvoza, yuk-dispetcher |
| Keyin (3) | normativ, kalk, sxema |

Marshrutlar: `AsbobKatalog.ANDROID_YOL` (`asbob/{kod}`, `dala/{kod}`, `bitim-kabinet/{kod}`). Ko'chirish: Ombor → «Boshqa obyektga ko‘chirish».

Oflayn: umumiy ekranlar (`asbob`, `dala`, kabinetlar) oxirgi javobning shifrlangan nusxasini 72 soatgacha ko'rsatadi va sanasini yozadi; yozuvlar onlayn, forma saqlanib qoladi. Server ruxsatni rad etsa, o'sha nusxa o'chadi.
Oflayn o'qilmaydi: «Sizdan kutilmoqda» va balanslar, foto lentasi rasmlari, nakopitelniy qatorlari, Disk va paket ro'yxati, logist doskasi, bitim suhbati, QR va imzo holati (oxirgi ikkitasi ataylab jonli).
Bu ekranlar qurilmada/emulyatorda KO'RILMAGAN.
