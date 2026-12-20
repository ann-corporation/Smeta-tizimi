-- 20270212010200_t2_raqam_nazorat_v1 — «Raqamlar nazorati»: har raqam o'zini isbotlaydi, tizim o'z nomuvofiqligini odamdan oldin topadi.
-- FAQAT O'QISH hisobi; hech narsa o'zi tuzatilmaydi (tuzatish — mavjud buyruqlar orqali). Pul formulasi/foizi O'ZGARMAYDI:
-- summa faqat mavjud yadrodan olinadi (_t2_summa_paket_v1, _t2_obyekt_nk_v1, t2_nakrutka_hisobla_v1) — bu migratsiya ularni faqat CHAQIRADI.
--
-- Mavjud tekshiruvlar KENGAYTIRILADI (parallel tizim yo'q): t2_pto_nazorat_v1 (5 bo'lim) o'zgarishsiz qoladi; bu yerda AKT darajasidagi
-- tekshiruvlar qo'shiladi va natija mavjud keshga (t2_hisob_kesh, _t2_hisob_versiya_v1) yoziladi. Yangi cron/workflow/polling YO'Q.
--
-- HOLATLAR (halol): mos (solishtirildi, teng) | farq (solishtirildi, farq yoki nuqson) | solishtirib_bolmadi (solishtirishga ma'lumot yo'q).
-- Solishtirilmagan narsa HECH QACHON «mos» emas. Tekshiruv aktga tegishli bo'lmasa — «qollanmaydi» ro'yxatida (yashil emas).
--
-- AKT tekshiruvlari (kod):
--   qator_yigindi     qatorlar yig'indisi = tizimning ustamasiz (to'g'ridan-to'g'ri xarajat) jami (tolerans 0.05 so'm)
--   ustama_qollangan  tasdiqlangan aktda ustama HAQIQATAN qo'llanganmi (o'z podvali yo'q + shartnomada foiz bor + ustamali = ustamasiz => ogohlantirish)
--   qogoz_jami        tizim jami = imzolangan qog'oz jami (FAQAT import podvalining hujjat_vsego / hujjat_itogo4 / hujjat_pryamye; t2_akt.hujjat_jami qog'oz EMAS — uni tizim sum(summa) qilib yozadi); yo'q => «qog'oz jami kiritilmagan»
--   reestr_jami       tizim ustamali = imzolangan reestr (t2_f2_reestr_jami.qqssiz; tolerans 1.00 so'm: reestr butun so'mga yaxlitlangan)
--   bekor_reestrda    bekor akt reestrda hamon «faol»
--   narxsiz_qator     narxsiz qatorlar bor => «jami to'liq emas» (ko'rinadigan; 0 deb olinmaydi)
--   foiz_nomalum      noma'lum foiz 0 deb olingan (podval tekshiruv.yoq_kodlar)
--   effektiv_foiz     teskari hisoblangan «effektiv» foiz yozilgan (tekshiruv.nisbatdan / uzun o'nli foiz)
--   saqlangan_podval  saqlangan podval itogo4 = qayta hisoblangan ustamali
--   resurs_norma      resurs hajmi = aktdagi ish hajmi x norma. Farq sababi bo'yicha: (a) resurs = ish YALPI fakti x norma (minus fakt resursga o'tmagan) -> farq;
--                     (b) ishning hamma resursida/kategoriyasida bir xil boshqa nisbat -> MA'LUMOT (koeffitsient), farqqa kirmaydi; (c) akt to'g'ri xarajati
--                     imzolangan qog'ozga teng -> eng ko'pi ma'lumot; (d) qolgani -> farq. zamena va t.km qatorlari — istisno.
--                     So'mdagi qiymat = hajm farqi x narx: TAXMINIY TA'SIR (rasmiy summa emas; yadro hisobi emas).
--   takror_akt       bir xil akt ikki marta kiritilganga o'xshaydi (bir xil qator soni va yig'indi) — GUMON
-- OBYEKT tekshiruvlari: f3_aktsiz, f3_summa, kum_fakt (F-2 kumulyativ > fakt), kum_smeta (F-2 kumulyativ > smeta).
--
-- Funksiyalar:
--   _t2_raqam_nazorat_hisob_v1(obyekt)            ICHKI, bir o'tishda xom qatorlardan (stable, tranzaksiya READ ONLY da ham ishlaydi)
--   t2_raqam_nazorat_v1(komp, actor, obyekt)      bitta obyekt, jonli, faqat o'qish, service_role, a'zolik + f2.read, statement_timeout 20s
--   t2_kesh_raqam_nazorat_v1(komp, actor, obyekt?) butun kompaniya BIR MARTA hisoblanib saqlanadi (t2_hisob_kesh, tur='raqam_nazorat');
--                                                 faqat versiyasi o'zgargan obyekt qayta hisoblanadi; vaqt byudjeti oshsa qolganlari «hisoblanmoqda» (yashil EMAS)
--   t2_raqam_hisob_izoh_v1(komp, actor, akt)      aktning hisob yo'li: qatorlar -> kategoriyalar -> ustama bosqichlari -> QQS (formula + sonlar)
-- PRODGA L0 qo'llaydi (agent qo'llamaydi). Rollback: 20270212010200_t2_raqam_nazorat_v1.rollback.sql

begin;

create or replace function public._t2_raqam_nazorat_hisob_v1(p_obyekt_id bigint)
returns jsonb language sql stable set search_path = public, pg_temp
as $fn$
with
ob as (select o.id, o.nom, o.kompaniya_id from public.t2_obyekt o where o.id = p_obyekt_id),
bog as (
  select b.shartnoma_id from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id
   where b.obyekt_id = p_obyekt_id and b.holat = 'faol' and s.holat <> 'bekor' order by b.shartnoma_id limit 1),
koef as (
  select k.shartnoma_id, count(*) as n from public.t2_nakrutka_koef k
   where k.kompaniya_id = (select kompaniya_id from ob) and k.shartnoma_id is not null group by k.shartnoma_id),
akt as materialized (
  select a.id, a.raqam, a.oy, a.holat,
         coalesce(a.shartnoma_id, (select shartnoma_id from bog)) as sh,
         exists (select 1 from public.t2_akt_correction_link cl where cl.original_akt_id = a.id) as almashtirilgan
    from public.t2_akt a
   where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.kompaniya_id = (select kompaniya_id from ob)),
faol as materialized (select * from akt where holat <> 'bekor' and not almashtirilgan),
qs as materialized (
  select aq.akt_id, count(*) as n,
         count(*) filter (where coalesce(aq.certified_quantity, aq.hajm, 0) <> 0 and coalesce(aq.certified_amount, aq.summa) is null) as n_yoq,
         count(*) filter (where coalesce(aq.certified_quantity, aq.hajm, 0) <> 0 and coalesce(aq.certified_amount, aq.summa) = 0) as n_nol,
         sum(coalesce(aq.certified_amount, aq.summa)) as s
    from public.t2_akt_qator aq
    join public.t2_qator q on q.id = aq.qator_id
   where aq.akt_id in (select id from faol)
     and not exists (select 1 from public.t2_qator c where c.ota_id = q.id)
   group by aq.akt_id),
pv as materialized (
  -- QOG'OZ manbasi FAQAT import podvalining hujjat_* ustunlari (fayldan o'qilgan imzolangan hujjat). Boshqa manba (smeta/backfill/storno)
  -- hosila bo'lishi mumkin => dalil emas. t2_akt.hujjat_jami QOG'OZ EMAS: u sum(t2_akt_qator.summa) qilib tizim tomonidan yoziladi.
  select p.akt_id, p.nk, p.itogo4, p.manba as pv_manba,
         case when p.manba = 'import' then p.hujjat_pryamye end as hujjat_pryamye, case when p.manba = 'import' then p.hujjat_itogo4 end as hujjat_itogo4,
         case when p.manba = 'import' then p.hujjat_vsego end as hujjat_vsego, p.masshtab, p.tekshiruv,
         (select count(*) from public.t2_akt_podval x where x.akt_id = p.akt_id) as bloklar
    from public.t2_akt_podval p where p.blok = '' and p.akt_id in (select id from faol)),
rj as materialized (
  -- mustaqil: reestr yozuvi sverka importidan / qo'lda ('actor:..'); 'avto:..' — tizim o'z hisobidan yozgan (t2_f2_avto_podval_reestr_v1 va h.k.), dalil emas
  select r.akt_id, r.qqssiz, r.qqs_bilan, r.raqam as reestr_raqam, (coalesce(r.kim, '') not like 'avto:%') as mustaqil
    from public.t2_f2_reestr_jami r
   where r.kompaniya_id = (select kompaniya_id from ob) and r.holat = 'faol' and r.akt_id in (select id from akt)),
pk as materialized (
  select f.id as akt_id, p.paket
    from faol f
    left join lateral (select x.paket from public._t2_summa_paket_v1(array[p_obyekt_id], 'aktlar', array[f.id]) x limit 1) p on true),
