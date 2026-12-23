-- ACCEPTANCE 20270219120000_t2_taminot_nazorat_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi va yozilmaydi; ROLLBACK).
-- Raqamlar isboti (brauzer = server) — supabase/tests/taminot-nazorat-pglite.mjs: u sintetik qatorlar yaratadi, FAQAT bir martalik bazada; prodda HECH QACHON.
begin;
set transaction read only;

do $acc$
declare r record; v_n int;
begin
  for r in select f.nom::regprocedure as f from (values
      ('public.t2_kesh_pul_taminot_v1(bigint,bigint,text,bigint,integer)'), ('public.t2_kesh_pul_taminot_material_v1(bigint,bigint,text,text,bigint,jsonb)'),
      ('public.t2_kesh_pul_yopilgan_narx_v1(bigint,bigint,bigint)'), ('public.t2_kesh_pul_f2_narx_v1(bigint,bigint,bigint,text,jsonb)')) f(nom) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = 'v') then raise exception 'ACC 1: % definer/volatile emas', r.f; end if;
  end loop;
  select count(*) into v_n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_t2\_narx\_nazorat\_%';
  if v_n <> 19 then raise exception 'ACC 2: ichki funksiyalar % / 19', v_n; end if;
  for r in select p.oid, p.oid::regprocedure as f, p.proconfig, p.prosrc, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
              and (p.proname like '\_t2\_narx\_nazorat\_%' or p.proname in ('t2_kesh_pul_taminot_v1', 't2_kesh_pul_taminot_material_v1', 't2_kesh_pul_yopilgan_narx_v1', 't2_kesh_pul_f2_narx_v1')) loop
    if position('search_path=public, pg_temp' in coalesce(array_to_string(r.proconfig, ','), '')) = 0 then raise exception 'ACC 3: % search_path', r.f; end if;
    if not has_function_privilege('service_role', r.oid, 'execute') then raise exception 'ACC 4: % service_role grant yo''q', r.f; end if;
    if has_function_privilege('anon', r.oid, 'execute') or has_function_privilege('authenticated', r.oid, 'execute') then raise exception 'ACC 5: % anon/authenticated ga ochiq', r.f; end if;
    -- Ruxsat keshdan oldin tekshiriladi
    if r.proname like 't2\_kesh\_%' and (position('_t2_narx_nazorat_ruxsat_v1' in r.prosrc) = 0 or position('_t2_narx_nazorat_ruxsat_v1' in r.prosrc) > position('_t2_kesh_ol' in r.prosrc)) then
      raise exception 'ACC 6: % ruxsat keshdan keyin', r.f; end if;
  end loop;
  if not exists (select 1 from pg_collation c where c.collname = 't2_narx_tartib' and c.collnamespace = 'public'::regnamespace) then raise exception 'ACC 7: t2_narx_tartib yo''q'; end if;
end $acc$;

rollback;
