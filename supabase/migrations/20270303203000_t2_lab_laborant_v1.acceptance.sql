-- ACCEPTANCE 20270303203000: hamma qator ok = true bo'lishi shart (faqat o'qiydi).
with f(imzo) as (values ('t2_lab_oz_obyektlar_v1(bigint,bigint)'), ('t2_lab_namuna_ol_v1(bigint,bigint,jsonb,uuid)'),
  ('t2_lab_oz_protokol_v1(bigint,bigint,bigint,text,bigint,integer,bigint,bigint,jsonb,bigint[],uuid)'), ('t2_lab_aosr_ilova_v1(bigint,bigint,bigint)'),
  ('t2_lab_aosr_ilova_yoz_v1(bigint,bigint,bigint,bigint,text,uuid)'), ('_t2_lab_aosr_ula(bigint,bigint)'), ('_t2_lab_aosr_moslik(bigint,bigint)'), ('_t2_lab_aosr_sabab(bigint,bigint)'), ('_t2_lab_namuna_sana(bigint)'),
  ('_t2_lab_varaq_royxat(text,bigint[],bigint)'), ('_t2_lab_talab_ozgardi(bigint,bigint,text,jsonb,text)'), ('t2_lab_sozlama_saqla_v1(bigint,bigint,jsonb,text,integer)'), ('_t2_tomon_lab_fayl_biriktir_v1(bigint,bigint,bigint)'), ('_t2_lab_aosr_ula_trg()'), ('_t2_lab_aosr_bogla(bigint,bigint,bigint,text)'),
  ('t2_lab_sorov_royxat_v1(bigint,bigint,text,text,bigint,bigint,integer)'), ('t2_lab_sorov_tafsilot_v1(bigint,bigint,bigint)'), ('t2_lab_beton_fakt_v1(bigint,bigint)'), ('t2_lab_ish_v1(bigint,bigint)'))
select 'funksiyalar bor' as nom, bool_and(to_regprocedure('public.' || imzo) is not null) as ok from f
union all select 'faqat service_role', bool_and(not has_function_privilege('anon', 'public.' || imzo, 'execute') and not has_function_privilege('authenticated', 'public.' || imzo, 'execute')
                                              and has_function_privilege('service_role', 'public.' || imzo, 'execute')) from f
union all select 'security definer', bool_and((select p.prosecdef from pg_proc p where p.oid = ('public.' || imzo)::regprocedure)) from f
union all select 'laborant protokol yozadi, so''rov yubormaydi', public._t2_lab_rol_ok('laborant', 'natija') and not public._t2_lab_rol_ok('laborant', 'sorov')
union all select 'boshqa rollar o''zgarmadi', not public._t2_lab_rol_ok('prorab', 'natija') and not public._t2_lab_rol_ok('usta', 'natija') and public._t2_lab_rol_ok('inspektor', 'natija') and public._t2_lab_rol_ok('pto', 'sorov')
union all select 'talabni laborant o''zgartirmaydi, PTO o''zgartiradi', not public._t2_lab_rol_ok('laborant', 'talab') and public._t2_lab_rol_ok('pto', 'talab') and public._t2_lab_rol_ok('inspektor', 'talab') and not public._t2_lab_rol_ok('prorab', 'talab')
union all select 'varaqlar: tartib saqlanadi, almashtirilgan birinchi fayl eski varaqlarni bekor qiladi', public._t2_lab_varaqlar('5', array[5,3,9]::bigint[]) = array[5,3,9]::bigint[] and public._t2_lab_varaqlar('7', array[5,3]::bigint[]) = array[7]::bigint[] and public._t2_lab_varaqlar(null, '{}') = '{}'::bigint[]
union all select 'varaqlar hamma o''quvchida', (select count(*) from (values ('t2_nazorat_aosr_korik_v1'), ('t2_nazorat_qabul_v1'), ('t2_tomon_hujjat_ol_v1')) z(n) join pg_proc p on p.proname = z.n where p.prosrc like '%_t2_lab_varaq%') = 3
  and exists (select 1 from information_schema.columns where table_name = 't2_lab_protokol_reestr' and column_name = 'varaqlar')
union all select 'hisob himoyasi natija funksiyasida', position('lab_laborant_v1' in pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure)) > 0
union all select 'laboratoriya shabloni: faqat lab_sorov', (select array_agg(s.resurs) from public.t2_tomon_grant_shablon s where s.qabul_rol = 'laboratoriya' and s.faol) = array['lab_sorov']
union all select 'triggerlar', (select count(*) from pg_trigger where tgname in ('t2_lab_aosr_ula_sorov_trg', 't2_lab_aosr_ula_bog_trg', 't2_lab_aosr_ula_davr_trg') and not tgisinternal) = 3
union all select 'versiya auditi: laboratoriya funksiyalari toza', not exists (select 1 from public.t2_versiya_xabardorlik_audit_v1() v where to_jsonb(v)->>'nom' like '%lab%');
