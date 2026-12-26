-- 20270301170000_t2_ombor_qayd_v1 tekshiruvi: faqat o'qiydi, har qator ok = true bo'lishi kerak.
with f as (
  select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_ombor_qayd_yoz_v1', 't2_ombor_qayd_oxirgi_v1', 't2_ombor_zayavka_qaytar_v1')
)
select 'uchala funksiya bor' as tekshiruv, count(*) = 3 as ok from f
union all
select 'anon/authenticated chaqira olmaydi, service_role chaqiradi', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')), false) from f
union all
select 'jadval RLS yoqilgan, anon/authenticated ko''ra olmaydi', coalesce(bool_and(c.relrowsecurity and not has_table_privilege('anon', c.oid, 'select') and not has_table_privilege('authenticated', c.oid, 'select')), false)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 't2_ombor_qayd';