b as materialized (
  select f.id, f.raqam, f.oy, f.holat, f.sh, qs.n, qs.n_yoq, qs.n_nol, qs.s as qs_s, pk.paket,
         (pk.paket->>'ustamasiz')::numeric as p_siz, (pk.paket->>'ustamali')::numeric as p_ust, (pk.paket->>'qqs_bilan')::numeric as p_qqs,
         pv.akt_id is not null as pv_bor, pv.bloklar, case when pv.pv_manba = 'import' then pv.itogo4 end as pv_i4, (pv.itogo4 is not null and pv.pv_manba <> 'import') as pv_hosila, pv.pv_manba, pv.hujjat_pryamye, pv.hujjat_itogo4, pv.hujjat_vsego, pv.masshtab, pv.tekshiruv, pv.nk as pv_nk,
         case when rj.mustaqil then rj.qqssiz end as rj_qqssiz, (rj.akt_id is not null and not rj.mustaqil) as rj_avto, rj.reestr_raqam, coalesce(k.n, 0) as koef_n
    from faol f
    left join qs on qs.akt_id = f.id left join pk on pk.akt_id = f.id left join pv on pv.akt_id = f.id
    left join rj on rj.akt_id = f.id left join koef k on k.shartnoma_id = f.sh),
ak as materialized (
  select aq.akt_id, aq.qator_id, sum(coalesce(aq.certified_quantity, aq.hajm)) as h, max(coalesce(aq.certified_unit_price, aq.narx)) as narx
    from public.t2_akt_qator aq where aq.akt_id in (select id from faol) group by aq.akt_id, aq.qator_id),
fg as materialized (
  -- ish qatorining YALPI (musbat) fakti: minus faktgacha bo'lgan hajm (resurs eski yalpi hajmda qolganini topish uchun)
  select aq.qator_id, sum(aq.hajm) filter (where aq.hajm > 0) as pos
    from public.t2_akt_qator aq join public.t2_akt fa on fa.id = aq.akt_id
   where aq.obyekt_id = p_obyekt_id and fa.tur = 'fakt' and fa.holat <> 'bekor' group by aq.qator_id),
rn0 as materialized (
  -- resurs qatori (tur='rs') va uning ish qatori (ota) shu aktda: resurs hajmi = ish hajmi x norma. norma NULL bo'lsa — solishtirib bo'lmaydi (normasiz).
  select c.akt_id, c.qator_id, q.ota_id as ota, q.kat, q.kod, q.nom, q.birlik, q.norma, q.change_type, c.h as c_h, p.h as p_h, coalesce(c.narx, q.narx) as narx, x.istisno,
         fg.pos as yalpi, (q.norma is null and x.istisno is null) as normasiz,
         (bb.p_siz is not null and bb.hujjat_pryamye is not null and coalesce(bb.masshtab, 1) = 1
          and abs(bb.p_siz - bb.hujjat_pryamye) <= 0.05) as qogoz_mos,
         -- (a) resurs = ish YALPI (musbat) fakti x norma, sof fakt boshqa: minus fakt resursga o'tmagan. Qog'oz mosligi va zamena/t.km uni YASHIRMAYDI.
         (q.norma is not null and p.h is not null and fg.pos is not null and fg.pos <> p.h and fg.pos * q.norma <> 0
          and abs(c.h - p.h * q.norma) > 5e-5 * abs(p.h * q.norma) + 5e-7
          and abs(c.h - fg.pos * q.norma) <= 5e-5 * abs(fg.pos * q.norma) + 5e-7) as a_raw,
         -- yaxlitlash qoldig'i: nisbat 1 dan 2e-4 dan kam farq qiladi (0.9999) yoki mutlaq farq 6 xona yarmidan kam — koeffitsient ham, farq ham emas
         (x.istisno is null and q.norma is not null and p.h is not null
          and abs(c.h - p.h * q.norma) > 5e-5 * abs(p.h * q.norma) + 5e-7
          and not (p.h * q.norma <> 0 and abs(c.h / (p.h * q.norma) - 1) <= 2e-4)) as farq_baza
    from ak c
    join public.t2_qator q on q.id = c.qator_id and q.tur = 'rs' and q.ota_id is not null
    left join ak p on p.akt_id = c.akt_id and p.qator_id = q.ota_id
    left join fg on fg.qator_id = q.ota_id
    left join b bb on bb.id = c.akt_id
    cross join lateral (select case
        when q.zamena or q.change_type = 'REPLACEMENT' or q.almashtirish_hajm is not null then 'zamena'
        when q.transport_usul in ('tkm', 'ish') or q.transport_manba_qator_id is not null or q.transport_ish_qator_id is not null or q.kod ilike '%т·км%' then 'tkm'
        end as istisno) x
   where c.h is not null),
rn1 as materialized (
  select r.*, case when r.p_h * r.norma <> 0 then r.c_h / (r.p_h * r.norma) end as nis,
         (r.istisno is null and r.norma is not null and r.p_h is not null and r.p_h * r.norma <> 0) as cmp,
         (r.a_raw or r.farq_baza) as farq0
    from rn0 r),
rn2 as materialized (
  -- bir ish (ota) ning resurslari orasida nisbat bir xilmi (butun ish bo'yicha yoki bir kategoriya bo'yicha, kamida 2 qator)
  select r.*,
         count(*) filter (where r.cmp) over w1 as n_p, min(r.nis) filter (where r.cmp) over w1 as lo_p, max(r.nis) filter (where r.cmp) over w1 as hi_p,
         count(*) filter (where r.cmp) over w2 as n_k, min(r.nis) filter (where r.cmp) over w2 as lo_k, max(r.nis) filter (where r.cmp) over w2 as hi_k
    from rn1 r window w1 as (partition by r.akt_id, r.ota), w2 as (partition by r.akt_id, r.ota, r.kat)),
