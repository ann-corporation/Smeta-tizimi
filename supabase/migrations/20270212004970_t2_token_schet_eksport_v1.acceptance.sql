-- Qabul: t2_token_schet_eksport_v1 (jadvallar, RLS, ruxsat, bitta rekvizit qatori, yopiq funksiyalar).
do $$
declare f text;
begin
  if to_regclass('public.t2_token_schet') is null or to_regclass('public.t2_token_platforma_rekvizit') is null or to_regclass('public.t2_kompaniya_eksport_log') is null then raise exception 'ACCEPT: jadval yoq'; end if;
  if not (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_token_schet'::regclass, 'public.t2_token_platforma_rekvizit'::regclass, 'public.t2_kompaniya_eksport_log'::regclass)) then raise exception 'ACCEPT: RLS yoq'; end if;
  if has_table_privilege('authenticated', 'public.t2_token_schet', 'select') or has_table_privilege('anon', 'public.t2_token_platforma_rekvizit', 'select') then raise exception 'ACCEPT: jadval ochiq'; end if;
  if (select count(*) from public.t2_token_platforma_rekvizit) <> 1 then raise exception 'ACCEPT: rekvizit qatori bitta bolishi kerak'; end if;
  foreach f in array array['public.t2_token_schet_yarat_v1(bigint,bigint,text,uuid)', 'public.t2_token_schet_holat_v1(bigint,bigint,text,text,uuid)', 'public.t2_kompaniya_eksport_boshla_v1(bigint,bigint,uuid)'] loop
    if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then raise exception 'ACCEPT: funksiya ochiq %', f; end if;
  end loop;
end $$;
