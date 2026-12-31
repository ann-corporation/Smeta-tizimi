-- 20270303161000_t2_ombor_asbob_v1 tekshiruvi: faqat o'qiydi, har qator ok = true bo'lishi kerak.
with f as (
  select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname like 't2\_ombor\_asbob\_%' or p.proname like '\_t2\_ombor\_asbob\_%')
), t as (
  select c.oid, c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in ('t2_ombor_asbob', 't2_ombor_asbob_operatsiya', 't2_ombor_asbob_harakat')
)
select 'beshta ochiq va o''n bitta ichki funksiya bor' as tekshiruv, count(*) filter (where proname like 't2%') = 5 and count(*) filter (where proname like '\_%') = 11 as ok from f
union all
select 'ochiq funksiyalar security definer, search_path qotirilgan, faqat service_role',
  coalesce(bool_and(prosecdef and proconfig::text like '%search_path%' and has_function_privilege('service_role', oid, 'execute') and not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')), false)
  from f where proname like 't2%'
union all
select 'ichki funksiyalar tashqaridan chaqirilmaydi', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and not has_function_privilege('service_role', oid, 'execute')), false)
  from f where proname like '\_%'
union all
select 'uch jadval: RLS yoqilgan, anon/authenticated ko''rmaydi, service_role to''g''ridan yozmaydi',
  count(*) = 3 and coalesce(bool_and(relrowsecurity and not has_table_privilege('anon', oid, 'select') and not has_table_privilege('authenticated', oid, 'select')
    and has_table_privilege('service_role', oid, 'select') and not has_table_privilege('service_role', oid, 'insert') and not has_table_privilege('service_role', oid, 'update') and not has_table_privilege('service_role', oid, 'delete')), false) from t
union all
select 'har asbobda hech bir joy manfiy emas', not exists (select 1 from public.t2_ombor_asbob_harakat h
    left join lateral (select s.id from public.t2_ombor_asbob_harakat s where s.storno_of = h.id) z on true
    cross join lateral (values (h.dan, h.dan_kadr_id, h.dan_obyekt_id, -h.soni), (h.ga, h.ga_kadr_id, h.ga_obyekt_id, h.soni)) v(joy, kadr, obyekt, d)
   where h.amal <> 'storno' and z.id is null and v.joy <> 'tashqi' group by h.asbob_id, v.joy, v.kadr, v.obyekt having sum(v.d) < 0);
