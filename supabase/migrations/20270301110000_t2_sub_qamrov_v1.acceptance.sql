-- Acceptance 20270301110000: faqat o'qiydi, har qator (nom, ok); hammasi true bo'lishi shart.
select 'jadvallar RLS bilan' as nom, (select count(*) = 2 and bool_and(c.relrowsecurity) from pg_class c where c.oid in ('public.t2_sub_qamrov'::regclass, 'public.t2_sub_qamrov_versiya'::regclass)) as ok
union all select 'jadvallar anon/authenticated ga yopiq', not (has_table_privilege('anon', 'public.t2_sub_qamrov', 'select') or has_table_privilege('authenticated', 'public.t2_sub_qamrov', 'select')
  or has_table_privilege('authenticated', 'public.t2_sub_qamrov_versiya', 'select'))
union all select 'RPC faqat service_role', (select count(*) = 8 and bool_and(has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
    and not has_function_privilege('anon', p.oid, 'execute') and p.prosecdef and p.proconfig::text like '%search_path%')
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_sub_qamrov_saqla_v1', 't2_sub_qamrov_yubor_v1', 't2_sub_qamrov_javob_v1', 't2_sub_qamrov_bekor_v1',
    't2_sub_qamrov_royxat_v1', 't2_sub_qamrov_tafsilot_v1', 't2_sub_qamrov_hisob_v1', 't2_sub_f2_yubor_v1'))
union all select 'ichki funksiyalar to''g''ridan chaqirilmaydi', (select bool_and(not has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_smeta_sub_oyna_qator_v1', '_t2_sub_oyna_yarat_v1', '_t2_sub_qamrov_qur_v1'))
union all select 'qator yagonaligi (qator, SP)', to_regclass('public.t2_sub_topshiriq_qator_sub_faol_uq') is not null and to_regclass('public.t2_sub_topshiriq_qator_faol_uq') is null
union all select 'qorovul triggerlari', (select count(*) = 2 from pg_trigger where tgname in ('t2_sub_topshiriq_qamrov_qorovul', 't2_sub_akt_qator_f2_qorovul') and not tgisinternal)
union all select 'qaror: F-2 jami va qator nazorati', pg_get_functiondef('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)'::regprocedure) like '%F2_BEKOR%'
  and pg_get_functiondef('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)'::regprocedure) like '%t3.qator_id = t.qator_id%'
union all select 'yuborish/ro''yxat/to''lov F-2 jamini o''qiydi', (select bool_and(pg_get_functiondef(f::regprocedure) like '%summa_qqs_siz%') from unnest(array[
  'public.t2_sub_akt_yubor_v1(bigint,bigint,bigint,text,uuid)', 'public.t2_sub_akt_royxat_v1(bigint,bigint,text)', 'public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', 'public._t2_sub_tolov_asos(bigint,bigint)']) f)
union all select 'rahbar faqat oyna yaratishda obyekt ochadi', pg_get_functiondef('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)'::regprocedure) like '%_t2_sub_oyna_yarat_v1%'
union all select 'qator bo''yicha ajratma smeta hajmidan oshmagan', not exists (select 1 from public.t2_sub_topshiriq t join public.t2_qator q on q.id = t.qator_id
  where t.holat = 'faol' and q.hajm is not null and exists (select 1 from public.t2_sub_topshiriq x where x.qator_id = t.qator_id and x.qamrov_id is not null) group by t.qator_id, q.hajm having sum(t.hajm) > q.hajm + 0.000001);
