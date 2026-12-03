-- 20270203000800 acceptance (BEGIN..ROLLBACK, ma'lumot yozmaydi): migratsiyadan keyin ishga tushiring.
begin;
do $$
declare f text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_tomon_murojaat' and column_name = 'aosr_id') then raise exception 'ACC1 aosr_id ustuni yo''q'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_tomon_murojaat' and column_name = 'taqdim_id') then raise exception 'ACC2 taqdim_id ustuni yo''q'; end if;
  foreach f in array array['t2_f2_aosr_qamrov_v1', 't2_aosr_dalil_v1', 't2_aosr_remark_yoz_v1', 't2_aosr_qayta_yubor_v1', 't2_aosr_remarklar_v1', 't2_nazorat_aosr_stol_v1'] loop
    if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f) then raise exception 'ACC3 % yo''q', f; end if;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f
               and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then raise exception 'ACC4 % anon/authenticated ga ochiq', f; end if;
  end loop;
  if position('AOSR_REMARK_OCHIQ' in pg_get_functiondef('public._t2_aosr_tasdiq_qorovul()'::regprocedure)) = 0 then raise exception 'ACC5 qorovul yangilanmagan'; end if;
end $$;
rollback;
