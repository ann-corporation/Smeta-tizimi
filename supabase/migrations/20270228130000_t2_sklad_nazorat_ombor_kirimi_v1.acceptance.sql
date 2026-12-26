-- 20270228130000_t2_sklad_nazorat_ombor_kirimi_v1 tekshiruvi: faqat o'qiydi, har qator ok = true bo'lishi kerak.
with f as (
  select p.proname, p.prosrc, p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_sklad_kirish_nazorat_yoz_v1', '_t2_sklad_kirish_rad_qorovul')
)
select 'yoz: ombor kirimi qabul qilinadi' as tekshiruv, coalesce(bool_or(prosrc like '%x.obyekt_id is null%' and prosrc like '%t2_sklad_mustaqil%'), false) as ok from f where proname = 't2_sklad_kirish_nazorat_yoz_v1'
union all
select 'yoz: boshqa obyekt ombori rad etiladi', coalesce(bool_or(prosrc like '%b.obyekt_id <> p_obyekt_id%'), false) from f where proname = 't2_sklad_kirish_nazorat_yoz_v1'
union all
select 'qorovul: faqat obyekt kirimidagi rad bloklaydi', coalesce(bool_or(prosrc like '%h.obyekt_id = new.obyekt_id%'), false) from f where proname = '_t2_sklad_kirish_rad_qorovul'
union all
select 'yoz: anon/authenticated chaqira olmaydi, service_role chaqiradi', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')), false) from f where proname = 't2_sklad_kirish_nazorat_yoz_v1';
