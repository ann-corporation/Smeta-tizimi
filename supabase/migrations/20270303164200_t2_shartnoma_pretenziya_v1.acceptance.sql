-- Acceptance 20270303164200 (faqat o'qiydi). Aniq 5 qator qaytadi, har birida ok = true bo'lishi shart.
with f as (select p.oid, p.proname, p.prosecdef, p.proconfig, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 't2\_shartnoma\_pretenziya\_%' or p.proname like '\_t2\_shartnoma\_pretenziya\_%')),
     j as (select c.oid, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname in ('t2_shartnoma_pretenziya', 't2_shartnoma_pretenziya_dalil', 't2_shartnoma_pretenziya_tarix'))
select 'funksiyalar' as tekshiruv, count(*) = 13 and bool_and(prosecdef and proconfig is not null) as ok from f
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')), false) from f
union all
select 'RLS yoqilgan', count(*) = 3 and bool_and(relrowsecurity) from j
union all
select 'jadvalga to''g''ridan yozilmaydi', coalesce(bool_and(not has_table_privilege('anon', oid, 'select') and not has_table_privilege('authenticated', oid, 'select') and not has_table_privilege('service_role', oid, 'insert, update, delete')), false) from j
union all
select 'kunlik eslatma ulangan', exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_hujjat_eslatma_v1'
        and position('_t2_shartnoma_pretenziya_eslatma' in p.prosrc) > 0 and position('t2_hujjat_zanjir_qadam' in p.prosrc) > 0);
