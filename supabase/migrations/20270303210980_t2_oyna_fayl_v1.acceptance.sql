-- Har qator ok = true bo'lishi kerak (faqat o'qish).
select f as nom, pg_get_functiondef(p.oid) ~ '_t2_hm_(yopiq_obyekt|oyna_belgi)_v1|narx:' as ok
  from unnest(array['_t2_hm_ozi_yopiq_v1', '_t2_hm_kalit_yopiq_v1', '_t2_hujjat_yopiq_v1', '_t2_hm_fayl_yopiq_v1', '_t2_hm_yopiq_v1', '_t2_hm_daraja_v1', '_t2_hujjat_azo_ochiq_v1', '_t2_hm_taqdim_yopiq_v1']) f
  join pg_proc p on p.proname = f and p.pronamespace = 'public'::regnamespace
union all select 'ichki funksiyalar yopiq', not has_function_privilege('authenticated', 'public._t2_hm_oyna_belgi_v1(bigint,bigint)', 'execute');
