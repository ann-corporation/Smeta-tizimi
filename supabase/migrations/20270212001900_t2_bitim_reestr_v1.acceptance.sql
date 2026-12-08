-- Qabul (migratsiyadan keyin, faqat o'qish): jadvallar + RLS, katalog 4 tur, RPC lar STABLE/SECURITY DEFINER, faqat service_role, versiya izohi.
-- Ma'lumotli sinov: supabase/tests/bitim-reestr-pglite.mjs (sintetik PGlite; ko'rinish qoidasi isboti).
do $$
declare f text; v_oid oid; t text;
begin
  foreach t in array array['t2_bitim_turi','t2_bitim_kirish_usul','t2_bitim','t2_bitim_tomon','t2_obyekt_pasport'] loop
    if to_regclass('public.' || t) is null then raise exception 'BITIM: % yo''q', t; end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || t)) then raise exception 'BITIM: % RLS yoqilmagan', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then
      raise exception 'BITIM: % anon/authenticated ga ochiq', t;
    end if;
  end loop;
  if (select count(*) from public.t2_bitim_turi where faol and kalit in ('pudrat','subpudrat','yetkazib_berish','laboratoriya')) <> 4 then
    raise exception 'BITIM: katalogda 4 tur yo''q';
  end if;
  if not exists (select 1 from public.t2_bitim_kirish_usul where kalit = 'sms' and not faol) then raise exception 'BITIM: sms o''rni yo''q'; end if;
  foreach f in array array['public.t2_bitim_royxat_v1(bigint,bigint,bigint)','public.t2_bitim_ol_v1(bigint,bigint,bigint)',
                           'public.t2_obyekt_pasport_v1(bigint,bigint,bigint)','public.t2_bitim_backfill_v1(bigint,bigint,boolean,uuid)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'BITIM: % yo''q', f; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef) then raise exception 'BITIM: % SECURITY DEFINER emas', f; end if;
    if f not like '%backfill%' and not exists (select 1 from pg_proc where oid = v_oid and provolatile = 's') then raise exception 'BITIM: % STABLE emas', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'BITIM: % anon/authenticated ochiq', f;
    end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'BITIM: % service_role yopiq', f; end if;
    if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'BITIM: % versiya izohi yo''q', f; end if;
  end loop;
  -- Backfill migratsiya bilan ishga tushmagan (reestr bo'sh bo'lishi kerak, egasi tasdig'igacha).
  if exists (select 1 from public.t2_bitim) then raise notice 'BITIM: reestrda qatorlar bor (backfill qo''lda yurgan)'; end if;
end $$;
