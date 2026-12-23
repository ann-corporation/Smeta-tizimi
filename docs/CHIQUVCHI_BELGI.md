# Tizimdan tashqariga chiqadigan narsalar va QURAI belgisi

Egasi (2026-12-23): «ilovadan yuborilayotgan har narsada tizim reklamasi qo'shilib ketishi kerak — jalb qilish uchun».

## Qoida

- Matn: `QURAI — qurilishni boshqarish tizimi · qurai.uz` (hujjat kolontitulida avvalgi `QURAI · qurai.uz orqali tayyorlandi` qoladi).
- Havola: faqat `https://qurai.uz/?ref=belgi-<tur>` (`hujjat`, `tekshiruv`, `taklif`, `ulashish`). Hujjat id, kompaniya nomi, shaxsiy ma'lumot URL ga qo'yilmaydi. `public/manba.js` `ref` ni birinchi tashrifda `ref_kod` sifatida saqlaydi.
- Belgi hujjat tanasiga, imzo bloklariga, rasmiy shakl ramkasiga tushmaydi; faqat kolontitul/sahifa cheti. Sahifa soni o'zgarmaydi.
- Odamning o'z yozgan xabari, rasmi va fayl mazmuni o'zgartirilmaydi.
- Yolg'on da'vo yo'q («№1», sonlar va h.k.).

## Yagona yordamchilar

