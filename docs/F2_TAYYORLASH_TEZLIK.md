# F2 tayyorlash — birinchi ochilish tezligi (2026-12-22)

Muammo (jonli sayt, ~44 obyektli kompaniya): `/q/a/f2-tayyorlash` birinchi ochilishda ~15 s skelet; bir necha ochilishda
yuzlab `POST /api/sb` (hammasi 200). Qoida: og'ir natija bir marta hisoblanadi, o'zgarmaguncha keshdan o'qiladi.

O'lchov: `frontend/src/admin/sahifalar/F2TayyorlashTezlik.olchov.test.tsx` — butun qobiq (`QobiqShell` → `AsbobYoli` →
`NativOyna` → `F2TayyorlashNative`) haqiqiy kod bilan; faqat `fetch` soxta, ustiga brauzerdagi kabi `tarmoq-qatlam`
o'rnatiladi. Sintetik ma'lumot: 44 obyekt, ochilgan obyektda 25 ta tasdiqlangan F2, kichik smeta daraxti; `/api/obyekt-paket`
404 (eski yo'l: daraxt + holat). Asosiy o'qishlar 40 ms; ikkinchi darajali javoblar jadval ko'ringuncha USHLAB turiladi (eng ko'pi 15 s).
«Oldin» — shu testning o'zi eski manba fayllarda ishga tushirilib o'lchangan (test yiqiladi).
`OLCHOV_OUT=<fayl>` bilan to'liq jurnal (vaqt, kalit, chaqiruvchi) yoziladi.

## Natija (oldin → keyin)

