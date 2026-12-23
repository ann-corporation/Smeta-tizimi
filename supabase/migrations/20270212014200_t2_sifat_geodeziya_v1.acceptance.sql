-- 20270212014200_t2_sifat_geodeziya_v1 - qabul tekshiruvi (faqat o'qish; har qator ok=true bo'lishi kerak). Ma'lumotga tegmaydi.
select 'jadvallar_rls' as tekshiruv, bool_and(c.relrowsecurity) as ok
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('t2_sklad_kirish_nazorat', 't2_aosr_ijro_sxema', 't2_aosr_ijro_geodez') and c.relkind = 'r'
having count(*) = 3
union all
select 'funksiyalar_bor', count(*) = 12
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_sklad_kirish_nazorat_yoz_v1', 't2_sklad_kirish_nazorat_yop_v1', 't2_sklad_kirish_nazorat_royxat_v1',
   '_t2_sklad_kirish_rad_qorovul', '_t2_aosr_ijro_chetlanish', '_t2_aosr_ijro_nuqtalar', '_t2_aosr_ijro_imzochilar', '_t2_aosr_ijro_bog_tekshir',
   't2_aosr_ijro_sxema_yoz_v1', 't2_aosr_ijro_geodez_yoz_v1', 't2_aosr_ijro_bekor_v1', 't2_aosr_ijro_royxat_v1')
union all
select 'security_definer_search_path', bool_and(p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=public%')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and (p.proname like 't2_sklad_kirish_nazorat_%' or p.proname like 't2_aosr_ijro_%' or p.proname like '_t2_aosr_ijro_%' or p.proname = '_t2_sklad_kirish_rad_qorovul')
union all
select 'faqat_service_role', bool_and(not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
                                      and has_function_privilege('service_role', p.oid, 'execute'))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and (p.proname like 't2_sklad_kirish_nazorat_%' or p.proname like 't2_aosr_ijro_%')
union all
select 'rad_qorovul_kechiktirilgan', exists (select 1 from pg_trigger t where t.tgname = 't2_sklad_kirish_rad_qorovul' and t.tgdeferrable and t.tginitdeferred)
union all
select 'jadval_toghridan_yopiq', not has_table_privilege('authenticated', 'public.t2_sklad_kirish_nazorat', 'select')
                             and not has_table_privilege('anon', 'public.t2_aosr_ijro_sxema', 'select')
                             and not has_table_privilege('authenticated', 'public.t2_aosr_ijro_geodez', 'insert')
union all
select 'chetlanish_hisob', (public._t2_aosr_ijro_chetlanish('[{"nom":"a","loyiha":"10","haqiqiy":"12","dopusk_minus":"5","dopusk_plus":"2"},{"nom":"b","loyiha":"10","haqiqiy":"12.0001","dopusk_minus":"5","dopusk_plus":"2"}]'::jsonb)
                              -> 0 ->> 'ichida') = 'true'
  and (public._t2_aosr_ijro_chetlanish('[{"nom":"b","loyiha":"10","haqiqiy":"12.0001","dopusk_plus":"2"}]'::jsonb) -> 0 ->> 'ichida') = 'false'
union all
select 'nuqta_hisob', (public._t2_aosr_ijro_nuqtalar('[{"nom":"A1","x_l":"100","y_l":"200","x_h":"100.003","y_h":"200.004"}]'::jsonb, 'razbivka', 5, null) -> 0 ->> 'ichida') = 'true'
  and (public._t2_aosr_ijro_nuqtalar('[{"nom":"A1","x_l":"100","y_l":"200","x_h":"100.003","y_h":"200.0041"}]'::jsonb, 'razbivka', 5, null) -> 0 ->> 'ichida') = 'false';
