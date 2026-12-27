-- QABUL (faqat o'qish): 20270301180000. Har qator ok = true bo'lishi kerak.
select v.nom, v.ok from (values
  ('jadvallar va RLS', (select count(*) = 2 and bool_and(relrowsecurity) from pg_class where oid in (to_regclass('public.t2_bux_tolov_muddat'), to_regclass('public.t2_bux_topilma_yopish')))),
  ('jadvallar tashqariga yopiq', not has_table_privilege('anon', 'public.t2_bux_tolov_muddat', 'select') and not has_table_privilege('authenticated', 'public.t2_bux_topilma_yopish', 'select')),
  ('muddat yozish: faqat service_role', has_function_privilege('service_role', 'public.t2_bux_tolov_muddat_yoz_v1(bigint, bigint, bigint, date, uuid)', 'execute') and not has_function_privilege('anon', 'public.t2_bux_tolov_muddat_yoz_v1(bigint, bigint, bigint, date, uuid)', 'execute') and not has_function_privilege('authenticated', 'public.t2_bux_tolov_muddat_yoz_v1(bigint, bigint, bigint, date, uuid)', 'execute')),
  ('muddat o''qish: faqat service_role', has_function_privilege('service_role', 'public.t2_bux_tolov_muddat_v1(bigint, bigint, date)', 'execute') and not has_function_privilege('anon', 'public.t2_bux_tolov_muddat_v1(bigint, bigint, date)', 'execute')),
  ('yopish: faqat service_role', has_function_privilege('service_role', 'public.t2_bux_topilma_yopish_v1(bigint, bigint, text, text, text, uuid)', 'execute') and not has_function_privilege('authenticated', 'public.t2_bux_topilma_yopish_v1(bigint, bigint, text, text, text, uuid)', 'execute') and not has_function_privilege('anon', 'public.t2_bux_topilma_yopish_ol_v1(bigint, bigint)', 'execute'))
) as v(nom, ok);
