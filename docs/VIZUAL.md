# Vizual tushuntirish: rahbar ko'rinishlari

Egasi (2026-12): «raqam charchatadi odamni, vizual tushuntirishga e'tibor qaratilishi kerak», «oddiy ish uchun juda murakkablashib ketgan, Telegramday sodda bo'lsin».

## Qoida

1. Bitta ekranda bitta savol va bitta asosiy rasm. Rasm ustida bitta xulosa gapi turadi.
2. Raqam rasmning o'zida qisqa yoziladi («1,24 mlrd»). Tiyinigacha aniq summa, izoh va jadval qatorni bosganda ochiladi.
3. Noma'lum (null) shtrixlangan bo'lak va «noma'lum» so'zi bilan ko'rsatiladi. Nol bo'lib chizilmaydi. Shtrixning uzunligi miqdorni bildirmaydi.
4. Rang yagona belgi emas: yonida so'z, ishora (+ / −) yoki yo'nalish (nol chizig'idan chapga yoki o'ngga) bor.
5. Yangi pul hisobi yo'q. Rasm ham, xulosa ham mavjud `...Hisobla` funksiyalari natijasidan. Sharshara qadamlarining o'rni `hisob-yadro` bilan qo'yiladi; qadamlar natijaga yopilmasa rasm chizilmaydi.
6. Turli narxdagi pul (sotuv narxi, tannarx, QQS bilan) bitta tasmaga qo'shilmaydi.
7. Ro'yxat tartibi: loyiha, shartnoma, obyekt (umumiy `IyerarxiyaRoyxat`, docs/IYERARXIYA.md). Eng og'ir obyekt turgan loyiha birinchi va ochiq.

## Ko'rinishlar

| Ko'rinish | Bitta savol | 3 soniyada tushuniladigani | Rasm | Bosilganda |
|---|---|---|---|---|
| Moliya bosh sahifa | Bugun qayerga qaray? | Beshta savolning javobi | 5 karta: savol, xulosa, kichik rasm | To'liq ko'rinish |
| Pul qayerda qotgan | Pulim qaysi bosqichda turibdi? | Qaysi bo'lak eng katta | Bitta tasma: F-2 yo'q, F-3 yo'q, to'lanmagan, noma'lum | Bosqichning aniq summasi, yoshi, eng kattalari, amal |
| Qaysi obyekt zararda | Qaysi biri pul yeyapti va nega? | Chapga ketgan qizil ustun | Har obyektga umumiy shkalada ustun | Sharshara: ustama, oshgan va tejalgan turlar, F-2 qilinmagan ish, natija; 6 oy ustunlari |
| Kim kechiktiryapti | To'p kimda va necha kundan beri? | Eng uzun chiziq kimniki | Vaqt yo'li: o'ng chet bugun, nuqta har ish | Qaysi ishlar, obyekt, summa |
| Bu oy nima kerak | Oy oxirigacha pul yetadimi? | Ikki tasma farqi, «Yetmaydi» bo'sh joyi | Kerak (4 qism) va buyurtmachi qarzi; oy kunlari tasmasi | Har material: omborda, yo'lda, olish kerak; aniq raqamlar |
| Material: smeta va haqiqat | Material qayerda yo'qolyapti? | Eng uzun ustun | Besh farq umumiy shkalada | Kutilgan va haqiqiy juft ustun; arzon yopilganda aktdagi narxdan haqiqiyga o'q |
| Uch foyda | Nega foyda uch xil chiqadi? | Uch ustun bir xilmi | Uch ustun | Sharshara: birinchidan ikkinchiga, ikkinchidan uchinchiga; izohlar |
| Foyda / zarar | Plyusdamizmi? | Ishdan xarajat ayrilsa nima qoladi | Sharshara: ish, xarajat, natija; smeta va haqiqiy juft ustunlar | Aniq raqamlar, manba, jadval |
| Narx va tannarx | Aslida qancha turdi, qolgani qanchaga tushadi? | Haqiqiy ustun smetadan uzunmi | Juft ustun: smetada va haqiqiy, smetada va bugun, yutildi va yo'qotildi; davrlar ustunda | Davr, razdel, material, narx tarixi chizmasi |
| Rahbar paneli | Bugun nima yonyapti? | Uch karta | Pul, zarar, kechikish kartalari | Moliyadagi o'sha ko'rinish |
| Bosh sahifa (boss, rahbar) | Pulim qayerda, kim kechikyapti? | O'sha uch karta | Pul, kechikish, zarar kartalari | Moliyadagi o'sha ko'rinish |
| To'lovlar | Bu oy pul keldimi? | Kelgan summa yoki oxirgi to'lov sanasi | 6 oy ustunlari; har shartnomada shartnoma va to'langan juft ustuni | Aniq raqamlar, shu shartnomaga to'lov kiritish |
| Fakturalar | Qaysi fakturaning tovari omborga kirmagan? | Nechta faktura kutyapti | Bitta tasma: kirmagan, qabul qilingan, tovarsiz, noma'lum | Tovarlar, STIR, omborga qabul |

