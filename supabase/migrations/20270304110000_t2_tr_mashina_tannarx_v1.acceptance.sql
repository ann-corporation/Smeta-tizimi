-- ACCEPTANCE 20270304110000_t2_tr_mashina_tannarx_v1 (yengil: faqat katalog; biznes qatori o'qilmaydi va yozilmaydi; ROLLBACK).
-- Raqamlar isboti: supabase/tests/mashina-tannarx-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;
do $acc$
declare r record;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_texnika_ijara_akt' and column_name = 'xarajat_id') then raise exception 'ACC 0: xarajat_id ustuni yo''q'; end if;
  for r in select f.nom::regprocedure as f, f.tur, f.ochiq from (values ('public._t2_tr_mashina_hujjat_v1(bigint,bigint[])', 's', false), ('public._t2_texnika_akt_xarajat_v1(bigint,bigint)', 'v', false),
      ('public.t2_tr_mashina_tannarx_v1(bigint,bigint,bigint)', 's', true), ('public.t2_tr_mashina_xarajat_v1(bigint,bigint,uuid,jsonb)', 'v', true)) f(nom, tur, ochiq) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char" and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then
      raise exception 'ACC 1: % definer/volatile/search_path', r.f; end if;
    if has_function_privilege('service_role', r.f::oid, 'execute') is distinct from r.ochiq then raise exception 'ACC 2: % service_role', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then raise exception 'ACC 3: % ochiq', r.f; end if;
  end loop;
  -- Xarajat faqat mavjud yozuvchi orqali yoziladi; o'qish hech narsa yozmaydi
  if (select p.prosrc from pg_proc p where p.oid = 'public.t2_tr_mashina_xarajat_v1(bigint,bigint,uuid,jsonb)'::regprocedure) ~* '(insert\s+into|update|delete\s+from)\s+public\.t2_xarajat' then raise exception 'ACC 4: xarajat jadvaliga to''g''ridan-to''g''ri yozish'; end if;
  if (select p.prosrc from pg_proc p where p.oid = 'public.t2_tr_mashina_tannarx_v1(bigint,bigint,bigint)'::regprocedure) ~* '(insert\s+into|update|delete\s+from)\s+public\.' then raise exception 'ACC 5: o''qish funksiyasi yozyapti'; end if;
end $acc$;
rollback;
