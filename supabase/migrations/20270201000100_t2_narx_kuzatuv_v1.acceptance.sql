-- Acceptance (BEGIN..ROLLBACK, prodga ta'sir qilmaydi): jadval, RLS, grant, funksiyalar mavjud.
begin;
do $$ begin
  if to_regclass('public.t2_narx_kuzatuv') is null or to_regclass('public.t2_narx_davr') is null then raise exception 'ACC1: jadval yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_narx_kuzatuv'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.t2_narx_davr'::regclass) then raise exception 'ACC2: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_narx_kuzatuv', 'select') or has_table_privilege('authenticated', 'public.t2_narx_kuzatuv', 'select')
     or has_table_privilege('authenticated', 'public.t2_narx_davr', 'select') then raise exception 'ACC3: anon/authenticated jadvalga kira oladi'; end if;
  if has_table_privilege('service_role', 'public.t2_narx_kuzatuv', 'insert') or has_table_privilege('service_role', 'public.t2_narx_kuzatuv', 'delete') then
    raise exception 'ACC4: service_role jadvalga to''g''ridan yoza oladi (faqat RPC)'; end if;
  if to_regprocedure('public.t2_narx_joriy_v1(bigint,text,text,text,text,date,bigint,text,numeric,date,integer)') is null
     or to_regprocedure('public.t2_narx_kuzatuv_yoz_v1(bigint,bigint,uuid,text,text,text,text,text,date,numeric,text,numeric,text,bigint,jsonb,text,date)') is null then
    raise exception 'ACC5: funksiya yoq'; end if;
  if has_function_privilege('authenticated', 'public.t2_narx_joriy_v1(bigint,text,text,text,text,date,bigint,text,numeric,date,integer)', 'execute')
     or has_function_privilege('anon', 'public.t2_narx_kuzatuv_yoz_v1(bigint,bigint,uuid,text,text,text,text,text,date,numeric,text,numeric,text,bigint,jsonb,text,date)', 'execute') then
    raise exception 'ACC6: anon/authenticated funksiyani chaqira oladi'; end if;
end $$;
rollback;