Hali rasmga o'tmagan:

- Rahbar panelining qolgan bloklari (Boshqaruv markazi, real foyda, portfel jadvali).
- Narx va tannarxning ichki ro'yxatlari va xulosa gaplari (summalar to'liq yozilgan), «Yetkazib beruvchi» savoli.
- «Kim kechiktiryapti» loyiha bo'yicha guruhlanmaydi: savol odam haqida.

## Kirish tartibi

`/admin/moliya` tabsiz ochilsa bosh sahifa chiqadi: beshta karta va «Yana» (Foyda / zarar, Narx va tannarx, Uch foyda, To'lovlar, Fakturalar, Shartnoma liniyasi). Eski `?tab=...` havolalarining hammasi o'z ko'rinishini ochadi, `?tab=shartnoma` esa avvalgidek Shartnoma liniyasiga o'tadi. Karta ekranga yaqinlashgandagina o'qiladi (`useKorindi`).

## To'plam

- Rasm bo'laklari: `frontend/src/components/vizual/Chizma.tsx` (oddiy SVG, eni foizda, kutubxonasiz). `UlushTasma`, `Ustun`, `Sharshara`, `KechikishYoli`, `JuftUstun`, `OyUstunlari`, `QoplamaChizma`, `OyKunlari`, `Izohlar`, `Ochilma`.
- Kartalar: `frontend/src/components/vizual/RahbarKartalari.tsx`.
- Ranglar mavjud tokenlardan: qismlar `kat-chel`, `kat-mash`, `kat-ob`, `kat-mat`; holat `ok`, `danger`, `text-mute`.

## Android va Windows uchun model

Shakllar `frontend/src/lib/vizual/turlar.ts` da, oddiy JSON. Tuzuvchi funksiyalar `modellar.ts` da, so'z bilan ifodasi `matn.ts` dagi `modelMatni` da (ekran o'qigich uchun; yordamchi ham shuni ishlatishi mumkin).

| `tur` | Maydonlar |
|---|---|
| `ulush` | `qismlar[{id, nom, qiymat, rang}]`, `nomalumBor` |
| `ustunlar` | `qatorlar[{id, nom, qiymat, rang}]`: umumiy shkala, 0 doim ichida |
| `sharshara` | `qadamlar[{id, nom, turi: jami yoki qadam, qiymat, dan, gacha, izoh, yol}]` |
| `kechikish` | `shkala` (kun), `qatorlar[{id, nom, engKun, kunlar[], sanasiz}]` |
| `juft` | `asosNomi`, `haqiqiyNomi`, `asos`, `haqiqiy`, `birlik` |
| `oylar` | `oylar[{oy, qiymat}]` |
| `qoplama` | `kerak[]`, `kerakJami`, `nomalumBor`, `bor`, `yetmaydi` |

`rang` token emas, vazifa: `a`, `b`, `c`, `d` (qismlar), `yaxshi`, `yomon`, `neytral`. Har platforma o'z tokeniga bog'laydi. `qiymat: null` noma'lum degani.
