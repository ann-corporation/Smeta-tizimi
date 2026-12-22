-- Acceptance: 20270212011400_t2_esf_webhook_v1. Faqat o'qiydi (yozmaydi).
do $$
begin
  if to_regclass('public.t2_esf_hodisa') is null then raise exception 'ACCEPT: t2_esf_hodisa jadvali yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_esf_hodisa'::regclass) then raise exception 'ACCEPT: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_esf_hodisa', 'select') or has_table_privilege('authenticated', 'public.t2_esf_hodisa', 'select') then raise exception 'ACCEPT: jadval ochiq'; end if;
  if to_regprocedure('public.t2_esf_webhook_qabul_v1(text,text,text,text,text)') is null then raise exception 'ACCEPT: RPC yoq'; end if;
  if has_function_privilege('anon', 'public.t2_esf_webhook_qabul_v1(text,text,text,text,text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_esf_webhook_qabul_v1(text,text,text,text,text)', 'execute') then raise exception 'ACCEPT: RPC ochiq'; end if;
  if not has_function_privilege('service_role', 'public.t2_esf_webhook_qabul_v1(text,text,text,text,text)', 'execute') then raise exception 'ACCEPT: service_role huquqi yoq'; end if;
  if to_regclass('public.t2_forma3_esf_tashqi_id_idx') is null then raise exception 'ACCEPT: indeks yoq'; end if;
end $$;
