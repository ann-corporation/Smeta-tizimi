-- 20270303164000 t2_aosr_ijro_reja_v1 - qabul tekshiruvi (faqat o'qish; har qator ok=true bo'lishi kerak). Ma'lumotga tegmaydi.
select 'jadvallar_rls' as tekshiruv, count(*) = 3 and bool_and(c.relrowsecurity) as ok
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('t2_aosr_ijro_ppr', 't2_aosr_ijro_ppr_ish', 't2_aosr_ijro_nuqta')
union all
select 'funksiyalar', count(*) = 10 and bool_and(p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=public%')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('_t2_aosr_ijro_matn_v1', '_t2_aosr_ijro_takror_v1', '_t2_aosr_ijro_ish_begona_v1', '_t2_aosr_ijro_dalil_v1', 't2_aosr_ijro_ppr_yoz_v1',
   't2_aosr_ijro_nuqta_yoz_v1', 't2_aosr_ijro_reja_royxat_v1', 't2_obyekt_ruxsat_saqla_v1', 't2_obyekt_ruxsat_saqla_v2', 't2_obyekt_ruxsat_royxat_v1')
union all
select 'faqat_service_role', bool_and(not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute'))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and (p.proname in ('t2_aosr_ijro_ppr_yoz_v1', 't2_aosr_ijro_nuqta_yoz_v1', 't2_aosr_ijro_reja_royxat_v1') or p.proname like '%t2_obyekt_ruxsat_%')
union all
select 'jadvalga_togridan_yozilmaydi', bool_and(not has_table_privilege(r, 'public.' || x, 'insert') and not has_table_privilege(r, 'public.' || x, 'update') and not has_table_privilege(r, 'public.' || x, 'delete'))
  from unnest(array['t2_aosr_ijro_ppr', 't2_aosr_ijro_ppr_ish', 't2_aosr_ijro_nuqta']) x cross join unnest(array['anon', 'authenticated', 'service_role']) r
union all
select 'oqish_stable', p.provolatile = 's' from pg_proc p where p.oid = to_regprocedure('public.t2_aosr_ijro_reja_royxat_v1(bigint,bigint,bigint)')
union all
select 'ppr_zanjirda_bitta_amaldagi', to_regclass('public.t2_aosr_ijro_ppr_amalda_uq') is not null
  and not exists (select 1 from public.t2_aosr_ijro_ppr where holat = 'tasdiqlangan' group by coalesce(zanjir_id, id) having count(*) > 1)
  and not exists (select 1 from public.t2_aosr_ijro_ppr where amal_tugash < amal_boshi)
union all
select 'ruxsat_ariza_sana', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_obyekt_ruxsat' and column_name = 'ariza_sana' and data_type = 'date')
union all
select 'mavjud_ruxsat_yozuvlari_buzilmadi', not exists (select 1 from public.t2_obyekt_ruxsat where ariza_sana is not null and sana is not null and ariza_sana > sana);