rnx as materialized (
  -- farq sababi (farq0 = hajm ish x norma ga teng emas, yaxlitlash qoldig'i emas). Tartib MUHIM: (a) hammadan ustun.
  --  (a) resurs = ish YALPI fakti x norma -> HAR DOIM farq (qog'oz mos bo'lsa ham; izohga «qog'ozda ham shunday» yoziladi; zamena/t.km ham yashirmaydi)
  --  (b) ishning hamma resursida (yoki bir kategoriyasida) bir xil boshqa nisbat -> ma'lumot: koeffitsient (farq summasiga kirmaydi)
  --  (c) akt to'g'ridan-to'g'ri xarajati imzolangan qog'ozga (FAQAT import podvali) teng -> eng ko'pi ma'lumot
  --  (d) qolgani -> farq
  select r.*,
         case when not r.farq0 then null
              when r.a_raw then 'farq'
              when (r.n_p >= 2 and r.hi_p - r.lo_p <= 1e-4 * greatest(abs(r.hi_p), 1e-9))
                or (r.n_k >= 2 and r.hi_k - r.lo_k <= 1e-4 * greatest(abs(r.hi_k), 1e-9)) then 'koeffitsient'
              when r.qogoz_mos then 'qogoz_mos'
              else 'farq' end as sinf0
    from rn2 r),
rn as materialized (
  --  (e) TIZIMLI koeffitsient: bitta resurs qatori obyektning 2 va undan ko'p aktida AYNAN bir xil nisbatda (qatlam qalinligi kabi) -> eslatma.
  --      Faqat KAM tomonga (nisbat < 1) va faqat musbat (storno/minus emas) aktlar sanaladi: normadan KO'P yozilgan takror ham XATO. (a) hammadan ustun. Narxi yo'q yoki 0 farq = eslatma (puli yo'q). Bitta aktda boshqa nisbat bo'lsa u o'z guruhida 1 ta qoladi -> xato bo'lib qoladi.
  select r.*, t.n_tizim,
         case when r.sinf0 = 'farq' and not r.a_raw and r.nis > 0 and r.nis < 1 and r.c_h > 0 and r.p_h > 0 and t.n_tizim >= 2 then 'tizimli' else r.sinf0 end as sinf
    from rnx r
    cross join lateral (
      select count(distinct x.akt_id) as n_tizim from rnx x
       where r.sinf0 = 'farq' and not r.a_raw and r.nis > 0 and r.nis < 1 and r.c_h > 0 and r.p_h > 0
         and x.qator_id = r.qator_id and x.sinf0 = 'farq' and not x.a_raw and x.nis > 0 and x.c_h > 0 and x.p_h > 0 and abs(x.nis / r.nis - 1) <= 1e-4) t),
rr as (
  -- NB: so'mdagi qiymat = hajm farqi x narx: TAXMINIY TA'SIR, rasmiy summa emas (yadro hisobi emas).
  -- Ortiqcha (resurs > norma) va kam (resurs < norma) ALOHIDA yig'iladi, hech qachon o'zaro qisqartirilmaydi.
  select r.akt_id, count(*) as n_res,
         count(*) filter (where r.istisno is null and r.norma is not null and r.p_h is not null) as n_tek,
         count(*) filter (where r.istisno is null and r.norma is not null and r.p_h is null) as n_ishyoq,
         count(*) filter (where r.normasiz) as n_normasiz,
         count(*) filter (where r.sinf = 'farq') as n_farq,
         count(*) filter (where r.sinf = 'farq' and coalesce(r.narx, 0) = 0) as n_narxsiz,
         count(*) filter (where r.sinf = 'farq' and r.a_raw and r.qogoz_mos) as n_qogozda_ham,
         count(*) filter (where r.sinf = 'tizimli') as n_tizim,
         count(*) filter (where r.sinf = 'tizimli' and r.narx is null) as n_tizim_narxsiz,
         sum(greatest((r.c_h - r.p_h * r.norma) * r.narx, 0)) filter (where r.sinf = 'tizimli' and r.narx is not null) as pul_t_kop,
         sum(least((r.c_h - r.p_h * r.norma) * r.narx, 0)) filter (where r.sinf = 'tizimli' and r.narx is not null) as pul_t_kam,
         coalesce(jsonb_agg(distinct round(r.nis, 4)) filter (where r.sinf = 'tizimli'), '[]'::jsonb) as tizim_nis,
         -- QAMROV (so'mda, |hajm x narx|): tekshirilgan / jami / tekshirib bo'lmaydigan sabablar bo'yicha. Narxsiz qator pulga kirmaydi (soni alohida).
         sum(abs(r.c_h * r.narx)) filter (where r.narx is not null) as q_jami,
         sum(abs(r.c_h * r.narx)) filter (where r.narx is not null and r.istisno is null and r.norma is not null and r.p_h is not null) as q_tekshirildi,
         sum(abs(r.c_h * r.narx)) filter (where r.narx is not null and r.normasiz) as q_normasiz,
         sum(abs(r.c_h * r.narx)) filter (where r.narx is not null and r.normasiz and r.change_type = 'ADDITIONAL') as q_normasiz_qosh,
         count(*) filter (where r.normasiz and r.change_type = 'ADDITIONAL') as n_normasiz_qosh,
         sum(abs(r.c_h * r.narx)) filter (where r.narx is not null and r.istisno is not null) as q_istisno,
         sum(abs(r.c_h * r.narx)) filter (where r.narx is not null and r.istisno is null and r.norma is not null and r.p_h is null) as q_ishyoq,
         count(*) filter (where r.sinf in ('koeffitsient', 'qogoz_mos')) as n_malumot,
         count(*) filter (where r.sinf = 'koeffitsient') as n_kof,
         count(*) filter (where r.sinf = 'qogoz_mos') as n_qm,
         sum(greatest((r.c_h - r.p_h * r.norma) * r.narx, 0)) filter (where r.sinf = 'farq' and r.narx is not null) as pul_kop,
         sum(least((r.c_h - r.p_h * r.norma) * r.narx, 0)) filter (where r.sinf = 'farq' and r.narx is not null) as pul_kam,
         sum(greatest((r.c_h - r.p_h * r.norma) * r.narx, 0)) filter (where r.sinf in ('koeffitsient', 'qogoz_mos') and r.narx is not null) as pul_m_kop,
         sum(least((r.c_h - r.p_h * r.norma) * r.narx, 0)) filter (where r.sinf in ('koeffitsient', 'qogoz_mos') and r.narx is not null) as pul_m_kam,
         coalesce(jsonb_agg(distinct round(r.nis, 4)) filter (where r.sinf = 'koeffitsient'), '[]'::jsonb) as kof,
         jsonb_build_object('zamena', count(*) filter (where r.istisno = 'zamena'), 'tkm', count(*) filter (where r.istisno = 'tkm')) as ist
    from rn r group by r.akt_id),
dup as (
  select round(x.qs_s, 2) as s, x.n, array_agg(x.id order by x.id) as ids
    from b x where x.qs_s is not null and x.qs_s <> 0 group by round(x.qs_s, 2), x.n having count(*) > 1),
ch0 as (
  -- 1) qator_yigindi
  select b.id as akt_id, 'qator_yigindi'::text as kod,
         case when b.paket is null or b.qs_s is null then 'solishtirib_bolmadi' when abs(b.p_siz - b.qs_s) <= 0.05 then 'mos' else 'farq' end as holat,
         case when b.paket is not null and b.qs_s is not null then (b.p_siz - b.qs_s) end as miqdor,
         b.qs_s as asos,
         case when b.paket is null then 'paket_yoq' when coalesce(b.n, 0) = 0 then 'qator_yoq' when b.qs_s is null then 'summa_yoq'
              when abs(b.p_siz - b.qs_s) > 0.05 then 'qator_yigindi_farq' end as sabab,
         jsonb_build_object('qatorlar', coalesce(b.n, 0), 'tizim_ustamasiz', b.p_siz, 'qatorlar_yigindisi', b.qs_s, 'tolerans', 0.05) as tafsilot
    from b
  union all
  -- 2) ustama_qollangan (faqat tasdiqlangan akt)
  select b.id, 'ustama_qollangan',
         case when b.paket is null or coalesce(b.p_siz, 0) = 0 then 'solishtirib_bolmadi'
              when b.p_ust - b.p_siz > 0.005 then 'mos'
              when b.pv_bor or b.koef_n > 0 then 'farq' else 'solishtirib_bolmadi' end,
         null::numeric,
         case when b.paket is not null and b.p_ust - b.p_siz <= 0.005 then b.p_siz end,
         case when b.paket is null then 'paket_yoq' when coalesce(b.p_siz, 0) = 0 then 'qator_yoq'
              when b.p_ust - b.p_siz > 0.005 then null
              when b.pv_bor then 'podval_bor_ustama_nol' when b.koef_n > 0 then 'podvalsiz_ustamasiz' else 'foiz_manbasi_yoq' end,
         jsonb_build_object('podval_bor', b.pv_bor, 'shartnoma_foiz_qatorlari', b.koef_n, 'ustamasiz', b.p_siz, 'ustamali', b.p_ust,
           'samarali_foiz', case when coalesce(b.p_siz, 0) <> 0 then round((b.p_ust / b.p_siz - 1) * 100, 4) end)
    from b where b.holat = 'tasdiqlangan'
  union all
  -- 3) qogoz_jami
  select b.id, 'qogoz_jami',
         case when b.paket is null or lv.n = 0 or coalesce(b.masshtab, 1) <> 1 then 'solishtirib_bolmadi'
              when abs(lv.farq) <= 0.05 then 'mos' else 'farq' end,
         case when b.paket is not null and lv.n > 0 and coalesce(b.masshtab, 1) = 1 then lv.farq end,
         null::numeric,
         case when b.paket is null then 'paket_yoq' when coalesce(b.masshtab, 1) <> 1 then 'qogoz_masshtab'
              when lv.n = 0 then 'qogoz_jami_yoq' when abs(lv.farq) > 0.05 then 'qogoz_farq' end,
         jsonb_build_object('darajalar', coalesce(lv.royxat, '[]'::jsonb), 'tolerans', 0.05)
    from b
    cross join lateral (
      select count(*)::int as n, (array_agg(l.farq order by abs(l.farq) desc))[1] as farq,
             jsonb_agg(jsonb_build_object('daraja', l.daraja, 'tizim', l.tizim, 'qogoz', l.qogoz, 'farq', l.farq)) as royxat
        from (select v.daraja, v.tizim, v.qogoz, (v.tizim - v.qogoz) as farq
                from (values ('qqs_bilan', b.p_qqs, b.hujjat_vsego), ('ustamali', b.p_ust, b.hujjat_itogo4),
                             ('ustamasiz', b.p_siz, b.hujjat_pryamye)) v(daraja, tizim, qogoz)
               where v.qogoz is not null and v.tizim is not null) l) lv
  union all
  -- 4) reestr_jami
  select b.id, 'reestr_jami',
         case when b.paket is null or b.rj_qqssiz is null then 'solishtirib_bolmadi' when abs(b.p_ust - b.rj_qqssiz) <= 1.00 then 'mos' else 'farq' end,
         case when b.paket is not null and b.rj_qqssiz is not null then (b.p_ust - b.rj_qqssiz) end,
         b.rj_qqssiz,
         case when b.paket is null then 'paket_yoq' when b.rj_qqssiz is null and b.rj_avto then 'reestr_avto' when b.rj_qqssiz is null then 'reestr_yoq'
              when abs(b.p_ust - b.rj_qqssiz) > 1.00 then 'reestr_farq' end,
         jsonb_build_object('reestr_raqam', b.reestr_raqam, 'tizim_ustamali', b.p_ust, 'reestr_qqssiz', b.rj_qqssiz, 'tolerans', 1.00, 'reestr_avto_yozilgan', b.rj_avto)
    from b
  union all
  -- 5) bekor_reestrda
  select a.id, 'bekor_reestrda', 'farq', r.qqssiz, r.qqssiz, 'bekor_akt_reestrda_faol',
         jsonb_build_object('reestr_raqam', r.reestr_raqam)
    from akt a join rj r on r.akt_id = a.id where a.holat = 'bekor' and not a.almashtirilgan
  union all
  -- 6) narxsiz_qator
  select b.id, 'narxsiz_qator',
         case when coalesce(b.n, 0) = 0 then 'solishtirib_bolmadi' when b.n_yoq > 0 then 'farq' else 'mos' end,
         null::numeric, b.qs_s,
         case when coalesce(b.n, 0) = 0 then 'qator_yoq' when b.n_yoq > 0 then 'jami_toliq_emas' end,
         jsonb_build_object('narxsiz_qator', coalesce(b.n_yoq, 0), 'narx_nol_qator', coalesce(b.n_nol, 0), 'qator_soni', coalesce(b.n, 0),
           'paket_narxsiz_soni', b.paket->'narxsiz_soni', 'jami_ma_lum_qismi', b.qs_s)
    from b
  union all
  -- 7) foiz_nomalum (faqat o'z podvali bor akt)
  select b.id, 'foiz_nomalum',
         case when jsonb_typeof(b.tekshiruv->'yoq_kodlar') is distinct from 'array' then 'solishtirib_bolmadi' when fy.n > 0 then 'farq' else 'mos' end,
         null::numeric, b.p_siz,
         case when jsonb_typeof(b.tekshiruv->'yoq_kodlar') is distinct from 'array' then 'tekshiruv_yozilmagan' when fy.n > 0 then 'foiz_nomalum_nol_olingan' end,
         jsonb_build_object('nomalum_foizlar', coalesce(fy.kodlar, '[]'::jsonb))
    from b
    cross join lateral (
      select count(*)::int as n, jsonb_agg(e.v) as kodlar
        from jsonb_array_elements_text(case when jsonb_typeof(b.tekshiruv->'yoq_kodlar') = 'array' then b.tekshiruv->'yoq_kodlar' else '[]'::jsonb end) e(v)
       where e.v not like '%:sukut') fy
   where b.pv_bor
  union all
  -- 8) effektiv_foiz (faqat o'z podvali bor akt)
  select b.id, 'effektiv_foiz',
         case when ef.n > 0 then 'farq' else 'mos' end, null::numeric, b.p_siz,
         case when ef.n > 0 then 'effektiv_foiz_yozilgan' end,
         jsonb_build_object('kodlar', coalesce(ef.kodlar, '[]'::jsonb),
           'samarali_foiz', case when coalesce(b.p_siz, 0) <> 0 then round((b.p_ust / b.p_siz - 1) * 100, 4) end)
    from b
    cross join lateral (
      select count(*)::int as n, jsonb_agg(z.kod) as kodlar
        from (select e.v as kod from jsonb_array_elements_text(case when jsonb_typeof(b.tekshiruv->'nisbatdan') = 'array' then b.tekshiruv->'nisbatdan' else '[]'::jsonb end) e(v)
              union
              select n.key from jsonb_each(coalesce(b.pv_nk, '{}'::jsonb)) n
               where jsonb_typeof(n.value) = 'number' and (n.value#>>'{}')::numeric <> round((n.value#>>'{}')::numeric, 3)) z) ef
   where b.pv_bor
  union all
  -- 11) saqlangan_podval (faqat o'z podvali bor akt)
  select b.id, 'saqlangan_podval',
         case when b.pv_i4 is null or b.paket is null or b.bloklar > 1 then 'solishtirib_bolmadi' when abs(b.p_ust - b.pv_i4) <= 0.05 then 'mos' else 'farq' end,
         case when b.pv_i4 is not null and b.paket is not null and b.bloklar <= 1 then (b.p_ust - b.pv_i4) end,
         b.pv_i4,
         case when b.paket is null then 'paket_yoq' when b.pv_hosila then 'saqlangan_hosila' when b.pv_i4 is null then 'saqlangan_yoq' when b.bloklar > 1 then 'bir_nechta_blok'
              when abs(b.p_ust - b.pv_i4) > 0.05 then 'saqlangan_farq' end,
         jsonb_build_object('saqlangan_itogo4', b.pv_i4, 'qayta_hisoblangan_ustamali', b.p_ust, 'bloklar', b.bloklar)
    from b where b.pv_bor
  union all
  -- 11b) resurs_norma: resurs hajmi = shu aktdagi ish hajmi x norma (5e-5 nisbiy qoldiq — yaxlitlash); istisnolar alohida sabab bilan
  select b.id, 'resurs_norma',
         case when rr.n_farq > 0 then case when rr.n_farq = rr.n_narxsiz then 'eslatma' else 'farq' end
              when rr.n_tizim > 0 then 'eslatma'
              when rr.n_tek + rr.n_ishyoq + rr.n_normasiz = 0 then 'solishtirib_bolmadi'
              when rr.n_ishyoq > 0 or rr.n_normasiz > 0 then 'solishtirib_bolmadi' when rr.n_malumot > 0 then 'malumot' else 'mos' end,
         -- miqdor: ORTIQCHA (resurs > norma) summasi; kam (resurs < norma) tafsilotda ALOHIDA — o'zaro qisqartirilmaydi. TAXMINIY TA'SIR, rasmiy summa emas
         case when rr.n_farq > 0 then case when coalesce(rr.pul_kop, 0) > 0 then rr.pul_kop else rr.pul_kam end
              when rr.n_tizim > 0 then case when coalesce(rr.pul_t_kop, 0) > 0 then rr.pul_t_kop else rr.pul_t_kam end end, null::numeric,
         case when rr.n_farq > 0 then case when rr.n_farq = rr.n_narxsiz then 'resurs_narxsiz' else 'resurs_norma_farq' end
              when rr.n_tizim > 0 then 'resurs_tizimli' when rr.n_tek + rr.n_ishyoq + rr.n_normasiz = 0 then 'resurs_istisno'
              when rr.n_normasiz > 0 then 'resurs_norma_yoq' when rr.n_ishyoq > 0 then 'resurs_ish_yoq'
              when rr.n_kof > 0 then 'resurs_koeffitsient' when rr.n_malumot > 0 then 'resurs_qogoz_mos' end,
         jsonb_build_object('resurslar', rr.n_res, 'solishtirildi', rr.n_tek, 'farq_soni', rr.n_farq, 'narxsiz_farq_soni', rr.n_narxsiz, 'ish_yoq_soni', rr.n_ishyoq,
           'normasiz_soni', rr.n_normasiz, 'normasiz_qoshimcha_soni', rr.n_normasiz_qosh, 'qogozda_ham_soni', rr.n_qogozda_ham,
           'tizimli', jsonb_build_object('soni', rr.n_tizim, 'narxsiz_soni', rr.n_tizim_narxsiz, 'nisbatlar', rr.tizim_nis, 'taxminiy_kop', rr.pul_t_kop, 'taxminiy_kam', rr.pul_t_kam),
           'qamrov', jsonb_build_object('jami', rr.q_jami, 'tekshirildi', rr.q_tekshirildi, 'normasiz', rr.q_normasiz, 'normasiz_qoshimcha', rr.q_normasiz_qosh,
              'istisno', rr.q_istisno, 'ish_yoq', rr.q_ishyoq),
           'istisno', rr.ist, 'tolerans_nisbiy', 0.00005, 'tolerans_mutlaq', 0.0000005, 'taxminiy_ta_sir', true, 'resurs_kop', rr.pul_kop, 'resurs_kam', rr.pul_kam,
           'malumot', jsonb_build_object('koeffitsient_soni', rr.n_kof, 'qogoz_mos_soni', rr.n_qm, 'koeffitsientlar', rr.kof, 'taxminiy_kop', rr.pul_m_kop, 'taxminiy_kam', rr.pul_m_kam),
           'namunalar', coalesce((select jsonb_agg(jsonb_build_object('qator_id', t.qator_id, 'kod', t.kod, 'nom', left(t.nom, 120), 'birlik', t.birlik, 'norma', t.norma,
                'ish_hajm', t.p_h, 'resurs_hajm', t.c_h, 'kutilgan_hajm', round(t.p_h * t.norma, 6), 'narx', t.narx, 'nisbat', round(t.nis, 4), 'yalpi_hajm', t.yalpi,
                'sinf', t.sinf, 'tizim_akt_soni', t.n_tizim, 'qogozda_ham', (t.a_raw and t.qogoz_mos), 'taxminiy_ta_sir', case when t.narx is null then null else ((t.c_h - t.p_h * t.norma) * t.narx) end)
                order by abs((t.c_h - t.p_h * t.norma) * coalesce(t.narx, 0)) desc, t.qator_id)
              from (select * from rn x where x.akt_id = b.id and x.sinf is not null order by (x.sinf = 'farq') desc, abs((x.c_h - x.p_h * x.norma) * coalesce(x.narx, 0)) desc, x.qator_id limit 6) t), '[]'::jsonb))
    from b join rr on rr.akt_id = b.id
  union all
  -- 12) takror_akt (gumon)
  select b.id, 'takror_akt',
         case when b.qs_s is null then 'solishtirib_bolmadi' when d.ids is not null then 'farq' else 'mos' end,
         case when d.ids is not null then b.qs_s end, b.qs_s,
         case when b.qs_s is null then 'summa_yoq' when d.ids is not null then 'takror_gumon' end,
         jsonb_build_object('gumon', d.ids is not null, 'oxshash_aktlar', to_jsonb(coalesce(d.ids, '{}'::bigint[])), 'qator_soni', b.n)
    from b left join dup d on d.s = round(b.qs_s, 2) and d.n = b.n
),
ch as (
  -- DARAJA: farq (= XATO: pulga ta'sir qiluvchi va mustaqil manbali farq yoki buzilgan qoida) | eslatma (pulga ta'siri noaniq yoki ataylab bo'lishi mumkin:
  -- narxsiz qator, effektiv foiz, foiz noma'lum, takror gumoni, <= 1 so'm mayda farq, tizimli koeffitsient) | malumot | mos | solishtirib_bolmadi.
  -- Akt rangi FAQAT xatodan. Hech narsa yashirilmaydi: eslatmalar soni alohida sanaladi.
  select c.akt_id, c.kod,
         case when c.holat = 'farq' and (
                c.kod in ('narxsiz_qator', 'foiz_nomalum', 'effektiv_foiz', 'takror_akt')
                or (c.kod in ('qator_yigindi', 'qogoz_jami', 'saqlangan_podval') and c.miqdor is not null and abs(c.miqdor) <= 1.00))
              then 'eslatma' else c.holat end as holat,
         c.miqdor, c.asos, c.sabab, c.tafsilot
    from ch0 c
),
qollanadi(kod) as (values ('qator_yigindi'), ('ustama_qollangan'), ('qogoz_jami'), ('reestr_jami'), ('narxsiz_qator'), ('foiz_nomalum'), ('effektiv_foiz'), ('saqlangan_podval'), ('resurs_norma'), ('takror_akt')),
aktlar as (
  select a.id, a.raqam, a.oy, a.holat as akt_holat,
         jsonb_agg(jsonb_build_object('kod', c.kod, 'holat', c.holat, 'miqdor', c.miqdor, 'asos', c.asos, 'sabab', c.sabab, 'tafsilot', c.tafsilot) order by c.kod) as tekshiruvlar,
         count(*) filter (where c.holat = 'mos') as mos,
         count(*) filter (where c.holat = 'malumot') as malumot,
         count(*) filter (where c.holat = 'farq') as farq,
         count(*) filter (where c.holat = 'eslatma') as eslatma,
         count(*) filter (where c.holat = 'solishtirib_bolmadi') as bolmadi,
         max(abs(coalesce(c.miqdor, c.asos, 0))) filter (where c.holat not in ('mos', 'malumot')) as xavf,
         (select coalesce(jsonb_agg(q.kod order by q.kod), '[]'::jsonb) from qollanadi q where not exists (select 1 from ch c2 where c2.akt_id = a.id and c2.kod = q.kod)) as qollanmaydi
    from faol a join ch c on c.akt_id = a.id   -- bekor akt bu yerda YO'Q: u faqat bekor_reestrda topilmasi sifatida alohida sanaladi
   group by a.id, a.raqam, a.oy, a.holat),
-- ---- OBYEKT darajasi: F-3 ----
f3 as materialized (
  select f.id, f.raqam, f.holat, f.bajarilgan_f2_summa as summa,
         (select array_agg(z.akt_id order by z.akt_id) from (
            select fa.akt_id from public.t2_forma3_akt fa where fa.forma3_id = f.id
            union select x.id from public.t2_akt x where x.forma3_id = f.id and x.tur = 'f2') z) as aktlar
    from public.t2_forma3 f
   where f.obyekt_id = p_obyekt_id and f.kompaniya_id = (select kompaniya_id from ob) and f.holat <> 'bekor' and f.manba = 'f2'),
f3x as (
  select f.id, f.raqam, f.holat, f.summa, coalesce(cardinality(f.aktlar), 0) as n_l,
         (select count(*) from b where b.id = any(coalesce(f.aktlar, '{}'::bigint[])) and b.paket is not null) as n_b,
         (select sum(b.p_siz) from b where b.id = any(coalesce(f.aktlar, '{}'::bigint[])) and b.paket is not null) as s
    from f3 f),
f3a as (  -- aktsiz F-3
  select count(*)::int as tekshirildi, count(*) filter (where n_l = 0)::int as soni,
         coalesce(jsonb_agg(jsonb_build_object('forma3_id', id, 'raqam', raqam, 'holat', holat, 'bajarilgan_f2_summa', summa) order by summa desc nulls last) filter (where n_l = 0), '[]'::jsonb) as royxat
    from f3x),
f3s as (  -- bog'langan aktlar jami bilan solishtirish
  select count(*) filter (where n_l > 0)::int as tekshirildi,
         count(*) filter (where n_l > 0 and n_b = n_l and abs(summa - s) > 0.05)::int as soni,
         count(*) filter (where n_l > 0 and n_b < n_l)::int as bolmadi,
         coalesce(jsonb_agg(jsonb_build_object('forma3_id', id, 'raqam', raqam, 'bajarilgan_f2_summa', summa, 'aktlar_ustamasiz', s, 'farq', (summa - s), 'aktlar', n_l)
                  order by abs(summa - s) desc nulls last) filter (where n_l > 0 and n_b = n_l and abs(summa - s) > 0.05), '[]'::jsonb) as royxat
    from f3x),
-- ---- OBYEKT darajasi: kumulyativ F-2 (xom qatorlardan; t2_qator_holat o'qilmaydi — og'ir) ----
cum as materialized (
  select aq.qator_id,
         sum(coalesce(aq.certified_quantity, aq.hajm)) filter (where a.tur = 'f2' and a.holat = 'tasdiqlangan') as f2_h,
         sum(aq.hajm) filter (where a.tur = 'fakt' and a.holat <> 'bekor') as fakt_h
    from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
   where aq.obyekt_id = p_obyekt_id and a.holat <> 'bekor' and a.tur in ('f2', 'fakt')
   group by aq.qator_id),
kq as materialized (
  select q.id, q.kod, q.nom, q.birlik, q.hajm as smeta_h, q.narx as smeta_narx, c.f2_h, c.fakt_h
    from cum c join public.t2_qator q on q.id = c.qator_id
   where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and coalesce(c.f2_h, 0) > 0
     and (q.change_type is null or q.change_type = '')
     and not exists (select 1 from public.t2_qator ch2 where ch2.ota_id = q.id)),
kf as (
  select count(*) filter (where fakt_h is not null)::int as tekshirildi,
         count(*) filter (where fakt_h is null)::int as taqqoslanmadi,
         count(*) filter (where fakt_h is not null and f2_h - fakt_h > 0.0005)::int as soni,
         sum((f2_h - fakt_h) * smeta_narx) filter (where fakt_h is not null and f2_h - fakt_h > 0.0005 and smeta_narx is not null) as miqdor,
         count(*) filter (where fakt_h is not null and f2_h - fakt_h > 0.0005 and smeta_narx is null)::int as narxsiz,
         coalesce((select jsonb_agg(jsonb_build_object('qator_id', t.id, 'kod', t.kod, 'nom', left(t.nom, 160), 'birlik', t.birlik, 'f2_hajm', t.f2_h, 'fakt_hajm', t.fakt_h,
                   'ortiqcha', t.f2_h - t.fakt_h, 'summa', case when t.smeta_narx is null then null else ((t.f2_h - t.fakt_h) * t.smeta_narx) end)
                   order by (t.f2_h - t.fakt_h) * coalesce(t.smeta_narx, 0) desc, t.id)
                   from (select * from kq where fakt_h is not null and f2_h - fakt_h > 0.0005
                          order by (f2_h - fakt_h) * coalesce(smeta_narx, 0) desc, id limit 20) t), '[]'::jsonb) as royxat
    from kq),
ks as (
  select count(*) filter (where smeta_h is not null)::int as tekshirildi,
         count(*) filter (where smeta_h is null)::int as taqqoslanmadi,
         count(*) filter (where smeta_h is not null and f2_h - smeta_h > 0.0005)::int as soni,
         sum((f2_h - smeta_h) * smeta_narx) filter (where smeta_h is not null and f2_h - smeta_h > 0.0005 and smeta_narx is not null) as miqdor,
         count(*) filter (where smeta_h is not null and f2_h - smeta_h > 0.0005 and smeta_narx is null)::int as narxsiz,
         coalesce((select jsonb_agg(jsonb_build_object('qator_id', t.id, 'kod', t.kod, 'nom', left(t.nom, 160), 'birlik', t.birlik, 'f2_hajm', t.f2_h, 'smeta_hajm', t.smeta_h,
                   'ortiqcha', t.f2_h - t.smeta_h, 'summa', case when t.smeta_narx is null then null else ((t.f2_h - t.smeta_h) * t.smeta_narx) end)
                   order by (t.f2_h - t.smeta_h) * coalesce(t.smeta_narx, 0) desc, t.id)
                   from (select * from kq where smeta_h is not null and f2_h - smeta_h > 0.0005
                          order by (f2_h - smeta_h) * coalesce(smeta_narx, 0) desc, id limit 20) t), '[]'::jsonb) as royxat
    from kq),
oc as (
  select 'f3_aktsiz'::text as kod,
         case when tekshirildi = 0 then 'solishtirib_bolmadi' when soni > 0 then 'farq' else 'mos' end as holat,
         soni, tekshirildi, null::numeric as miqdor, (select sum((x->>'bajarilgan_f2_summa')::numeric) from jsonb_array_elements(royxat) x) as asos,
         case when tekshirildi = 0 then 'f3_yoq' when soni > 0 then 'f3_aktsiz' end as sabab, royxat, 0 as taqqoslanmadi
    from f3a
  union all
  select 'f3_summa', case when tekshirildi = 0 or tekshirildi = bolmadi then 'solishtirib_bolmadi' when soni > 0 then 'farq' else 'mos' end,
         soni, tekshirildi, (select sum((x->>'farq')::numeric) from jsonb_array_elements(royxat) x), null::numeric,
         case when tekshirildi = 0 then 'f3_aktli_yoq' when tekshirildi = bolmadi then 'bogliq_akt_hisoblanmadi' when soni > 0 then 'f3_summa_farq' end,
         royxat, bolmadi
    from f3s
  union all
  select 'kum_fakt', case when tekshirildi = 0 then 'solishtirib_bolmadi' when soni > 0 then 'farq' else 'mos' end,
         soni, tekshirildi, miqdor, null::numeric,
         case when tekshirildi = 0 then 'fakt_yoq' when soni > 0 then 'f2_faktdan_oshgan' end, royxat, taqqoslanmadi
    from kf
  union all
  select 'kum_smeta', case when tekshirildi = 0 then 'solishtirib_bolmadi' when soni > 0 then 'farq' else 'mos' end,
         soni, tekshirildi, miqdor, null::numeric,
         case when tekshirildi = 0 then 'smeta_yoq' when soni > 0 then 'f2_smetadan_oshgan' end, royxat, taqqoslanmadi
    from ks
),
top as (
  select jsonb_build_object('akt_id', c.akt_id, 'akt_raqam', a.raqam, 'oy', a.oy, 'kod', c.kod, 'holat', c.holat, 'miqdor', c.miqdor, 'asos', c.asos,
                            'sabab', c.sabab, 'tafsilot', c.tafsilot) as j,
         abs(coalesce(c.miqdor, c.asos, 0)) as w, (c.holat = 'farq') as farqmi, c.holat as holat_k,
         case c.holat when 'farq' then 0 when 'eslatma' then 1 when 'solishtirib_bolmadi' then 2 else 3 end as sira
    from ch c join akt a on a.id = c.akt_id where c.holat <> 'mos'
  union all
  select jsonb_build_object('akt_id', null, 'kod', o.kod, 'holat', o.holat, 'miqdor', o.miqdor, 'asos', o.asos, 'sabab', o.sabab,
                            'soni', o.soni, 'tekshirildi', o.tekshirildi, 'taqqoslanmadi', o.taqqoslanmadi, 'royxat', o.royxat),
         abs(coalesce(o.miqdor, o.asos, 0)), (o.holat = 'farq'), o.holat,
         case o.holat when 'farq' then 0 when 'eslatma' then 1 when 'solishtirib_bolmadi' then 2 else 3 end
    from oc o where o.holat <> 'mos'
)
select case when not exists (select 1 from ob) then jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI') else
  jsonb_build_object(
    'ok', true, 'versiya', 1, 'hisoblandi', now(),
    'obyekt_id', p_obyekt_id, 'obyekt_nom', (select nom from ob),
    'tolerans', jsonb_build_object('qator', 0.05, 'reestr', 1.00, 'podval', 0.05, 'qogoz', 0.05),
    'jami', jsonb_build_object(
       'aktlar', (select count(*) from faol),
       -- aktlar = mos + farq(xato) + eslatma + solishtirib_bolmadi (bo'linma; bekor aktlar kirmaydi). Ustuvorlik: xato > eslatma > solishtirib bo'lmadi > mos
       'aktlar_mos', (select count(*) from aktlar x where x.farq = 0 and x.eslatma = 0 and x.bolmadi = 0),
       'aktlar_farq', (select count(*) from aktlar x where x.farq > 0),
       'aktlar_eslatma', (select count(*) from aktlar x where x.farq = 0 and x.eslatma > 0),
       'aktlar_solishtirib_bolmadi', (select count(*) from aktlar x where x.farq = 0 and x.eslatma = 0 and x.bolmadi > 0),
       'aktlar_malumotli', (select count(*) from aktlar x where x.malumot > 0),
       'bekor_reestrda_soni', (select count(*) from ch where kod = 'bekor_reestrda'),
       'topilma_soni', (select count(*) from top where farqmi),
       'eslatma_soni', (select count(*) from top where holat_k = 'eslatma'),
       'topilma_kesilgan', (select count(*) from top) > 300,
       'qamrov', (select jsonb_build_object('jami', sum(rr.q_jami), 'tekshirildi', sum(rr.q_tekshirildi), 'normasiz', sum(rr.q_normasiz),
                    'normasiz_qoshimcha', sum(rr.q_normasiz_qosh), 'istisno', sum(rr.q_istisno), 'ish_yoq', sum(rr.q_ishyoq),
                    'foiz', case when coalesce(sum(rr.q_jami), 0) > 0 then round(100 * coalesce(sum(rr.q_tekshirildi), 0) / sum(rr.q_jami), 1) end,
                    'normasiz_qoshimcha_soni', coalesce(sum(rr.n_normasiz_qosh), 0)) from rr),
       'solishtirilmagan_soni', (select count(*) from top where holat_k = 'solishtirib_bolmadi'),
        'malumot_soni', (select count(*) from top where holat_k = 'malumot'),
        'normasiz_resurs_soni', (select coalesce(sum(rr.n_normasiz), 0) from rr)),
    'aktlar', coalesce((select jsonb_agg(jsonb_build_object('akt_id', x.id, 'raqam', x.raqam, 'oy', x.oy, 'akt_holat', x.akt_holat,
         'holat', case when x.farq > 0 then 'farq' when x.eslatma > 0 then 'eslatma' when x.bolmadi > 0 then 'solishtirib_bolmadi' else 'mos' end,
         'mos', x.mos, 'farq', x.farq, 'eslatma', x.eslatma, 'malumot', x.malumot, 'solishtirib_bolmadi', x.bolmadi, 'xavf', x.xavf, 'tekshiruvlar', x.tekshiruvlar, 'qollanmaydi', x.qollanmaydi)
         order by x.oy desc nulls last, x.id desc) from aktlar x), '[]'::jsonb),
    'obyekt', coalesce((select jsonb_agg(jsonb_build_object('kod', o.kod, 'holat', o.holat, 'soni', o.soni, 'tekshirildi', o.tekshirildi,
         'taqqoslanmadi', o.taqqoslanmadi, 'miqdor', o.miqdor, 'asos', o.asos, 'sabab', o.sabab, 'royxat', o.royxat) order by o.kod) from oc o), '[]'::jsonb),
    'topilmalar', coalesce((select jsonb_agg(t.j order by t.sira, t.w desc) from (select * from top order by sira, w desc limit 300) t), '[]'::jsonb))
  end;
$fn$;

comment on function public._t2_raqam_nazorat_hisob_v1(bigint) is
  'Raqamlar nazorati (ichki, faqat o''qish): obyektning F-2 aktlari xom qatorlardan bir o''tishda tekshiriladi. Summa — mavjud _t2_summa_paket_v1. versiya: tarix (F-2 akt qatorlari; smeta asosi faqat faol versiya).';
revoke all on function public._t2_raqam_nazorat_hisob_v1(bigint) from public, anon, authenticated;

-- ---------- bitta obyekt, jonli, faqat o'qish ----------
create or replace function public.t2_raqam_nazorat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
set statement_timeout = '20s'
as $$
begin
  if p_kompaniya_id is null or p_actor_id is null or p_obyekt_id is null then
    return jsonb_build_object('ok', false, 'code', 'PARAMS');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI');
  end if;
  return public._t2_raqam_nazorat_hisob_v1(p_obyekt_id);
end $$;

-- ---------- butun kompaniya: BIR MARTA hisoblanadi va saqlanadi (mavjud t2_hisob_kesh); faqat o'zgargan obyekt qayta hisoblanadi ----------
create or replace function public.t2_kesh_raqam_nazorat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null, p_byudjet_s integer default 12)
returns jsonb language plpgsql volatile security definer
set search_path = public, pg_temp
set statement_timeout = '25s'
as $$
declare
  v_kod text; v_qosh text; v_ver text; v_n jsonb; v_o record; v_t0 timestamptz := clock_timestamp(); v_t1 timestamptz;
  v_list jsonb := '[]'::jsonb; v_top jsonb := '[]'::jsonb; v_hisoblanmoqda integer := 0; v_tayyor integer := 0; v_yangi integer := 0;
  v_byudjet integer := least(greatest(coalesce(p_byudjet_s, 12), 1), 20);
begin
  if p_kompaniya_id is null or p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);                 -- ruxsat HAR DOIM keshdan oldin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI');
  end if;
  -- hisob kodi: mavjud kod xeshi + bu funksiya tanasi (o'zgarsa kesh avtomatik eskiradi)
  v_kod := md5(public._t2_hisob_kod_v1() || '|' || (select md5(p.prosrc) from pg_proc p where p.oid = 'public._t2_raqam_nazorat_hisob_v1(bigint)'::regprocedure));
  for v_o in
    select o.id, o.nom from public.t2_obyekt o
     where o.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or o.id = p_obyekt_id)
       and (exists (select 1 from public.t2_akt a where a.obyekt_id = o.id and a.tur = 'f2')
            or exists (select 1 from public.t2_forma3 f where f.obyekt_id = o.id))
     order by o.id
  loop
    -- F0 jurnali qamramagan ikki bog'lanish (F-3 <-> akt, tuzatish bog'i) versiyaga qo'shiladi
    v_qosh := md5(coalesce((select string_agg(fa.forma3_id || ':' || fa.akt_id, ',' order by fa.forma3_id, fa.akt_id)
                              from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id where f.obyekt_id = v_o.id), '')
                  || '|' || coalesce((select string_agg(cl.original_akt_id || ':' || cl.replacement_akt_id, ',' order by cl.original_akt_id, cl.replacement_akt_id)
                              from public.t2_akt_correction_link cl join public.t2_akt a on a.id = cl.original_akt_id where a.obyekt_id = v_o.id), ''));
    v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, v_o.id, v_kod, null, v_qosh);
    v_n := public._t2_kesh_ol('raqam_nazorat', v_o.id, '', v_ver);
    if v_n is null then
      if extract(epoch from clock_timestamp() - v_t0) > v_byudjet then
        v_hisoblanmoqda := v_hisoblanmoqda + 1;
        v_list := v_list || jsonb_build_array(jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom, 'holat', 'hisoblanmoqda'));
        continue;
      end if;
      v_t1 := clock_timestamp();
      v_n := public._t2_raqam_nazorat_hisob_v1(v_o.id);
      if v_n->>'ok' = 'true' then
        perform public._t2_kesh_yoz('raqam_nazorat', p_kompaniya_id, v_o.id, '', v_ver, v_n, (extract(epoch from clock_timestamp() - v_t1) * 1000)::integer);
        v_yangi := v_yangi + 1;
      end if;
    end if;
    if v_n->>'ok' is distinct from 'true' then continue; end if;
    v_tayyor := v_tayyor + 1;
    v_list := v_list || jsonb_build_array(jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom, 'holat', 'tayyor',
                'hisoblandi', v_n->'hisoblandi', 'jami', v_n->'jami', 'natija', case when p_obyekt_id is not null then v_n else null end));
    v_top := v_top || coalesce((select jsonb_agg((t.e - 'royxat' - 'tafsilot') || jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom))
                                  from (select e from jsonb_array_elements(v_n->'topilmalar') e limit 40) t), '[]'::jsonb);
  end loop;
  return jsonb_build_object('ok', true, 'versiya', 1, 'kompaniya_id', p_kompaniya_id,
    'obyektlar', v_list,
    'tayyor_soni', v_tayyor, 'hisoblanmoqda_soni', v_hisoblanmoqda, 'yangi_hisoblandi', v_yangi,
    'topilmalar', coalesce((select jsonb_agg(t.e order by (t.e->>'holat') = 'farq' desc, abs(coalesce((t.e->>'miqdor')::numeric, (t.e->>'asos')::numeric, 0)) desc)
                              from (select e from jsonb_array_elements(v_top) e order by (e->>'holat') = 'farq' desc,
                                    abs(coalesce((e->>'miqdor')::numeric, (e->>'asos')::numeric, 0)) desc limit 150) t), '[]'::jsonb));
