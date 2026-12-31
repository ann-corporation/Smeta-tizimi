-- 20270303205300 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['_t2_obyekt_prorabmi_v1(bigint,bigint)', '_t2_obyekt_prorab_yozgani_v1(bigint,uuid)', '_t2_obyekt_prorabniki_v1(bigint,bigint,bigint)', '_t2_obyekt_dala_odami_v1(bigint,bigint)', '_t2_obyekt_dala_odamlari_v1(bigint,bigint,bigint)', 't2_obyekt_odam_biriktir_v1(bigint,bigint,uuid,bigint,bigint,boolean)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and p.proconfig::text like '%search_path%') then raise exception 'security definer / search_path: %', f; end if;
  end loop;
  if position('/*POB*/' in pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure)) = 0 then raise exception 'POB yamog''i yo''q'; end if;
end $$;
select 'prorab_odam_v1 OK' as holat;
