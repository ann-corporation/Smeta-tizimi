-- Acceptance 20270301220000: faqat tekshiradi (yozmaydi). 6 qator qaytadi; bittasi false bo'lsa exception.
create temporary table if not exists t2_acc_20270301220000 (nom text, ok boolean);
truncate t2_acc_20270301220000;
insert into t2_acc_20270301220000
  select 'ustun t2_lab_namuna.oraliq', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_lab_namuna' and column_name = 'oraliq')
  union all select 'yoshli talab kaliti qabul qilinadi', position('@(' in pg_get_functiondef('public.t2_lab_sozlama_saqla_v1(bigint,bigint,jsonb,text,integer)'::regprocedure)) > 0
  union all select 'tafsilot namuna qaytaradi', position('''namuna'', s.namuna' in pg_get_functiondef('public.t2_lab_sorov_tafsilot_v1(bigint,bigint,bigint)'::regprocedure)) > 0
  union all select 'qaytarish triggeri va predpisaniya matni', exists (select 1 from pg_trigger where tgname = 't2_lab_taqdim_holat' and not tgisinternal)
    and position('O‘lchangan: ' in pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure)) > 0
  union all select 'anon bajara olmaydi', not has_function_privilege('anon', 'public.t2_lab_sorov_tafsilot_v1(bigint,bigint,bigint)', 'execute')
  union all select 'service_role bajaradi', has_function_privilege('service_role', 'public.t2_lab_namuna_yoz_v1(bigint,bigint,jsonb,uuid)', 'execute');
do $$
declare xato text;
begin
  select string_agg(nom, '; ') into xato from t2_acc_20270301220000 where ok is not true;
  if xato is not null then raise exception 'ACCEPTANCE_RAD: %', xato; end if;
end $$;
select nom, ok from t2_acc_20270301220000 order by nom;
