-- Acceptance: har qator ok = true bo'lishi kerak (faqat o'qish).
select 'eski yagona indeks yo''q' as nom, to_regclass('public.t2_sub_topshiriq_qator_ildiz_faol_uq') is null as ok
union all select 'oyna indeksi', to_regclass('public.t2_sub_topshiriq_oyna_idx') is not null
union all select 'zanjir qorovuli', exists (select 1 from pg_trigger where tgname = 't2_sub_oyna_zanjir_qorovul' and tgrelid = 'public.t2_sub_topshiriq'::regclass)
union all select 'qurishda halqa tekshiruvi', pg_get_functiondef('public._t2_sub_qamrov_qur_v1(bigint,bigint,bigint,text,jsonb,jsonb,jsonb,bigint,boolean)'::regprocedure) like '%_t2_sub_oyna_zanjir_xato_v1%'
union all select 'qo''shimcha kelishuvda pastki hajm', pg_get_functiondef('public.t2_sub_qamrov_qk_javob_v1(bigint,bigint,bigint,integer,text,text)'::regprocedure) like '%_t2_sub_qk_pastga_v1%'
union all select 'ulgurji summa smeta puliga mutanosib', pg_get_functiondef('public.t2_sub_topshir_v1(bigint,bigint,bigint,bigint,jsonb,bigint,bigint,numeric,numeric)'::regprocedure) like '%_t2_sub_ish_smeta_v1%'
union all select 'subpudratchi avansi aktdan ayiriladi', pg_get_functiondef('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)'::regprocedure) like '%_t2_sub_avans_zachet_v1%'
             and pg_get_functiondef('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)'::regprocedure) not like '%KREDITOR_DARAJA_MOS_EMAS%'
union all select 'foiz almashsa qabul qilingan akt muhrlanadi', exists (select 1 from pg_trigger where tgname = 't2_sub_foiz_muhr' and tgrelid = 'public.t2_shartnoma'::regclass)
union all select 'avans ayirmasi qabulda muhrlanadi', exists (select 1 from pg_trigger where tgname = 't2_sub_akt_qabul_muhr' and tgrelid = 'public.t2_sub_akt'::regclass)
union all select 'qabul qilingan har aktning vaqti bor', not exists (select 1 from public.t2_sub_akt where holat = 'qabul' and muhr_vaqt is null)
union all select 'buxgalteriya hamma subpudrat aktini oladi', pg_get_functiondef('public._t2_tolov_zanjir_sub_aktlar_v1(bigint,bigint,bigint,bigint)'::regprocedure) like '%kelgan_toliq%'
union all select 'subpudratchi prorabiga narx yopiq', pg_get_functiondef('public.t2_sub_ishlarim_v1(bigint,bigint)'::regprocedure) like '%_t2_sub_pul_korinadi_v1%'
union all select 'o''z subpudrat aktini qabul qilish yopiq', pg_get_functiondef('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)'::regprocedure) like '%_t2_sub_oz_akt_rad_v1%'
union all select 'ichki funksiyalar yopiq', not has_function_privilege('anon', 'public._t2_sub_oyna_zanjir_xato_v1(bigint,bigint,bigint)', 'execute')
             and not has_function_privilege('authenticated', 'public._t2_sub_qk_pastga_v1(bigint,jsonb,boolean)', 'execute')
union all select 'o''qish faqat service_role', not has_function_privilege('authenticated', 'public.t2_sub_zanjir_v1(bigint,bigint,bigint)', 'execute')
             and has_function_privilege('service_role', 'public.t2_sub_zanjir_v1(bigint,bigint,bigint)', 'execute')
union all select 'zanjirda halqa yo''q', not exists (select 1 from public.t2_sub_qamrov a join public.t2_sub_qamrov b on b.obyekt_id = a.oyna_obyekt_id where b.sub_kompaniya_id = a.kompaniya_id and b.holat = 'imzolangan');
