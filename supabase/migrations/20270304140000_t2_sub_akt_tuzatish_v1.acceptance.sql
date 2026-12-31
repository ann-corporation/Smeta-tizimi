-- Acceptance: har qator ok = true bo'lishi kerak (faqat o'qish).
select 'jadval yopiq (RLS, anon va authenticated o''qiy olmaydi)' as nom, (select c.relrowsecurity from pg_class c where c.oid = 'public.t2_sub_akt_tuzatish'::regclass)
         and not has_table_privilege('anon', 'public.t2_sub_akt_tuzatish', 'select') and not has_table_privilege('authenticated', 'public.t2_sub_akt_tuzatish', 'select') as ok
union all select 'bitta aktga bitta ochiq tuzatish', to_regclass('public.t2_sub_akt_tuzatish_ochiq_uq') is not null
union all select 'tuzatish akti o''zgarmas', exists (select 1 from pg_trigger where tgname = 't2_sub_tuzatish_qorovul' and tgrelid = 'public.t2_sub_akt_tuzatish'::regclass)
union all select 'tuzatilgan akt qabuldan qaytmaydi', exists (select 1 from pg_trigger where tgname = 't2_sub_tuzatish_akt_qorovul' and tgrelid = 'public.t2_sub_akt'::regclass)
union all select 'avans hisobi tuzatishni biladi', pg_get_functiondef('public._t2_sub_avans_zachet_v1(bigint,bigint)'::regprocedure) like '%_t2_sub_tuzatish_amal_v1%'
union all select 'ushlanma hisobi tuzatishni biladi', pg_get_functiondef('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)'::regprocedure) like '%_t2_sub_tuzatish_amal_v1%'
union all select 'hisob-kitob ekrani tuzatishni beradi', pg_get_functiondef('public.t2_sub_qamrov_hisob_kitob_v1(bigint,bigint,bigint)'::regprocedure) like '%_t2_sub_tuzatish_ol_v1%'
union all select 'kutilmoqda ro''yxatida tuzatish bor', pg_get_functiondef('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)'::regprocedure) like '%t2_sub_akt_tuzatish%'
union all select 'buxgalteriya jurnali tuzatishni biladi', pg_get_functiondef('public._t2_bux_kerak_v4(bigint,boolean,jsonb)'::regprocedure) like '%_t2_sub_tuzatish_bux_v1%'
union all select 'o''z tuzatishini tasdiqlash yopiq', pg_get_functiondef('public.t2_sub_akt_tuzatish_javob_v1(bigint,bigint,bigint,text,text)'::regprocedure) like '%_t2_sub_oz_tuzatish_rad_v1%'
union all select 'yozish faqat service_role', has_function_privilege('service_role', 'public.t2_sub_akt_tuzatish_yubor_v1(bigint,bigint,bigint,numeric,numeric,text,boolean,uuid)', 'execute')
         and not has_function_privilege('authenticated', 'public.t2_sub_akt_tuzatish_yubor_v1(bigint,bigint,bigint,numeric,numeric,text,boolean,uuid)', 'execute')
         and not has_function_privilege('anon', 'public.t2_sub_akt_tuzatish_javob_v1(bigint,bigint,bigint,text,text)', 'execute')
union all select 'ichki funksiyalar yopiq', not has_function_privilege('service_role', 'public._t2_sub_tuzatish_hisob_v1(bigint,bigint,numeric,numeric)', 'execute');
