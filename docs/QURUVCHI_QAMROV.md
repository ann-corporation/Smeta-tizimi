# Quruvchi tomoni qamrovi (bosh pudratchi / subpudratchi)

Holat: 2026-12-22. Manba — kod (`frontend/src/lib/reestr/sahifa.ts`, `frontend/src/admin/**`, `frontend/src/api/**`), real ma'lumot ishlatilmagan.
Egasining yo'nalishi (22.12): QURAI ga birinchi bo'lib quruvchi va unga bog'liq qatlam qiziqadi — shu tomonni to'liq qamrash.

Belgilar: **T** — to'liq oqim (kiritish → hujjat/natija), **Q** — qisman (nima yetishmasligi yozilgan), **Y** — yo'q.
«(yangi)» — shu o'tishda `/admin/maydon` («Qurilish maydoni») ichida qo'shilgan.

## 0. 2026-12-31 qayta tekshiruv (kod bo'yicha, prod ko'rilmagan)

1-bo'lim jadvali 22-dekabr holati. Undagi 66 ta Q/Y qatordan bugun 39 tasi T, 21 tasi Q, 6 tasi Y edi (main f4f368b1). `claude/r9-qurilish-qamrovi` tarmog'i qo'shgani (migratsiyalar qo'llangach ishlaydi):

