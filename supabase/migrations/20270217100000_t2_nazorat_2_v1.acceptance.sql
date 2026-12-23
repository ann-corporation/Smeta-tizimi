-- ACCEPTANCE 20270217100000_t2_nazorat_2_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi/yozilmaydi; ROLLBACK).
-- Raqamlar isboti: supabase/tests/nazorat-2-pglite.mjs (docs/NAZORAT_2.md misollari).
begin;
set transaction read only;

do $acc$
declare r record;
begin
  for r in select f.nom::regprocedure as f, f.tur from (values
      ('public._t2_pul_material_v1(bigint)', 's'), ('public._t2_pul_nazorat2_versiya_v1(bigint,text,text)', 's'),
      ('public.t2_pul_kechikish_v1(bigint,bigint)', 's'), ('public.t2_pul_material_farq_v1(bigint,bigint)', 's'), ('public.t2_pul_oy_kerak_v1(bigint,bigint,jsonb,bigint[])', 's'),
      ('public.t2_kesh_pul_kechikish_v1(bigint,bigint)', 'v'), ('public.t2_kesh_pul_material_farq_v1(bigint,bigint)', 'v'),
      ('public.t2_kesh_pul_oy_kerak_v1(bigint,bigint,jsonb,bigint[])', 'v'), ('public.t2_kesh_pul_grafik_v1(bigint,bigint)', 'v')) f(nom, tur) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char"
                     and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then
      raise exception 'ACC 1: % definer/volatile/search_path', r.f; end if;
    if not has_function_privilege('service_role', r.f::oid, 'execute') then raise exception 'ACC 2: % service_role grant yo''q', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then
      raise exception 'ACC 3: % anon/authenticated ga ochiq', r.f; end if;
  end loop;
  -- Ruxsat keshdan oldin tekshiriladi
  for r in select p.proname, p.prosrc from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('t2_kesh_pul_kechikish_v1', 't2_kesh_pul_material_farq_v1', 't2_kesh_pul_oy_kerak_v1', 't2_kesh_pul_grafik_v1') loop
    if position('_t2_pul_nazorat_ruxsat_v1' in r.prosrc) = 0 or position('_t2_pul_nazorat_ruxsat_v1' in r.prosrc) > position('_t2_kesh_ol' in r.prosrc) then
      raise exception 'ACC 4: % ruxsat keshdan keyin', r.proname; end if;
  end loop;
  -- Bog'liq manbalar bor
  for r in select x.nom from (values ('public.t2_topshiriq'), ('public.t2_tomon_murojaat'), ('public.t2_hujjat_zanjir'), ('public.t2_hujjat_zanjir_qadam'), ('public.t2_tomon_taqdim'),
      ('public.t2_m29_tasdiq'), ('public.t2_sklad_mjsh'), ('public.t2_erp_taminot'), ('public.t2_zayavka_xarid'), ('public.t2_ombor_lugat'), ('public.t2_narx_kuzatuv'),
      ('public.t2_grafik_sozlama')) x(nom) loop
    if to_regclass(r.nom) is null then raise exception 'ACC 5: % yo''q', r.nom; end if;
  end loop;
end $acc$;

rollback;
