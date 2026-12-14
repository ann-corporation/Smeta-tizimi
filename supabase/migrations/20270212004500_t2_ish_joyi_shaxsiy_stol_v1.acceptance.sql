-- Qabul (migratsiyadan keyin, faqat o'qish): 2 funksiya bor, SECURITY DEFINER, faqat service_role, versiya izohi; stol o'qishi STABLE.
-- Ma'lumotli sinov (sintetik PGlite): supabase/tests/ekotizim-asos-pglite.mjs.
do $$
declare f text; v_oid oid;
begin
  foreach f in array array['public.t2_ish_joyi_shaxsiy_stol_v1(bigint)','public.t2_ish_joyi_shaxsiy_modul_v1(bigint,text,text,uuid)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'SHAXSIY-STOL: % yo''q', f; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef) then raise exception 'SHAXSIY-STOL: % SECURITY DEFINER emas', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'SHAXSIY-STOL: % anon/authenticated ochiq', f;
    end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'SHAXSIY-STOL: % service_role yopiq', f; end if;
    if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'SHAXSIY-STOL: % versiya izohi yo''q', f; end if;
  end loop;
  if not exists (select 1 from pg_proc where oid = to_regprocedure('public.t2_ish_joyi_shaxsiy_stol_v1(bigint)') and provolatile = 's') then
    raise exception 'SHAXSIY-STOL: stol o''qishi STABLE emas';
  end if;
end $$;
