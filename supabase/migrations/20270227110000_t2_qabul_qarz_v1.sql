-- 20270227110000 - BUYURTMACHI QARZI: BITTA TA'RIF (egasi qarori): qabul qilingan F-2 (QQS bilan) - to'lovlar (avans ichida).
-- Qabul qilinmagan (lekin pudratchi tasdiqlagan) F-2 - alohida «qabul kutilmoqda» qatori, qarzga aralashmaydi.
-- Faqat O'QISH: biznes qatori yozilmaydi, pul formulasi o'zgarmaydi.
-- "Qabul qilingan" = (a) buyurtmachiga taqdim (t2_tomon_taqdim, resurs 'f2') holati 'qabul' YOKI (b) akt IMZOLANGAN F-3 ga bog'langan
--   (buyurtmachi platformaga ulanmagan bo'lsa ham). Texnik nazorat qarori alohida hodisa - qabul emas.
-- 1) _t2_tomon_f2_qabul_mi: bitta akt qabul qilinganmi.
-- 2) _t2_qabul_xulosa_v1: panelning akt ulushlaridan (v_aktlar) qabul / qabul kutilmoqda / yosh. Noma'lum akt summasi -> null (0 emas).
--    qabul = tasdiqlangan jami - qabul qilinmaganlar (hammasi qabul bo'lsa tiyinigacha bir xil son).
-- 3) _t2_qabul_belgi_v1: taqdim yoki F-3 o'zgarsa panel keshi eskirsin.
-- 4) t2_rahbar_panel_v1 javobiga 'qabul' kaliti (eski kalitlar o'zgarmaydi); kesh o'rami versiyasiga belgi.
-- 5) t2_zakazchik_bugun_v1: buyurtmachi ko'rinishida f2.qabul_qqs va qarz - xuddi shu ta'rif (faqat o'ziga yuborilgan aktlar).
-- 6) «Sizdan kutilmoqda»: tasdiq kutayotgan F-2 (t2_akt, qoralama) - rahbar panelidagi ro'yxat bilan bir xil.
-- Usul: JONLI ta'rif ichida aniq satr almashtiriladi; satr aynan 1 marta topilmasa EXCEPTION (drift). Qayta qo'llash xavfsiz.
begin;
set local lock_timeout = '3s';

do $chk$ begin
  if to_regclass('public.t2_tomon_taqdim') is null then raise exception 'QABUL: t2_tomon_taqdim yo''q (20261106200000 kerak)'; end if;
  if to_regprocedure('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)') is null then
    raise exception 'QABUL: _t2_kutilmoqda_asos yo''q (20270227100000 kerak)';
  end if;
end $chk$;

