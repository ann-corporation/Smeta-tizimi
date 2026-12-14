-- Qabul sinovi (faqat o'qish): har qator ok=true bo'lishi kerak.
select 'jadval bor' as t, to_regclass('public.t2_royxat_manba') is not null as ok;
select 'RLS yoqilgan' as t, c.relrowsecurity as ok from pg_class c where c.oid = 'public.t2_royxat_manba'::regclass;
select 'jadval anon/authenticated yopiq' as t, not has_table_privilege('anon', 'public.t2_royxat_manba', 'select') and not has_table_privilege('authenticated', 'public.t2_royxat_manba', 'select') as ok;
select 'yoz funksiyasi bor' as t, to_regprocedure('public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)') is not null as ok;
select 'o''qish funksiyasi bor' as t, to_regprocedure('public.t2_boshqaruv_manba_v1(bigint,integer,integer)') is not null as ok;
select 'authenticated/anon yopiq' as t, not has_function_privilege('authenticated', 'public.t2_boshqaruv_manba_v1(bigint,integer,integer)', 'execute')
  and not has_function_privilege('anon', 'public.t2_boshqaruv_manba_v1(bigint,integer,integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)', 'execute') as ok;
select 'service_role ochiq' as t, has_function_privilege('service_role', 'public.t2_boshqaruv_manba_v1(bigint,integer,integer)', 'execute')
  and has_function_privilege('service_role', 'public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)', 'execute') as ok;
select 'security definer' as t, bool_and(p.prosecdef) as ok from pg_proc p where p.oid in ('public.t2_boshqaruv_manba_v1(bigint,integer,integer)'::regprocedure, 'public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)'::regprocedure);
select 'o''qish stable' as t, p.provolatile = 's' as ok from pg_proc p where p.oid = 'public.t2_boshqaruv_manba_v1(bigint,integer,integer)'::regprocedure;