| Ish | Joy | Migratsiya |
|---|---|---|
| M-29: norma (akt bo'yicha), haqiqiy sarf, farq, sabab, oy boshi/oxiri qoldig'i, ishlar va kompaniya bo'yicha | `/admin/m29` | 20270303160000 |
| Asbob va jihoz: berish, topshirish, qaytarish, shikast, yo'qolish, ta'mir, qiyoslash muddati | `/admin/logistika` → Asboblar; xodim kartasi | 20270303161000 |
| АОСР hajmi faktga nisbatan (kam/ortiq/noma'lum), sertifikat zanjiri, reestrda yetishmayotganlar | `/admin/maydon` ijro/topshirish, `/admin/aosr` | 20270303162000 |
| Texnazorat: sxema va sertifikat | nazorat qabul oynasi | 20270303182100 |
| Kafolat ushlanmasi, avans zachoti, yakuniy qabul sanasi | To'lov zanjiri, shartnoma kartasi | 20270303163000 |
| Kechikish sababi (to'xtalishlar bilan) | `/admin/grafik` | yo'q |
| PPR, sifat rejasi, ruxsatnoma arizasi | `/admin/maydon?tab=reja`, obyekt ruxsatnomalari | 20270303164000 |
| Texnika TO, ta'mir, ehtiyot qism | `/admin/erp?modul=tamir` | 20270303164100 |
| Pretenziyalar reestri | shartnoma kartasi | 20270303164200 |

Hali ochiq: 31 turdagi hujjat va topshirish to'plami yuklanmaydi (token narxi — egasi qarori); KTU serverda saqlanmaydi; buyurtmachiga kunlik hisobot yuborilmaydi; АОСР ko'rigiga sana bilan chaqiruv; yetkazuvchiga qaytarish akti; mashina ishi obyekt tannarxiga; ta'mir puli; cho'kish kuzatuvi; soliq deklaratsiyasi; planerka bayonnomasi.

## 1. Rol × ish xaritasi

### 1.1 Direktor (rahbar)
| Ish | Davr | Holat | Sahifa / hujjat | Yetishmaydi |
|---|---|---|---|---|
| Obyektlar holati, pul ko'rsatkichlari | kun | T | `/admin/dashboard` | — |
| Haftalik progress xulosasi | hafta | Q (yangi) | `/admin/maydon?tab=hafta` | bir obyekt; obyektlar yig'masi va chop shakli yo'q |
| Pul oqimi va ish grafigi | oy | T | `/admin/grafik` | — |
| Qarzdorlik (postavshik, subpudrat) | hafta | Q | `/admin/qarzdorlik` (beta) | beta, eslatma yo'q |
| Shartnomalar svodi | oy | T | `/admin/shartnoma-liniya` | — |
| Planerka bayonnomasi → topshiriq | hafta | Q | `/admin/topshiriqlar` | bayonnoma hujjati yo'q |
| Modullar orasidagi farqlar | hafta | T | `/admin/solishtiruv` | — |

### 1.2 Bosh muhandis
| Ish | Davr | Holat | Sahifa / hujjat | Yetishmaydi |
|---|---|---|---|---|
| Texnik nazorat tekshiruvi | kun | T | `/admin/nazorat`, `/admin/nazorat/jurnal` | — |
| Ijro hujjatlari to'liqligi (har ish) | hafta | Q (yangi) | `/admin/maydon?tab=ijro` | ijro sxemasi va sertifikat saqlanmaydi |
| Remark / predpisaniya kuzatuvi | kun | Q (yangi) | `/admin/maydon?tab=eslatma` | HSE predpisaniya turi yo'q; eslatma (push) yo'q |
| Chizma revizyalari | hafta | T | `/admin/chizmalar` | — |
| PPR / texnologik karta | oy | T (20270303164000 qo'llangach) | `/admin/maydon?tab=reja` | — |
| Sifat rejasi (ish bo'yicha nazorat nuqtalari) | oy | T (20270303164000 qo'llangach) | `/admin/maydon?tab=reja` | rejaning chop shakli yo'q |
| Kechikayotgan ishlar | kun | Q | `/admin/grafik`, `/admin/maydon?tab=bugun` | sabab yozuvi yo'q |

### 1.3 PTO muhandisi
| Ish | Davr | Holat | Sahifa / hujjat | Yetishmaydi |
|---|---|---|---|---|
| АОСР | kun | T | `/admin/aosr` | — |
| Laboratoriya protokolini АОСР/ishga bog'lash | hafta | T | `/admin/aosr`, `/admin/laboratoriya` | — |
| Ijro sxemalari | hafta | Y | qobiqda «keyin» | jadval va fayl bog'i yo'q |
| Umumiy ish jurnali (ОЖР / KS-6) | kun | Q | Hujjat aylanishi → Ish jurnali | rasmiy shakl va chop yo'q, yig'ma xolos |
| F-2 | oy | T | `/admin/f2-tayyorlash`, `/admin/f2-reestr` | — |
| Nakopitelniy / F-3 | oy | T | `/admin/nakopitelniy` | — |
| Hujjat paketi | oy | T | qobiq «Hujjat paketi» | — |
| Ijro hujjatlari reestri (topshirish uchun) | oy | Q | `/admin/maydon?tab=ijro` + paket | topshirish reestri shakli yo'q |
| Loyiha ↔ smeta ↔ fakt hajmlari | oy | T | `/admin/loyiha-smeta` | — |

### 1.4 Smetachi
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Smeta tahriri | kun | T | `/admin/smeta-studio` | — |
| Narxlash (RES) | hafta | T | `/admin/smeta-narxlash` | — |
| Zamena / qo'shimcha ish | hafta | T | `/admin/holat` | — |
| Korrektirovka: smetada yo'q, oshgan, bajarilmagan ishlar ro'yxati, asosi, kelishuvi | oy | T | `/admin/holat` (Korrektirovka) | hujjatni yuklab olish narxi belgilanmagan |
| Pereraschet | oy | T | F-2 oqimi | — |
| Smeta versiyalari | oy | T | `/admin/holat` | — |
| Narx indekslari | oy | T | `/admin/narx-indekslari` | — |
| Begona smetani tekshirish | oy | T | `/admin/begona-smeta` | — |
| Subpudrat (usta) narxini tekshirish | hafta | Q | `/admin/narx-tekshiruv` | naryaddan avtomatik emas |
| Ko'p yillik narx dinamikasi | oy | Q | narx dinamikasi (MCP) | UI to'liq emas |

### 1.5 Prorab (uchastka boshlig'i)
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Fakt kiritish | kun | T | `/admin/fakt` | — |
| «Bugun» taxtasi (reja, material, odam, akt) | kun | Q (yangi) | `/admin/maydon?tab=bugun` | faqat o'qish; tabel obyektga biriktirilgan xodimlar bo'yicha |
| Naryad berish | kun | Q | `/admin/naryad` (beta) | brigada tarkibi yo'q |
| Tabel | kun | Q | `/admin/hr` | obyekt/brigada kesimida kiritish yo'q |
| M-29 | oy | T | `/admin/m29` | — |
| Material zayavka | kun | T | `/admin/xarid` | — |
| Foto-dalil | kun | T | `/admin/foto` | — |
| Buyurtmachiga kunlik hisobot | kun | Y | — | shakl va yuborish yo'q |
| Yashirin ish ko'rigiga chaqirish | hafta | Q | `/admin/murojaatlar` | АОСР dan to'g'ridan chaqiruv yo'q |
| To'xtalish (ob-havo, material yo'q) yozuvi | kun | Y | — | jadval yo'q |

### 1.6 Master / usta
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Brigada kunlik hisoboti | kun | Q (yangi) | `/admin/maydon?tab=brigada` | odamlar brigadaga bo'linmaydi |
| Naryadni yopish / qabul | hafta | Q | `/admin/naryad` | qabul imzosi yo'q |
| O'z ishini fakt yozish | kun | T | `/admin/fakt` (self.work) | — |
| Ombordan material talabnomasi | kun | Q | `/admin/logistika` | master talabnomasi yo'q, faqat omborchi chiqimi |
| Ish joyida instruktaj | kun | Q | Kadrlar → Mehnat muhofazasi | tab URL bilan ochilmaydi |
| Nuqsonni tuzatish (punch list) | hafta | Q | nuqson ro'yxati | maydon bilan birlashmagan (endi kuzatuvda ko'rinadi) |

### 1.7 Brigadir
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| O'z naryadini ko'rish | kun | Q | `/admin/naryad` | brigadir kabineti yo'q |
| Brigada a'zolari tabeli | kun | Y | — | tabelda brigada a'zoligi yo'q |
| Bajarilgan hajm / naryad natijasi | hafta | Q | `/admin/maydon?tab=brigada` | ish haqiga bog'lanmagan |
| Ish haqi taqsimoti (KTU) | oy | Y | — | modul yo'q |

### 1.8 Omborchi
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Kirim (prixod) | kun | T | `/admin/logistika` | — |
| Chiqim / M-29 | kun | T | `/admin/logistika`, `/admin/m29` | — |
| Qoldiq | kun | T | `/admin/logistika` | — |
| Kirish nazorati jurnali | kun | Q (yangi) | `/admin/maydon?tab=kirish` | sertifikat raqami, ko'rik natijasi, imzo saqlanmaydi |
| Inventarizatsiya | oy | Q | ombor | dalolatnoma shakli yo'q |
| Yetkazuvchiga qaytarish | hafta | Q | storno yozuvi | qaytarish akti yo'q |
| Sertifikat / pasport arxivi | kun | Y | — | fayl ↔ kirim bog'i yo'q |

### 1.9 Ta'minotchi
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Zayavka navbati | kun | T | `/admin/xarid` | — |
| Bozordan narx so'rash | hafta | T | `/admin/bozor-sorov` | — |
| Tender | oy | T | `/admin/tender` | — |
| Yetkazib berish holati | kun | Q | `/admin/xarid` | kechikish eslatmasi yo'q |
| Yetkazuvchi bilan akt-sverka | oy | Q | `/admin/qarzdorlik` | shakl yo'q |
| Obyekt bo'yicha kutilayotgan materiallar | kun | Q (yangi) | `/admin/maydon?tab=bugun` | 2 kunlik oyna qat'iy |

### 1.10 Mexanik / texnika boshlig'i
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Texnika reestri | oy | Q | `/admin/erp` (GAS) | asosiy bazada emas |
| Putevoy list / raport / GSM | kun | T | Hujjat aylanishi → Texnika hujjati | — |
| Texnika kunlik jurnali (obyekt kesimida) | kun | Q (yangi) | `/admin/maydon?tab=texnika` | bekatsiz reys obyektga tushmaydi |
| TO / ta'mir rejasi | oy | Q (yangi, 20270303164100 qo'llanmagan) | `/admin/erp?modul=tamir` | ta'mir xarajati (pul) yo'q, eslatma yuborilmaydi |
| Ijara texnika hisobi | oy | Q | reyslar | ijara shartnomasiga bog'lanmagan |
| Ehtiyot qism / shina | oy | Q (yangi) | ta'mir kartasida ombor chiqimiga havola | shina hisobi (probeg bo'yicha) yo'q |

