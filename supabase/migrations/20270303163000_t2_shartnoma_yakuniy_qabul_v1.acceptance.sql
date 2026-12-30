-- Acceptance 20270303163000 (faqat o'qiydi). Aniq 4 qator qaytadi, har birida ok = true bo'lishi shart.
select 'funksiyalar' as tekshiruv, count(*) = 2 as ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_shartnoma_tolov_qabul_yoz_v1', 't2_shartnoma_tolov_qabul_holat_v1') and p.prosecdef and p.proconfig is not null
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute')), false)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_shartnoma_tolov_qabul_yoz_v1', 't2_shartnoma_tolov_qabul_holat_v1')
union all
select 'RLS yoqilgan', coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.t2_shartnoma_yakuniy_qabul')), false)
union all
select 'jadvalga to''g''ridan yozilmaydi', not has_table_privilege('anon', 'public.t2_shartnoma_yakuniy_qabul', 'select') and not has_table_privilege('authenticated', 'public.t2_shartnoma_yakuniy_qabul', 'select')
        and not has_table_privilege('service_role', 'public.t2_shartnoma_yakuniy_qabul', 'insert, update, delete');
