-- ACCEPTANCE 20270303150400_t2_f2_qator_farq_ogoh_v1: hamma qator ok = true bo'lishi shart (faqat o'qiydi).
select 'ichki funksiya bor va yopiq' as nom, count(*)::int as tekshirilgan, count(*) = 1 and bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')) as ok
  from pg_proc where oid = to_regprocedure('public._t2_f2_qator_farq_v1(bigint)')
union all select 'ikkala tasdiq yo''li aytadi', count(*)::int, count(*) = 2 from pg_proc where oid in (to_regproc('public.t2_akt_lifecycle_transition_v1'), to_regproc('public._t2_akt_tasdiqlash_yadro_v1')) and position('_t2_f2_qator_farq_v1' in prosrc) > 0
-- Hali tasdiqlanmagan qaysi F-2 da farqli qator bor: soni ma'lumot uchun, xato emas.
union all select 'farqli qatori bor qoralama F-2 (soni)', count(*)::int, true from public.t2_akt a where a.tur = 'f2' and a.holat = 'qoralama' and public._t2_f2_qator_farq_v1(a.id) is not null
order by 1;