### 1.11 HSE (mehnat muhofazasi) muhandisi
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Instruktaj jurnali | kun | Q | Kadrlar → Mehnat muhofazasi | tab URL bilan ochilmaydi, obyekt kesimi yo'q |
| Takroriy instruktaj muddati | oy | T | `lib/hse/hisob.ts` + HrMehnat | — (endi kuzatuvda ham) |
| Naryad-dopusk (xavfli ish ruxsatnomasi) | kun | Y | — | jadval yo'q |
| Baxtsiz hodisa (N-1) | hodisa | Y | — | — |
| SIZ berish kartochkasi | oy | Y | — | — |
| HSE predpisaniyasi | hafta | Q (yangi) | `/admin/maydon?tab=eslatma` | alohida HSE turi yo'q, faqat instruktaj muddati |
| Guvohnoma / attestatsiya muddati | oy | Y | — | — |

### 1.12 Laborant
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Sinov so'rovi | kun | T | `/admin/laboratoriya` | — |
| Protokol | kun | T | `/admin/laboratoriya` | — |
| Protokolni АОСР/ishga bog'lash | kun | T | lab protokoli `aosr_ids`/`qator_ids` | — |
| Namuna olish jurnali | kun | Q | sinov so'rovi | alohida jurnal shakli yo'q |
| Beton kubik 7/28 kun muddati | kun | Y | — | sinash sanasi eslatmasi yo'q |
| Asbob kalibrovkasi | yil | Y | — | — |

