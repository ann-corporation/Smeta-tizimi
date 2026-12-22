# Hujjat izi — har amal hujjat qoldiradi (22.12.2026)

The owner's requirement (22.12.2026): the system documents every piece of work as it goes, and every document is as exact as a clock.
This file has two parts:
- **A** — coverage: event, document, link, numbering;
- **B** — exactness: the harness `frontend/src/lib/hujjat-dvigatel/aniqlik.test.ts`.

All data in the tests is synthetic.

## Manba

- **Events:** the write actions of the gateway `frontend/functions/api/sb-yoz.ts` (`AMALLAR`).
  - There are **295 actions**. Most of them are service actions: settings, tokens, archive, mindmap, catalog and others.
  - The table below keeps only the **40 business events** that should leave an official document.
- **Document engine:** `lib/hujjat-dvigatel/reestr.ts` holds **21 types**. Other generators:
  - `lib/hujjat-aylanish/shablon.ts` (template documents);
  - `lib/oylik-hujjat/*` (monthly package);
  - `lib/texnika-hujjat`, `lib/hr/hujjat` and `lib/ombor-prixod/davr-eksport`.

Belgilar:

| Column | Meaning | Values |
|---|---|---|
| **Yasaydi** | Can the system generate the document today? | ✓ engine/exporter exists; ◐ partial (a different form, or a template filled by hand); ✗ no |
| **Bog'liq** | Is the document opened from the event record or card? | ✓ / ✗ |
| **Raqam/sana** | Number and date come from one source | ✓ from the record; ◐ number is typed by hand or the date is the download date; ✗ none |

## A. Hodisa → hujjat inventari

