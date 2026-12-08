-- 20270212001600 - TEZLIK (baza): pg_stat_statements bo'yicha eng og'ir 4 yo'nalish. Faqat so'rov shakli/kesh; pul formulalari va natija O'ZGARMAGAN (baytma-bayt).
-- Prod: Supabase Free (kichik CPU, ~446/500 MB). O'lchov (read-only, 2026-12-08; yuklangan baza, sovuq kesh):
--   t2_f2_qoralama_yangila_v1 (29 x ~29 s): _t2_f2_resurs_tushgan_soni_v1 obyekt 151 qoralamasi (akt 2130, 7106 qator) uchun ~21,6 s; funksiya uni ikki marta (soni + 50 qator) chaqiradi.
--     Sabab: t2_qator_holat ga faqat h.qator_id = c.id bilan ulanish -> reja butun obyekt (12 495 qator) ko'rinishini hisoblaydi (OGIR_SOROVLAR_2026-12-03 §1 bilan bir xil naqsh).
--     Tuzatish: nomzod-avval (13 nomzod ~0,5 s), + qoralama_yangila ichidagi 'buzilish' ulanishi akt qatorlari bilan cheklandi (~2 s -> ms).
--   _t2_aosr_taklif_v1 (t2_aosr_bog_taklif_v1; 5 x ~49 s): 432 akt x 2569 ish qatori juftiga 4 ta korrelyatsiyalangan unnest-subso'rov -> to'plam-asosli so'z-join.
--   t2_object_financials_v1 (49 x ~5,3 s; hamma 38 obyekt sovuq 12,5 s, issiq 1,7 s, bitta obyekt 0,3 s): obyekt bo'yicha toza kesh (t2_obyekt_natija_kesh, kalit 'object_financials'),
--     iflos/keshsiz obyektlar JONLI (tana o'zgarmagan). Invalidatsiya: mavjud t2_kesh_t2_qator/t2_akt/t2_akt_qator iflos triggerlari + _t2_kesh_natija_oqi_v1 (iflos, 3 kun, _xato).
--     To'ldirish: _t2_obyekt_natija_kesh_hisobla_v1 (iflos obyekt qayta hisoblanganda; yengil yo'l keshni tozalaydi -> jonli).
-- YANGI INDEKS YO'Q: t2_qator (obyekt_id,id)/(ota_id)/(replaces_line_id)/(kompaniya_id,obyekt_id), t2_akt_qator (qator_id)/(akt_id,id), t2_qator_bajarilmadi (qator_id) where faol, t2_aosr_bog (qator_id)
--   mavjud va ishlatilmoqda (idx_scan 40,9 mln); sekinlik so'rov shaklidan edi. DB hajmi: faqat natija_kesh ga +38 qator (~0,6 KB/qator, <30 KB).
-- Yangi funksiya YO'Q (hammasi create or replace; domen egalari mavjud: ijro/_t2_f2, ijro/t2_aosr, moliya/t2_object_financials, platforma/natija_kesh).
-- Rollback: 20270212001600_t2_tezlik_baza_v1.rollback.sql (avvalgi ta'riflar). Dastlabki kesh to'ldirish: migratsiya ichida emas; iflos obyektlar cron bilan to'ladi.

set local statement_timeout = '120s';

-- 1. _t2_f2_resurs_tushgan_soni_v1 / _t2_f2_resurs_tushgan_v1: NOMZOD-AVVAL. Eski shakl t2_qator_holat ga faqat h.qator_id = c.id bilan ulanardi;
--    rejalovchi butun obyekt (12 495 qator) bo'yicha ko'rinishni hisoblab, keyin birlashtirardi (obyekt 151 qoralamasida ~21 s, har chaqiruvda ikki marta).
--    Endi: avval akt qatorlari ostidagi, hali aktga kirmagan/almashtirilmagan/bajarilmadi emas nomzodlar (odatda o'nlab qator), keyin faqat shular uchun ko'rinish.
--    Shartlar va natija (soni, qatorlar, tartib, limit) o'zgarmagan; summa_taxmin ifodasi (h.f2_mumkin_hajm * h.smeta_narx) avvalgisi bilan aynan bir xil.
create or replace function public._t2_f2_resurs_tushgan_soni_v1(p_akt_id bigint)
 returns integer
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  with cand as materialized (
    select c.id as cid
      from public.t2_akt_qator aq
      join public.t2_qator p on p.id = aq.qator_id and p.tur = 'bl'
      join public.t2_qator c on c.ota_id = p.id
     where aq.akt_id = p_akt_id and coalesce(aq.hajm, 0) <> 0
       and not exists (select 1 from public.t2_akt_qator x where x.akt_id = p_akt_id and x.qator_id = c.id)
       and not exists (select 1 from public.t2_qator z where z.replaces_line_id = c.id)
       and not exists (select 1 from public.t2_qator_bajarilmadi bj where bj.qator_id = c.id and bj.holat = 'faol')
  ), hh as materialized (
    select h.qator_id
      from public.t2_qator_holat h
     where h.qator_id = any (array(select cid from cand)) and h.versiya_holat = 'faol'
       and coalesce(h.f2_mumkin_hajm, 0) <> 0
  )
  select count(*)::int from cand join hh on hh.qator_id = cand.cid
$function$;

create or replace function public._t2_f2_resurs_tushgan_v1(p_akt_id bigint, p_limit integer default 200)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  with cand as materialized (
    select p.id as pid, p.kod as pkod, c.id as cid, c.tur as ctur, c.kod as ckod, c.nom as cnom
      from public.t2_akt_qator aq
      join public.t2_qator p on p.id = aq.qator_id and p.tur = 'bl'
      join public.t2_qator c on c.ota_id = p.id
     where aq.akt_id = p_akt_id and coalesce(aq.hajm, 0) <> 0
       and not exists (select 1 from public.t2_akt_qator x where x.akt_id = p_akt_id and x.qator_id = c.id)
       and not exists (select 1 from public.t2_qator z where z.replaces_line_id = c.id)
       and not exists (select 1 from public.t2_qator_bajarilmadi bj where bj.qator_id = c.id and bj.holat = 'faol')
  ), hh as materialized (
    select h.qator_id, h.f2_mumkin_hajm, h.smeta_narx
      from public.t2_qator_holat h
     where h.qator_id = any (array(select cid from cand)) and h.versiya_holat = 'faol'
       and coalesce(h.f2_mumkin_hajm, 0) <> 0
  )
  select coalesce(jsonb_agg(r order by (r->>'bl_id')::bigint, (r->>'qator_id')::bigint), '[]'::jsonb) from (
    select jsonb_build_object('bl_id', cand.pid, 'bl_kod', cand.pkod, 'qator_id', cand.cid, 'tur', cand.ctur, 'kod', cand.ckod,
             'nom', left(cand.cnom, 120), 'f2_mumkin_hajm', hh.f2_mumkin_hajm, 'narx', hh.smeta_narx,
             'summa_taxmin', hh.f2_mumkin_hajm * hh.smeta_narx) r
      from cand join hh on hh.qator_id = cand.cid
     order by cand.pid, cand.cid
     limit greatest(coalesce(p_limit, 200), 1)
  ) s
$function$;

-- 2. _t2_aosr_taklif_v1: to'plam-asosli (set-based). Eski shakl har (akt x qator) juft uchun to'rtta korrelyatsiyalangan unnest-subso'rov bajarardi
--    (432 akt x 2569 ish qatori; 1231 aktda ~49 s). Endi so'z-jadvallar (akt so'zi, qator so'zi, material so'zi) bo'yicha bitta join + group by.
--    Formulalar, IDF og'irligi (wt), standart og'irlik ln(n)+1, ball = round(0.7*nb + 0.3*coalesce(mb, nb), 4), tartib, taklif_hajm - o'zgarmagan.
create or replace function public._t2_aosr_taklif_v1(p_obyekt_id bigint, p_aosr_ids bigint[], p_top integer default 3)
returns table (aosr_id bigint, qator_id bigint, tartib integer, ball numeric, nom_ball numeric, mat_ball numeric, fakt_hajm numeric, taklif_hajm numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with a as materialized (
    select x.id, public._t2_aosr_tok_v1(x.ish_nomi) as tk, public._t2_aosr_tok_v1(x.materiallar) as mk
      from public.t2_aosr x
     where x.obyekt_id = p_obyekt_id and x.holat <> 'bekor' and (p_aosr_ids is null or x.id = any (p_aosr_ids))),
  q as materialized (
    select h.qator_id, h.fakt_hajm, public._t2_aosr_tok_v1(h.nom) as tk,
           coalesce((select array_agg(distinct z) from public.t2_qator c, lateral unnest(public._t2_aosr_tok_v1(c.nom)) z
                      where c.ota_id = h.qator_id and c.tur in ('mat', 'rs', 'ob') and c.versiya_holat = 'faol'), '{}'::text[]) as ck
      from public.t2_qator_holat h
     where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol' and h.tur = 'bl'),
  tot as (select greatest(count(*), 1) as n from q),
  df as (select w, count(*) as n from (select unnest(q.tk) as w from q) z group by w),
  wt as materialized (select df.w, ln((select n from tot)::numeric / (1 + df.n)) + 1 as v from df),
  dflt as (select ln((select n from tot)::numeric) + 1 as v),
  aw as materialized (select a.id as aid, w from a, unnest(a.tk) w),
  amw as materialized (select a.id as aid, w from a, unnest(a.mk) w),
  qw as materialized (select q.qator_id as qid, w from q, unnest(q.tk) w),
  cw as materialized (select q.qator_id as qid, w from q, unnest(q.ck) w),
  wa as (select aw.aid, sum(coalesce(wt.v, (select v from dflt))) as w_a from aw left join wt on wt.w = aw.w group by aw.aid),
  wmk as (select amw.aid, sum(coalesce(wt.v, (select v from dflt))) as w_mk from amw left join wt on wt.w = amw.w group by amw.aid),
  wi as (select aw.aid, qw.qid, sum(wt.v) as w_int from aw join qw on qw.w = aw.w join wt on wt.w = aw.w group by aw.aid, qw.qid),
  wm as (select amw.aid, cw.qid, sum(coalesce(wt.v, (select v from dflt))) as w_m from amw join cw on cw.w = amw.w left join wt on wt.w = amw.w group by amw.aid, cw.qid),
  s as (
    select wi.aid, wi.qid, q.fakt_hajm as fh, coalesce(wi.w_int, 0) as w_int, coalesce(wa.w_a, 0) as w_a,
           coalesce(wm.w_m, 0) as w_m, coalesce(wmk.w_mk, 0) as w_mk
      from wi
      join q on q.qator_id = wi.qid
      left join wa on wa.aid = wi.aid
      left join wm on wm.aid = wi.aid and wm.qid = wi.qid
      left join wmk on wmk.aid = wi.aid),
  sc as (
    select aid, qid, fh,
           case when w_a > 0 then w_int / w_a else 0 end as nb,
           case when w_mk > 0 and w_m > 0 then w_m / w_mk else null end as mb
      from s),
  f as (
    select aid, qid, fh, nb, mb, round(0.7 * nb + 0.3 * coalesce(mb, nb), 4) as ball from sc),
  r as (
    select f.*, row_number() over (partition by aid order by ball desc, qid) as rn from f where ball >= 0.15),
  tp as materialized (select r.* from r where r.rn <= greatest(coalesce(p_top, 3), 1)),
  bs as (
    select b.qator_id, sum(b.hajm) as s
      from public.t2_aosr_bog b join public.t2_aosr a2 on a2.id = b.aosr_id and a2.holat <> 'bekor'
     where b.qator_id in (select qid from tp)
     group by b.qator_id)
  select tp.aid, tp.qid, tp.rn::integer, tp.ball, round(tp.nb, 4), round(tp.mb, 4), tp.fh,
         case when coalesce(tp.fh, 0) > 0
              then greatest(tp.fh - coalesce(bs.s, 0), 0)
              end
    from tp left join bs on bs.qator_id = tp.qid
$$;

-- 3. t2_f2_qoralama_yangila_v1: faqat 'buzilish' ulanishi akt qatorlari bilan cheklangan (qolgani avvalgi ta'rif).
CREATE OR REPLACE FUNCTION public.t2_f2_qoralama_yangila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_kutilgan_versiya integer, p_qatorlar jsonb, p_operation_id uuid, p_manba text DEFAULT 'frontend_v2'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_akt public.t2_akt%rowtype; v_prev jsonb; v_request text; v_rev bigint; v_eski jsonb; v_natija jsonb;
  v_soni int; v_narxsiz int; v_buzilish jsonb; v_ogoh int; v_xato jsonb; v_otish jsonb; v_raddan boolean := false;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.prepare');
  perform pg_advisory_xact_lock(hashtextextended('t2_f2_qoralama:op:' || p_operation_id, 0));
  v_request := md5(jsonb_build_array(p_actor_id, p_kompaniya_id, p_akt_id, p_kutilgan_versiya, p_qatorlar, 'f2_qoralama_yangila')::text);
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev->>'_request' is distinct from v_request then return jsonb_build_object('ok', false, 'code', 'OPERATION_SCOPE_MISMATCH'); end if;
    return (v_prev - '_request' - 'eski_qatorlar') || jsonb_build_object('takror', true);
  end if;

  select * into v_akt from public.t2_akt where id = p_akt_id for update;
  if not found or v_akt.kompaniya_id is distinct from p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  if v_akt.tur <> 'f2' then return jsonb_build_object('ok', false, 'code', 'AKT_TUR_NOTOGRI'); end if;
  -- 20261203001500 (C-M4): rad etilgan (rejected) F2 ham tuzatiladi — pastda avval 'rejected → draft' o'tishi.
  if v_akt.holat is distinct from 'qoralama' or coalesce(v_akt.lifecycle_status, 'draft') not in ('draft', 'rejected') then
    return jsonb_build_object('ok', false, 'code', 'AKT_QORALAMA_EMAS',
      'xabar', 'Faqat qoralama yoki rad etilgan F2 yangilanadi. Tasdiqlangan yoki yuborilgan akt tuzatish tartibida o''zgaradi.');
  end if;
  if p_kutilgan_versiya is null then return jsonb_build_object('ok', false, 'code', 'VERSION_REQUIRED'); end if;
  if v_akt.versiya is distinct from p_kutilgan_versiya then
    return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'version', v_akt.versiya);
  end if;

  -- t2_akt_yarat_v2 bilan bir xil qator tekshiruvlari.
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 then
    return jsonb_build_object('ok', false, 'code', 'F2_LINES_REQUIRED');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where nullif(x->>'qator_id', '') is null) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_ID_REQUIRED');
  end if;
  -- 20261203000100 + 20261203001500: oddiy qator — qator_id ga bitta; storno — manba qatoriga bitta.
  if public._t2_f2_takror_xato(p_qatorlar) then
    return jsonb_build_object('ok', false, 'code', 'DUPLICATE_F2_SOURCE_LINE');
  end if;
  -- bitta_f2_qoidasi_20270116: shu obyekt+oy da boshqa qoralama F-2 bilan bir xil qator -> ikki marta hisob.
  if public._t2_f2_qator_kesish_v1(v_akt.obyekt_id, v_akt.oy, p_qatorlar, p_akt_id) is not null then
    return jsonb_build_object('ok', false, 'code', 'F2_OY_QATOR_TAKROR',
      'xabar', 'Bu obyektda shu oy uchun boshqa F-2 qoralamada bir xil qatorlar bor. Obyekt x oy = bitta F-2: avval ortiqcha qoralamani bekor qiling yoki birlashtiring.',
      'kesish', public._t2_f2_qator_kesish_v1(v_akt.obyekt_id, v_akt.oy, p_qatorlar, p_akt_id));
  end if;
  -- 20261203000100: storno manbai faqat shu obyektning tasdiqlangan F2 si.
  if public._t2_f2_storno_manba_xato(p_qatorlar, v_akt.obyekt_id, p_kompaniya_id) is not null then
    return jsonb_build_object('ok', false, 'code', 'STORNO_SOURCE_NOT_APPROVED',
      'xabar', 'Storno faqat shu obyektning tasdiqlangan F2 sidan qilinadi.', 'qatorlar', public._t2_f2_storno_manba_xato(p_qatorlar, v_akt.obyekt_id, p_kompaniya_id));
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where nullif(x->>'certified_quantity', '') is null) then
    return jsonb_build_object('ok', false, 'code', 'CERTIFIED_QTY_INVALID');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x
             where coalesce((x->>'price_intentionally_absent')::boolean, false) is not true
               and (nullif(x->>'certified_unit_price', '') is null or nullif(x->>'certified_amount', '') is null)) then
    return jsonb_build_object('ok', false, 'code', 'MISSING_CERTIFIED_PRICE');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x left join public.t2_qator q
               on q.id = (x->>'qator_id')::bigint and q.obyekt_id = v_akt.obyekt_id where q.id is null) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_SCOPE_INVALID', 'xabar', 'Ba''zi qatorlar bu obyektga tegishli emas.');
  end if;
  -- 20261203001500 (B dizayn b): storno qatori — ishora teskari, |hajm| ≤ manba, narx = manba narxi.
  v_xato := public._t2_f2_storno_qator_xato(p_qatorlar, v_akt.obyekt_id);
  if v_xato is not null then
    return jsonb_build_object('ok', false, 'code', 'STORNO_LINE_INVALID',
      'xabar', 'Storno qatori manba F2 qatoriga mos emas (ishora teskari, hajm manbadan oshmasin, narx manba narxi).', 'qatorlar', v_xato);
  end if;
  -- 20261203001500 (C-M9): eski versiya qatoriga faqat storno; oddiy qator — kod bilan rad (trigger — oxirgi himoya).
  v_xato := public._t2_f2_almashtirilgan_oddiy(p_qatorlar);
  if v_xato is not null then
    return jsonb_build_object('ok', false, 'code', 'QATOR_ALMASHTIRILGAN',
      'xabar', 'Qator yangi smeta versiyasi bilan almashtirilgan — unga faqat storno yoziladi.', 'qatorlar', v_xato);
  end if;

  -- 20261203001500 (C-M4): rad etilgan F2 — avval rejected → draft (tarix, audit, versiya + 1), so'ng qatorlar almashtiriladi.
  if v_akt.lifecycle_status = 'rejected' then
    v_otish := public.t2_akt_lifecycle_transition_v1(p_kompaniya_id, p_akt_id, 'draft', p_actor_id, v_akt.versiya,
                 md5(p_operation_id::text || ':rejected_to_draft')::uuid, null);
    if coalesce((v_otish->>'ok')::boolean, false) is not true then return v_otish; end if;
    v_raddan := true;
    select * into v_akt from public.t2_akt where id = p_akt_id for update;
  end if;

  select coalesce(jsonb_agg(to_jsonb(aq) order by aq.id), '[]'::jsonb) into v_eski from public.t2_akt_qator aq where aq.akt_id = p_akt_id;
  delete from public.t2_akt_qator where akt_id = p_akt_id;

  select id into v_rev from public.t2_smeta_revision where obyekt_id = v_akt.obyekt_id order by seq desc limit 1;
  -- Bitta INSERT: certified_* / raw_snapshot / basis to'g'ridan (avval INSERT + UPDATE; natija aynan bir xil),
  -- t2_price_basis_resolve_v1 qatorga bir marta (B-m6). Versiya guard uchun storno ruxsati shu tranzaksiyada.
  perform set_config('t2.f2.storno_qatorlar', public._t2_f2_storno_ruxsat(p_qatorlar), true);
  insert into public.t2_akt_qator (akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, izoh, baseline_narx, baseline_summa,
                                   narx_manba, revision_id, certified_quantity, certified_unit_price, certified_amount,
                                   certified_source_hash, raw_snapshot, provenance_status, reference_basis_line_id, basis_approved_price_snapshot)
  select p_akt_id, q.id, v_akt.obyekt_id, v_akt.kompaniya_id, (e.x->>'certified_quantity')::numeric,
         case when f.nx then null else (e.x->>'certified_unit_price')::numeric end,
         nullif(btrim(coalesce(e.x->>'izoh', '')), ''), q.narx,
         case when q.narx is not null then (e.x->>'certified_quantity')::numeric * q.narx end,
         case when f.nx then 'smeta'
              when q.narx is not null and (e.x->>'certified_unit_price')::numeric <> q.narx then 'qol_nomalum' else 'smeta' end,
         v_rev,
         (e.x->>'certified_quantity')::numeric,
         case when f.nx then null else (e.x->>'certified_unit_price')::numeric end,
         case when f.nx then null else (e.x->>'certified_amount')::numeric end,
         nullif(e.x->>'certified_source_hash', ''),
         coalesce(e.x->'raw_snapshot', e.x),
         case when f.nx then 'price_intentionally_absent' else 'source_certified' end,
         (b.r->>'basis_line_id')::bigint,
         (b.r->>'approved_price')::numeric
    from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)
    cross join lateral (select coalesce((e.x->>'price_intentionally_absent')::boolean, false) as nx) f
    join public.t2_qator q on q.id = (e.x->>'qator_id')::bigint
    cross join lateral (select public.t2_price_basis_resolve_v1(q.id, current_date) as r) b
   order by e.n;
  perform set_config('t2.f2.storno_qatorlar', '', true);

  select count(*), count(*) filter (where summa is null) into v_soni, v_narxsiz from public.t2_akt_qator where akt_id = p_akt_id;
  select jsonb_agg(jsonb_build_object('qator_id', h.id, 'nom', h.nom, 'f2', h.f2_hajm, 'fakt', h.fakt_hajm)), count(*)
    into v_buzilish, v_ogoh
    from public.t2_akt_qator aq join public.t2_qator_holat h on h.id = aq.qator_id and h.obyekt_id = v_akt.obyekt_id
                                  and h.id = any (array(select z.qator_id from public.t2_akt_qator z where z.akt_id = p_akt_id))
   where aq.akt_id = p_akt_id and h.fakt_hajm is not null
     and (abs(h.f2_hajm) > abs(h.fakt_hajm) + 0.000001 or h.f2_hajm * h.fakt_hajm < 0);
  -- 20261203001500 (A6/C-M3): versiya + 1 — keyingi saqlash yangi versiyani kutadi (CAS).
  update public.t2_akt set hujjat_jami = (select sum(q.summa) from public.t2_akt_qator q where q.akt_id = p_akt_id),
         revision_id = coalesce(v_rev, revision_id), manba = coalesce(nullif(btrim(p_manba), ''), manba),
         izoh = left(trim(both ' | ' from coalesce(izoh, '') || ' | F2 import qayta saqlandi: ' || v_soni || ' qator'), 2000),
         versiya = versiya + 1, yangilandi = now()
   where id = p_akt_id;

  perform public.t2_audit_yoz(p_kompaniya_id, 'f2_qoralama_yangila', 'f2', v_akt.obyekt_id,
    format('akt=%s eski=%s yangi=%s', p_akt_id, jsonb_array_length(v_eski), v_soni), 'actor:' || p_actor_id, null);
  v_natija := jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'holat', 'qoralama', 'qator_soni', v_soni, 'narxsiz', v_narxsiz,
    'eski_qator_soni', jsonb_array_length(v_eski), 'ogohlantirish', v_buzilish, 'ogohlantirish_soni', coalesce(v_ogoh, 0),
    'versiya', (select versiya from public.t2_akt where id = p_akt_id), 'rad_etilgandan_qaytdi', v_raddan,
    'narxsiz_avto', public._t2_f2_narxsiz_avto_soni(p_akt_id), 'contract', 'CERTIFIED_F2_V2',
    'resurs_tushgan_soni', public._t2_f2_resurs_tushgan_soni_v1(p_akt_id),
    'resurs_tushgan', public._t2_f2_resurs_tushgan_v1(p_akt_id, 50));
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'f2_qoralama_yangila', v_natija || jsonb_build_object('_request', v_request, 'eski_qatorlar', v_eski));
  return v_natija;
