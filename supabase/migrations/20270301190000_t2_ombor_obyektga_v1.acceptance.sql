-- 20270301190000 tekshiruvi: faqat o'qiydi, har qator ok = true bo'lishi kerak.
with f as (
  select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_ombor_obyektga_yoz_v1','_t2_ombor_obyektga_tuzat_v1','t2_ombor_chiqim_v1','t2_ombor_tuzat_v1')
)
select 'to''rt funksiya bor (har biri bitta)' as tekshiruv, count(*) = 4 as ok from f
union all
select 'anon/authenticated chaqira olmaydi', count(*) = 4 and coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')), false) from f
union all
select 'service_role: yozish/chiqim/tuzat bor, ichki yordamchi yo''q', count(*) = 4 and coalesce(bool_and(has_function_privilege('service_role', oid, 'execute') = (proname <> '_t2_ombor_obyektga_tuzat_v1')), false) from f
union all
select 'chiqim obyektli holatda ko''chirishga yo''naltiradi', coalesce(bool_and(position('t2_ombor_obyektga_yoz_v1' in pg_get_functiondef(oid)) > 0), false) from f where proname = 't2_ombor_chiqim_v1'
union all
select 'tuzat juft teskarini chaqiradi', coalesce(bool_and(position('_t2_ombor_obyektga_tuzat_v1' in pg_get_functiondef(oid)) > 0), false) from f where proname = 't2_ombor_tuzat_v1'
union all
select 'zayavka oldingi holati ustuni bor', count(*) = 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_sklad_harakat' and column_name = 'zayavka_oldingi_holat'
union all
select 'belgi trigger yoqilgan', count(*) = 1 from pg_trigger where tgname = 't2_sklad_zayavka_holat_belgi' and not tgisinternal and tgenabled <> 'D'
union all
select 'zayavka qaytarish oldingi holatni o''qiydi', count(*) = 1 and coalesce(bool_and(position('zayavka_oldingi_holat' in pg_get_functiondef(p.oid)) > 0 and not has_function_privilege('authenticated', p.oid, 'execute')), false) from pg_proc p where p.proname = 't2_ombor_zayavka_qaytar_v1' and p.pronamespace = 'public'::regnamespace;
