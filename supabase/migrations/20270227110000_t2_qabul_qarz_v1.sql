-- 20270227110000 - BUYURTMACHI QARZI: BITTA TA'RIF (egasi qarori): qabul qilingan F-2 (QQS bilan) - to'lovlar (avans ichida).
-- Qabul qilinmagan F-2 - alohida qator, qarzga aralashmaydi. Faqat O'QISH: biznes qatori yozilmaydi, pul formulasi o'zgarmaydi.
-- "Qabul qilingan" = tasdiqlangan F-2 akti uchun buyurtmachiga taqdim (t2_tomon_taqdim, resurs 'f2') holati 'qabul' (yakuniy qaror).
--   Texnik nazorat qarori alohida hodisa - taqdim holatini 'qabul' qilmaydi. Qaytarilgan taqdim 'qaytarilgan' bo'lib qoladi.
-- 1) _t2_qabul_xulosa_v1: panelning akt ulushlaridan (v_aktlar) qabul / qabul qilinmagan / yosh. Noma'lum akt summasi -> null (0 emas).
--    qabul = tasdiqlangan jami - qabul qilinmaganlar (hammasi qabul bo'lsa tiyinigacha bir xil son).
-- 2) _t2_qabul_belgi_v1: taqdim o'zgarsa panel keshi eskirsin.
-- 3) t2_rahbar_panel_v1 javobiga 'qabul' kaliti (eski kalitlar o'zgarmaydi); kesh o'rami versiyasiga belgi.
-- Usul: JONLI ta'rif ichida aniq satr almashtiriladi; satr aynan 1 marta topilmasa EXCEPTION (drift). Qayta qo'llash xavfsiz.
begin;

do $chk$ begin
  if to_regclass('public.t2_tomon_taqdim') is null then raise exception 'QABUL: t2_tomon_taqdim yo''q (20261106200000 kerak)'; end if;
end $chk$;

create or replace function public._t2_qabul_xulosa_v1(
  p_kompaniya_id bigint, p_obyekt_ids bigint[], p_aktlar jsonb, p_f2 jsonb, p_tasdiqlangan numeric, p_tolov numeric)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  with a as (
    select (e->>'id')::bigint as id, (e->>'obyekt_id')::bigint as obyekt_id, (e->>'qqs_bilan')::numeric as s,
           coalesce((e->>'sana')::date, ((e->>'oy')::date + interval '1 month' - interval '1 day')::date) as sana
      from jsonb_array_elements(coalesce(p_aktlar, '[]'::jsonb)) e where e->>'holat' = 'tasdiqlangan'
  ), h as (
    select a.*,
           exists (select 1 from public.t2_tomon_taqdim t where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id
                    and t.manba_jadval = 't2_akt' and t.manba_id = a.id and t.resurs = 'f2' and t.holat = 'qabul') as qabul,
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
  select concat_ws(':', count(*), max(t.yangilandi), sum(t.versiya))
    from public.t2_tomon_taqdim t where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and t.resurs = 'f2'
$fn$;

revoke all on function public._t2_qabul_xulosa_v1(bigint, bigint[], jsonb, jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public._t2_qabul_belgi_v1(bigint) from public, anon, authenticated;

do $mig$
declare d text; v_f regprocedure; v_eski text; v_yangi text;
begin
  v_f := 'public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('qabul_qarz_v1' in d) = 0 then
    v_eski := '''shartnomalar'', v_shartnoma);';
    v_yangi := '''shartnomalar'', v_shartnoma, ''qabul'', public._t2_qabul_xulosa_v1(p_kompaniya_id, v_ob, v_aktlar, v_f2, (j_f2->>''qqs_bilan'')::numeric, v_tolov) /* qabul_qarz_v1 */);';
    if (length(d) - length(replace(d, v_eski, ''))) <> length(v_eski) then
      raise exception 'QABUL: t2_rahbar_panel_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    execute replace(d, v_eski, v_yangi);
  end if;

  v_f := 'public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('qabul_qarz_v1' in d) = 0 then
    v_eski := 'v_qosh := md5(';
    v_yangi := 'v_qosh := md5(/* qabul_qarz_v1 */ coalesce(public._t2_qabul_belgi_v1(p_kompaniya_id), '''') || ';
    if (length(d) - length(replace(d, v_eski, ''))) <> length(v_eski) then
      raise exception 'QABUL: t2_kesh_rahbar_panel_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    execute replace(d, v_eski, v_yangi);
  end if;
end $mig$;

commit;
