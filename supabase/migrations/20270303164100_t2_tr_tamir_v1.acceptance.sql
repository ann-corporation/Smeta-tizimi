-- 20270303164100_t2_tr_tamir_v1 tekshiruvi: faqat o'qiydi, har qator ok = true bo'lishi kerak.
with f as (
  select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_tr_tamir_yoz_v1', 't2_tr_tamir_ol_v1', '_t2_tr_tamir_id_v1', '_t2_tr_to_mezon_v1', '_t2_tr_to_muddat_v1', '_t2_tr_korsatkich_v1',
     '_t2_tr_hisoblagich_kotar_v1', '_t2_tr_hisoblagich_qaytar_v1', '_t2_tr_tamir_karta_v1', '_t2_tr_tamir_chiqim_v1', '_t2_tr_tamir_json_v1', '_t2_tr_tamir_doira_v1', '_t2_tr_to_qoidalar_v1')
), t as (
  select c.oid, c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in ('t2_tr_to_qoida', 't2_tr_to_yozuv', 't2_tr_tamir', 't2_tr_tamir_qism', 't2_tr_hisoblagich')
)
select 'ikki ochiq va o''n bir ichki funksiya bor' as tekshiruv, count(*) filter (where proname like 't2%') = 2 and count(*) filter (where proname like '\_%') = 11 as ok from f
union all
select 'ochiq funksiyalar security definer, search_path qotirilgan, faqat service_role',
  coalesce(bool_and(prosecdef and proconfig::text like '%search_path%' and has_function_privilege('service_role', oid, 'execute') and not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')), false)
  from f where proname like 't2%'
union all
select 'ichki funksiyalar tashqaridan chaqirilmaydi', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and not has_function_privilege('service_role', oid, 'execute')), false)
  from f where proname like '\_%'
union all
select 'besh jadval: RLS yoqilgan, anon/authenticated ko''rmaydi, service_role to''g''ridan yozmaydi',
  count(*) = 5 and coalesce(bool_and(relrowsecurity and not has_table_privilege('anon', oid, 'select') and not has_table_privilege('authenticated', oid, 'select')
    and has_table_privilege('service_role', oid, 'select') and not has_table_privilege('service_role', oid, 'insert') and not has_table_privilege('service_role', oid, 'update') and not has_table_privilege('service_role', oid, 'delete')), false) from t
union all
select 'pul ustuni yo''q', not exists (select 1 from pg_attribute a join t on t.oid = a.attrelid where a.attnum > 0 and not a.attisdropped and a.attname ~ '(narx|summa|xarajat|tannarx)')
union all
select 'muddat hisobi: 250 soat oraliq, oxirgi 1000, hozir 1251 - otgan; ko''rsatkich yo''q - nomalum',
  public._t2_tr_to_muddat_v1(null, 250, null, null, 20, null, date '2027-01-10', null, 1000, null, 1251, date '2027-03-01')->>'holat' = 'otgan'
  and public._t2_tr_to_muddat_v1(null, 250, null, null, 20, null, date '2027-01-10', null, 1000, null, null, date '2027-03-01')->>'holat' = 'nomalum';