end $$;

-- ---------- aktning hisob yo'li: qatorlar -> kategoriyalar -> ustama bosqichlari -> QQS (formula + sonlar; faqat o'qish) ----------
create or replace function public.t2_raqam_hisob_izoh_v1(p_kompaniya_id bigint, p_actor_id bigint, p_akt_id bigint)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
set statement_timeout = '15s'
as $$
declare
  v_a record; v_pv record; v_ob bigint; v_nkx jsonb; v_nk jsonb; v_agg jsonb; v_h jsonb; v_pk jsonb; v_bloklar integer;
  v_qs record;
  c_chel numeric; c_mash numeric; c_mat numeric; c_ob numeric; c_mk numeric; c_kab numeric; c_bez numeric;
  e_mat numeric; e_kab numeric; e_ob numeric; c_svod numeric; c_sub numeric; c_ust numeric; c_nom numeric;
  k_tm numeric; k_sm numeric; k_smk numeric; k_tk numeric; k_pr numeric; k_to numeric; k_zo numeric; k_st numeric; k_ri numeric; k_nds numeric;
  v_qadamlar jsonb := '[]'::jsonb; v_kat jsonb; v_ustama jsonb; v_qism numeric; v_a_i4 numeric; v_kutilgan numeric; v_manba text;
begin
  if p_kompaniya_id is null or p_actor_id is null or p_akt_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  select a.id, a.obyekt_id, a.raqam, a.oy, a.holat, a.hujjat_jami into v_a from public.t2_akt a
   where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';
  if v_a.id is null then return jsonb_build_object('ok', false, 'code', 'AKT_TOPILMADI'); end if;
  v_ob := v_a.obyekt_id;
  select * into v_pv from public.t2_akt_podval where akt_id = p_akt_id and blok = '';
  select count(*) into v_bloklar from public.t2_akt_podval where akt_id = p_akt_id;
  v_nkx := public._t2_obyekt_nk_v1(v_ob);
  v_nk := coalesce(v_pv.nk, v_nkx->'nk');
  v_manba := case when v_pv.akt_id is not null then 'akt_podvali' else coalesce(v_nkx->>'nk_manba', 'sukut') end;
  select x.paket into v_pk from public._t2_summa_paket_v1(array[v_ob], 'aktlar', array[p_akt_id]) x limit 1;
  select x.agg into v_agg from public._t2_summa_agg_v1(array[v_ob], 'aktlar', array[p_akt_id], null::date, null::date,
         case when v_pv.akt_id is not null then 'bor' else 'siz' end, case when v_pv.akt_id is not null then '' else null end) x limit 1;
  select count(*) as n, count(*) filter (where coalesce(aq.certified_amount, aq.summa) is null) as n_yoq, sum(coalesce(aq.certified_amount, aq.summa)) as s into v_qs
    from public.t2_akt_qator aq join public.t2_qator q on q.id = aq.qator_id
   where aq.akt_id = p_akt_id and not exists (select 1 from public.t2_qator c where c.ota_id = q.id);

  c_chel := coalesce((v_agg->>'chel')::numeric, 0); c_mash := coalesce((v_agg->>'mash')::numeric, 0); c_mat := coalesce((v_agg->>'mat')::numeric, 0);
  c_ob := coalesce((v_agg->>'ob')::numeric, 0); c_mk := coalesce((v_agg->>'mk')::numeric, 0); c_kab := coalesce((v_agg->>'kab')::numeric, 0); c_bez := coalesce((v_agg->>'bez')::numeric, 0);
  e_mat := coalesce((v_agg->>'tr_ex_mat')::numeric, 0); e_kab := coalesce((v_agg->>'tr_ex_kab')::numeric, 0); e_ob := coalesce((v_agg->>'tr_ex_ob')::numeric, 0);
  c_svod := coalesce((v_agg->>'svod_qqssiz')::numeric, (v_agg->>'svod')::numeric, 0); c_sub := coalesce((v_agg->>'subpudrat')::numeric, 0);
  c_ust := coalesce((v_agg->>'ustamasiz')::numeric, 0); c_nom := coalesce((v_agg->>'nomalum')::numeric, 0);
  -- bosqichlar: mavjud yadro natijasi (new arifmetika YO'Q)
  v_h := public.t2_nakrutka_hisobla_v1(jsonb_build_object('chel', c_chel, 'mash', c_mash, 'mat', c_mat, 'ob', c_ob, 'mk', c_mk, 'kab', c_kab, 'bez', c_bez,
           'tr_ex_mat', e_mat, 'tr_ex_kab', e_kab, 'tr_ex_ob', e_ob), v_nk);
  k_tm := coalesce((v_nk->>'ТРАНСПОРТ_МАТЕРИАЛ')::numeric, 0); k_sm := coalesce((v_nk->>'СКЛАДСКИЕ_МАТЕРИАЛ')::numeric, 0); k_smk := coalesce((v_nk->>'СКЛАДСКИЕ_МК')::numeric, 0);
  k_tk := coalesce((v_nk->>'ТРАНСПОРТ_КАБЕЛЬ')::numeric, 0); k_pr := coalesce((v_nk->>'ПРОЧИЕ_ПОДРЯДЧИК')::numeric, 0); k_to := coalesce((v_nk->>'ТРАНСПОРТ_ОБОРУД')::numeric, 0);
  k_zo := coalesce((v_nk->>'ЗАГОТ_СКЛАД_ОБОРУД')::numeric, 0); k_st := coalesce((v_nk->>'СТРАХОВАНИЕ')::numeric, 0); k_ri := coalesce((v_nk->>'РИСК')::numeric, 0); k_nds := coalesce((v_nk->>'НДС')::numeric, 0);

  v_kat := jsonb_build_array(
    jsonb_build_object('kod', 'chel', 'nom', 'ЧЕЛ', 'summa', c_chel), jsonb_build_object('kod', 'mash', 'nom', 'МАШ', 'summa', c_mash),
    jsonb_build_object('kod', 'mat', 'nom', 'МАТ (+М/К +КАБ +БЕЗСКЛАД)', 'summa', c_mat, 'shundan', jsonb_build_object('mk', c_mk, 'kab', c_kab, 'bez', c_bez, 'transport_narx_ichida_yoki_tkm', e_mat)),
    jsonb_build_object('kod', 'ob', 'nom', 'ОБ', 'summa', c_ob),
    jsonb_build_object('kod', 'svod', 'nom', 'Svod (yaxlit, QQS siz)', 'summa', c_svod), jsonb_build_object('kod', 'subpudrat', 'nom', 'Subpudrat', 'summa', c_sub),
    jsonb_build_object('kod', 'ustamasiz', 'nom', 'Ustamasiz belgilangan', 'summa', c_ust), jsonb_build_object('kod', 'nomalum', 'nom', 'Kategoriyasi noma''lum', 'summa', c_nom));

  v_ustama := jsonb_build_array(
    jsonb_build_object('kod', 'pryamye', 'nom', 'To''g''ridan-to''g''ri xarajat', 'formula', format('ЧЕЛ + МАШ + МАТ + ОБ = %s + %s + %s + %s', c_chel, c_mash, c_mat, c_ob), 'natija', v_h->'pryamye'),
    jsonb_build_object('kod', 'tr_mat', 'nom', 'Transport (material)', 'formula', format('(МАТ − КАБ − transport_istisno) × %s%% ÷ 100 = (%s − %s − %s) × %s ÷ 100', k_tm, c_mat, c_kab, e_mat, k_tm), 'natija', v_h->'tr_mat', 'foiz', k_tm),
    jsonb_build_object('kod', 'skl_mat', 'nom', 'Skladskie (material + М/К)', 'formula', format('(МАТ − БЕЗСКЛАД − М/К) × %s%% ÷ 100 + М/К × %s%% ÷ 100 = (%s − %s − %s) × %s ÷ 100 + %s × %s ÷ 100', k_sm, k_smk, c_mat, c_bez, c_mk, k_sm, c_mk, k_smk), 'natija', v_h->'skl_mat', 'foiz', k_sm),
    jsonb_build_object('kod', 'tr_kab', 'nom', 'Transport (kabel)', 'formula', format('(КАБ − transport_istisno) × %s%% ÷ 100 = (%s − %s) × %s ÷ 100', k_tk, c_kab, e_kab, k_tk), 'natija', v_h->'tr_kab', 'foiz', k_tk),
    jsonb_build_object('kod', 'itogo1', 'nom', 'ИТОГО-1', 'formula', 'pryamye − ОБ + tr_mat + skl_mat + tr_kab', 'natija', v_h->'itogo1'),
    jsonb_build_object('kod', 'prochie', 'nom', 'Прочие подрядчика', 'formula', format('ИТОГО-1 × %s%% ÷ 100 = %s × %s ÷ 100', k_pr, v_h->>'itogo1', k_pr), 'natija', v_h->'prochie', 'foiz', k_pr),
    jsonb_build_object('kod', 'itogo2', 'nom', 'ИТОГО-2', 'formula', 'ИТОГО-1 + прочие', 'natija', v_h->'itogo2'),
    jsonb_build_object('kod', 'tr_ob', 'nom', 'Transport (uskuna)', 'formula', format('(ОБ − transport_istisno) × %s%% ÷ 100 = (%s − %s) × %s ÷ 100', k_to, c_ob, e_ob, k_to), 'natija', v_h->'tr_ob', 'foiz', k_to),
    jsonb_build_object('kod', 'zag_ob', 'nom', 'Zagotovitelno-skladskie (uskuna)', 'formula', format('ОБ × %s%% ÷ 100 = %s × %s ÷ 100', k_zo, c_ob, k_zo), 'natija', v_h->'zag_ob', 'foiz', k_zo),
    jsonb_build_object('kod', 'itogo3', 'nom', 'ИТОГО-3', 'formula', 'ИТОГО-2 + ОБ + tr_ob + zag_ob', 'natija', v_h->'itogo3'),
    jsonb_build_object('kod', 'strax', 'nom', 'Страхование', 'formula', format('ИТОГО-3 × %s%% ÷ 100 = %s × %s ÷ 100', k_st, v_h->>'itogo3', k_st), 'natija', v_h->'strax', 'foiz', k_st),
    jsonb_build_object('kod', 'risk', 'nom', 'Риск', 'formula', format('ИТОГО-3 × %s%% ÷ 100 = %s × %s ÷ 100', k_ri, v_h->>'itogo3', k_ri), 'natija', v_h->'risk', 'foiz', k_ri),
    jsonb_build_object('kod', 'itogo4', 'nom', 'ИТОГО-4 (ishlar kaskadi)', 'formula', 'ИТОГО-3 + страхование + риск', 'natija', v_h->'itogo4'));

  v_qism := c_svod + c_sub + c_ust + c_nom;
  v_a_i4 := (v_h->>'itogo4')::numeric;
  v_kutilgan := (v_a_i4 + v_qism);
  v_qadamlar := jsonb_build_array(
    jsonb_build_object('qadam', 1, 'nom', 'Akt qatorlari', 'formula', 'Σ (certified_amount, bo''sh bo''lsa summa); ota-bo''lim qatorlari qo''shilmaydi',
      'qatorlar', coalesce(v_qs.n, 0), 'narxsiz_qatorlar', coalesce(v_qs.n_yoq, 0), 'yigindi', v_qs.s,
      'izoh', case when coalesce(v_qs.n_yoq, 0) > 0 then 'Narxsiz qatorlar yig''indiga kirmaydi (0 emas, noma''lum): jami to''liq emas.' end),
    jsonb_build_object('qadam', 2, 'nom', 'Kategoriyalar', 'formula', 'Σ qator summalari kategoriya bo''yicha', 'kategoriyalar', v_kat),
    jsonb_build_object('qadam', 3, 'nom', 'Ustama bosqichlari (' || v_manba || ')', 'formula', 'foizlar manbasi: ' || v_manba, 'bosqichlar', v_ustama),
    jsonb_build_object('qadam', 4, 'nom', 'Ustamasiz qismlarni qo''shish', 'formula', 'ИТОГО-4 (kaskad) + svod + subpudrat + ustamasiz + noma''lum = ustamali',
      'kaskad_itogo4', v_a_i4, 'ustamasiz_qismlar', v_qism, 'qo_lda_yigindi', v_kutilgan, 'paket_ustamali', v_pk->'ustamali',
      'mos', (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) <= 0.05,
      'izoh', case when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
                   then 'Qo''lda yig''indi paket bilan mos emas: yaxlit svod QQS bilan yoki qo''shimcha podval bloklari bor.' end),
    jsonb_build_object('qadam', 5, 'nom', 'QQS', 'formula', format('ustamali × %s%% ÷ 100 ; QQS bilan = ustamali + QQS', k_nds),
      'foiz', k_nds, 'ustamali', v_pk->'ustamali', 'qqs', v_pk->'qqs', 'qqs_bilan', v_pk->'qqs_bilan'));

  return jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'raqam', v_a.raqam, 'oy', v_a.oy, 'akt_holat', v_a.holat,
    'foiz_manbasi', v_manba, 'podval_bloklari', v_bloklar, 'qadamlar', v_qadamlar,
    'jami', jsonb_build_object('ustamasiz', v_pk->'ustamasiz', 'ustamali', v_pk->'ustamali', 'qqs', v_pk->'qqs', 'qqs_bilan', v_pk->'qqs_bilan'),
    -- qog'oz: faqat import podvalining hujjat_* (t2_akt.hujjat_jami qog'oz emas — tizim yozadi)
    'qogoz', case when v_pv.manba = 'import' then jsonb_build_object('qqs_bilan', v_pv.hujjat_vsego, 'ustamali', v_pv.hujjat_itogo4, 'ustamasiz', v_pv.hujjat_pryamye)
                  else jsonb_build_object('qqs_bilan', null, 'ustamali', null, 'ustamasiz', null) end,
    'eslatma', case when v_bloklar > 1 or (v_bloklar = 1 and v_pv.akt_id is null) then 'Aktda qo''shimcha (storno) podval bloklari bor: bosqichlar asosiy blok bo''yicha, jami — barcha bloklar.' end);
