-- Acceptance: 20270212010000_t2_esf_kod_xotira_v1. Faqat o'qiydi.
do $$
begin
  if to_regclass('public.t2_esf_kod') is null then raise exception 'ACCEPT: t2_esf_kod jadvali yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_esf_kod'::regclass) then raise exception 'ACCEPT: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_esf_kod', 'select') or has_table_privilege('authenticated', 'public.t2_esf_kod', 'select') then raise exception 'ACCEPT: jadval ochiq'; end if;
  if to_regprocedure('public.t2_esf_kod_ol_v1(bigint,bigint,text[])') is null or to_regprocedure('public.t2_esf_kod_saqla_v1(bigint,bigint,jsonb,text)') is null then raise exception 'ACCEPT: RPC yoq'; end if;
  if has_function_privilege('anon', 'public.t2_esf_kod_saqla_v1(bigint,bigint,jsonb,text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_esf_kod_saqla_v1(bigint,bigint,jsonb,text)', 'execute')
     or has_function_privilege('anon', 'public.t2_esf_kod_ol_v1(bigint,bigint,text[])', 'execute')
     or has_function_privilege('authenticated', 'public.t2_esf_kod_ol_v1(bigint,bigint,text[])', 'execute') then raise exception 'ACCEPT: RPC ochiq'; end if;
  if not has_function_privilege('service_role', 'public.t2_esf_kod_saqla_v1(bigint,bigint,jsonb,text)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_esf_kod_ol_v1(bigint,bigint,text[])', 'execute') then raise exception 'ACCEPT: service_role huquqi yoq'; end if;
end $$;
