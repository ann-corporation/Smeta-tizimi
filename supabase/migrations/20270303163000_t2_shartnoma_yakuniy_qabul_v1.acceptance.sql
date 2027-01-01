-- Acceptance 20270303163000 (faqat o'qiydi). Aniq 5 qator qaytadi, har birida ok = true bo'lishi shart.
with f as (select p.oid, p.proname, p.prosecdef, p.proconfig, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('t2_shartnoma_tolov_qabul_yoz_v1', 't2_shartnoma_tolov_qabul_holat_v1', '_t2_shartnoma_tolov_qabul_doira', 't2_shartnoma_tolov_param_v1'))
select 'funksiyalar' as tekshiruv, count(*) = 4 and bool_and(prosecdef and proconfig is not null) as ok from f
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
        and has_function_privilege('service_role', oid, 'execute')), false) from f
union all
select 'RLS yoqilgan', coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.t2_shartnoma_yakuniy_qabul')), false)
union all
select 'jadvalga to''g''ridan yozilmaydi', not has_table_privilege('anon', 'public.t2_shartnoma_yakuniy_qabul', 'select') and not has_table_privilege('authenticated', 'public.t2_shartnoma_yakuniy_qabul', 'select')
        and not has_table_privilege('service_role', 'public.t2_shartnoma_yakuniy_qabul', 'insert, update, delete')
union all
-- a'zolik -> ruxsat -> operation_id jurnali: shu tartibda, ikkala yozuvchida ham
select 'takror javobi tekshiruvdan keyin', count(*) = 2 and bool_and(position('t2_actor_kompaniya_azo_tekshir(' in prosrc) between 1 and position('t2_require_permission_v2(' in prosrc)
        and position('t2_require_permission_v2(' in prosrc) < position('from public.t2_onboarding_command_log' in prosrc) and position('OPERATION_ID_BAND' in prosrc) > 0)
  from f where proname in ('t2_shartnoma_tolov_qabul_yoz_v1', 't2_shartnoma_tolov_param_v1');
