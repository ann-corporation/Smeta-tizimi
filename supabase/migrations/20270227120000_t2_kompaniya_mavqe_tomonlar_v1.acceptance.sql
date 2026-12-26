-- QABUL (faqat o'qish): 20270227120000. Har qator ok = true bo'lishi kerak.
select v.nom, v.ok from (values
  ('cheklov yangi tomonlarni qabul qiladi', coalesce((select bool_and(position(x in pg_get_constraintdef(c.oid)) > 0) from pg_constraint c, unnest(array['laboratoriya','texnadzor','yetkazuvchi','subpudratchi','zakazchik','bosh_pudratchi']) x where c.conname = 't2_kompaniya_mavqe_check' and c.conrelid = 'public.t2_kompaniya'::regclass), false)),
  ('funksiya yangi tomonlarni qabul qiladi', coalesce((select bool_and(position('''laboratoriya'',''texnadzor'')' in pg_get_functiondef(p.oid)) > 0) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_kompaniya_yangila_v1'), false)),
  ('funksiya faqat service_role', coalesce((select bool_and(has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_kompaniya_yangila_v1'), false))
) as v(nom, ok);
