# QURAI qo'llanmasi: kanal @qurai_uz uchun postlar, surat va videolar

Qo'lda ishlatiladigan operatsion vosita (CI emas). Suratlar va videolar HAQIQIY tizimdan olinadi (generatsiya yo'q).
Prodga YOZMAYDI: faqat o'qiydi va suratga oladi (video stsenariylari sinov kompaniyada demo yozuv kiritishi mumkin, 440 da).

## Xavfsizlik
- Faqat sinov ekotizimi kompaniyalari: 433 Buyurtmachi, 434 Texnik nazorat, 435 Loyihachi, 436 Laboratoriya, 437 Yetkazuvchi, 438 Subpudratchi, 439 Logistika tashuvchi, 440 Bosh pudratchi ("SINOV - ... (test)"). Ro'yxat: `scenariylar.json` > `ruxsatKompaniyalar`.
- Faol kompaniya id si ro'yxatda bo'lmasa YOKI nomi `SINOV — ` bilan boshlanmasa (`nomPrefiks`) skript to'xtaydi (chiqish kodi 3), surat olinmaydi.
- Yangi tomon kompaniyalari (bank, sug'urta, texnika ijarasi, direksiya, davlat buyurtmachisi, inspeksiya, ekspertiza, mualliflik nazorati, investor, brigada, UK): id lari `yangiTomonKompaniyalar` ga yoziladi (hozir null: stsenariy o'tkazib yuboriladi) va `ruxsatKompaniyalar` ga ham qo'shiladi.
- Har stsenariyda `kompaniya` maydoni: ko'pchilik 440; texnadzor 434, murojaat (RFI) 435, laboratoriya 436, ta'minot 437, subpudrat kunlik fakt 438, texnika ijarasi 439, buyurtmachi 433.
- Telefon/email (selektor va regex bo'yicha) blur qilinadi: `scenariylar.json` > `maska`.
- Skript login, parol yoki kod KIRITMAYDI. `.sessiya.json` gitignore da (cookie ichida - hech kimga bermang).

## Tayyorgarlik (bir marta)
```
cd frontend && npm ci && npx playwright install chromium
ffmpeg -version        # videolar uchun (mp4); yo'q bo'lsa o'rnating
```

## 1. Kirish (odam)
```
node ops/qollanma/kirish.mjs
```
Ochilgan oynada egasi hisobi (foydalanuvchi 183) bilan O'ZINGIZ kiring, so'ng terminalda Enter. Sessiya `ops/qollanma/.sessiya.json` ga yoziladi.

## 2a. Import (BIRINCHI, bir marta)
Hamma narsa shu import qilingan qatorlar ustiga quriladi, shuning uchun boshqalardan OLDIN:
```
node ops/qollanma/import.mjs --quruq     # fayl/sozlamani tekshiradi
node ops/qollanma/import.mjs             # 440 da "Namuna obyekt — o‘quv binosi" obyektiga namuna/namuna-smeta.xlsx ni yuklaydi
```
Fayl: `scenariylar.json > import.fayl` (yoki `QOLLANMA_SMETA_FAYL`). Repo OCHIQ: faqat SUN'IY namuna ishlatiladi (`namuna/smeta.mjs` -> `node ops/qollanma/namuna/yasash.mjs`); haqiqiy loyiha smetasi, fayl nomi va summalari repoga ham, suratlarga ham kirmaydi. Qadam suratlari `smeta-import/1N-import-*.png`, video `smeta-import/import-butun.mp4` (slowMo, kursor belgisi; 60 s dan uzun bo'lsa tezlashtiriladi). Import ustasi tugmalari nomga qarab bosiladi: chiqmasa `import.mjs` dagi `oldinga` regexini UI ga moslang.

## 2. Suratlar va videolar
```
node ops/qollanma/suratlar.mjs --quruq                 # ro'yxat (hech narsa ochilmaydi)
node ops/qollanma/suratlar.mjs                         # hamma suratlar (78 stsenariy, mobil variantlar -mobil.png)
node ops/qollanma/suratlar.mjs --bolim f2              # bitta bolim
node ops/qollanma/suratlar.mjs --id f2-reestr
node ops/qollanma/suratlar.mjs --kompaniya 434
node ops/qollanma/suratlar.mjs --faqat-video           # hikoya videolari: smeta ko'rish, fakt, F-2, suhbat, buyurtmachi 433, texnadzor 434, sub 438
```
Natija: `frontend/public/qollanma/<bolim>/<nn>-<nom>.png`, `<bolim>/<nom>.mp4` (<= 60 s, <= 20 MB), `manifest.json`.
Suratlarni KO'ZDAN KECHIRING (maxfiy ma'lumot, bo'sh ekran, xato). Ba'zi sahifalar (masalan Obyekt > Boshqa, Suhbatlar qatori) selektorga bog'liq: "ixtiyoriy" qadam bajarilmasa ogohlantirish chiqadi; kerak bo'lsa `scenariylar.json` dagi `oldin`/`qadamlar` ni tuzating. Sinov kompaniyalar ma'lumot bilan to'lgach qayta oling.

Hikoya tartibi (bitta video-yo'l): import > smeta ko'rish > fakt > F-2 (imzo zanjiri, Excel) > buyurtmachi 433 aktni ko'radi > texnadzor 434 remark > sub 438 kunlik fakt.

## 2b. Taqdimot (PDF)
```
node ops/qollanma/taqdimot.mjs     # faqat haqiqiy suratlardan: ops/qollanma/chiqish/QURAI-qollanma-taqdimot.pdf (gitignore)
```

## 3. Deploy
Suratlar `https://qurai.uz/qollanma/...` dan ochilishi shart (Telegram o'zi yuklab oladi). Commit + merge + deploy qiling (PR orqali).

## 4. Postlar
`ops/qollanma/postlar/NN-slug.md`: front matter + `## UZ` (<= 1000 belgi, suratli caption) + `## RU` (qisqa). Tekshirish:
```
node ops/qollanma/postlar.mjs
```

## 5. Yuborish (qoralama; chiqarmaydi)
Superadmin sessiya cookie si muhitda (chop etilmaydi; `scripts/tg-kanal.mjs` bilan bir xil):
```
$env:QURAI_COOKIE="sess=..."
node ops/qollanma/yubor.mjs                    # DRY-RUN (standart): nima yuborilishini ko'rsatadi
node ops/qollanma/yubor.mjs --faqat f2 --yubor # bitta postni qoralama qilib yuborish
node ops/qollanma/yubor.mjs --yubor [--ru]     # hammasi, bittadan; --ru: RU matn alohida qoralama
```
Egasi Telegramda har qoralamadagi **[Chiqarish]** ni bosadi. Faqat Telegram yuboriladi (`tarmoqlar: ['telegram']`; Facebook/Instagram yo'q).
`post_taklif` bitta rasm YOKI bitta video qabul qiladi: video bo'lsa video, aks holda rasm; qolgan suratlar saytda qoladi.

## 6. Mundarija (pin)
Postlar chiqqach har birining Telegram xabar id sini `ops/qollanma/havolalar.json` ga yozing: `{"f2": 123, "aosr": 124}`.
```
node ops/qollanma/yubor.mjs --mundarija --korsat       # matnni ko'rish
node ops/qollanma/yubor.mjs --mundarija --yubor        # qoralama; chiqargach uni Telegramda O'ZINGIZ pin qiling
```
id yo'q postlar uchun mundarijada qurai.uz sahifa havolasi turadi.