| # | Hodisa (sb-yoz amali) | Kerakli rasmiy hujjat | Yasaydi | Bog'liq | Raqam/sana |
|---|---|---|---|---|---|
| 1 | Fakt kiritish (`fakt_yoz_v2`, `minus_fakt`) | Журнал работ (КС-6) / ish jurnali | ◐ (ish jurnali) | ✗ | ◐ |
| 2 | F-2 yaratish/tasdiq/bekor (`akt_yarat_v2`, `akt_tasdiqlash`, `akt_bekor`, `akt_lifecycle_transition_v1`) | Ф-2 (акт выполненных работ) | ✓ `f2` (server `/api/hujjat-yarat`) | ✓ | ◐ raqam from the record; the act date in the document is empty (signature date) |
| 3 | F-2 tuzatish (`akt_correction_create_v1`, storno) | Ф-2 pereraschet (minus + yangi) | ✓ (`f2`, storno bloklari) | ✓ | ✓ |
| 4 | F-3 bog'lash (`forma3_f2_bog_v1`) | Форма 3 (справка о стоимости) | ✓ `forma3` | ✓ *(now: F-2 card → «Hujjatlar»)* | ◐ the F6 date is the download date |
| 5 | Oy yopilishi (tasdiqlangan F-2) | Накопительная ведомость | ✓ `nakopitelniy` | ✓ *(now: F-2 card)* | ✓ period from the record |
| 6 | Material sarfi (`m29_bajar_v2`, `m29_tasdiq_*`) | М-29 | ✓ `m29` | ✓ *(now: F-2 card)* | ✓ |
| 7 | Smeta qoldig'i | Ведомость остатков | ✓ `ostatka` | ◐ (monthly package page) | ✓ |
| 8 | Pereraschet / solishtirish | Сличительная ведомость | ✓ `slichitelniy` | ◐ (package) | ✓ |
| 9 | To'lov (`tolov_yoz`, `tolov_tahrir`) | Платёжное поручение / to'lov reestri | ✗ | ✗ | ✗ |
| 10 | Sverka (`sverka_*`) | Акт сверки взаимных расчётов | ✓ `akt_sverka` | ✓ | ◐ |
| 11 | Ombor kirimi (`sklad_kirim_import_v1`, `skladga_yozish`) | Приходный ордер М-4 | ◐ (period report `ombor-prixod/davr-eksport`, not M-4) | ✗ | ◐ |
| 12 | Ombor chiqimi (`sklad_berdim_v1`) | Требование-накладная М-11 / М-15 | ✗ | ✗ | ✗ |
| 13 | Hisobdan chiqarish (`sklad_mjsh_*`) | Акт списания материалов | ✗ | ✗ | ✗ |
| 14 | Ta'minot so'rovi (`zayavka_sorov`, `zayavka_tasdiq`, `usta_zayavka_v1`) | Заявка на материалы | ✗ (`zayavka` — reestrda «rejada», exporter yo'q) | ✗ | ✗ |
| 15 | Xarid/buyurtma (`zayavka_xarid_*`, `buyurtma_*`) | Заказ поставщику / счёт | ✗ | ✗ | ✗ |
| 16 | Tender (`tender_*`), narx protokoli (`narx_protokol_*`) | Сравнительная таблица предложений / протокол | ✓ `taklif_solishtirma` | ◐ | ✓ |
| 17 | Shartnoma (`shartnoma_saqla_v2`, `shartnoma_hujjat_bogla_v1`) | Договор (2–3 tomonlama) | ◐ (shablon — other agent's area) | ✓ (fayl bog'lash) | ◐ |
| 18 | Qo'shimcha ish (`qoshimcha_ish_yarat_v1`) | Доп. соглашение + акт на доп. работы | ✗ | ✗ | ✗ |
| 19 | Zamena (`zamena_ish_yarat_v1`, `resurs_ish_zamena`) | Акт замены / согласование замены | ✗ | ✗ | ✗ |
| 20 | Smeta versiyasi (`smeta_versiya_*`) | Smeta o'zgarish ro'yxati | ◐ (`loyiha_smeta_fakt`) | ✗ | ✗ |
| 21 | Bajarilmadi (`bajarilmadi_*`) | Акт о невыполнении / претензия | ✗ | ✗ | ✗ |
| 22 | AOSR (`aosr_*`) | АОСР (акт скрытых работ) | ✓ `aosr` | ✓ *(now: F-2 card → link)* | ✓ |
| 23 | Laboratoriya (`lab_protokol_yoz`, `lab_protokol_bog`) | Протокол испытаний | ✓ `lab_protokol` (shablon, tokensiz) | ◐ | ✓ |
| 24 | Namuna olish | Акт отбора образцов | ✓ `namuna_akti` (shablon) | ◐ | ✓ |
| 25 | Texnadzor izohi / kamchilik | Предписание | ✓ `predpisaniya` (shablon) | ◐ | ✓ |
| 26 | Nuqson | Дефектный акт | ✓ `nuqson_dalolatnoma` (shablon) | ◐ | ✓ |
| 27 | Konstruksiya qabul | Акт освидетельствования | ✓ `akt_osvidetelstvovaniya` (shablon) | ◐ | ✓ |
| 28 | Yakuniy qabul | Акт приёмки законченного объекта | ✓ `yakuniy_qabul` (shablon) | ◐ | ✓ |
| 29 | Hujjat topshirish | Сопроводительное письмо | ✓ `soprovod_xat` (shablon) | ◐ | ✓ |
| 30 | Subpudrat akti (`sub_akt_*`) | Акт субподрядчика | ✓ `sub_akt` | ✓ | ◐ number is passed in; «Дата составления» is the download date |
| 31 | Naryad (`naryad_yoz_v1`) | Наряд-задание | ✓ `naryad` | ✓ | ◐ «Дата составления» is the download date |
| 32 | Ish haqi (`hr_oylik_*`) | Ведомость начисления з/п | ✓ `ish_haqi_vedomost` | ✓ | ✓ |
| 33 | Tabel (`hr_tabel_*`, `hr_tuzatma_*`) | Табель Т-13 | ✓ (lib/hr/hujjat) | ✓ | ✓ |
| 34 | Kadr buyruqlari (`hr_xodim_*`) | Приказ Т-1 / Т-8 / Т-6, трудовой договор, Т-2 | ✓ (lib/hr/hujjat) | ✓ (xodim kartasi) | ◐ buyruq raqami qo'lda |
| 35 | HSE yo'riqnomasi | Журнал инструктажа по ОТ | ✗ (sb-yoz da amal yo'q) | ✗ | ✗ |
| 36 | Texnika ijarasi / ishi | Путевой лист, рапорт ЭСМ-2, ведомость ГСМ | ✓ (lib/texnika-hujjat) | ◐ | ◐ |
| 37 | Texnika ijara hisobi | Акт оказанных услуг механизмов (ЭСМ-7) | ✗ | ✗ | ✗ |
| 38 | Reys/yuk (`transport_reys_*`, `yb_yuk_*`) | ТТН / путевой лист | logistics — other agent's area | — | — |
| 39 | Sotuv (`sotuv_*`) | Договор купли-продажи / акт приёма-передачи | ✗ | ✗ | ✗ |
| 40 | Buxgalteriya provodkasi (`bux_*`) | Бухгалтерская справка / ОСВ / кассовая книга | ✓ (buxgalteriya/eksport: ОСВ, сверка, касса) | ◐ | ✓ |

