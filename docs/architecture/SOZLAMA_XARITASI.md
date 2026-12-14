# Sozlama xaritasi (F4): eski sahifa -> yangi qatlam

Egasi qarori 08-09.12: sozlama 3 qatlam. Yangi ko'rinish (`/q/men`, `/q/kompaniya`, `/q/pult`) superadmin «Yangi ko'rinish (sinov)» eshigi ortida; eski menyu o'zgarmagan.
Reestr: `frontend/src/qobiq/qobiq-reestr.json` -> `sozlama`; ko'rinish qoidasi: `frontend/src/qobiq/sozlama/ruxsat.ts` (server baribir har so'rovda tekshiradi).
Kirish: yuqori o'ngdagi profil tugmasi (Men / Kompaniya / Pult). Tokenlar yuqori panelda (Men / Kompaniya) har doim ko'rinadi.

Qoida (§7): shaxsiy ish joyida foydalanuvchi rol/modulni erkin tahrirlaydi; kompaniyada faqat ruxsatlilar (direktor yoki `company.member.manage` / `company.profile.update`) ko'radi va tahrirlaydi; Pult — faqat superadmin.
Platforma: veb — Men + Kompaniya + Pult; Windows/Android — Men + Kompaniya (reestr `platforma`; Pult faqat veb).

| Eski marshrut | Yangi joy | Izoh |
|---|---|---|
| `/admin/akkaunt?bolim=profil` | Men -> Profil | |
| `akkaunt?bolim=kirish` | Men -> Kirish usullari | |
| `akkaunt?bolim=qulf` | Men -> PIN va biometrik | |
| `akkaunt?bolim=xavfsizlik`, `akkaunt?bolim=desktop` | Men -> Seanslar va qurilmalar | ikkalasi bitta bo'limda |
| `akkaunt?bolim=bildirishnoma` | Men -> Bildirishnomalar | |
| `akkaunt?bolim=imzo` | Men -> Mening imzom | |
| `akkaunt?bolim=korinish`, `akkaunt?bolim=modullarim` | Men -> Ko'rinish va modullarim | |
| `akkaunt?bolim=kompaniyalar` | Men -> Mening kompaniyalarim | |
| `akkaunt?bolim=tarif` | o'chiriladi | sabab: yuza KPI + «Tez orada»; token yuqori panelda va Men -> Shaxsiy token |
| `akkaunt?bolim=hub` | o'chiriladi | sabab: Sozlamalar markazining dublikati |
| `/admin/sozlamalar` (Sozlamalar markazi) | o'chiriladi | sabab: faqat havola katalogi (dublikat); har sozlama o'z joyida; ish sahifalari (nakrutka, narx manbalari, AI ...) Asboblar/AI da qoladi |
| `/admin/tokenlar` | Men -> Shaxsiy token (ish joyi tokeni) | Kompaniya tokeni — yuqori panel; to'lov tasdig'i — Pult |
| `/admin/korzinka` | Kompaniya -> Kompaniya korzinkasi; Men -> Korzinka (faqat o'zim o'chirgan) | 30 kun + avto-tozalash (migratsiya 20270212003800) |
| `kompaniya?tab=profil` | Kompaniya -> Rekvizit | |
| `kompaniya?tab=azolar`, `tab=bolimlar`, `tab=desktop` | Kompaniya -> A'zolar | taklif, bo'limlar, qurilmalar bitta joyda |
| `kompaniya?tab=rollar` | Kompaniya -> Rollar va modullar | faqat ROL TANLASH + rol nima beradi jadvali; individual ruxsat konstruktori OLIB TASHLANADI (server faqat 11 funksiyada tekshiradi) |
| `kompaniya?tab=modullar` | Kompaniya -> Rollar va modullar | faqat ruxsatlilarga ko'rinadi |
| `kompaniya?tab=loyiha` | o'chiriladi | sabab: placeholder (allaqachon tabdan yo'q) |
| `kompaniya?tab=audit` | Kompaniya -> Audit | hamma modul, filtr, sahifalash (08.12 tuzatilgan) |
| `kompaniya?tab=sozlamalar` | Kompaniya -> Hujjatlar | F-2 tasdiq tartibi, dizayn, imzochilar |
| `kompaniya?tab=integratsiya` | Kompaniya -> Integratsiyalar | haqiqiy holat; soxta amal tugmalari yo'q |
| `/admin/kompaniya` (Men haqimda, A'zoliklarim, Yangi kompaniya) | Men -> Mening kompaniyalarim | «Yangi kompaniya ochish» formasi hozircha faqat eski sahifada (QOLGAN) |
| `/admin/hujjat-dizayn` | Kompaniya -> Hujjatlar | |
| `/admin/boshqaruv#pult`, `#kompaniyalar` | Pult -> Kompaniyalar | STIR navbati shu yerda |
| `boshqaruv#foydalanuvchilar` | Pult -> Foydalanuvchilar | |
| `boshqaruv#tolovlar`, `#token`, `#sozlamalar` | Pult -> Tariflar va token | to'lov tasdig'i, token jurnali/saga, token narxi |
| `boshqaruv#ai` | Pult -> AI nazorati | |
| `boshqaruv#audit` | Pult -> Platforma auditi | |
| `boshqaruv#umumiy`, `#telegram` | Pult -> Tizim sog'ligi | |
| `boshqaruv#kataloglar` | Pult -> Kontent | |
| `boshqaruv#ai-muhandis` | o'chiriladi | sabab: bo'sh (0 vazifa) |
| `boshqaruv#funksiyalar` | o'chiriladi | sabab: siniq dublikat |
| `/admin/system-control` (7 tab) | o'chiriladi (Windows qurilmalari -> Kompaniya -> A'zolar; integratsiya holati -> Kompaniya -> Integratsiyalar) | sabab: seed/soxta tablar, nusxalar |
| `/admin/ruxsatlar-jadvali`, `/admin/tizim-xaritasi`, `/admin/osuvchi` | o'zgarmaydi (superadmin/ish sahifasi) | sozlama emas |

## Qolgan ishlar (bu PR da YO'Q)
- Windows/Android: reestr, umumiy Kotlin (`QobiqReestr.sozlamaQatlamlari`) va test tayyor; Men/Kompaniya ekranlari (Compose) yozilmagan.
- Maxfiylik (Men): backend yo'q (§2.1 ro'yxatida ham yo'q) — soxta sahifa qo'shilmadi.
- §2.1 #6 (veb seanslar reestri), #7 (yangi qurilma xabari), #8 (kirish usulini yoqish/o'chirish RPC), #9 (hodisa x kanal matritsa), #19 (API kalit, Drive, Click), #21 (taklif muddati, oxirgi faollik), #22 (AI global o'chirgich), #23 (tizim sog'ligi agregati + arxivlash tugmasi): backend yo'q, katta.
- Korzinka: eski 3 tur (obyekt, smeta, sklad) uchun «kim o'chirgan» yozilmaydi va avto-o'chirilmaydi.