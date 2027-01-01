-- 20270303205500 - qabul tekshiruvi (faqat o'qiydi)
select 'so''ralmagan natija sharti uch joyda' as tekshiruv,
  position('_t2_lab_aosr_majburiy_v1' in pg_get_functiondef('public._t2_lab_aosr_holat(bigint)'::regprocedure)) > 0
  and position('_t2_lab_aosr_majburiy_v1' in pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure)) > 0
  and position('_t2_lab_protokol_rad_v1' in pg_get_functiondef('public._t2_lab_aosr_ula(bigint,bigint)'::regprocedure)) > 0 as ok
union all select 'o''zgargan protokol qayta topshiriladi', position('_t2_lab_protokol_ozgardi_v1' in pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure)) > 0
union all select 'qaror trigeri', exists (select 1 from pg_trigger where tgname = 't2_lab_tashabbus_qaror' and tgrelid = 'public.t2_tomon_taqdim'::regclass and tgenabled = 'O')
union all select 'anon va authenticated yopiq', not has_function_privilege('anon', 'public._t2_lab_aosr_majburiy_v1(bigint,text)', 'execute') and not has_function_privilege('authenticated', 'public._t2_lab_protokol_ozgardi_v1(bigint,bigint)', 'execute') and not has_function_privilege('authenticated', 'public._t2_lab_tashabbus_qaror_v1()', 'execute')
  and not has_function_privilege('authenticated', 'public._t2_tomon_taqdim_eskirdi_v1(bigint,bigint,bigint,text)', 'execute') and not has_function_privilege('authenticated', 'public._t2_tomon_murojaat_akt_v1(bigint,bigint,bigint)', 'execute')
union all select 'eski so''ralmagan «mos emas» yozuv yo''q (bo''lsa: predpisaniyasi aktda qolgan, qo''lda ko''riladi)', not exists (
  select 1 from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.predpisaniya_id and m.holat in ('qoralama', 'ochiq', 'bajarildi') and m.aosr_id is not null
   where s.tashabbus and public._t2_lab_aosr_majburiy_v1(s.murojaat_id, s.natija) is null and not public._t2_lab_protokol_rad_v1(s.taqdim_id));
