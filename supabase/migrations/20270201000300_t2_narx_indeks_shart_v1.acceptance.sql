-- Acceptance (BEGIN..ROLLBACK, prodga ta'sir qilmaydi): jadval, RLS, grant, funksiyalar, F1 tutashuvi almashgan.
begin;
do $$ begin
  if to_regclass('public.t2_narx_indeks') is null or to_regclass('public.t2_shartnoma_narx_shart') is null then raise exception 'ACC1: jadval yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_narx_indeks'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.t2_shartnoma_narx_shart'::regclass) then raise exception 'ACC2: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_narx_indeks', 'select') or has_table_privilege('authenticated', 'public.t2_narx_indeks', 'select')
     or has_table_privilege('authenticated', 'public.t2_shartnoma_narx_shart', 'select') then raise exception 'ACC3: anon/authenticated jadvalga kira oladi'; end if;
  if has_table_privilege('service_role', 'public.t2_narx_indeks', 'insert') or has_table_privilege('service_role', 'public.t2_shartnoma_narx_shart', 'update') then
    raise exception 'ACC4: service_role jadvalga to''g''ridan yoza oladi (faqat RPC)'; end if;
  if to_regprocedure('public.t2_narx_indeks_yoz_v1(bigint,bigint,uuid,jsonb)') is null
     or to_regprocedure('public.t2_shartnoma_narx_shart_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)') is null
     or to_regprocedure('public.t2_narx_indeks_koef_info_v1(bigint,text,text,date,date)') is null then raise exception 'ACC5: funksiya yoq'; end if;
  if has_function_privilege('authenticated', 'public.t2_narx_indeks_yoz_v1(bigint,bigint,uuid,jsonb)', 'execute')
     or has_function_privilege('anon', 'public._t2_narx_indeks_koef_v1(bigint,text,text,date,date)', 'execute') then raise exception 'ACC6: anon/authenticated funksiyani chaqira oladi'; end if;
  if pg_get_functiondef('public._t2_narx_indeks_koef_v1(bigint,text,text,date,date)'::regprocedure) !~ 'koef_info' then raise exception 'ACC7: F1 tutashuvi almashmagan'; end if;
end $$;
rollback;