### 1.13 Geodezist
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Razbivka akti | hafta | Y | — | — |
| Ijro s'yomkasi | hafta | Y | — | — |
| Geodezik asos qabul akti | bir marta | Y | — | — |
| Cho'kish / deformatsiya kuzatuvi | oy | Y | — | — |
| Hajm o'lchovi (yer ishlari) | hafta | Q | chizmadan hajm | s'yomkadan hajm yo'q |

### 1.14 Buxgalter
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Provodka | kun | Q | `/admin/buxgalteriya` (beta) | 1C darajasiga yetmagan |
| F-3 / ESF | oy | T | `/admin/nakopitelniy` | — |
| To'lovlar | kun | T | `/admin/moliya` | — |
| Akt-sverka | oy | Q | `/admin/solishtiruv` | kontragent bilan shakl yo'q |
| Ish haqi | oy | T | `/admin/hr` | — |
| Ombor ↔ buxgalteriya | oy | Q | — | avtomatik provodka yo'q |
| Soliq hisoboti | chorak | Y | — | — |

### 1.15 HR (kadrlar)
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Xodimlar | kun | T | `/admin/hr` | — |
| Tabel | kun | T | `/admin/hr` | — |
| Ish haqi | oy | T | `/admin/hr` | — |
| KPI | oy | T | `/admin/hr` | — |
| Ta'til / kasallik | hodisa | T | `/admin/hr` | — |
| Mehnat shartnomasi / buyruq | hodisa | Y | — | shablon yo'q |
| Malaka guvohnomasi muddati | yil | Y | — | — |