create or replace function public._t2_tomon_f2_qabul_mi(p_kompaniya_id bigint, p_akt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select exists (select 1 from public.t2_tomon_taqdim t where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id
                  and t.manba_jadval = 't2_akt' and t.manba_id = p_akt_id and t.resurs = 'f2' and t.holat = 'qabul')
      or exists (select 1 from public.t2_forma3_akt x join public.t2_forma3 f on f.id = x.forma3_id
                  where x.akt_id = p_akt_id and f.kompaniya_id = p_kompaniya_id and f.holat = 'imzolangan')
      or exists (select 1 from public.t2_akt a join public.t2_forma3 f on f.id = a.forma3_id
                  where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id and f.kompaniya_id = p_kompaniya_id and f.holat = 'imzolangan')
$fn$;

create or replace function public._t2_qabul_xulosa_v1(
  p_kompaniya_id bigint, p_obyekt_ids bigint[], p_aktlar jsonb, p_f2 jsonb, p_tasdiqlangan numeric, p_tolov numeric)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  with a as (
    select (e->>'id')::bigint as id, (e->>'obyekt_id')::bigint as obyekt_id, (e->>'qqs_bilan')::numeric as s,
           coalesce((e->>'sana')::date, ((e->>'oy')::date + interval '1 month' - interval '1 day')::date) as sana
      from jsonb_array_elements(coalesce(p_aktlar, '[]'::jsonb)) e where e->>'holat' = 'tasdiqlangan'
  ), h as (
    select a.*,
           public._t2_tomon_f2_qabul_mi(p_kompaniya_id, a.id) as qabul,
           exists (select 1 from public.t2_tomon_taqdim t where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id
                    and t.manba_jadval = 't2_akt' and t.manba_id = a.id and t.resurs = 'f2' and t.holat in ('yuborilgan', 'ko_rilmoqda')) as yuborilgan
      from a
  ), ob as (
    select o.id as obyekt_id,
           count(h.id) as akt_soni,
           count(h.id) filter (where h.qabul) as qabul_soni,
           case when count(h.id) = 0 then 0 else (p_f2->(o.id::text)->>'qqs_bilan')::numeric end as tasdiqlangan,
           case when count(h.id) filter (where not h.qabul and h.s is null) > 0 then null
                else coalesce(sum(h.s) filter (where not h.qabul), 0) end as qilinmagan
      from unnest(coalesce(p_obyekt_ids, '{}'::bigint[])) o(id) left join h on h.obyekt_id = o.id
     group by o.id
  ), j as (
    select count(*) as akt_soni,
           count(*) filter (where h.qabul) as qabul_soni,
           case when count(*) filter (where not h.qabul and h.s is null) > 0 then null
                else coalesce(sum(h.s) filter (where not h.qabul), 0) end as qilinmagan,
           case when count(*) filter (where h.yuborilgan and not h.qabul and h.s is null) > 0 then null
                else coalesce(sum(h.s) filter (where h.yuborilgan and not h.qabul), 0) end as yuborilgan,
           count(*) filter (where h.qabul and h.s is null) as qabul_nomalum
      from h
  ), k as (
    select h.sana, h.s, sum(h.s) over (order by h.sana, h.id) as kum from h where h.qabul
  ), y as (
    select k.sana, greatest(0, least(k.s, k.kum - greatest(p_tolov, 0))) as qoldiq from k
  )
  select jsonb_build_object(
    'versiya', 1,
    'jami', (select jsonb_build_object(
        'tasdiqlangan', round(p_tasdiqlangan, 2),
        'qabul', case when j.qabul_soni = 0 then 0 else round(p_tasdiqlangan - j.qilinmagan, 2) end,
        'qabul_qilinmagan', case when j.akt_soni = 0 then 0 else round(j.qilinmagan, 2) end,
        'yuborilgan', round(j.yuborilgan, 2),
        'akt_soni', j.akt_soni, 'qabul_soni', j.qabul_soni,
        'yosh', case when p_tolov is not null and j.qabul_nomalum = 0 then (select jsonb_build_object(
            'k0_30', round(coalesce(sum(y.qoldiq) filter (where current_date - y.sana <= 30), 0), 2),
            'k30_60', round(coalesce(sum(y.qoldiq) filter (where current_date - y.sana > 30 and current_date - y.sana <= 60), 0), 2),
            'k60', round(coalesce(sum(y.qoldiq) filter (where current_date - y.sana > 60), 0), 2)) from y) end)
      from j),
    'obyektlar', coalesce((select jsonb_agg(jsonb_build_object(
        'obyekt_id', ob.obyekt_id, 'akt_soni', ob.akt_soni, 'qabul_soni', ob.qabul_soni,
        'qabul', case when ob.qabul_soni = 0 then 0 else round(ob.tasdiqlangan - ob.qilinmagan, 2) end,
        'qabul_qilinmagan', round(ob.qilinmagan, 2)) order by ob.obyekt_id) from ob), '[]'::jsonb))
$fn$;

create or replace function public._t2_qabul_belgi_v1(p_kompaniya_id bigint)
returns text language sql stable security definer set search_path = public, pg_temp as $fn$
  select concat_ws(':',
    (select concat_ws(':', count(*), max(t.yangilandi), sum(t.versiya)) from public.t2_tomon_taqdim t
      where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and t.resurs = 'f2'),
    (select concat_ws(':', count(*), max(f.yangilandi), sum(f.versiya), count(*) filter (where f.holat = 'imzolangan'))
       from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id),
    (select count(*) from public.t2_forma3_akt x join public.t2_forma3 f on f.id = x.forma3_id where f.kompaniya_id = p_kompaniya_id))
$fn$;

-- Buyurtmachi ko'rinishi: faqat o'ziga YUBORILGAN aktlar (maxfiylik). Qarz - to'lov bilan bir xil qamrovda
-- (shartnoma bor bo'lsa shartnomaning hamma obyektlari, chunki to'lov ham shartnoma bo'yicha yig'iladi).
create or replace function public._t2_tomon_qabul_mijoz_v1(p_oluvchi bigint, p_qator jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_egasi bigint := (p_qator->>'qarshi_kompaniya_id')::bigint; v_ob bigint := (p_qator->>'obyekt_id')::bigint;
  v_sh bigint := (p_qator->>'shartnoma_id')::bigint; v_qamrov bigint[]; o bigint; v_ids bigint[]; v_s numeric;
  v_oz numeric; v_jami numeric := 0; v_nomalum boolean := false; vx jsonb := p_qator; v_belgisiz boolean; v_hamma bigint[];
begin
  if not public._t2_tomon_mijoz_mi(p_oluvchi, v_egasi) then return p_qator; end if;
  if jsonb_typeof(p_qator->'f2') is distinct from 'object' then return p_qator || jsonb_build_object('qarz', null); end if;
  if v_sh is not null then
    select coalesce(array_agg(b.obyekt_id), '{}'::bigint[]) into v_qamrov
      from public.t2_shartnoma_bog b where b.shartnoma_id = v_sh and b.holat = 'faol';
  end if;
  if not v_ob = any (coalesce(v_qamrov, '{}'::bigint[])) then v_qamrov := array_append(coalesce(v_qamrov, '{}'::bigint[]), v_ob); end if;
  -- Qamrovda qabul belgisi yo'q (yuborilgan tasdiqlangan akt bor, birortasi ham qabul qilinmagan) - asos tasdiqlangan akt.
  select count(*) > 0 and not coalesce(bool_or(public._t2_tomon_f2_qabul_mi(v_egasi, t.id)), false) into v_belgisiz from public.t2_akt t
   where t.obyekt_id = any (v_qamrov) and t.kompaniya_id = v_egasi and t.tur = 'f2' and t.holat = 'tasdiqlangan'
     and public._t2_tomon_f2_yuborilgan(t.id, v_egasi, p_oluvchi);
  foreach o in array v_qamrov loop
    if not public.t2_tomon_ruxsat_bor(p_oluvchi, v_egasi, 'f2', 'korish', o) then v_nomalum := true; continue; end if;
    select coalesce(array_agg(t.id), '{}'::bigint[]) into v_ids from public.t2_akt t
     where t.obyekt_id = o and t.kompaniya_id = v_egasi and t.tur = 'f2' and t.holat = 'tasdiqlangan'
       and public._t2_tomon_f2_yuborilgan(t.id, v_egasi, p_oluvchi) and (v_belgisiz or public._t2_tomon_f2_qabul_mi(v_egasi, t.id));
    v_s := 0;
    if cardinality(v_ids) > 0 then
      v_s := null;
      select (s.paket->>'qqs_bilan')::numeric into v_s from public._t2_summa_paket_v1(array[o], 'aktlar', v_ids) s where s.obyekt_id = o;
    end if;
    if o = v_ob then v_oz := v_s; end if;
    if v_s is null then v_nomalum := true; else v_jami := v_jami + v_s; end if;
  end loop;
  -- Belgisiz holatda qabul_qqs berilmaydi: ekran ajratishsiz, «qabul belgilanmagan» belgisi bilan ko'rsatadi.
  vx := case when v_belgisiz then jsonb_set(vx, array['f2', 'qabul_belgisiz'], 'true'::jsonb)
    else jsonb_set(vx, array['f2', 'qabul_qqs'], coalesce(to_jsonb(round(v_oz, 2)), 'null'::jsonb)) end;
  return vx || jsonb_build_object('qarz', case when not v_nomalum and jsonb_typeof(vx->'tolangan') = 'object'
    then round(v_jami - coalesce((vx->'tolangan'->>'summa')::numeric, 0), 2) end);
end $fn$;

revoke all on function public._t2_tomon_f2_qabul_mi(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_qabul_xulosa_v1(bigint, bigint[], jsonb, jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public._t2_qabul_belgi_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_qabul_mijoz_v1(bigint, jsonb) from public, anon, authenticated;

do $mig$
declare d text; v_f regprocedure; x record;
begin
  for x in select * from (values
    ('public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)', 'qabul_qarz_v1',
     '''shartnomalar'', v_shartnoma);',
     '''shartnomalar'', v_shartnoma, ''qabul'', public._t2_qabul_xulosa_v1(p_kompaniya_id, v_ob, v_aktlar, v_f2, (j_f2->>''qqs_bilan'')::numeric, v_tolov) /* qabul_qarz_v1 */);'),
    ('public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)', 'qabul_qarz_v1',
     'v_qosh := md5(',
     'v_qosh := md5(/* qabul_qarz_v1 */ coalesce(public._t2_qabul_belgi_v1(p_kompaniya_id), '''') || '),
    ('public.t2_zakazchik_bugun_v1(bigint,bigint)', 'qabul_qarz_v1',
     'v_out := v_out || jsonb_build_array(vx);',
     'v_out := v_out || jsonb_build_array(public._t2_tomon_qabul_mijoz_v1(p_kompaniya_id, vx)); /* qabul_qarz_v1 */'),
    ('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)', 'qabul_qarz_v1',
     '(select ''javob'', ''t2_izoh'', i.id,',
     '(select ''tasdiq'', ''t2_akt'', a.id, a.obyekt_id, left(''F-2 '' || coalesce(nullif(btrim(a.raqam), ''''), ''#'' || a.id), 200), k.nom, null::date, ''yuborildi'', /* qabul_qarz_v1 */
            ''["ochish"]''::jsonb, null::numeric, coalesce(a.lifecycle_submitted_at, a.yaratildi), null::jsonb
       from public.t2_akt a join public.t2_kompaniya k on k.id = a.kompaniya_id
      where a.kompaniya_id = p_kompaniya_id and a.tur = ''f2'' and a.holat = ''qoralama''
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, ''f2.approve'')
        and (a.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, a.obyekt_id))
      order by a.id desc limit 100)
    union all
    (select ''javob'', ''t2_izoh'', i.id,')
  ) as v(imzo, belgi, eski, yangi) loop
    v_f := x.imzo::regprocedure;
    d := pg_get_functiondef(v_f);
    continue when position(x.belgi in d) > 0;
    if (length(d) - length(replace(d, x.eski, ''))) <> length(x.eski) then
      raise exception 'QABUL: % drift - kutilgan satr aynan 1 marta topilmadi', x.imzo;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

commit;