end $function$
;

-- Versiya qoidasi (AGENTS.md 2c): qoralama_yangila F2 (tarix) yozuvchisi - t2_qator qatorini id bo'yicha tekshiradi.
comment on function public.t2_f2_qoralama_yangila_v1(bigint, bigint, bigint, integer, jsonb, uuid, text) is 'F2 qoralama qatorlarini almashtiradi; t2_qator faqat qator obyektga tegishliligini tekshirish uchun o''qiladi. versiya: texnik';

-- 4. t2_object_financials_v1: obyekt bo'yicha kesh (toza) + jonli (qolgan). Auth/ruxsat/validatsiya/tana o'zgarmagan.
CREATE OR REPLACE FUNCTION public.t2_object_financials_v1(p_kompaniya_id bigint, p_actor_id bigint, p_object_ids bigint[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_ids bigint[];
  v_hisob bigint[];
  v_objects jsonb;
  v_kesh jsonb := '{}'::jsonb;
  v_ichki boolean := coalesce(current_setting('t2.fin_ichki', true), '') = '1';
begin
  -- Kesh to'ldiruvchi (_t2_obyekt_natija_kesh_hisobla_v1) o'sha tranzaksiyada t2.fin_ichki=1 qo'yadi: a'zolik/ruxsat tekshiruvi o'tkazib yuboriladi, kesh o'qilmaydi (jonli hisob).
  if not v_ichki then
    perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id,p_actor_id);
    perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.read');
    perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'smeta.read');
    perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'fakt.read');
    perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'f2.read');
  end if;
  if p_object_ids is null
     or coalesce(array_ndims(p_object_ids),1) <> 1
     or exists(select 1 from unnest(p_object_ids) x(id) where id is null or id <= 0) then
    raise exception 'OBJECT_IDS_INVALID' using errcode='22023';
  end if;
  select coalesce(array_agg(distinct id order by id),'{}'::bigint[])
    into v_ids from unnest(p_object_ids) x(id);
  if cardinality(v_ids) > 200 then
    raise exception 'OBJECT_IDS_LIMIT_200' using errcode='22023';
  end if;
  if exists (
    select 1 from unnest(v_ids) x(id)
    left join public.t2_obyekt o on o.id=x.id and o.kompaniya_id=p_kompaniya_id
    where o.id is null
  ) then
    raise exception 'OBJECT_SCOPE_INVALID' using errcode='42501';
  end if;
  -- Toza kesh (iflos emas, 3 kundan eski emas, xatosiz) bo'lgan obyektlar qayta hisoblanmaydi; qolganlari JONLI (pastdagi tana o'zgarmagan).
  if v_ichki then
    v_hisob := v_ids;
  else
    select coalesce(jsonb_object_agg(x.id::text, c.n) filter (where c.n is not null), '{}'::jsonb),
           coalesce(array_agg(x.id order by x.id) filter (where c.n is null), '{}'::bigint[])
      into v_kesh, v_hisob
      from unnest(v_ids) x(id)
      left join lateral (select public._t2_kesh_natija_oqi_v1(x.id, 'object_financials') as n) c on true;
  end if;
  with
  q as materialized (
    select id,obyekt_id,ota_id,tur,(coalesce(nom,'') ~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ') as driver_labor,hajm,narx,summa,norma,versiya_holat,change_type,qoshimcha,zamena
    from public.t2_qator
    where kompaniya_id=p_kompaniya_id and obyekt_id=any(v_hisob)
  ),
  parents as materialized (
    select distinct ota_id from q where ota_id is not null
  ),
  leaves as materialized (
    select q.* from q left join parents ch on ch.ota_id=q.id
    where q.tur in ('rs','mat','ob','bl') and ch.ota_id is null
  ),
  acts as materialized (
    select id,obyekt_id,tur from public.t2_akt
    where obyekt_id=any(v_hisob)
      and (kompaniya_id=p_kompaniya_id or kompaniya_id is null)
      and ((tur='fakt' and holat<>'bekor') or (tur='f2' and holat='tasdiqlangan'))
  ),
  act_counts as (
    select obyekt_id,
      count(*) filter(where tur='fakt') as fakt_count,
      count(*) filter(where tur='f2') as f2_count
    from acts group by obyekt_id
  ),
  line_agg as materialized (
    select aq.qator_id,
      count(*) filter(where a.tur='fakt') as fakt_count,
      sum(aq.hajm) filter(where a.tur='fakt') as fakt_hajm,
      sum(aq.summa) filter(where a.tur='fakt') as fakt_money,
      count(*) filter(where a.tur='fakt' and aq.summa is null) as fakt_unknown,
      sum(coalesce(aq.certified_amount,aq.summa)) filter(where a.tur='f2') as f2_money,
      count(*) filter(where a.tur='f2' and coalesce(aq.certified_amount,aq.summa) is null) as f2_unknown,
      count(*) filter(where a.tur='f2' and aq.certified_amount is null and aq.summa is not null) as f2_legacy_count
    from acts a
    join public.t2_akt_qator aq on aq.akt_id=a.id and aq.obyekt_id=a.obyekt_id
    join q on q.id=aq.qator_id and q.obyekt_id=a.obyekt_id
    where aq.kompaniya_id=p_kompaniya_id or aq.kompaniya_id is null
    group by aq.qator_id
  ),
  source_rows as (
    select l.*,d.fakt_count as direct_count,d.fakt_money as direct_money,
      d.fakt_unknown as direct_unknown,d.f2_money,d.f2_unknown,d.f2_legacy_count,
      coalesce(d.fakt_hajm,0) as direct_hajm,
      coalesce(pd.fakt_hajm,0) as parent_hajm,
      coalesce(pd.fakt_count,0) as parent_count,
      l.tur='rs' and l.norma is not null and p.tur='bl'
        and coalesce(d.fakt_hajm,0)=0 as derive_parent
    from leaves l
    left join line_agg d on d.qator_id=l.id
    left join q p on p.id=l.ota_id and p.obyekt_id=l.obyekt_id
    left join line_agg pd on pd.qator_id=p.id
  ),
  effective as (
    select s.*,
      case when derive_parent then parent_hajm*norma else direct_hajm end as effective_hajm,
      case when derive_parent then
        case when coalesce(direct_count,0)+parent_count>0 then parent_hajm*norma*narx end
        else direct_money end as fakt_money,
      case when driver_labor then 0
        when derive_parent then
          case when coalesce(direct_count,0)+parent_count>0 and narx is null then 1 else 0 end
        else coalesce(direct_unknown,0) end as fakt_unknown
    from source_rows s
  ),
  valued as (
    select e.*,
      case when versiya_holat <> 'faol' or not public.t2_qator_asl_v1(change_type,qoshimcha,zamena) then 0::numeric when driver_labor then coalesce(summa,0) else summa end as smeta_value,
      case when driver_labor and coalesce(direct_count,0)+parent_count>0
        then coalesce(fakt_money,0) else fakt_money end as fakt_value,
      case when driver_labor then coalesce(f2_money,0) else f2_money end as f2_value,
      case
        when versiya_holat <> 'faol' then 0::numeric
        when hajm is null or effective_hajm is null then
          case when driver_labor then 0::numeric end
        when (hajm>=0 and hajm-effective_hajm<=0) or (hajm<0 and hajm-effective_hajm>=0) then 0::numeric
        when driver_labor then coalesce(round((hajm-effective_hajm)*narx,2),0)
        else round((hajm-effective_hajm)*narx,2)
      end as ostatka_value
    from effective e
  ),
  totals as (
    select obyekt_id,count(*) as leaf_count,
      count(*) filter(where driver_labor) as driver_labor_count,
      round(sum(smeta_value),2) as smeta_known,
      count(*) filter(where smeta_value is null) as smeta_unknown,
      round(sum(fakt_value),2) as fakt_known,
      sum(fakt_unknown) as fakt_unknown,
      round(sum(f2_value),2) as f2_known,
      sum(case when driver_labor then 0 else coalesce(f2_unknown,0) end) as f2_unknown,
      sum(coalesce(f2_legacy_count,0)) as f2_legacy_count,
      sum(ostatka_value) as ostatka_known,
      count(*) filter(where ostatka_value is null) as ostatka_unknown
    from valued group by obyekt_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'obyekt_id',o.id,
    'smeta',jsonb_build_object('known',t.smeta_known,'unknown',coalesce(t.smeta_unknown,0),'present',coalesce(t.leaf_count,0)>0),
    'fakt',jsonb_build_object('known',case when coalesce(a.fakt_count,0)>0 then t.fakt_known end,
      'unknown',coalesce(t.fakt_unknown,0),'present',coalesce(a.fakt_count,0)>0),
    'f2',jsonb_build_object('known',case when coalesce(a.f2_count,0)=0 then 0::numeric
        when coalesce(t.leaf_count,0)=0 then 0::numeric else t.f2_known end,
      'unknown',coalesce(t.f2_unknown,0),'present',coalesce(a.f2_count,0)>0),
    'ostatka',jsonb_build_object('known',t.ostatka_known,'unknown',coalesce(t.ostatka_unknown,0),'present',coalesce(t.leaf_count,0)>0),
    'leaf_count',coalesce(t.leaf_count,0),
    'fakt_act_count',coalesce(a.fakt_count,0),
    'f2_approved_act_count',coalesce(a.f2_count,0),
    'f2_legacy_count',coalesce(t.f2_legacy_count,0),
    'driver_labor_count',coalesce(t.driver_labor_count,0)
  ) order by o.id),'[]'::jsonb)
  into v_objects
  from unnest(v_hisob) o(id)
  left join totals t on t.obyekt_id=o.id
  left join act_counts a on a.obyekt_id=o.id;
  if v_kesh <> '{}'::jsonb then
    select coalesce(jsonb_agg(z.e order by z.oid), '[]'::jsonb) into v_objects
      from (select (x->>'obyekt_id')::bigint as oid, x as e from jsonb_array_elements(v_objects) x
            union all
            select k.key::bigint, k.value from jsonb_each(v_kesh) k) z;
  end if;
  return jsonb_build_object('ok',true,'kompaniya_id',p_kompaniya_id,'basis','direct','objects',v_objects);
