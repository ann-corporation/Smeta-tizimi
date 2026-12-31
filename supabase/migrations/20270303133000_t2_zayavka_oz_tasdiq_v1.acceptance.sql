-- Acceptance 20270303133000: migratsiyadan keyin, BITTA tranzaksiya, ROLLBACK. Ma'lumotga tegmaydi. Xulqi — supabase/tests/zayavka-oz-tasdiq-pglite.mjs da.
begin;
do $$
declare n int; f text := 'public._t2_zayavka_oz_tasdiq_v1(bigint,text,text)';
begin
  if to_regprocedure(f) is null then raise exception '% yo''q', f; end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ichki tekshiruv ochiq'; end if;
  if not has_function_privilege('service_role', f, 'execute') then raise exception 'service_role chaqira olmaydi'; end if;
  if not (select prosecdef and provolatile = 's' from pg_proc where oid = f::regprocedure) then raise exception 'SECURITY DEFINER/STABLE emas'; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname in ('t2_procurement_request_transition', 't2_zayavka_tasdiq_v1', 't2_zayavka_navbatim_v1') and prosrc like '%_t2_zayavka_oz_tasdiq_v1%';
  if n <> 3 then raise exception 'o''z so''rovi tekshiruvi 3 o''rniga % funksiyada', n; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_erp_amal' and prosrc like '%_t2_zayavka_kishi_v1(p_kim)%' and prosrc not like '%requested_by%';
  if n <> 1 then raise exception 't2_erp_amal so''rovchini payload''dan oladi'; end if;
  if has_function_privilege('anon', 'public._t2_zayavka_kishi_v1(text)', 'execute') or has_function_privilege('authenticated', 'public._t2_zayavka_kishi_v1(text)', 'execute') then raise exception 'kishi funksiyasi ochiq'; end if;
  if public._t2_zayavka_oz_tasdiq_v1(0, 'actor:0', 'actor:0')->>'nomalum' is distinct from 'true' then raise exception 'noma''lum odam o''tib ketdi'; end if;
  raise notice 'o''z so''rovini tasdiqlash qoidasi -- OK';
end $$;
rollback;
