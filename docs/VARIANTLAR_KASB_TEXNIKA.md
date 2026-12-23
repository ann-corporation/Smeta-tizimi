# Variantlar: kasb/lavozim, texnika/transport turi, o'lchov birligi (22.12.2026)

Egasi shikoyati: kasb, hujjat, material tanlanadigan/to'ldiriladigan joylarda variantlar juda kam. Bu hujjat — kasb/lavozim, texnika/mashina turi va birlik bo'yicha inventar va yagona reestrlar.

## 1. Yagona manbalar (yangi)

| Ro'yxat | Modul | Soni (avval → keyin) | Til |
|---|---|---|---|
| Kasb/lavozim | `frontend/src/lib/kasb/reestr.ts` | 23 kod (6 kasb + 24 taklif roli, qisman takror) → 12 guruh, 150+ yozuv | uz/ru/en |
| Texnika/transport | `frontend/src/lib/texnika/reestr.ts` | 5 (ERP) / 10 (server) / 7 (yuk sinfi) → 7 guruh, 100+ tur | uz/ru/en |
| O'lchov birligi | `frontend/src/lib/birlik/reestr.ts` | 13 (bozor) + 7 (ish kartasi) → 10 oila, 90 ga yaqin birlik | uz/ru/en |
| Umumiy qidiruv | `frontend/src/lib/variant/turi.ts` | — | uz/ru/en bo'yicha |

Aniq sonlar testda (`src/lib/variant/variant.test.ts`) tekshiriladi (kasb >= 150, texnika >= 100). Tarjima: `src/i18n/lugat/qism/variant-kasb-texnika-birlik.json` (kalit = o'zbekcha nom; reestrdan `VARIANT_LUGAT_YOZ=1 npx vitest run src/lib/variant` bilan qayta yig'iladi, test sinxronlikni tekshiradi) va `variant-tanlov.json` (tanlagich matnlari).

Qoidalar: kod o'zgarmaydi va o'chirilmaydi, faqat qo'shiladi; eski kodlar o'z nomi bilan reestrda turadi (testda: `ESKI_*_KODLARI`). O'girish faqat aniq nisbatda (mm/sm/m/km, m2/sotix/ga, ml/litr/m3, g/kg/sentner/tonna, daqiqa/soat, W/kW/MW); dona, qop, smena, kun, reys va boshqalar hech qachon o'girilmaydi (natija null). Ish kartasi `birlikAylantir` (smeta birliklari) o'z joyida; reestr u bilan mos (test).

## 2. Inventar (topilgan ro'yxatlar)

