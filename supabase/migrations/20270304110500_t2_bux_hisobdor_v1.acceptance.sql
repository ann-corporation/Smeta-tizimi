-- ACCEPTANCE 20270304110500_t2_bux_hisobdor_v1 (yengil: faqat katalog; ROLLBACK). Isbot: supabase/tests/hisobdor-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;
do $acc$
declare r record; t text;
begin
  foreach t in array array['public.t2_bux_hisobdor_hisobot', 'public.t2_bux_hisobdor_chek'] loop
    if to_regclass(t) is null or not (select relrowsecurity from pg_class where oid = to_regclass(t)) then raise exception 'ACC 0: % yo''q yoki RLS o''chiq', t; end if;
    if has_table_privilege('anon', t, 'select') or has_table_privilege('authenticated', t, 'select') or has_table_privilege('service_role', t, 'insert,update,delete') then raise exception 'ACC 1: % ochiq', t; end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_bux_kassa_order' and column_name = 'kadr_id') then raise exception 'ACC 2: orderda xodim ustuni yo''q'; end if;
  for r in select f.nom::regprocedure as f, f.tur, f.ochiq from (values ('public._t2_bux_hisobdor_kod_v1(bigint)', 's', false), ('public._t2_bux_hisobdor_qoldiq_v1(bigint,bigint)', 's', false),
      ('public.t2_bux_hisobdor_v1(bigint,bigint,bigint)', 's', true), ('public.t2_bux_hisobdor_yoz_v1(bigint,bigint,uuid,jsonb)', 'v', true)) f(nom, tur, ochiq) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char" and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then raise exception 'ACC 3: % sozlamasi', r.f; end if;
    if has_function_privilege('service_role', r.f::oid, 'execute') is distinct from r.ochiq or has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then raise exception 'ACC 4: % grant', r.f; end if;
  end loop;
  if exists (select 1 from (select distinct kompaniya_id from public.t2_bux_hisob) z where not exists (select 1 from public.t2_bux_hisob h where h.kompaniya_id = z.kompaniya_id and h.kod = '4230')) then raise exception 'ACC 5: 4230 hisob rejasida yo''q'; end if;
  if position('BUX_HISOBDOR_4230_V1' in pg_get_functiondef('public._t2_bux_hisob_seed(bigint)'::regprocedure)) = 0 then raise exception 'ACC 6: seed'; end if;
end $acc$;
rollback;