### 1.16 Yurist / shartnoma menejeri
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Shartnoma reestri | hafta | T | `/admin/shartnoma-liniya` | — |
| Qo'shimcha kelishuv (DS) | oy | T | shartnoma, `/admin/holat` (Korrektirovka) | hujjatni yuklab olish narxi belgilanmagan |
| Pretenziya / claim | hodisa | Y | — | — |
| Muddat va jarima nazorati | hafta | Q | grafik | jarima hisoblanmaydi |
| Imzo zanjiri | kun | T | `/admin/imzo`, bitim | — |
| Buyurtmachiga rasmiy xat | hafta | Q | `/admin/hujjat-aylanish` | shablon kam |

### 1.17 Dispetcher / haydovchi
| Ish | Davr | Holat | Sahifa | Yetishmaydi |
|---|---|---|---|---|
| Haydovchi rejimi | kun | T | `/admin/haydovchi` | — |
| Reys | kun | T | `/admin/haydovchi` | — |
| Yuk birjasi | kun | T | `/admin/yuk-birjasi` | — |
| Putevoy list | kun | T | Texnika hujjati | — |
| Yoqilg'i hisobi | kun | Q | GSM | yoqilg'i kartasi bog'i yo'q |
| Obyekt bo'yicha texnika yuklanishi | kun | Q (yangi) | `/admin/maydon?tab=texnika` | — |

## 2. Rollar bo'yicha sonlar

| Rol | T | Q | Y | Jami |
|---|---|---|---|---|
| Direktor | 4 | 3 | 0 | 7 |
| Bosh muhandis | 2 | 3 | 2 | 7 |
| PTO muhandisi | 6 | 2 | 1 | 9 |
| Smetachi | 7 | 2 | 0 | 9 |
| Prorab | 4 | 4 | 2 | 10 |
| Master | 1 | 5 | 0 | 6 |
| Brigadir | 0 | 2 | 2 | 4 |
| Omborchi | 3 | 3 | 1 | 7 |
| Ta'minotchi | 3 | 3 | 0 | 6 |
| Mexanik | 1 | 3 | 2 | 6 |
| HSE | 1 | 2 | 4 | 7 |
| Laborant | 3 | 1 | 2 | 6 |
| Geodezist | 0 | 1 | 4 | 5 |
| Buxgalter | 3 | 3 | 1 | 7 |
| HR | 5 | 0 | 2 | 7 |
| Yurist | 2 | 3 | 1 | 6 |
| Dispetcher / haydovchi | 4 | 2 | 0 | 6 |
| **Jami** | **49** | **42** | **24** | **115** |

Shu o'tishdan oldin «(yangi)» deb belgilangan 9 ishning 7 tasi Y edi, 2 tasi (kechikayotgan ishlar, HSE muddati kuzatuvi) Q edi.

## 3. Eng qimmatli 25 bo'shliq

Ball = takror (kun 3, hafta 2, oy/hodisa 1) × og'riq (1–3) × tegadigan rollar soni. Yuqoridan pastga.