| Muhit | Joy |
|---|---|
| Excel / zip | `lib/hujjat-yozuvchi/tizim-imzo.ts` (`downloadBlob` yo'li) |
| PDF | `lib/hujjat-pdf/pdf.ts` |
| Xabar / havola | `lib/brend-belgi.ts` |
| Ochiq sahifa | `components/brend/QuraiBelgisi.tsx` |
| Android ulashish | `feature/docs/DocFiles.kt` + `strings_belgi.xml` |

## Inventar

| Chiqadigan narsa | Kim oladi | Belgi | Qayerda |
|---|---|---|---|
| Excel hujjatlar (F-2, F-3, M-29, AOSR, aktlar, schyot, HR, reestr) va zip paketlar | buyurtmachi, texnadzor, buxgalter, xodim | oldin bor | kolontitul va fayl xususiyatlari |
| PDF (server, AOSR, schyot) | shular | oldin bor; **endi bosiladigan havola** | pastki chet |
| Chop ko'rinishi (brauzer) | shular | oldin bor (kompaniya dizaynidagi logotip sozlamasi o'chirsa chiqmaydi) | tepa va pastki chet |
| Foto-hisobot (HTML/Excel) | buyurtmachi | oldin bor (HTML da o'sha sozlamaga bog'liq) | sarlavha va pastki qator |
| QR tekshiruv `/t/:token`, `/tekshir/:kod` | hujjatni olgan begona odam | **yangi**: natija ostida taklif kartasi (topilmasa — kichik qator) | sahifa oxiri |
| Texnadzor paneli `/tekshiruv/:token` | texnadzor | **yangi** | sahifa oxiri |
| Obyekt ulashish `/ulash/:kod` | buyurtmachi, hamkor | **yangi** | sahifa va Telegram xabar matni |
| Ish joyi taklifi `/qoshil/:kod` | yangi xodim | **yangi** | sahifa oxiri |
| Kompaniya taklifi `/kompaniya-taklif/:kod` | tashqi kompaniya | **yangi** | sahifa oxiri |
| Bitim eshigi `/bitim-eshik/:token` | ikkinchi tomon (hisobsiz) | sarlavhada bor edi; **endi havola ham** | sahifa oxiri |
| Xodim taklifi (telefon + kod) tayyor xabari va Telegram | xodim | **yangi** qator | xabar oxiri |
| Emailsiz taklif `/taklif/:token` | xodim | oldin bor (bosh sahifa qobig'i) | — |
| `/tender`, `/bozor`, `/uy/:slug` | xaridor, yetkazuvchi | **yangi** | sahifa oxiri |
| `/yuk`, `/ijro`, `/imzo`, mahsulot sahifalari | mehmon | oldin bor | — |
| Android: fayl ulashish (hujjat, paket, skaner PDF, AOSR, veb yuklab olish) | har kim | **yangi** izoh (`EXTRA_TEXT`) | yuboruvchi o'chira oladi |
| Telegram bot: ma’lumotli javoblar (`/navbat`, `/reys`, `/darvoza`, `/ishim`, `/bugun`) | foydalanuvchi, u uzatsa boshqalar | **yangi** matn oxiri (`QURAI · qurai.uz`); tasdiq markeri oxirida qoladi | `functions/_shared/telegram.ts` `belgiliXabar` |
| Telegram bot: bildirishnoma va topshiriq xabari | foydalanuvchi | **yangi** oxirgi tugma qatori (`?ref=belgi-ulashish`), matn o‘zgarmaydi | `belgiliTugmalar` |
| Telegram bot: qisqa suhbat javoblari, menyu, Jarvis, kamchilik eslatmasi, reliz xabari | foydalanuvchi | hozircha yo‘q (aniq matnni talab qiladigan testlar bor) | — |
| Telegram kanal postlari | obunachilar | qo‘yilmaydi — o‘z kanalimiz | — |
| Telegram bot: hujjat/paket yuborish | foydalanuvchi, u orqali boshqalar | fayl ichida (yuqoridagi) | — |
| Email (kod, eslatma) | o'z foydalanuvchimiz | QURAI nomidan yuboriladi; o'zgartirilmadi | — |

## Hali qo'yilmagan

- Faqat havola nusxalanadigan joylar (`TaklifHavolalari`, `KompaniyaTaklifKarta`, `OdamTaklifForma`, `ObyektUlash` «Nusxalash»): nusxada toza havola qoladi; belgi ochiladigan sahifada.
- Suhbat xabarini nusxalash/uzatish: odamning o'z matniga reklama qo'shilmaydi.
- Rasm (foto, skaner surati), diagramma rasmi: suv belgisi dalil suratini o'zgartiradi — egasi qarori.
- Navigator havolalari (xarita ilovasiga o'tish): matn qo'shib bo'lmaydi.
- Windows ilovasi: ulashish oynasi yo'q, fayl saqlanadi (belgi fayl ichida).
- Excel/PDF bo'lmagan eksportlar (JSON, matn paketi, 1C/bank almashinuv fayllari): mashina formati, tegilmaydi.
- Telefon kamerasidan olingan asl fayllar va Diskdagi yuklangan fayllar: begona fayl, o'zgartirilmaydi.

## Egasiga savollar

1. Pullik «belgisiz» (white-label) variant kerakmi? Hozir sozlama qo'shilmadi, belgi yoqilgan.
2. Mavjud «logotip kolontitulda» hujjat dizayni sozlamasi chop ko'rinishi, foto-hisobot va QR markazidagi belgini o'chira oladi. Shunday qolsinmi?
3. Yuboriladigan rasmlarga kichik suv belgisi qo'yilsinmi?

## Manba va sir yo'llar

`manba.js` birinchi tashrif yo'lini (`landing`) saqlaydi. Havolaning o'zi sir bo'lgan yo'llarda (`src/lib/maxfiy-yol.ts` ro'yxati) token o'rniga `:token` yorlig'i saqlanadi: mijozda (`manba.js`, eski yozuv ham tozalanadi), serverda (`manba-server.ts`) va kamchilik izida (`yolTozala`). Yangi parametrli marshrut qo'shilsa, `maxfiy-yol.test.ts` uni maxfiy yoki ochiq deb belgilashni talab qiladi. QR dan kirgan mehmonda tekshiruv sahifasidagi havola `ref` ni qayta yozmaydi (first-touch), manba `landing` (`/t/:token`) dan ko'rinadi.
