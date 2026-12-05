-- Qabul sinovi (faqat o'qish): har qator ok=true bo'lishi kerak.
select 'funksiya bor' as t, to_regprocedure('public.t2_boshqaruv_hujjat_daromad_v1(bigint,date,date)') is not null as ok;
select 'authenticated yopiq' as t, not has_function_privilege('authenticated', 'public.t2_boshqaruv_hujjat_daromad_v1(bigint,date,date)', 'execute') as ok;
select 'anon yopiq' as t, not has_function_privilege('anon', 'public.t2_boshqaruv_hujjat_daromad_v1(bigint,date,date)', 'execute') as ok;
select 'service_role ochiq' as t, has_function_privilege('service_role', 'public.t2_boshqaruv_hujjat_daromad_v1(bigint,date,date)', 'execute') as ok;
select 'security definer + stable' as t, p.prosecdef and p.provolatile = 's' as ok from pg_proc p where p.oid = 'public.t2_boshqaruv_hujjat_daromad_v1(bigint,date,date)'::regprocedure;
