# Hujjat dvigateli — amaliy qo'llanma

Holat: 2026-12-05. «#924 dan keyin» = ochiq PR #924 (royxat narx maydonlari + `amal:'korinish'`); «rejada» = main'da yo'q.
Frontend yo'llari `frontend/` ga nisbatan.

## 1. Arxitektura bir qarashda

```
reestr  ->  endpoint  ->  exporter  ->  token sarf  ->  disk arxiv
```

| Qadam | Fayl / funksiya |
|---|---|
| Reestr | `src/lib/hujjat-dvigatel/reestr.ts` — `HUJJAT_TURLARI` (tur kaliti, majburiy maydonlar, tekshiruv, imzo, taqdim, `tokenKalit`), `royxatdagiTokenKalitlari()` |
| Endpoint | `functions/api/hujjat-yarat.ts` — `POST /api/hujjat-yarat`: `amal:'royxat'` (nima mavjud), `amal:'yarat'` (fayl baytlari, `format: xlsx\|pdf`); #924 dan keyin `amal:'korinish'` |
| Exporter | `reestr.eksport.modul` ko'rsatgan modul (`src/lib/f2-akt-hujjat.ts`, `lib/oylik-hujjat/*`, `lib/aosr-export.ts` ...); serverda `functions/_shared/hujjat-f2.ts` `f2Yasa`, `hujjat-boshqa.ts` `f3Yasa`, `obyektHujjati` — hammasi `Tayyor` qaytaradi |
| Token sarf | `functions/_shared/hujjat-sarf.ts` — `serverSarfla`, `sarfOperationId`, `serverQaytar`, `sarfRad` |
| Disk arxiv | `functions/_shared/disk-yoz.ts` — `diskArxivla` (reserve -> R2 -> finalize -> `diskYoz`); kalit `src/lib/disk-hujjat.ts` |

Tartib `onRequestPost` da: yasash -> `serverSarfla` (xato bo'lsa `sarfRad`) -> `diskArxivla` (xato hujjat berishni to'xtatmaydi, `X-Disk-Holat`) -> PDF bo'lsa `korinishdanPdf` (PDF xato bersa `serverQaytar`).
Ruxsat `_middleware` da (`SCOPED_APIS`: `hujjat-yarat`), `obyekt_id` egaligi bo'yicha. Dizayn: `hujjatDizayniniYukla(kompaniyaId)`.

## 2. Yangi hujjat turi = 1 reestr yozuvi + 1 exporter

