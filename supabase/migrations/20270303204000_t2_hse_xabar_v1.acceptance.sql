-- 20270303204000 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; t text; begin
  foreach f in array array['t2_hse_xabarlar_v1(bigint,bigint,bigint)', 't2_hse_xabar_yoz_v1(bigint,bigint,uuid,bigint,text,text,jsonb)', 't2_hse_hodisa_foto_v1(bigint,bigint,uuid,bigint,bigint)',
    't2_ishchi_xabarlarim_v1(bigint,bigint,jsonb)', 't2_ishchi_kun_xato_v1(bigint,bigint,uuid,jsonb)', '_t2_hr_kun_xabar_ok_v1(bigint,bigint,bigint)',
    '_t2_hse_boshqaruv_v1(bigint,bigint)', '_t2_hse_shaxsiy_v1(bigint,bigint)', '_t2_hse_hodisa_ochiq_v1(bigint,bigint,bigint)',
    't2_hr_kun_xabarlar_v1(bigint,bigint,jsonb)', 't2_hr_kun_xabar_yop_v1(bigint,bigint,uuid,jsonb)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and p.proconfig::text like '%search_path%') then raise exception 'security definer / search_path: %', f; end if;
  end loop;
  foreach t in array array['t2_hse_xabar', 't2_hse_hodisa_foto', 't2_hr_kun_xabar'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'RLS o''chiq: %', t; end if;
    if has_table_privilege('service_role', 'public.' || t, 'insert') or has_table_privilege('service_role', 'public.' || t, 'update') or has_table_privilege('anon', 'public.' || t, 'select') then raise exception 'jadval ochiq: %', t; end if;
  end loop;
end $$;
select 'hse_xabar_v1 OK' as holat;
