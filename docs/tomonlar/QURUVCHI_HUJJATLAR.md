# Quruvchi tomoni hujjatlari: dvigatelda holat (2026-12-05)

Yagona dvigatel: `frontend/src/lib/hujjat-dvigatel/reestr.ts` (`HUJJAT_TURLARI`) va `POST /api/hujjat-yarat` (`frontend/functions/api/hujjat-yarat.ts`). Yangi alohida generator yozilmaydi.

Holat: **bor** = `HUJJAT_TURLARI` da yozuv + eksportyor; **qisman** = eksportyor yoki ma'lumot bor, reestrda yo'q; **yo'q** = na reestrda, na kodda. Yo'llar `frontend/src/` ga nisbatan. `*` = shu PR da reestrga qo'shildi.

| Bo'lim | Hujjat | Holat | Dalil (fayl + kalit) | Ma'lumot manbasi | AI nima qila oladi |
|---|---|---|---|---|---|
| PTO | AOSR | bor | `reestr.ts` `aosr`; `lib/aosr-export.ts` | `t2_aosr`, `aosr_royxat` | fakt va foto bo'yicha qoralama (`aosr-qoralama.ts`), yetishmaganini aytadi |
| PTO | Ijro sxemalari paketi | qisman | `lib/ijro-reestr-export.ts` (АОСР va lab reestri); sxema chizmasi hujjati yo'q | `t2_aosr`, laboratoriya protokollari | yetishmayotgan АОСР ni topadi (`ijro-tayyorla.ts`); sxemani rasmdan qoralash — yo'q |
| PTO | Ish jurnali KS-6a / OJR | yo'q | rasmiy shakl kodda yo'q; faqat fakt kiritish jurnali `lib/fakt-jurnal.ts` | fakt jurnali (`fakt_jurnal`) | faktdan kunlik yozuv qoralamasi (reja) |
| PTO | KS-2 / F-2 | bor | `reestr.ts` `f2`; `lib/f2-akt-hujjat.ts`; `hujjat-yarat` tur `f2` | `t2_akt`, fakt | faktdan to'ldiradi, smeta-vs-fakt farqini tushuntiradi |
| PTO | KS-3 / F-3 | bor | `reestr.ts` `forma3`; `lib/oylik-hujjat/forma3-shartnoma.ts`; `hujjat-yarat` tur `forma3` | `shartnoma_svod`, tasdiqlangan F2 | summa va QQS ni F2 dan ko'chiradi |
| Ta'minot / ombor | M-29 | bor | `reestr.ts` `m29`; `lib/m29/export.ts`; `hujjat-yarat` tur `m29` | `m29_royxat`, `ombor_tarix` | norma bo'yicha sarfni faktdan to'ldiradi, tejash/ortiqcha sarfni tushuntiradi |
| Ta'minot / ombor | Ombor kirim/chiqim nakladnoylari | qisman | `lib/ombor-prixod/davr-eksport.ts` (davr hisoboti, nakladnoy shakli emas) | `ombor_tarix`, `ombor_qoldiq` | rasm/ovozdan prixod qoralamasi (`ombor-prixod/ovoz-taklif.ts`) |
| Ta'minot / ombor | M-4 / M-11 analoglari (zayavka) | qisman | `reestr.ts` `zayavka` holat `rejada`, eksportyor yo'q; `lib/zayavka-material.ts` | smeta materiallari | smetadan material va miqdor taklif qiladi |
| Buxgalteriya | Akt-sverka | bor `*` | `reestr.ts` `akt_sverka`; `lib/buxgalteriya/eksport.ts` `aktSverkaHujjat` | `bux_kontragent_v1`, `bux_sverka_v1` | ikki hisobni solishtirib farqni tushuntiradi (`osv-sverka.ts`) |
| Buxgalteriya | To'lov topshiriqnomasi | qisman | to'lov yozuvi bor (`lib/tolov-forma.ts`, `bux_tolov_v1`), bank hujjat shakli yo'q | `bux_tolov_v1` | bank ko'chirmasidan to'lovni taklif qiladi (`buxgalteriya/bank.ts`) |
| Buxgalteriya | ОСВ | qisman | `lib/buxgalteriya/eksport.ts` `osvHujjat` (UI da bor, reestrda yo'q) | `bux_osv_v1` | saldo farqini tushuntiradi |
| Buxgalteriya | Schet-faktura / ESF | qisman | `lib/esf/esf-tayyorlash.ts`: tekshiruv va JSON/CSV paket, rasmiy hujjat fayli yo'q | F-3 yig'indisi `forma3-export.ts` | rekvizit yetishmasligini ko'rsatadi |
| Buxgalteriya | Ish haqi vedomosti | bor `*` | `reestr.ts` `ish_haqi_vedomost`; `lib/hr/eksport.ts` `ishHaqiVedomosti` | `hr_kpi_v1` (`_t2_hr_hisob_v1`) | KPI va jarima/premiyani tushuntiradi, noma'lum qiymatni belgilaydi |
| Kadr | Buyruq | yo'q | reestrda ham, kodda ham yo'q (`hujjat-buyruq.ts` bu AI buyruq, kadr buyrug'i emas) | `hr_xodimlar_v1` | shablondan qoralama (reja) |
| Kadr | Tabel | qisman | tabel kiritish va tasdiqlash bor (`lib/hr/hisob.ts`, `hr_oy_v1`), bosma T-13 hujjati yo'q | `hr_oy_v1` | davomatdan to'ldiradi |
| Mexanizatsiya | Yo'l varaqasi | yo'q | hujjat yo'q; reys tannarxi hisobi `lib/transport/xarajat.ts` | `t2_tr_tannarx_v1` | reysdan qoralama (reja) |
| Mexanizatsiya | Mashina-soat akti | yo'q | kodda yo'q | transport reyslari | reys soatidan to'ldiradi (reja) |
| Sub / brigada | Sub-akt | bor | `reestr.ts` `sub_akt`; `lib/subpudratchi/eksport.ts` | `t2_sub_akt` | topshirilgan hajmdan to'ldiradi |
| Sub / brigada | Naryad | bor `*` | `reestr.ts` `naryad`; `lib/naryad/hujjat.ts` `naryadHujjat` | `naryad_ol_v1` | smeta mehnati bilan tejash/ortiqcha sarfni tushuntiradi (`lib/naryad/jarvis.ts`) |

Hisob (19 hujjat): shu PR dan oldin 5 bor / 10 qisman / 4 yo'q; keyin 8 bor / 7 qisman / 4 yo'q (`*` — qisman edi, endi bor).

Eslatma: `/api/hujjat-yarat` hozircha faqat f2, forma3, nakopitelniy, m29, slichitelniy, ostatka ni serverda yasaydi. Qolgan turlar (АОСР, sub-akt va `*` bilan belgilanganlar) hozir saytdagi eksportyor orqali yasaladi; reestrda ular tavsiflangan va tokeni mavjud yo'ldagi kalit bilan bir xil. Serverga o'tkazish keyingi bosqich.
