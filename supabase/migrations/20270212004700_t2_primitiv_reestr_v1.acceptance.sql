-- Qabul (migratsiyadan keyin, faqat o'qish): view bor va anon/authenticated ga yopiq; 2 funksiya SECURITY DEFINER, faqat service_role, versiya izohi.
-- Backfill migratsiya bilan ISHGA TUSHMAGAN (sukut dry_run). Ma'lumotli sinov: supabase/tests/ekotizim-asos-pglite.mjs.
do $$
declare f text; v_oid oid;
begin
  if to_regclass('public.t2_primitiv_v') is null then raise exception 'PRIMITIV: view yo''q'; end if;
  if has_table_privilege('anon', 'public.t2_primitiv_v', 'select') or has_table_privilege('authenticated', 'public.t2_primitiv_v', 'select') then
    raise exception 'PRIMITIV: view anon/authenticated ga ochiq';
  end if;
  foreach f in array array['public.t2_primitiv_hisob_v1(bigint)','public.t2_primitiv_backfill_v1(bigint,boolean,uuid)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'PRIMITIV: % yo''q', f; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef) then raise exception 'PRIMITIV: % SECURITY DEFINER emas', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'PRIMITIV: % anon/authenticated ochiq', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'PRIMITIV: % service_role yopiq', f; end if;
    if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'PRIMITIV: % versiya izohi yo''q', f; end if;
  end loop;
end $$;
