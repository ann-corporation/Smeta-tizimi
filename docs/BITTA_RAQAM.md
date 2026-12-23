# Bitta savol — bitta raqam

PTO agentlari topgan holatlar: bir savolga tizim ikki xil raqam bergan joylar. Har holat uchun: qayta tiklash so'rovi, sabab, farq hajmi, yechim.

- So'rovlar **faqat o'qish** uchun (`begin; set transaction read only; … rollback`). `:ob`, `:sh`, `:akt` — obyekt, shartnoma, akt id.
- O'lchov ikki obyektda qilingan («1-obyekt», «2-obyekt»). Haqiqiy summa, nom va raqam bu yerga yozilmaydi — faqat foiz va qator soni.
- **Yagona manba:** pul — `_t2_summa_paket_v1`; qator fakti — `t2_qator_holat` (`_t2_fakt_olchov_v1` — o'sha qoida). Boshqa joy o'zi hisoblamaydi.

| # | Holat | Farq | Holati |
|---|---|---|---|
| A1 | `obyekt_holat`: F-2 ustamali ikki xil | ≈0,23% | Tuzatildi (MCP). Ish varag'i va Fakt jurnali ekranlari qoldi |
| A2 | Shartnoma F-2: svod va reestr | ≈0,74% | **Egasi qarori** |
| A3 | Obyekt fakti: moliya kartasi va yadro | ≈0,94% | Tuzatildi (migratsiya) |
| A4 | Rahbar panelida akt summasi taqsimlab olinadi | bitta aktda ≈16% gacha | **Egasi qarori** |
| B | Minus fakt ikki marta | 1-obyektda 1 ta minus juft | Yangi takror to'xtatildi; eski yozuv — **egasi qarori** |
| C1 | Uskuna МАТ deb turibdi | 2-obyekt smeta ustamalisi ≈0,20% | **Egasi qarori** |
| C2 | Sinov obyekti kompaniya jamida | o'lchanmadi | Filtr qo'shildi; belgilash — **egasi qarori** |
| C3 | 2 akt qatorida ma'nosiz baseline | 2 qator | O'quvchi himoyalangan; yozuvchi va eski qator — **egasi qarori** |
| C4 | Bitta kod: tonna narxi, birlik КГ | ≈1000 marta (shu qatorlarda) | **Egasi qarori** |

Migratsiya: `20270215110000_t2_bitta_raqam_v1` (**prodga qo'llanmagan**). Testlar: `supabase/tests/bitta-raqam-pglite.mjs`, `mcp/smeta-mcp/test/bitta-raqam.test.ts`.

---

## A1. `obyekt_holat` — F-2 ustamali ikki xil

```sql
-- yadro: har akt o'z podvali bilan
select paket->>'ustamasiz', paket->>'ustamali' from public._t2_summa_paket_v1(array[:ob], 'f2');
-- daraxt usuli: hamma F-2 ga obyektning bitta podvali
select p->>'ustamasiz', p->>'ustamali'
  from public._t2_summa_agg_v1(array[:ob]::bigint[], 'f2', null, null, null, 'hammasi', null) g
 cross join lateral public._t2_summa_paket_hisob_v1(g.agg, public._t2_obyekt_nk_v1(:ob)->'nk') p;
-- nechta akt podvali obyektnikidan boshqa
select count(*), count(*) filter (where ap.nk <> public._t2_obyekt_nk_v1(:ob)->'nk')
  from public.t2_akt a join public.t2_akt_podval ap on ap.akt_id = a.id and ap.blok = ''
 where a.obyekt_id = :ob and a.tur = 'f2' and a.holat = 'tasdiqlangan';
```

**Sabab.** Ustamasiz summa teng. Farq faqat ustamada: bo'lim daraxti hamma F-2 ga obyektning bitta podvalini, yadro har aktning o'z podvalini qo'llaydi. 1-obyektda o'z podvali bor 16 aktning 16 tasi, 2-obyektda 6 tadan 6 tasi obyektnikidan boshqa. Ikkinchi so'rov daraxt raqamini tiyingacha qaytaradi — boshqa sabab yo'q.

**Kesh va jonli kaskad.** 1-obyektda `t2_obyekt_kesh` jonli hisob bilan smeta, joriy smeta, fakt, F-2 va F-2 qoralamada tiyingacha teng; 2-obyektda F-2 va fakt tekshirildi — teng. Eskirgan kesh topilmadi. «Ikki xil kaskad» — aslida yuqoridagi podval farqi.

**Yechim.** `obyekt_holat.jami` (smeta, F-2, fakt) endi yadrodan. Daraxt yig'indisi `daraxt_jami` nomi bilan, faqat solishtirish uchun qoladi.

**Tuzatildi (20270216100000, qo'llanishi kerak).** Ish varag'i pastki panelidagi F-2 va Fakt jurnalidagi «Obyekt F2 jami» qatori `t2_obyekt_f2_paket_v1` paketini ko'rsatadi (`ObyektF2Jami.tsx`). Server funksiyasi yo'q yoki paket ustamasizi ekrandagi qatorlar bilan mos kelmasa — avvalgi ko'rinish. **Qolgani:** bo'lim summalari (ikkala ekran) smeta ustamasida — paket faqat obyekt darajasida.

**Kuzatuv (xato topilmadi).** `_t2_kesh_t2_akt_upd` akt boshqa obyektga ko'chsa faqat yangi obyektni belgilaydi; kodda aktni ko'chiradigan joy topilmadi. Yadro funksiyasi kodi o'zgarsa `t2_obyekt_kesh` o'zi eskirmaydi — bunday migratsiya keshni belgilashi shart.

## A2. Shartnoma F-2: svod va aktma-akt

```sql
-- aktma-akt yadro yig'indisi obyekt yadrosiga teng (≤ 1 tiyin)
select sum((p.paket->>'qqs_bilan')::numeric)
  from public.t2_akt a cross join lateral public._t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) p
 where a.obyekt_id = :ob and a.tur = 'f2' and a.holat = 'tasdiqlangan';
-- imzolangan reestr va aktga bog'lanmagan qatorlar
select sum(qqs_bilan), count(*) filter (where akt_id is null) from public.t2_f2_reestr_jami where shartnoma_id = :sh;
```

**Sabab.** Ikki dastur xatosi emas, ikki hujjat: tizim hisobi va imzolangan reestr. Yadro ichida bitta raqam bor. Reestr bilan ≈0,74% farq:

- o'z podvali yozilgan 14 akt reestrga 0,01–0,02 so'm aniqlikda teng;
- 5 aktda o'z podvali yo'q, obyekt podvali ishlatiladi: farq +13,3%, +1,1%, −5,1%, ikkitasida ≈0;
- 2 reestr qatori aktga bog'lanmagan, 4 akt reestrda yo'q (qismi storno juftlari).

**Egasi qarori.** Taklif: imzolangan aktda rasmiy raqam — reestr, yadro — nazorat. Buning uchun (1) 5 aktga hujjatdagi podval kiritiladi (`f2_podval`, avval `dry_run`); (2) 2 reestr qatori aktga bog'lanadi. **Ta'siri:** shu 5 aktning ustamali va QQS bilan summasi o'zgaradi, svod reestrga yaqinlashadi; ustamasiz o'zgarmaydi. Qoldiq farq 4 reestrsiz akt hisobiga qoladi.

## A3. Obyekt fakti: moliya kartasi va yadro

```sql
-- yadro
select paket->>'ustamasiz' from public._t2_summa_paket_v1(array[:ob], 'fakt');
-- yagona qator qoidasi, barg qatorlar — yadroga teng
select round(sum(f.fakt_summa), 2) from public._t2_fakt_olchov_v1(array[:ob]) f join public.t2_qator q on q.id = f.qator_id
 where q.tur in ('rs','mat','ob','bl') and not exists (select 1 from public.t2_qator c where c.ota_id = q.id);
-- moliya kartasi
select public.t2_object_financials_v1(:kompaniya, :aktor, array[:ob])->'objects'->0->'fakt';
```

**Sabab.** `t2_object_financials_v1` faktni o'zi qayta hisoblagan va uchta qoidani bilmagan: F-2 da yopilgan hajm F-2 narxida; `f2_sertifikat` nusxasi ikkinchi marta sanalmaydi; normasiz mehnat fakti ishdan hosil bo'ladi. Natija yadrodan ≈0,94% katta edi.

**Yechim.** Fakt puli `_t2_fakt_olchov_v1` dan. Ikki obyektda bu manba yadroga 0,00 farq bilan teng. Smeta, F-2, ostatka va noma'lum sanoqlar o'zgarmaydi; faqat narxsiz fakt bo'lsa — `null`, 0 emas. `_t2_hisob_kod_v1` ro'yxatiga shu funksiya qo'shildi.

**Narxi.** Eng katta obyektda issiq holatda ≈0,6 s, sovuq holatda 3–7 s qo'shiladi. Butun kompaniya uchun jami vaqt o'lchanmagan — qo'llashdan oldin tekshirilsin.

**Tegilmagan.** Shu funksiyadagi ostatka hali o'z fakt hajmidan hisoblanadi (yagona qoidadan emas). Farqi o'lchanmadi.

## A4. Rahbar paneli: akt summasi taqsimlab olinadi

```sql
select a.id, (p.paket->>'ustamali')::numeric as akt_yadrosi,
       (o.paket->>'ustamali')::numeric * (p.paket->>'ustamasiz')::numeric / nullif((o.paket->>'ustamasiz')::numeric, 0) as panel_usuli
  from public.t2_akt a
 cross join lateral public._t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) p
 cross join lateral public._t2_summa_paket_v1(array[a.obyekt_id], 'f2') o
 where a.obyekt_id = :ob and a.tur = 'f2' and a.holat = 'tasdiqlangan';
```

**Sabab.** Panel obyekt paketini aktlarga ustamasiz ulushiga qarab bo'ladi, aktning o'z podvalini o'qimaydi. Obyekt jami to'g'ri, alohida akt noto'g'ri: ustamasi yo'q akt ≈16% katta ko'rinadi.

**Egasi qarori.** Taklif: `t2_rahbar_panel_v1` dagi `v_aktlar` ulush o'rniga aktning `t2_akt_podval` paketini olsin. **Ta'siri:** obyekt va kompaniya jami o'zgarmaydi; oylik trend, qarz yoshi, «F-3 chiqarilmagan» va «tasdiq kutmoqda» oylar orasida siljiydi. Panel og'irlashadi — akt paketi keshdan o'qilishi kerak.

## B. Almashtirilgan qator faol qoladi — minus ikki marta

```sql
select o.id as asl, z.id as zamena, ho.fakt_hajm, hz.fakt_hajm, ho.f2_hajm, ho.almashtirilgan_hajm
  from public.t2_qator z join public.t2_qator o on o.id = z.replaces_line_id
  join public.t2_qator_holat ho on ho.qator_id = o.id join public.t2_qator_holat hz on hz.qator_id = z.id
 where z.obyekt_id = :ob and z.versiya_holat = 'faol' and o.versiya_holat = 'faol'
   and ho.fakt_hajm <> 0 and hz.fakt_hajm <> 0 and ho.fakt_hajm is distinct from ho.f2_hajm;
```

**Sabab — uchta narsa birga.**

1. Asl qatorning `faol` qolishi — xato emas, qoida (asl smeta o'zgarmaydi). Qoplanganini `t2_almashtirilgan_hajm` hisoblashi kerak.
2. U ishorani bilmaydi: `greatest(hajm − F2, 0)` va `v > 0` manfiy qatorda doim 0 beradi. Manfiy asl hech qachon «almashtirilgan» bo'lmaydi.
3. Minus juft avtomati (`_t2_fakt_minus_hisob_v1`) zamenani tekshirmaydi: zamena fakt olganidan uch hafta keyin to'ldirish amali asliga ham minus yozgan.

**Hajmi.** 1-obyektda 109 zamena jufti. Asli va zamenasi ikkalasi ham faktli, asli F-2 siz — 2 juft: bittasi manfiy (asl qismi obyekt faktining ≈1,4%), bittasi musbat (≈0,001%).

**Yechim (migratsiyada).** Zamena to'liq bo'lib fakt olgan bo'lsa yoki shu hisobning o'zida olsa, asliga avtomatik minus **qo'shilmaydi**. Kamaytirish (storno) ochiq. Zamenada fakt yo'q, zamena qisman yoki nofaol bo'lsa — avvalgidek.

**Egasi qarori.**

1. Mavjud takror: bitta qatorli avtomatik fakt akti `akt_bekor` bilan bekor qilinsin (avval `dry_run`). **Ta'siri:** 1-obyekt fakti ≈1,4% **ko'payadi**, chunki ortiqcha minus ketadi.
2. Formula: `t2_almashtirilgan_oz_hajm` da `greatest(hajm − F2, 0)` o'rniga ishorali qoldiq — `sign(hajm) * greatest(abs(hajm) − abs(F2), 0)`; `t2_almashtirilgan_hajm` va `t2_zamena_yopilgan_v1` dagi `> 0` shartlari `<> 0` bo'ladi. **Ta'siri:** manfiy zamenalarda joriy smeta va qoldiq o'zgaradi, F-2 himoyasi manfiy qatorga ham ishlaydi. Pul hisobi — qarorsiz qilinmadi.
3. Qo'lda yozilgan fakt to'liq almashtirilgan asl qatorga hozir ham o'tadi. Rad etilsinmi yoki ogohlantirilsinmi?

## C1. Uskuna qatori МАТ kategoriyasida

```sql
select kat, count(*), min(yaratildi)::date, max(yaratildi)::date from public.t2_qator
 where obyekt_id = :ob and tur = 'ob' and versiya_holat = 'faol' group by 1;
```

**Sabab.** Bitta eski import `tur='ob'` qatorlarga `kat='МАТ'` yozgan. Hozirgi import to'g'ri (`tur='ob'` → `ОБ`, migratsiya `20261106870000`; test `uskuna-kategoriya.test.ts`). Ustama `kat` bo'yicha olinadi: МАТ ga transport, sklad va прочие to'liq tushadi, ОБ ga прочие tushmaydi va transport foizi past.

**Hajmi.** 2-obyektda 84 faol qator (F-2 da birortasi yo'q, 52 tasida fakt bor); 1-obyektda 0. Boshqa obyektlar tekshirilmadi.

**Egasi qarori.** Taklif: `update t2_qator set kat = 'ОБ' where obyekt_id = :ob and tur = 'ob' and kat = 'МАТ' and versiya_holat = 'faol'`, avval ro'yxat va oldin/keyin bilan. **Ta'siri:** hammasi o'tkazilsa shu qatorlar ustamali summasi o'z to'g'ridan-to'g'ri xarajatining ≈23% iga, butun obyekt smetasi ≈0,20% ga kamayadi. Ro'yxatda santexnika va shlang kabi mayda narsalar bor — ular haqiqatan material bo'lishi mumkin, qatorma-qator tasdiq kerak.

## C2. Sinov obyekti kompaniya jamida

```sql
select count(*) filter (where namuna) as belgilangan, count(*) as jami from public.t2_obyekt where kompaniya_id = :kompaniya;
```

**Sabab.** `t2_obyekt.namuna` belgisi bor, lekin kompaniya jamlarini tuzadigan funksiyalar uni o'qimagan.

**Yechim.** `t2_rahbar_panel_v1`, `t2_kesh_rahbar_panel_v1`, `t2_pul_tahlil_v1`, `t2_moliya_tahlil_v1` va MCP `f2_jami` namuna obyektni chiqarib tashlaydi. Obyekt aniq tanlansa avvalgidek ko'rinadi.

**Egasi qarori.** Agentlar ko'rgan sinov obyekti `namuna` deb belgilanganmi — tekshirilmadi. Belgilanmagan bo'lsa filtr unga ta'sir qilmaydi: `namuna = true` qo'yish kerak. Cheklov: bir kompaniyada bitta faol namuna (`t2_obyekt_namuna_uq`).

**Kuzatuv.** Shu funksiyalar o'chirilgan (`holat='bekor'`) obyektni ham filtrlamaydi. Bu ataylabmi — aniqlanmadi, tegilmadi.

## C3. Ikki akt qatorida ma'nosiz baseline

```sql
select count(*) from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
 where a.obyekt_id = :ob and public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa) and aq.baseline_summa is not null;
```

**Sabab.** Yaxlit qatorda hajm o'rnida summa, narx o'rnida 1 turadi. Yozuvchi (`t2_akt_yarat`, `t2_f2_qoralama_yangila_v1`, `t2_akt_qator_baseline_backfill_v1`) `baseline = hajm × smeta narxi` qiladi — summa narxga ko'payadi.

**Holati.** Nakopitelniy bunday qatorni `20261219100000` dan beri chiqarib tashlaydi, qarama-qarshi raqam ekranga chiqmaydi. Ikki obyektda bunday qator topilmadi; 2 qator boshqa obyektda — migratsiya izohidan ma'lum, qayta tiklanmadi.

**Egasi qarori.** (1) Yozuvchilarda yaxlit qator uchun `baseline_summa = null`. **Ta'siri:** faqat yangi qatorlar; ko'rinadigan jami o'zgarmaydi. (2) Eski 2 qatorni `null` qilish — tasdiqlangan akt muzlagan, shuning uchun ruxsat kerak.

## C4. Tonna narxi, birlik КГ (kod 032721)

```sql
select birlik, narx, count(*) from public.t2_qator where obyekt_id = :ob and kod = '032721' and versiya_holat = 'faol' group by 1, 2 order by 2;
```

**Sabab.** Katalogda shu kod КГ birligida, ayrim narxlar esa tonna uchun. Agentlar qaydida 11–14 qator va ≈300 baravargacha tarqoq narx bor. Umumiy narx manbasida (`t2_narx_manba_qator`) bu kod topilmadi — narx smeta fayllaridan kelgan.

**Holati.** 1-obyektda 6 qator: 4 tasida bir xil narx, 2 tasi narxsiz — tarqoqlik u yerda ko'rinmadi. Boshqa obyektlar tekshirilmadi.

**Egasi qarori.** Noto'g'ri qatorlarda **yo** birlik Т bo'ladi va hajm 1000 ga bo'linadi, **yo** narx 1000 ga bo'linadi. Faqat birlikni almashtirish yaramaydi: summa noto'g'riligicha qoladi. **Ta'siri:** shu qatorlar summasi ≈1000 marta kamayadi; F-2 ga kirgan qatorga tegilmaydi.
