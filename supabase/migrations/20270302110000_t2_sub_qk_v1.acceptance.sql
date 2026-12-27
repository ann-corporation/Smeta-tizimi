-- Acceptance: har qator ok = true bo'lishi kerak.
select 'ustun bp_xarajat' as nom, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_sub_qamrov' and column_name = 'bp_xarajat') as ok
union all select 'funksiyalar (11)', (select count(*) = 11 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
  and p.proname in ('_t2_sub_qk_tekshir_v1','_t2_sub_qk_xato_v1','t2_smeta_sub_oyna_ozgartir_v1','t2_sub_qamrov_qk_yubor_v1','t2_sub_qamrov_qk_javob_v1',
    't2_sub_qamrov_hisob_kitob_v1','t2_sub_qamrov_rekvizit_v1','t2_sub_qamrov_muddat_v1','t2_sub_qamrov_xarajat_v1','t2_sub_qamrov_shartnoma_v1','_t2_bux_tolov_muddat_manba_yoz_v1'))
union all select 'anon/authenticated chaqira olmaydi', not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) r(rol) where s.nspname = 'public' and (p.proname like 't2\_sub\_qamrov\_qk%' or p.proname in
    ('t2_sub_qamrov_hisob_kitob_v1','t2_sub_qamrov_rekvizit_v1','t2_sub_qamrov_muddat_v1','t2_sub_qamrov_xarajat_v1','t2_sub_qamrov_shartnoma_v1','t2_smeta_sub_oyna_ozgartir_v1'))
  and has_function_privilege(r.rol, p.oid, 'execute'))
union all select 'service_role yozish funksiyasini chaqiradi', has_function_privilege('service_role', 'public.t2_sub_qamrov_qk_yubor_v1(bigint,bigint,bigint,integer,jsonb,jsonb,text,uuid)', 'execute')
union all select 'oyna yozuvchisi faqat ichki', not has_function_privilege('service_role', 'public.t2_smeta_sub_oyna_ozgartir_v1(bigint,bigint,jsonb,jsonb,jsonb,jsonb)', 'execute');
