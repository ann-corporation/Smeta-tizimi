-- ACCEPTANCE 20270219180000_t2_tannarx_server_v1 (yengil: faqat katalog; biznes qatori o'qilmaydi va yozilmaydi, sintetik qator yaratilmaydi; ROLLBACK).
-- Raqamlar isboti: supabase/tests/tannarx-server-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;

do $acc$
declare r record;
begin
  for r in select f.nom::regprocedure as f, f.tur, f.ochiq from (values
      ('public._t2_narx_dalil_v1(bigint,text,text)', 's', false), ('public.t2_kesh_pul_taminotchi_dalil_v1(bigint,bigint,text)', 'v', true), ('public.t2_kesh_pul_chiqim_narx_v1(bigint,bigint,bigint)', 'v', true)) f(nom, tur, ochiq) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char"
                     and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then raise exception 'ACC 1: % definer/volatile/search_path', r.f; end if;
    if r.ochiq and not has_function_privilege('service_role', r.f::oid, 'execute') then raise exception 'ACC 2: % service_role grant yo''q', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then raise exception 'ACC 3: % ochiq', r.f; end if;
  end loop;
  for r in select p.proname, p.prosrc from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_kesh_pul_taminotchi_dalil_v1', 't2_kesh_pul_chiqim_narx_v1') loop
    if position('_t2_narx_nazorat_ruxsat_v1' in r.prosrc) = 0 or position('_t2_narx_nazorat_ruxsat_v1' in r.prosrc) > position('_t2_kesh_ol' in r.prosrc) then raise exception 'ACC 4: % ruxsat keshdan keyin', r.proname; end if;
    if r.prosrc ~* '(insert\s+into|update|delete\s+from)\s+public\.' then raise exception 'ACC 5: % jadvalga yozyapti', r.proname; end if;
  end loop;
end $acc$;

rollback;