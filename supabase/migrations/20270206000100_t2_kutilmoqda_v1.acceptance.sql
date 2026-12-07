-- Qabul (faqat o'qish): RPC bor, STABLE + SECURITY DEFINER, anon/authenticated yopiq, service_role ochiq, 'versiya:' izohi bor, indeks bor.
-- Ma'lumotli sinov: supabase/tests/kutilmoqda-pglite.mjs (sintetik PGlite).
do $$
declare v_oid oid := to_regprocedure('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)');
begin
  if v_oid is null then raise exception 'KUTILMOQDA: t2_kutilmoqda_v1 yo''q'; end if;
  if not exists (select 1 from pg_proc where oid = v_oid and provolatile = 's' and prosecdef) then
    raise exception 'KUTILMOQDA: STABLE + SECURITY DEFINER bo''lishi shart';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
    raise exception 'KUTILMOQDA: anon/authenticated ochiq';
  end if;
  if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'KUTILMOQDA: service_role yopiq'; end if;
  if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'KUTILMOQDA: versiya izohi yo''q'; end if;
  if to_regclass('public.t2_izoh_egasi_faol_idx') is null then raise exception 'KUTILMOQDA: indeks yo''q'; end if;
end $$;
