-- ACCEPTANCE 20270216100000_t2_pul_va_zarar_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi/yozilmaydi; ROLLBACK).
-- Raqamlar isboti: supabase/tests/pul-va-zarar-pglite.mjs (docs/PUL_VA_ZARAR.md misoli).
begin;
set transaction read only;

do $acc$
declare r record; v_n int;
begin
  for r in select f.nom::regprocedure as f, f.tur from (values
      ('public._t2_pul_nazorat_ruxsat_v1(bigint,bigint)', 's'), ('public._t2_pul_nazorat_obyekt_v1(bigint)', 's'), ('public._t2_pul_nazorat_versiya_v1(bigint)', 's'),
      ('public.t2_pul_qotgan_v1(bigint,bigint)', 's'), ('public.t2_pul_zarar_v1(bigint,bigint)', 's'),
      ('public.t2_kesh_pul_qotgan_v1(bigint,bigint)', 'v'), ('public.t2_kesh_pul_zarar_v1(bigint,bigint)', 'v')) f(nom, tur) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char"
                     and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then
      raise exception 'ACC 1: % definer/volatile/search_path', r.f; end if;
    if not has_function_privilege('service_role', r.f::oid, 'execute') then raise exception 'ACC 2: % service_role grant yo''q', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then
      raise exception 'ACC 3: % anon/authenticated ga ochiq', r.f; end if;
  end loop;
  -- Ruxsat keshdan oldin tekshiriladi
  for r in select p.proname, p.prosrc from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_kesh_pul_qotgan_v1', 't2_kesh_pul_zarar_v1') loop
    if position('_t2_pul_nazorat_ruxsat_v1' in r.prosrc) = 0 or position('_t2_pul_nazorat_ruxsat_v1' in r.prosrc) > position('_t2_kesh_ol' in r.prosrc) then
      raise exception 'ACC 4: % ruxsat keshdan keyin', r.proname; end if;
  end loop;
  select count(*) into v_n from pg_trigger t where t.tgname in ('t2_hisob_oqim_insert', 't2_hisob_oqim_update', 't2_hisob_oqim_delete')
     and t.tgrelid in ('public.t2_ombor_narx_keyin'::regclass, 'public.t2_qarz_asos'::regclass, 'public.t2_sklad_harakat'::regclass);
  if v_n <> 9 then raise exception 'ACC 5: oqim triggerlari % / 9', v_n; end if;
end $acc$;

rollback;
