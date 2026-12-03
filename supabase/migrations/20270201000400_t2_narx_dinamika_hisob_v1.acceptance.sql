-- Acceptance (BEGIN..ROLLBACK, prodga ta'sir qilmaydi): jadvallar, RLS, grant, funksiyalar, triggerlar mavjud.
begin;
do $$ begin
  if to_regclass('public.t2_obyekt_narx_kesh') is null or to_regclass('public.t2_obyekt_narx_iflos') is null then raise exception 'ACC1: jadval yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_obyekt_narx_kesh'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.t2_obyekt_narx_iflos'::regclass) then raise exception 'ACC2: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_obyekt_narx_kesh', 'select') or has_table_privilege('authenticated', 'public.t2_obyekt_narx_kesh', 'select')
     or has_table_privilege('authenticated', 'public.t2_obyekt_narx_iflos', 'select') then raise exception 'ACC3: anon/authenticated kira oladi'; end if;
  if has_table_privilege('service_role', 'public.t2_obyekt_narx_kesh', 'insert') or has_table_privilege('service_role', 'public.t2_obyekt_narx_kesh', 'update') then
    raise exception 'ACC4: service_role keshga to''g''ridan yoza oladi (faqat funksiya)'; end if;
  if to_regprocedure('public.t2_narx_dinamika_v1(bigint,bigint,bigint,date,text,integer)') is null
     or to_regprocedure('public.t2_narx_dinamika_yangila_v1(bigint,bigint,bigint,date,boolean,date)') is null
     or to_regprocedure('public.t2_obyekt_narx_kesh_yangila_v1(integer,text,date)') is null then raise exception 'ACC5: funksiya yoq'; end if;
  if has_function_privilege('authenticated', 'public.t2_narx_dinamika_v1(bigint,bigint,bigint,date,text,integer)', 'execute')
     or has_function_privilege('anon', 'public.t2_narx_dinamika_yangila_v1(bigint,bigint,bigint,date,boolean,date)', 'execute')
     or has_function_privilege('service_role', 'public._t2_narx_dinamika_hisobla_v1(bigint,date,date,integer)', 'execute') then
    raise exception 'ACC6: huquq noto''g''ri'; end if;
  if (select count(*) from pg_trigger where tgname like 't2\_narx\_kesh\_%' and not tgisinternal) <> 23 then raise exception 'ACC7: trigger soni'; end if;
end $$;
rollback;
