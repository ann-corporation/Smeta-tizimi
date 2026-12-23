-- ACCEPTANCE: 20270219160000_t2_logistika_markaz_v1 (faqat o'qiydi, qator yozmaydi; migratsiyadan keyin).
do $a$
declare f text; t text;
begin
  foreach f in array array['public.t2_lg_joylar_ol_v1(bigint,bigint,jsonb)', 'public.t2_lg_joy_saqla_v1(bigint,bigint,uuid,jsonb)', 'public.t2_lg_bekat_saqla_v1(bigint,bigint,uuid,jsonb)',
    'public.t2_lg_bekat_ol_v1(bigint,jsonb)', 'public.t2_lg_bekat_tartib_v1(bigint,uuid,jsonb)', 'public.t2_lg_bekat_belgi_v1(bigint,uuid,jsonb)', 'public.t2_lg_qadam_joy_v1(bigint,uuid,jsonb)',
    'public.t2_lg_kerak_saqla_v1(bigint,bigint,uuid,jsonb)', 'public.t2_lg_doska_v1(bigint,bigint,jsonb)'] loop
    if to_regprocedure(f) is null then raise exception 'FAIL funksiya yoq: %', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'FAIL ochiq ruxsat: %', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'FAIL service_role: %', f; end if;
    if not (select prosecdef from pg_proc where oid = f::regprocedure) then raise exception 'FAIL security definer: %', f; end if;
    if not exists (select 1 from pg_proc p, unnest(p.proconfig) c where p.oid = f::regprocedure and c like 'search_path=%') then raise exception 'FAIL search_path: %', f; end if;
  end loop;
  foreach t in array array['t2_lg_joy', 't2_lg_bekat', 't2_lg_qadam_joy'] loop
    if to_regclass('public.' || t) is null then raise exception 'FAIL jadval yoq: %', t; end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'FAIL RLS: %', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception 'FAIL jadval ochiq: %', t; end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_yuk' and column_name = 'kerak_vaqt') then raise exception 'FAIL kerak_vaqt'; end if;
  if position('narx' in pg_get_functiondef('public.t2_lg_doska_v1(bigint,bigint,jsonb)'::regprocedure)) > 0 then raise exception 'FAIL doskada pul maydoni'; end if;
  raise notice 'OK 20270219160000';
end $a$;
