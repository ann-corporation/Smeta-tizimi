# Haqiqiy mahsulot lavhalari

**2026-12-16** — `ops/qollanma` capture tool (Playwright, 2× DPR), **SINOV** test kompaniyasi
(«SINOV — Bosh pudratchi (test)», obyekt «Amfiteatr — Navoiy (namuna)»). Faqat haqiqiy ekranlar:
generatsiya qilingan yoki tahrirlangan UI, o‘zgartirilgan biznes qiymati yo‘q. Shaxsiy telefon/email yo‘q
(tanlangan kadrlarda xodimlar ro‘yxati yo‘q). Kadrlardagi qizil doira — capture vositasining kursor belgisi.

`tour/` — `<nom>-<kenglik>.<avif|webp>` (640/1280/1920), manba PNG 2560×1600 dan:

| fayl | manba (`frontend/public/qollanma/…`) | qayerda |
| --- | --- | --- |
| `smeta-import-natija-*` | `smeta-import/17-import-natija-qatorlar.png` | hero sayohat 1 (+ 2 ning mobil/fallback kadri) |
| `smeta-import-video.mp4` | `smeta-import/import-butun.mp4`, 22–46 s, 2× tezlik, `crop=1152:720` (kulrang chet olib tashlandi), ovozsiz | hero sayohat 2 (faqat keng ekran) |
| `smeta-import-video-poster.webp` | shu klipning 1-kadri | video poster |
| `smeta-podval-*` | `smeta-import/18-import-natija-jamlar.png` | hero 3, «Ichkarida» 3 |
| `smeta-farq-*` | `smeta-import/20-import-natija-pastga.png` | hero 4, «Ichkarida» 2 |
| `obyekt-zanjir-*` | `smeta-import/13-import-obyekt-ochildi-holat.png` | hero 5 (Fakt) |
| `obyektlar-f2-*` | `smeta-import/11-import-obyektlar.png` | hero 6 (F-2), «Ichkarida» 1 |

Konvertatsiya (ffmpeg, lanczos): WebP `-quality 82`, AVIF `libaom-av1 -still-picture 1 -crf 30`, `yuv444p`
(matn chetlari aniq qolsin). Video: `libx264 -crf 26 -movflags +faststart`, ~330 KB.
Hero sahnalaridagi hisoblagich qiymatlari (masalan 115 857 462 490,00) shu kadrlarning o‘zidan ko‘chirilgan.

Yangi sahna qo‘shish: PNG ni shu uch o‘lchamga o‘tkazing, `intro/tour-scenes.ts` ga bitta yozuv qo‘shing
(`focus`/`spot` — kadrning foizlarida). Mobil kadr (`*-mobil.png`, 780×1688) bo‘lsa `mobile: '<nom>-mobil'`
(390/780 o‘lchamlar) va `mspot` bering — aks holda telefonda 16:10 kadrning `focus` atrofi kesib ko‘rsatiladi.

Eski 2026-10-09 JPEG lavhalari (`document-workspace.jpg`, `catalog-works.jpg`, `work-resources.jpg`) olib tashlandi.
Bu lavhalar capture paytidagi UI ning statik ko‘rinishi; tasvirlangan har bir jarayon production-tayyor degani emas.
