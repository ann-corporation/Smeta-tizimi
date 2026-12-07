-- Acceptance 20270208001100 (faqat o'qish): yangi tana kafolat istisnosini o'z ichiga oladi, imzo o'zgarmagan, grant faqat service_role.
select 'ACC1' as t,
  position('kafolat_dalvo' in pg_get_functiondef(p.oid)) > 0 and pg_get_function_identity_arguments(p.oid) = 'p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_turi text, p_sarlavha text, p_matn text, p_muhimlik text, p_muddat date, p_obyekt_id bigint, p_joy text, p_operation_id uuid' as ok
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_tomon_murojaat_yarat_v1';
select 'ACC2' as t, not has_function_privilege('authenticated', 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', 'execute') as ok;
