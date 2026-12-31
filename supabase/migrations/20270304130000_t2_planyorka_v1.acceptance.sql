-- 20270304130000 acceptance: faqat o'qiydi.
do $$
declare f record; n integer := 0;
begin
  if (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('t2_planyorka', 't2_planyorka_tomon', 't2_planyorka_band') and relrowsecurity) <> 3 then
    raise exception 'jadval yoki RLS yo''q'; end if;
  if exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name like 't2\_planyorka%' and grantee in ('anon', 'authenticated', 'PUBLIC')) then
    raise exception 'jadval brauzerga ochiq'; end if;
  for f in select p.oid, p.proname, p.prosecdef from pg_proc p where p.pronamespace = 'public'::regnamespace
            and (p.proname like 't2\_planyorka%' or p.proname like '\_t2\_planyorka%' or p.proname in ('t2_kutilmoqda_v1', '_t2_kutilmoqda_planyorkasiz_v1')) loop
    n := n + 1;
    if has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute') then raise exception '% brauzerga ochiq', f.proname; end if;
    if not has_function_privilege('service_role', f.oid, 'execute') then raise exception '% service_role ga yopiq', f.proname; end if;
  end loop;
  if n < 14 then raise exception 'funksiya yetishmaydi: %', n; end if;
  if position('_t2_kutilmoqda_planyorkasiz_v1' in pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure)) = 0 then raise exception 'kutilmoqda qobig''i yo''q'; end if;
end $$;