| # | Bo'shliq | Takror | Og'riq | Rollar | Ball | Holat |
|---|---|---|---|---|---|---|
| 1 | Prorab «bugun» taxtasi | 3 | 3 | 4 (prorab, master, bosh muh., direktor) | 36 | qisman yopildi (yangi) |
| 2 | Tabelda brigada a'zoligi / obyekt kesimida tabel | 3 | 3 | 4 (prorab, master, brigadir, HR) | 36 | server paketi P1 |
| 3 | Kirish nazorati: sertifikat, ko'rik natijasi, imzo | 3 | 3 | 4 (omborchi, PTO, laborant, texnadzor) | 36 | jurnal yopildi; saqlash — P2 |
| 4 | Brigada kunlik hisoboti | 3 | 3 | 3 (master, brigadir, prorab) | 27 | qisman yopildi (yangi) |
| 5 | Remark / predpisaniya kuzatuvi muddat bilan | 3 | 3 | 3 (bosh muh., prorab, HSE) | 27 | qisman yopildi (yangi) |
| 6 | Ijro sxemalari (jadval + fayl) | 2 | 3 | 4 (PTO, geodezist, bosh muh., texnadzor) | 24 | server paketi P3 |
| 7 | Ijro hujjatlari to'liqligi har ish bo'yicha | 2 | 3 | 4 (PTO, bosh muh., direktor, buyurtmachi) | 24 | qisman yopildi (yangi) |
| 8 | Texnika kunlik jurnali obyekt kesimida | 3 | 2 | 4 (mexanik, prorab, dispetcher, buxgalter) | 24 | yopildi (yangi) |
| 9 | Naryad-dopusk (xavfli ish ruxsatnomasi) | 3 | 3 | 2 (HSE, master) | 18 | server paketi P4 |
| 10 | Buyurtmachiga kunlik hisobot | 3 | 2 | 3 (prorab, PTO, buyurtmachi) | 18 | server paketi P5 (haftalik bazasi tayyor) |
| 11 | To'xtalish (простой) yozuvi | 3 | 2 | 3 (prorab, yurist, direktor) | 18 | server paketi P6 |
| 12 | Haftalik xulosa (bir marta hisoblanadi) | 2 | 2 | 4 (direktor, bosh muh., PTO, buxgalter) | 16 | yopildi (yangi, bir obyekt) |
| 13 | Geodezik aktlar (razbivka, s'yomka) | 2 | 3 | 2 (geodezist, PTO) | 12 | server paketi P3 bilan |
| 14 | Umumiy ish jurnali rasmiy shakli va chop | 3 | 2 | 2 (PTO, prorab) | 12 | server paketi P7 (yuklash tokeni) |
| 15 | Master material talabnomasi | 3 | 2 | 2 (master, omborchi) | 12 | server paketi P8 |
| 16 | Beton kubik 7/28 kun eslatmasi | 3 | 2 | 2 (laborant, PTO) | 12 | frontendda mumkin (keyingi o'tish) |
| 17 | HSE: SIZ, guvohnoma, attestatsiya muddati | 1 | 3 | 3 (HSE, HR, master) | 9 | server paketi P4 bilan |
| 18 | Yetkazib berish kechikishi eslatmasi | 3 | 1 | 3 (ta'minotchi, prorab, omborchi) | 9 | «bugun» taxtasida qisman |
| 19 | TO / ta'mir rejasi | 1 | 3 | 2 (mexanik, dispetcher) | 6 | server paketi P9 |
| 20 | Pretenziya / claim | 1 | 3 | 2 (yurist, direktor) | 6 | server paketi P10 (pul) |
| 21 | KTU / brigada ish haqi taqsimoti | 1 | 3 | 2 (brigadir, HR) | 6 | server paketi P11 (pul) |
| 22 | Naryad qabul imzosi | 2 | 1 | 3 (master, brigadir, prorab) | 6 | server paketi P8 bilan |
| 23 | PPR / texnologik karta | 1 | 2 | 2 (bosh muh., PTO) | 4 | fayl sifatida Diskda — keyin |
| 24 | Baxtsiz hodisa (N-1) | 1 | 3 | 1 (HSE) | 3 | server paketi P4 bilan |
| 25 | Planerka bayonnomasi | 1 | 1 | 3 (direktor, bosh muh., prorab) | 3 | topshiriqlar ustiga — keyin |

## 4. Shu o'tishda yopilgan bo'shliqlar (server funksiyasisiz)

Hammasi bitta sahifa `/admin/maydon` («Qurilish maydoni», kalit `maydon`, ish joyi «obyekt», guruh «Fakt kiritish») ichida, 7 tab.
Qobiq: Asboblar → «Ijro va hujjat» → «Qurilish maydoni» → tab = 3 bosish. Obyekt joriy ish joyidan yoki yagona obyektdan o'zi tanlanadi (manba yoziladi), faqat «O'zgartirish».

| Tab | Model (sof) | O'qiydi (mavjud) | Manba satri |
|---|---|---|---|
| Bugun | `lib/quruvchi/bugun-taxta.ts` | ish grafigi, zayavkalar, tabel+ta'til, АОСР, lab | har bo'limda |
| Brigada hisoboti | `lib/quruvchi/brigada-hisobot.ts` | fakt jurnali, naryad (+tafsilot ≤40), tabel | har karta |
| Texnika jurnali | `lib/quruvchi/texnika-kunlik.ts` | `t2_tr_*` reys/bekat/mashina | bor |
| Kirish nazorati | `lib/quruvchi/kirish-jurnal.ts` | ombor kirimi (prixod), pulsiz | bor |
| Ijro hujjatlari | `lib/quruvchi/ijro-toliqlik.ts` | АОСР qamrovi, АОСР, `t2_aosr_bog`, lab | bor |
| Remark va predpisaniya | `lib/quruvchi/eslatma-kuzatuv.ts` | kamchiliklar keshi (remark, predpisaniya, lab, nuqson), HSE | bor |
| Haftalik xulosa | `lib/quruvchi/haftalik.ts` | ish jurnali manbalari + grafik | kesh holati bilan |

Qoidalar: pul yo'q (faqat hajm va birlik). O'qilmagan manba «ma'lumot yo'q (sabab)», 0 emas. Sertifikat, ko'rik natijasi va ijro sxemasi «noma'lum».
Haftalik xulosa bir marta hisoblanadi: yopilgan hafta to'liq bo'lsa manba qayta so'ralmaydi; joriy hafta manbalar izi (FNV-1a) o'zgarmasa saqlangan natija; og'ir o'qish `ogirRpc` navbatida.

## 5. Server ishi kerak bo'lgan paketlar (ustuvorlik bo'yicha)

Migratsiya bu o'tishda yozilmadi.

| Paket | Mazmuni | Migratsiya | Pul | Hajm |
|---|---|---|---|---|
| P1 | Brigada tarkibi (`t2_brigada`, `t2_brigada_azo`) va tabelni obyekt/brigada kesimida kiritish | ha | yo'q | o'rta |
| P2 | Kirish nazorati yozuvi: kirimga sertifikat raqami, fayl, ko'rik natijasi, ko'ruvchi, imzo | ha | yo'q | o'rta |
| P3 | Ijro sxemalari va geodezik aktlar reestri (fayl + qator bog'i), to'liqlik modeliga ulash | ha | yo'q | katta |
| P4 | HSE: naryad-dopusk, SIZ kartochkasi, guvohnoma muddati, N-1 hodisa, HSE predpisaniya turi | ha | yo'q | katta |
| P5 | Buyurtmachiga kunlik/haftalik hisobot — server keshi va yuborish (tomon tarmog'i) | ha (kesh jadvali) | yo'q | o'rta |
| P6 | To'xtalish (простой) yozuvi: sabab, soat, dalil; grafik va pretenziyaga bog' | ha | yo'q | kichik |
| P7 | Ish jurnali / kirish jurnali / brigada hisoboti Excel-PDF — `hujjatTokenBilan` uchun yangi token kaliti | yo'q (edge funksiya) | yo'q | kichik |
| P8 | Master material talabnomasi va naryad qabul imzosi | ha | yo'q | o'rta |
| P9 | Texnika TO / ta'mir rejasi asosiy bazada (GAS dan ko'chirish) | ha | yo'q | katta |
| P10 | Pretenziya / claim (muddat, jarima hisob-yadro orqali) | ha | **ha** | katta |
| P11 | KTU / brigada ish haqi taqsimoti | ha | **ha** | o'rta |