| Ko'rsatkich | Oldin | Keyin |
|---|---|---|
| Tarmoq chaqiruvlari (jami) | 65 | 40 |
| `/api/sb` + `/api/kesh` | 52 | 27 |
| `t2_akt_qator` (F2 «importmi?») | 26 (25 tasi akt-akt) | 2 (1 to'plam + qoralama hajmi) |
| `t2_kesh_akt_reestr_v1` | 2 | 1 |
| Jadval chiqquncha kutilgan ikkinchi darajali javoblar | 13 | 0 |
| Jadval qatori chiqishi (sintetik vaqt) | ~16 s (ushlab turish chegarasini kutadi) | ~1,5 s |

Test endi shuni tasdiqlaydi: jadval ikkinchi darajali javoblardan oldin; `t2_akt_qator` ≤ 2; reestr 1 marta;
`/api/sb`+`/api/kesh` ≤ 28; jami ≤ 42.

## So'rovlar xaritasi (oldin), fayl:qator

Qobiq va ruxsat (ketma-ket zanjir — birinchi bo'yoqni to'sadi):
1. `/api/men` (`api/men-paket.ts:50`), `modul_holat_v1` (`api/t2-modul.ts`), `token_holat_v1` ×2 (`qobiq/QobiqUstBar.tsx:43`,
   ikkinchisi ~1,2 s da), `obuna_holat_v1` (`api/t2-obuna.ts:45`, LimitHalqa), `t2_obyekt_jami` (`api/supabase.ts:303`,
   `api/t2-obyektlar-kesh.ts`).
2. `/api/company?authorize=1` (`api/t2-authz.ts`, `umumiy/kontekst/RuxsatGuard.tsx`) — `RuxsatSkelet` shu tugaguncha
   (sessionStorage `fz-ruxsat-ok:<kid>` 10 daqiqa bo'lmasa).
3. Faqat shundan keyin lazy bo'lak `F2TayyorlashNative` (`qobiq/nativ/NativOyna.tsx` KOMPONENT) yuklanardi — **zanjir**.

`PTOWorkspaceProvider` (`umumiy/kontekst/PTOWorkspaceContext.tsx`): `t2_loyiha_royxat` (:347), akt reestri + `hujjat-royxat` (:403).

Sahifa (`admin/sahifalar/F2TayyorlashNative.tsx`):
- asosiy: `/api/obyekt-paket` (`api/t2-obyekt-paket.ts:34`), muvaffaqiyatsiz bo'lsa `t2_daraxt` + `t2_qator_holat`
  (`daraxtHolatOl`, :38; `api/supabase.ts` `sbT2DaraxtOl`, `api/t2-fakt.ts` `sbQatorHolatOl`) — `t2ToliqOqiParallel` sahifalab;
- `yuklash` ichida kutilmasdan: `t2_narx_protokol_qator`, `t2_aosr_coverage` + `t2_aosr_qator_holat` (`api/t2-aosr.ts:54-56`),
  `f2_versiya_kochirma_v1`, `sbF2QoralamaHajmlar` (`api/t2-fakt.ts:206` — `t2_akt` qoralamalar → `t2_akt_qator`, ketma-ket);
- `qoshimchaYukla`: `bajarilmadi_royxat_v1` (`api/t2-bajarilmadi.ts:27`), zamena: `t2_qator` + `t2_qator_holat`
  (`lib/fakt-zamena-boglanish.ts:56`);
- shartnoma liniyasi `shartnoma_liniya_v1` (`api/t2-shartnoma-liniya.ts:25`, `birlash` bilan HujjatTomonlari bilan birlashadi);
- `useObyektF2Aktlari` → `t2_akt` (`admin/sahifalar/F2DublikatPanel.tsx:23`);
- `ZanjirChizigi` / `useForma3Holat` → `hujjat-nazorat forma3-royxat`, `t2_shartnoma`, `t2_shartnoma_bog`; `useIshOyi`;
- `HujjatTomonlari` → `kompaniya-sozlama`, `tomon imzochilar`, `tomon imzochi_tarix`;
- `EslatmaBayroq` → `tomon f2_eslatma_bayroq`; `NuqsonSoni` → `tomon eslatmalar` + `bitim` ×2;
- `TayyorlanganF2lar` → akt reestri (ikkinchi marta) + **har F2 akti uchun alohida `t2_akt_qator`** (`lib/f2-manba.ts:15`) — N+1;
- `ZakazchigaYuborish` → `tomon taqdimlar`; `f2_import_job_royxat_v1`; `obyekt_nakrutka_v1`; `t2_nakrutka_podval_royxat`.

Jonli 15 s uchun asosiy gipoteza (kod bo'yicha): `tarmoq-qatlam` `/api/sb` ni 6 parallel FIFO navbatda yuboradi. 25+ akt-akt
o'qish va ~20 yon o'qish navbatni egallaydi; asosiy `t2_daraxt`/`t2_qator_holat` sahifalari ularning orqasida turadi.
Ustiga ruxsat → bo'lak → paket zanjiri va katta obyektda paket/daraxtning server narxi qo'shiladi.

## Nima tuzatildi (mijozda; ko'rsatiladigan raqamlar o'zgarmaydi)

1. **N+1 yo'q** — `TayyorlanganF2lar.tsx`: `f2ImportAktlari` (mavjud to'plam o'quvchisi, F2 tarixida ishlatiladi) bilan bitta
   so'rov; to'plam o'qilmasa avvalgi akt-akt yo'l (xatoda `false` — tugma yashirilmaydi, avvalgidek).
2. **Birinchi bo'yoq yon panellarni kutmaydi** — `F2TayyorlashNative.tsx`: `TayyorlanganF2lar`, `EslatmaBayroq`, `NuqsonSoni` shu
   obyektning asosiy o'qishi (daraxt + holat) tugagach o'rnatiladi (`yonPanellar`). Ular yuklanish paytida baribir hech narsa
   ko'rsatmasdi. Ramka, obyekt tanlagichi va zanjir chizig'i avvalgidek darhol.
3. **Asosiy o'qish navbat oldida** — `tarmoq-qatlam.ts`: `X-Qurai-Ustuvor` sarlavhali `/api/sb` navbatda birinchi turadi va
   `SB_PARALLEL` band bo'lsa ham +2 joy oladi; sarlavha serverga yuborilmaydi. `sbOqi(s, { ustuvor })`,
   `sbT2DaraxtOl(..., { ustuvor })`, `sbQatorHolatOl(..., { ustuvor })` — faqat F2 tayyorlash `daraxtHolatOl` ishlatadi.
4. **Takror reestr yo'q, eski javob ham yo'q** — `sbT2AktReestrOl` endi 10 s mijoz keshi (`AKT_REESTR_KESH_MS`, `ogirRpc`).
   To'g'rilik: har yozishda faqat `akt-reestr:` kaliti tozalanadi (`ogirYozildi`; boshqa og'ir keshlar tegilmaydi): `yozAmali` muvaffaqiyatida va `tarmoq-qatlam` dagi har
   sb bo'lmagan POST (`/api/sb-yoz` va boshq.) yuborilganda va javob kelganda (`yozishniKuzat`). Yozishdan oldin boshlangan
   o'qish natijasi keshga yozilmaydi (yozish davri hisoblagichi). `/api/kesh` (o'qish) tozalamaydi.
5. **Bo'lak ruxsat bilan parallel** — `NativOyna.tsx`: import funksiyalari xaritasi; joriy asbob bo'lagi `Ichki` o'rnatilganda
   oldindan yuklanadi (ruxsat tekshiruvi kutilayotganda). Ruxsat qoidasi o'zgarmadi — sahifa baribir faqat ruxsatdan keyin chiziladi.
6. **Obyekt tanlagichi SWR** — `api/t2-obyektlar-kesh.ts` `obyektNomlariOqi/Yoz`: shu varaqda oxirgi muvaffaqiyatli ro'yxatning
   faqat `id + nom` qismi (sessionStorage, foydalanuvchi + kompaniya kaliti). F2 tayyorlashda server ro'yxati kelguncha tanlagich
   shu nomlarni ko'rsatadi; Excel/hisob uchun faqat server ro'yxati ishlatiladi. Pul maydonlari saqlanmaydi.
7. **Chegara (qoida 16)** — `t2-shartnoma-liniya.ts`: `obyektlar`/`shartnomalar` massiv bo'lmasa oddiy xato (avval
   `lib/obyekt-imzochi.ts:26` `.find` da sahifa yiqilardi — o'lchov paytida topildi).

(e) Marshrut almashganda qayta o'qish: qobiq hisoblagichlari avvaldan push asosida yoki 60 s stale (`useBalans`, `useKutilmoqda`,
`usePushQobiq`, `useT2ObyektlarRoyxati` — react-query `['t2-obyektlar', kid]`); umumiy GET'lar 10 s qatlam keshida. Yangi o'zgarish
kerak bo'lmadi. Akt reestri endi qobiq konteksti va sahifa orasida bir marta o'qiladi.

## Server o'quvchisi kerak bo'lgan joylar (paket, yozilmadi)

1. **F2 sahifasi yon to'plami** — bitta o'qish: AOSR qamrovi + qator holati, narx protokoli, versiya ko'chirmasi, bajarilmadi,
   qoralama hajmlari, import belgilari, eslatma/nuqson soni (hozir ~12 alohida `/api/sb`).
2. **`t2_akt` ikki marta** — `F2DublikatPanel` (`useObyektF2Aktlari`) va `sbF2QoralamaHajmlar` turli filtr bilan; reestrdan
   olinadigan bitta ro'yxat yoki qoralama hajmini qaytaradigan reestr maydoni.
3. **Ruxsat + paket** — `/api/company?authorize` va `/api/obyekt-paket` bitta javobda (yoki paket o'zi ruxsatni tekshirib, mijoz
   zanjirni kutmasin).
4. **`/api/obyekt-paket` server narxi** — katta obyektda (11k+ qator) uzoq; tayyor (oldindan hisoblangan) paket va ETag.
5. **Zamena + holat** — `t2_qator` + `t2_qator_holat` (zamena bog'lanishi) va daraxt fallback'idagi `t2_qator_holat` bitta o'qish.
6. `bitim` ×2 (NuqsonSoni, turli parametr) va `token_holat_v1` ×2 (QobiqUstBar) — mijozda birlashtirish mumkin, lekin bu ishga kirmadi.

## Jonli saytsiz o'lchab bo'lmagan

- Haqiqiy kechikish (15 s qancha qisqardi): server javob vaqtlari, paket narxi, tarmoq; test vaqtlari sintetik.
- 390 px, yorug'/qorong'i ko'rinish — brauzerda ko'rilmadi.
- Haqiqiy F2 soni katta obyektlarda (25 dan ko'p) va `t2ToliqOqiParallel` sahifalar soni.
