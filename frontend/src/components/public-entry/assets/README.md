# Haqiqiy mahsulot lavhalari

**2026-12-16** — `ops/qollanma` capture tool (Playwright, 2× DPR), **SINOV** test kompaniyasi
(«SINOV — Bosh pudratchi (test)», obyekt «Amfiteatr — Navoiy (namuna)»). Faqat haqiqiy ekranlar:
generatsiya qilingan yoki tahrirlangan UI yo‘q, kadrlar faqat **crop/resize** qilingan, biznes qiymatlari o‘zgartirilmagan.
Shaxsiy telefon/email, egasining ismi, capture vositasining qizil kursor belgisi kadrga tushmagan.

`tour/` — `<nom>-<kenglik>.<avif|webp>`, manba `frontend/public/qollanma/…` (2560×1600, mobil 780×1688):

| fayl | manba | crop (x,y,w,h, manba px) | qayerda |
| --- | --- | --- | --- |
| `smeta-daraxt` 640/1280/1920 | `smeta/02-daraxt.png` | — | hero 1 (LCP, preload) |
| `smeta-holat` 640/1280/1888 | `smeta/01-holat.png` | 0,420,1888,1180 | hero 2, «Ichkarida» 1 |
| `smeta-holat-mobil` 390/780 | `smeta/01-holat-mobil.png` | 0,420,780,1040 | hero 2 (telefon) |
| `fakt-kiritish` 640/1350 | `fakt/01-fakt-kiritish.png` | 0,206,1350,844 | hero 3, «Ichkarida» 2 |
| `fakt-kiritish-mobil` 390/780 | `fakt/01-fakt-kiritish-mobil.png` | 0,180,780,1040 | hero 3 (telefon) |
| `f2-tarix` 640/1451 | `f2/02-tarix-tasdiqlash.png` | 180,693,1451,907 | hero 4, «Ichkarida» 3 |
| `nakopitelniy-f3` 640/970 | `f3/01-nakopitelniy-f3.png` | 160,994,970,606 | hero 5 |
| `tomonlar` 640/1280/1920 | `tomonlar/03-platforma-tomonlar.png` | — | hero 6 |
| `tomonlar-mobil` 390/780 | `tomonlar/03-platforma-tomonlar-mobil.png` | 0,190,780,1040 | hero 6 (telefon) |

Crop sabablari (egasi qarori 2026-12-16):
- capture paytidagi UI noyabr F-2 ni xato «TASDIQLANGAN» deb ko‘rsatadi (aslida «pudratchi yakunladi, tasdiq emas»):
  `fakt`, `f3`, `smeta/01-holat`, `f2` kadrlarida shu yorliqlar («F2 (TASDIQLANGAN)», «JAMI TASDIQLANGAN F2»,
  «Fakt − tasdiqlangan F2», «2026-11 gacha tasdiqlang…», «1 tasi tasdiqlangan», «Tasdiqlangan oylar») kadrdan tashqarida qoldirilgan;
- `fakt` — pastki o‘ngdagi «AI yordamchi» suzuvchi tugmasi kesilgan (desktop va mobil);
- F-2 ning mobil kadri ishlatilmaydi (egasi), telefonda desktop kadrining `focus` atrofi ko‘rsatiladi.

Hero sahnalaridagi hisoblagich qiymatlari (1 398; 16 398 298 271,76; 1 323 056 700,59; 441; 347 268 928,71) shu kadrlarning o‘zidan.

Konvertatsiya (ffmpeg, lanczos): WebP `-quality 82`, AVIF `libaom-av1 -still-picture 1 -crf 30`, `yuv444p`
(matn chetlari aniq qolsin). Yo‘riqnoma: PNG → (kerak bo‘lsa crop) → o‘lchamlar → `intro/tour-scenes.ts` ga bitta yozuv
(`focus`/`spot` — kadrning foizlarida; mobil kadr bo‘lsa `mobile` + `mspot`, 390×520 crop foizlarida).

Eski 2026-10-09 JPEG lavhalari va 2026-12-16 dagi smeta-import kadrlari (resurs-faqat fayl, «Ishlar 0», kursor belgisi) olib tashlandi.
Bu lavhalar capture paytidagi UI ning statik ko‘rinishi; tasvirlangan har bir jarayon production-tayyor degani emas.
