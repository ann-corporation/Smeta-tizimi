-- Acceptance 20270305100000 (faqat o'qiydi). Aniq 6 qator qaytadi, har birida ok = true bo'lishi shart.
with f as (select p.oid, p.proname, p.prosecdef, p.proconfig, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like '%bitim\_nuqson\_shartnoma\_%' or p.proname in ('_t2_shartnoma_kafolat_v1', 't2_bitim_eslatma_v1')))
select 'funksiyalar' as tekshiruv, count(*) = 10 and bool_and(prosecdef and proconfig is not null) as ok from f
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
        and has_function_privilege('service_role', oid, 'execute')), false) from f
union all
select 'ustunlar', count(*) = 7 from information_schema.columns where table_schema = 'public' and table_name = 't2_bitim_nuqson'
        and column_name in ('kompaniya_id', 'shartnoma_id', 'obyekt_id', 'aniqlangan_sana', 'asos_ref', 'yopish_ref', 'tuzatdi_actor_id')
union all
select 'qator yo bitimniki, yo shartnomaniki', count(*) = 2 and bool_and(convalidated) from pg_constraint
        where conrelid = 'public.t2_bitim_nuqson'::regclass and conname in ('t2_bitim_nuqson_egasi_ck', 't2_bitim_nuqson_asos_ck')
union all
select 'jadvalga to''g''ridan yozilmaydi', not has_table_privilege('anon', 'public.t2_bitim_nuqson', 'select') and not has_table_privilege('authenticated', 'public.t2_bitim_nuqson', 'select')
union all
select 'yozishda avval a''zolik va ruxsat', count(*) = 2 and bool_and(position('t2_actor_kompaniya_azo_tekshir(' in prosrc) between 1 and position('_yoza_v1(' in prosrc)
        and position('_yoza_v1(' in prosrc) < position('OPERATION_ID_KERAK' in prosrc))
  from f where proname in ('t2_bitim_nuqson_shartnoma_yoz_v1', 't2_bitim_nuqson_shartnoma_otish_v1');