end $$;

comment on function public.t2_raqam_nazorat_v1(bigint, bigint, bigint) is 'Raqamlar nazorati: bitta obyekt, jonli, faqat o''qish. a''zolik + f2.read. versiya: tarix.';
comment on function public.t2_kesh_raqam_nazorat_v1(bigint, bigint, bigint, integer) is 'Raqamlar nazorati keshli o''rami: kompaniya bir marta hisoblanadi, faqat versiyasi o''zgargan obyekt qayta. versiya: texnik (hisob _t2_raqam_nazorat_hisob_v1 da).';
comment on function public.t2_raqam_hisob_izoh_v1(bigint, bigint, bigint) is 'Akt hisob yo''li (qatorlar -> kategoriyalar -> ustama -> QQS), faqat o''qish; arifmetika mavjud yadrodan. versiya: tarix.';

revoke all on function public.t2_raqam_nazorat_v1(bigint, bigint, bigint), public.t2_kesh_raqam_nazorat_v1(bigint, bigint, bigint, integer),
  public.t2_raqam_hisob_izoh_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_raqam_nazorat_v1(bigint, bigint, bigint), public.t2_kesh_raqam_nazorat_v1(bigint, bigint, bigint, integer),
  public.t2_raqam_hisob_izoh_v1(bigint, bigint, bigint) to service_role;

commit;
