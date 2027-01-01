-- ACCEPTANCE 20270304110200_t2_tr_shina_v1 (yengil: faqat katalog; ROLLBACK). Isbot: supabase/tests/shina-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;
do $acc$
declare r record; t text;
begin
  foreach t in array array['public.t2_tr_shina', 'public.t2_tr_shina_joy'] loop
    if to_regclass(t) is null or not (select relrowsecurity from pg_class where oid = to_regclass(t)) then raise exception 'ACC 0: % yo''q yoki RLS o''chiq', t; end if;
    if has_table_privilege('anon', t, 'select') or has_table_privilege('authenticated', t, 'select') or has_table_privilege('service_role', t, 'insert,update,delete') then raise exception 'ACC 1: % ochiq', t; end if;
    if exists (select 1 from information_schema.columns c where 'public.' || c.table_name = t and c.column_name ~ '(narx|summa|pul)') then raise exception 'ACC 2: % da pul ustuni', t; end if;
  end loop;
  for r in select f.nom::regprocedure as f, f.tur, f.ochiq from (values ('public._t2_tr_shina_chiqim_v1(bigint,bigint,bigint)', 's', false),
      ('public.t2_tr_shina_ol_v1(bigint,bigint,text,jsonb)', 's', true), ('public.t2_tr_shina_yoz_v1(bigint,bigint,uuid,jsonb)', 'v', true)) f(nom, tur, ochiq) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char" and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then raise exception 'ACC 3: %', r.f; end if;
    if has_function_privilege('service_role', r.f::oid, 'execute') is distinct from r.ochiq or has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then raise exception 'ACC 4: % huquqi', r.f; end if;
  end loop;
end $acc$;
rollback;