### Sanoq (oldin → keyin)

These are the 40 business events in the table, logistics (#38) included.

| | Oldin | Keyin |
|---|---|---|
| Events | 40 | 40 |
| Document can be generated (✓ or ◐) | 29 | 29 |
| Linked to the event card (✓) | 9 | **13** (F-2 card: + Nakopitelniy, М-29, Форма 3, АОСР) |
| Generated automatically from the record (no hand typing) | 21 | 21 |
| Events with no document (✗) | 11 | 11 *(each needs a new reestr type; see below)* |

### Bo'shliqlar jadvali

**1. Events with no document** (a new type is needed in the reestr; *I did not add any — this is a list for the owner and the reestr owner*):

| Proposed type | Hujjat |
|---|---|
| `tolov_topshiriq` | Платёжное поручение / реестр платежей |
| `m11` / `m15` | Требование-накладная (ombor chiqimi) |
| `m4` | Приходный ордер (ombor kirimi; the period report exists, the per-document form does not) |
| `spisaniye_akti` | Акт списания материалов |
| `zayavka` | Заявка на материалы — already in the reestr as «rejada», needs an exporter |
| `buyurtma` | Заказ поставщику |
| `dop_soglashenie` | Доп. соглашение / акт на доп. работы (qo'shimcha ish) |
| `zamena_akti` | Акт замены материала/работы |
| `bajarilmadi_akti` | Акт о невыполнении / претензия |
| `ot_instruktaj` | Журнал инструктажа (needs a write action as well) |
| `esm7` | Акт оказанных услуг механизмов |
| `sotuv_akt` | Акт приёма-передачи (sotuv) |

**2. Documents with no link to the event:**
- ostatka and slichitelniy are opened only from the package page;
- template documents (lab, namuna, predpisaniya, nuqson, osvidetelstvovaniya, yakuniy, soprovod) are opened from HujjatAylanish, not from their event card;
- tender comparison.

**3. Typed by hand, but could be generated:**
- template document fields (raqam, sana, obyekt, pudratchi) are typed by hand, although the lab, AOSR and remark records already have them;
- the HR order number;
- the sub_akt number;
- the date in F-2, F-3, sub_akt and naryad is the download date, not the date of the record.

**4. Template documents have no token:** `tokenKalit: null` for lab_protokol, akt_osvidetelstvovaniya, predpisaniya and soprovod_xat in the reestr. Their download is not done through `hujjatTokenBilan`.

## B. Aniqlik harness'i

`frontend/src/lib/hujjat-dvigatel/aniqlik.test.ts`.

**How it works.** Each document is built from a synthetic fixture, then opened as xlsx and checked cell by cell. The formula engine (`hujjat-yozuvchi/test-formula.ts`) recalculates every formula and compares the result with the cached value:
- money documents: tolerance 1e-6, the strict level;
- other documents: tolerance 0.005.

**Checks:**
1. Each total equals the hisob-yadro total for the same input (ustamasiz / ustamali / QQS bilan).
2. Rows add up to subtotals, and subtotals to totals (SUM formulas are recalculated).
3. Number, date and parties are the same in every place.
4. No second formula is used (a list is below).
5. An unknown value is an empty cell, not 0.

### Verified exact (synthetic fixtures)

| Hujjat | What was checked |
|---|---|
| Ф-2 | ПРЯМЫЕ / ИТОГО-4 / ВСЕГО = `f2Baholash`; raqam; obyekt on both sheets; a priceless row stays empty with «цена не определена» |
| Акт субподрядчика | ИТОГО = `yigindi2Qatiy`, ВСЕГО = `qqsBilan`; strict; unknown → empty |
| Акт сверки | turnover and saldo = `sverkaQatorlari`; strict; parties |
| Наряд-задание | ИТОГО = `naryadJami`; status in Russian; priceless → empty |
| Ведомость з/п | ИТОГО = `kpiJamlari`; an unknown row is empty |
| Loyiha–smeta–fakt solishtirma | strict; priceless → empty |
| Taklif solishtirma | sums, deviation %; unknown → empty |
| М-29 | formula chain; water is not shown as 0 |
| Накопительная ведомость | the month column = `hisob` (current month); ВСЕГО = `hisob` (smeta) |
| Ведомость остатков | the remainder sum = К ОПЛАТЕ ВСЕГО = `hisob` of the leaves |
| Сличительная ведомость | formula chain |
| Форма 3 | the month = `hisob`, from the start = `hisob`; equals the nakopitelniy column |
| Shablon (7 tur) | raqam and sana come from one source and are the same in the document and in the file name; no «null» or 0 values; formula chain |

That is 19 types out of 21. Not covered: `aosr` (no money; it has its own tests) and `zayavka` (no exporter).

### Failed and fixed (no number users see changed)

| Hujjat | Muammo | Tuzatish |
|---|---|---|
| Акт субподрядчика | The row formula was `E*F` (no ROUND). When the file is recalculated in Excel, a sub-tiyin tail appears and differs from the cached `qatorSumma` | `ROUND(E*F,2)`: the cached value is unchanged, and Excel now gives the same number |
| Ведомость остатков | The unit price formula was `I/G`, giving 3333.335 against the cached 3333.34 | `ROUND(I/G,2)`: identical to `yaxlit2(summa/ostatka)` |
| Наряд-задание | The Russian document printed the state in Uzbek («Qabul qilindi (prorab)») | Russian names (`принят (прораб)` and others) |
| Накопительная ведомость | `jami = oldingi + joriy`, `qoldiq = smeta − jami`: raw float (0.05 + 0.35 = 0.39999…) | `qosh` / `ayir` (hisob-yadro); the result is the same for tiyin inputs |
| Акт сверки (bux) | `yaxlit2(dt − kt)`, `yaxlit2(a − b)` | `ayirma2` (hisob-yadro); the result is the same |

### Second formulas (arithmetic in exporters outside hisob-yadro) — every occurrence found

| Fayl:qator | Ifoda | Holat |
|---|---|---|
| `forma3-export.ts:1561` | `yaxlit2(S / (1 + yagonaFoiz/100))` — QQS ajratish float bo'linmada | **EGASI UCHUN, o'zgartirilmadi**: the core `qqsAjrat2` differs. Fixture S = 2.38, rate 12 %: the document shows 2.12, the core gives 2.13 (test `EGASI UCHUN` in aniqlik.test.ts). Switching to the core would change a number users see |
| `forma3-export.ts:1562` | `yaxlit2(S − bez)` | follows the line above |
| `forma3-export.ts` (I/L/O ustunlar) | `J/F*100` foiz ROUND siz | percentage only (not money); the deviation is under half a hundredth |
| `nakopitelniy-vedomost-export.ts:314` | `yaxlit2(q.fakt_hajm * q.smeta_narx)` | could be `qatorSumma` (kop2 is exact); `yaxlit2(float product)` can differ by a tiyin — **for the owner** |
| `nakopitelniy-vedomost-export.ts:855` | `s.f3 / shT` (foiz, formula) | percentage |
| `ostatka-export.ts:58, 257, 362` | `q.hajm − fakt`, `smeta − fakt` (hajm, `ost()` 6 xona) | volume, not money |
| `ostatka-export.ts:298, 347, 373` | `yadroYaxlit2(summa / hajm)` | could be `bol2`, but the Excel formula `ROUND(I/G,2)` has the same parity — for the owner |
| `naryad/hujjat.ts:67` | `s.hajm / koef`, `toFixed(6)` | volume, not money |
| `loyiha-smeta/solishtirma-export.ts` | `ROUND(I*(1+qqs/100),2)`, `qqs = o.qqsFoiz ?? 12` | should take the hard-coded 12 from `NDS_SUKUT_FOIZ` |
| `hr/eksport.ts` | formulas `G+H+I−J`, `K−L−M`; the cache comes from the server | parity checked by the harness |
| `hujjat-aylanish/shablon.ts:56` | `Math.round((summa−min)/min*1000)/10` | percentage (tender deviation) |
| `f2-akt-hujjat.ts` | `hajm = h0 ?? 0` (flag `hajmNomalum`), `blHajm ?? 0` | unknown becomes 0, but the flag keeps it visible — for the owner |
| `transport/narxlash.ts:23-24`, `ombor-moslash/narx.ts:14`, `admin/sahifalar/Xarid.tsx:375` | `x*(1+f/100)`, `x/(1+f/100)` | QQS outside the core: there is a float risk. Logistics files are another agent's area (I did not touch them) |

### Not verified

- UI: the «Hujjatlar» block was not seen rendered in a browser (390 px, light and dark).
- Real xlsx opened in Excel or LibreOffice: only the test formula engine was used.