### Kasb / lavozim
| Joy | Tur | Soni | Holat |
|---|---|---|---|
| `api/t2-mutaxassis.ts` `Kasb`, `KASB_NOMI` | tip + nomlar; server `t2_mutaxassis.kasb` CHECK | 6 | O'ZGARMADI — migratsiya kerak (pastda) |
| `admin/components/OdamTakliflari.tsx` `ODAM_TAKLIF_ROLLARI` | kompaniya ROLI (server roli, ruxsat beradi) | 24 | O'ZGARMADI — rol, kasb emas |
| `admin/pages/KompaniyaPage.tsx` rol selectlari | rol (ruxsat) | ~25 | O'ZGARMADI — server enum |
| `admin/hr/HrXodimlar.tsx` «Lavozim» | erkin matn input | 0 variant | **reestrga ulandi** (qidiruvli tanlagich, «boshqa» saqlandi) |
| `admin/zakazchik/DefektAkt.tsx` komissiya «Lavozim» | erkin matn | 0 | **reestrga ulandi** |
| `admin/hr/HrHujjatPanel.tsx`, KompaniyaPage «Rahbar lavozimi» | erkin matn | 0 | ulanmagan |
| `lib/hr/qarorlar` `ROL_NOMI` (HR roli: ishchi, ITR …) | HR roli (maosh turi bilan bog'liq) | kichik | O'ZGARMADI |

Takrorlar: `pto, prorab, bugalter, loyihachi, usta, brigadir, haydovchi, omborchi, mexanik, inspektor, kadr, taminotchi, sotuvchi, yurist, laborant, dispetcher, sifat, mehnat_muhofaza, tender, ekspert` — bir xil tushuncha 3 joyda (Kasb tipi, taklif rollari, ROLE_LABELS). Reestrda bitta kod ostida.

### Texnika / mashina turi
| Joy | Tur | Soni | Holat |
|---|---|---|---|
| `erp/sahifalar/ErpTexnika.tsx` «Turi» select | matn qiymat | 5 | **reestrga ulandi** (guruhli `<optgroup>`; eski 5 qiymat o'zgarmagan) |
| `api/types.ts` `TexnikaType` | tip | 5 | tegilmadi (kengaytirish kerak bo'lsa union ochiladi) |
| `t2_tr_mashina.turi` CHECK (migratsiya `20261123000000_t2_transport_v1.sql`) | server enum | 10 | O'ZGARMADI — migratsiya kerak |
| `lib/texnika-hujjat/hisob.ts` `MASHINA_TURI_NOMI` (ruscha) | nomlar | 10 | **reestrdan hosil qilinadi** (qiymatlar bir xil) |
| `lib/yuk-tashish/shipper.ts` `MASHINA_SINF` + `t2_yb_yuk.mashina_sinf` CHECK | sinflar (sig'im/kuzov) | 7 | O'ZGARMADI — server CHECK; reestrda `YUK_SINFLARI` va har turga `sinf` xaritasi |
| `t2_yb_*` mashina turi CHECK (yuk, samosval, tent, ref, boshqa) | server enum | 5 | O'ZGARMADI |
| `lib/bozor/katalog.ts` ijara kategoriyalari | 5 kategoriya | 5 | tegilmadi (e'lon kategoriyasi, texnika turi emas) |
| `lib/jarvis/qidiruv-sozlari.ts`, `lib/smeta-ai/*` so'z xaritalari | qidiruv so'zlari | ~6 | tegilmadi |

Server CHECK sabab: tanlanadigan tur batafsil (masalan «Samosval ≈25 t», «Avtokran 50 t»), bazaga esa ota kod yoziladi: `serverTuri(kod)` (yuk, samosval, beton_mikser, kran, ekskavator, yuklagich, buldozer, avtobus, yengil, boshqa) va `yukSinfi(kod)`. Mavjud atributlar: `hisob` (km yoki soat bo'yicha me'yor), `yoqilgi`, nominal `yukT`/`yukM3`. Yoqilg'i me'yori (litr/100 km, litr/motosoat) reestrda YO'Q — o'ylab topilmaydi, mashina kartasida kiritiladi.

### O'lchov birligi
| Joy | Tur | Soni | Holat |
|---|---|---|---|
| `lib/bozor/katalog.ts` `BIRLIKLAR` + BozorKabinet/BozorSorov select | kodlar | 13 | **ulandi** (`BirlikTanlagich`, "Ko'p ishlatiladigan" + oilalar); `BIRLIKLAR` eksporti qoldi |
| `lib/ish-kartasi/birlik.ts` `AMALIY_BIRLIKLAR` (kirill; migratsiya CHECK) | kodlar | 7 | O'ZGARMADI — CHECK; `AMALIY_KOD` xaritasi reestrda |
| `lib/qurilish-lugat/data.ts` `BIRLIK_LUGAT` (regex) | o'qish lug'ati | 13 | tegilmadi |
| `lib/ombor-moslash/lugat.ts` `birlikLugat`, `smeta-ai/narx-birlik.ts`, `narx-katalog/kalit.ts`, `narx-dalil/semantik.ts`, `loyiha-smeta/birlik.ts` | normalizatsiya (4+ nusxa) | — | tegilmadi (takrorlar; hisoblash/moslash mantig'i, o'zgartirish xavfli) |
| `components/ombor/PrixodQatorEditor`, `FaktInlineAmal`, `IshAbcModal`, `Shaxmatka` | erkin matn input | 0 | ulanmagan (keyingi qadam) |
| `loyihachi/chizma-olchov.ts` `TUR_BIRLIKLARI` | chizma asbobi | 3 | tegilmadi |

## 3. Tanlagich
`umumiy/ui/TanlovQidiruv.tsx`: yozib qidirish (uz/ru/en/sinonim), guruhlangan ro'yxat, «Yaqinda tanlanganlar» birinchi (localStorage), klaviatura, «Boshqa: ... deb yozish» (erkin matn). `umumiy/ui/BirlikTanlagich.tsx`: guruhli select.

## 4. Migratsiya kerak (BAJARILMADI — qasddan)
1. `t2_mutaxassis.kasb` CHECK (6 qiymat) — yangi kasblar uchun kengaytirish yoki CHECK ni reestr bilan almashtirish.
2. `t2_tr_mashina.turi` CHECK (10) — batafsil tur saqlash uchun yangi ustun (`tur_kod`) yoki CHECK kengaytirish.
3. `t2_yb_yuk.mashina_sinf` CHECK (7) va yuk birjasi mashina turi CHECK (5) — kuzov turlari (bortli, fura, treyler, tsisterna) uchun.
4. Kompaniya roli (`ROLE_LABELS`, taklif rollari) — kasb darajasidagi rollar (payvandchi, stropalchi, geodezist …) server enum; ruxsat modeli bilan bog'liq, alohida qaror.
5. Ish kartasi amaliy birliklari CHECK (7).

## 5. Tekshirilmadi
UI brauzerda (390 px, yorug'/qorong'i) ko'rilmadi; TanlovQidiruv faqat tip va unit darajasida tekshirilgan.

## 6. Birlashtirilgan tanlov (22.12, uchinchi bosqich)
Ikki tanlagich (TanlovMaydoni, TanlovQidiruv) va BirlikTanlagich o'rniga BITTA komponent: `umumiy/ui/Tanlov.tsx`; manbalar `lib/tanlov/manba.ts` (hujjat, material, kasb, texnika, birlik), ro'yxat mantig'i `lib/tanlov/royxat.ts`, oxirgi/tez-tez xotirasi `lib/tanlov/oxirgi.ts` (har foydalanuvchi uchun alohida).
Yangi ulangan lavozim maydonlari: Kompaniya sahifasi "Rahbar lavozimi", HR hujjatlari "Rahbar lavozimi", mehnat muhofazasi mas'ullari, imzochilar reestri (HujjatTomonlari), AOSR komissiya va obyekt imzochisi, ERP kadr "Lavozim / kasb". Rasmiy (ruscha) hujjatga tushadigan imzochi/rahbar lavozimi ruscha nom bilan saqlanadi; eski erkin matn o'zgarishsiz ko'rinadi.
Server cheklovlari uchun migratsiya (QO'LLANMAGAN): `supabase/migrations/20270212013700_t2_variant_kengaytma_v1.sql` (+ rollback, acceptance, `supabase/tests/variant-kengaytma-pglite.mjs`). UI yangi ustunlarga ulanmagan.