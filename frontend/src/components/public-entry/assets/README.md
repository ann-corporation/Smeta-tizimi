# Haqiqiy mahsulot lavhalari

**2026-12-24** — ekranlar `frontend` production build’idan (Playwright, 2× DPR), ma’lumot **to‘liq SUN’IY**
(`ops/qollanma/namuna`: «Namuna obyekt — o‘quv binosi», 8 bo‘lim, 32 ish, 92 resurs; API mock qilingan, bazaga ulanmaydi).
Haqiqiy loyiha smetasi, fayl nomi va summalari ishlatilmaydi (repo ochiq). Generatsiya qilingan yoki tahrirlangan UI yo‘q,
kadrlar faqat **crop/resize** qilingan. Shaxsiy telefon/email, egasining ismi kadrga tushmagan.
`tomonlar*` kadrlari 2026-12-16 capture’idan (smeta ma’lumoti yo‘q) — o‘zgartirilmagan.

`tour/` — `<nom>-<kenglik>.<avif|webp>`; crop — 2× capture pikselida (desktop 1012 css keng, mobil 390×1100):

| fayl | ekran | crop (x,y,w,h) | qayerda |
| --- | --- | --- | --- |
| `smeta-daraxt` 640/1280/1920 | obyekt holati, «Hammasini yoyish» | — (1920×1200) | hero 1 (LCP, preload) |
| `smeta-holat` 640/1280/1888 | obyekt holati | 136,760,1888,1180 | hero 2, «Ichkarida» 1 |
| `smeta-holat-mobil` 390/780 | obyekt holati (telefon) | 0,604,780,1040 | hero 2 (telefon) |
| `fakt-kiritish` 640/1350 | fakt | 160,285,1840,1150 | hero 3, «Ichkarida» 2 |
| `fakt-kiritish-mobil` 390/780 | fakt (telefon) | 0,200,780,1040 | hero 3 (telefon) |
| `f2-tarix` 640/1451 | F-2 tarixi, noyabr | 136,650,1888,1180 | hero 4, «Ichkarida» 3 |
| `nakopitelniy-f3` 640/970 | nakopitelniy | 190,1060,1296,810 | hero 5 |
| `tomonlar` 640/1280/1920 | `tomonlar/03-platforma-tomonlar.png` | — | hero 6 |
| `tomonlar-mobil` 390/780 | `tomonlar/03-platforma-tomonlar-mobil.png` | 0,190,780,1040 | hero 6 (telefon) |

Crop sabablari (egasi qarori 2026-12-16):
- UI ba’zi joyda noyabr F-2 ni «tasdiqlangan» deb ataydi (aslida «pudratchi yakunladi, tasdiq emas») — bunday yorliqlar
  kadrdan tashqarida qoldirilgan (F-2 tarixi tepasidagi hisoblagich, nakopitelniy filtrlari va ogohlantirishi);
- `fakt` — «tasdiqlangan F2 narxida» izohi kadr ostida qoladi;
- F-2 ning mobil kadri ishlatilmaydi (egasi), telefonda desktop kadrining `focus` atrofi ko‘rsatiladi.

Hero sahnalaridagi hisoblagich qiymatlari (124; 7 504 765 967,35; 2 536 057 303,76; 37; 987 109 280,00) shu sun’iy kadrlarning o‘zidan.

Konvertatsiya (ffmpeg, lanczos): WebP `-quality 82`, AVIF `libaom-av1 -still-picture 1 -crf 30`, `yuv444p`
(matn chetlari aniq qolsin). Yo‘riqnoma: PNG → (kerak bo‘lsa crop) → o‘lchamlar → `intro/tour-scenes.ts` ga bitta yozuv
(`focus`/`spot` — kadrning foizlarida; mobil kadr bo‘lsa `mobile` + `mspot`, 390×520 crop foizlarida).

Eski 2026-10-09 JPEG lavhalari va 2026-12-16 dagi smeta-import kadrlari (resurs-faqat fayl, «Ishlar 0», kursor belgisi) olib tashlandi.
Bu lavhalar capture paytidagi UI ning statik ko‘rinishi; tasvirlangan har bir jarayon production-tayyor degani emas.