end
$function$
;

-- 5. Kesh to'ldirish: yangi kalit 'object_financials' (qolgan 4 kalit avvalgidek).
CREATE OR REPLACE FUNCTION public._t2_obyekt_natija_kesh_hisobla_v1(p_obyekt_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_sm jsonb; v_sj jsonb; v_r jsonb; v_komp bigint;
begin
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id) then
    delete from public.t2_obyekt_natija_kesh where obyekt_id = p_obyekt_id;
    return;
  end if;
  select k.smeta, k.smeta_joriy into v_sm, v_sj from public.t2_obyekt_kesh k where k.obyekt_id = p_obyekt_id;
  begin
    v_r := public._t2_smeta_ozgarish_qatlam_hisob_v1(p_obyekt_id, v_sm, v_sj);
  exception when others then v_r := jsonb_build_object('_xato', true);
  end;
  insert into public.t2_obyekt_natija_kesh as n (obyekt_id, kalit, natija, hisoblandi) values (p_obyekt_id, 'smeta_ozgarish_qatlam', coalesce(v_r, jsonb_build_object('_xato', true)), now())
  on conflict (obyekt_id, kalit) do update set natija = excluded.natija, hisoblandi = excluded.hisoblandi;
  begin
    v_r := public._t2_price_control_hisob_v1(p_obyekt_id);
  exception when others then v_r := jsonb_build_object('_xato', true);
  end;
  insert into public.t2_obyekt_natija_kesh as n (obyekt_id, kalit, natija, hisoblandi) values (p_obyekt_id, 'price_control', coalesce(v_r, jsonb_build_object('_xato', true)), now())
  on conflict (obyekt_id, kalit) do update set natija = excluded.natija, hisoblandi = excluded.hisoblandi;
  begin
    v_r := public._t2_akt_reestr_hisob_v1(p_obyekt_id);
  exception when others then v_r := jsonb_build_object('_xato', true);
  end;
  insert into public.t2_obyekt_natija_kesh as n (obyekt_id, kalit, natija, hisoblandi) values (p_obyekt_id, 'akt_reestr', coalesce(v_r, jsonb_build_object('_xato', true)), now())
  on conflict (obyekt_id, kalit) do update set natija = excluded.natija, hisoblandi = excluded.hisoblandi;
  begin
    v_r := public._t2_qator_muhr_farq_hisob_v1(p_obyekt_id);
  exception when others then v_r := jsonb_build_object('_xato', true);
  end;
  insert into public.t2_obyekt_natija_kesh as n (obyekt_id, kalit, natija, hisoblandi) values (p_obyekt_id, 'muhr_farq', coalesce(v_r, jsonb_build_object('_xato', true)), now())
  on conflict (obyekt_id, kalit) do update set natija = excluded.natija, hisoblandi = excluded.hisoblandi;
  -- 20270212001600: obyekt moliyaviy ko'rsatkichi (t2_object_financials_v1 ning shu obyekt elementi, aynan o'sha funksiya jonli hisobi).
  begin
    select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
    perform set_config('t2.fin_ichki', '1', true);
    v_r := (public.t2_object_financials_v1(v_komp, null, array[p_obyekt_id]))->'objects'->0;
    perform set_config('t2.fin_ichki', '', true);
  exception when others then
    perform set_config('t2.fin_ichki', '', true);
    v_r := jsonb_build_object('_xato', true);
  end;
  insert into public.t2_obyekt_natija_kesh as n (obyekt_id, kalit, natija, hisoblandi) values (p_obyekt_id, 'object_financials', coalesce(v_r, jsonb_build_object('_xato', true)), now())
  on conflict (obyekt_id, kalit) do update set natija = excluded.natija, hisoblandi = excluded.hisoblandi;
end $function$
;