1. `src/lib/hujjat-dvigatel/turlar.ts` — `HujjatKalit` ga yangi kalitni qo'shing (`HUJJAT_TURLARI` `satisfies Record<HujjatKalit, HujjatTuri>`).
2. `reestr.ts` ga bitta yozuv. Maydonlar (mavjud yozuvlardan, masalan `m29`):
   `kalit` (= obyekt kaliti), `nom`, `nomRu`, `holat` (`'ishlaydi'|'rejada'`), `eksport: { modul, izoh }` (`null` — exporter yo'q), `majburiy: [{kalit, nom, manba}]`,
   `tekshiruv: [...]` (`TAYYORGARLIK_QADAMLARI` kalitlari), `bosqichlar`, `imzo: { tayyorlaydi, tasdiqlaydi }`, `taqdim` (`{resurs, manbaJadval}` yoki `null`), `tokenKalit` (yoki `null` + `tokenYoq` sabab).
3. Exporter — `eksport.modul` ko'rsatgan fayl (`src/lib/...`), sayt va server bir xil modulni ishlatadi. Summa faqat hisob yadrosi orqali (AGENTS.md §2b).
4. Server yasasin desangiz: `hujjat-yarat.ts` dagi yasash tarmog'iga (bugun `onRequestPost` ichida; #924 dan keyin `yasa()`) tarmoq qo'shing, `Tayyor` qaytaring;
   `SERVER_YASAYDI` ga (#924 dan keyin) kalit qo'shing; `src/lib/disk-hujjat.ts` `DISK_HUJJAT_TURI` ga tur yozing (aks holda `diskArxivla` -> `TUR_NOMALUM`).
5. Testlar (shablon sifatida):
   - `src/lib/hujjat-dvigatel/reestr.test.ts` — reestr guardlari (eksport fayli mavjud, tekshiruv haqiqiy, token kaliti kodda ishlatiladi, taqdim resursi DB bilan mos);
   - `functions/api/hujjat-yarat.test.ts`, `hujjat-yarat-oylik.test.ts`, `hujjat-yarat-forma3.test.ts` — endpoint (token yechiladi, qayta yuklash bepul, PDF xatoda qaytarish);
   - `functions/_shared/hujjat-sarf.test.ts`, `disk-yoz.test.ts` — sarf va arxiv;
   - **royxat reestrga mos** guard: `functions/api/hujjat-yarat-royxat.test.ts` («GUARD: royxat va reestr bir xil») — #924 dan keyin; `turlar` = `HUJJAT_KALITLARI`, `SERVER_YASAYDI` reestrda `ishlaydi`.
6. Yangi tokenKalit qo'shsangiz boshqa PR yiqilmaydi: `reestr.test.ts` kalitlarni kodning o'zidan yig'adi.

## 3. Narx qoidasi (egasi qarorlari, 05.12)

- **Ko'rinish (preview) bepul** — token yechilmaydi, Diskka yozilmaydi (#924 dan keyin `amal:'korinish'`).
- **Narx tugmada ko'rinadi**: royxat/korinish `narx_token` (+ `narx_aniq`, `bepul`) qaytaradi; formula `narxHisob` (`src/api/t2-token.ts`), jadval `t2_token_holat_v1` (#924 dan keyin `functions/_shared/hujjat-narx.ts`).
- **Token bir marta, fayl yasalganda** yechiladi (`serverSarfla` `onRequestPost` da). Bir xil mazmun = ikkinchi yechim yo'q: `operation_id` = tur + kompaniya + obyekt + davr + mazmun xeshi (`sarfOperationId`); `takror` -> `bepulTakror`; sarf qaytarilgan bo'lsa yangi urinish (`urinish` 0..2). PDF va XLSX bitta hujjat.
- Token yetmasa 402 `TOKEN_YETMAYDI` (`kerak`, `balans`); yechishdan keyingi qadam yiqilsa `serverQaytar`.
- **Narx = formula** (hujjatning ish summasi yoki hajmi X bo'yicha): `baza + stavka x X`, pog'onali, min/max. Bugun `narxHisob` yacheyka soniga (`xlsxYacheykaSoni`) hisoblaydi.
- Qiymatlar egasi belgilamaguncha `0` va «tasdiqlanmagan» (noma'lum narx = `null`, `0` emas).
- Formula jadvali `t2_token_narx_tolovchi` — rejada: PR #886 (narx jadvali v3) + ustiga formula PR (jarayonda). Main'da yo'q.
- Shablon turlari (`lab_protokol`, `akt_osvidetelstvovaniya`, `predpisaniya`, `soprovod_xat`): `tokenKalit: null` — hozircha tokensiz (egasi qarori kerak).

## 4. Paket va AI

- Paket: `functions/api/hujjat-paket.ts` (`amal: 'baho'|'yig'|'tayyorla'`, GET `amal=ol`), yig'ish `functions/_shared/hujjat-paket-yig.ts` (`paketYigServer`, `paketBaho`); har hujjat `hujjat-yarat` orqali yasaladi (token shu yerda, mazmun bo'yicha bir marta).
- ZIP -> reyestr (`ijro_paket`): PR #908 (ochiq, main'da yo'q) — `diskArxivla` orqali, `X-Reestr-Id`.
- AI: har hujjat turi AI tool bo'ladi (rejada) — preview + foydalanuvchi tasdig'i, yozuvchi amalda `dry_run`; hozirgi tool: `hujjat_paket` (MCP).

## 5. Kelajak

- Nested paketlar (paket ichida paket)
- Ko'p varaqli xlsx / pdf / docx
- Bir bosishda paket
- Kompaniya dizayni (hozir `hujjatDizayniniYukla`) har tur uchun to'liq
