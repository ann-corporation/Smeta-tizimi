-- Acceptance (faqat o'qish): 20270212002100_t2_ostatka_paket_tez_v1 qo'llangach. Raqamlarni o'zingiznikiga almashtiring.
-- 1) funksiya bor, work_mem funksiya darajasida (proconfig).
select proname, provolatile, proconfig from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_t2_ostatka_agg_v1', 't2_object_ostatka_paket_v1');
-- 2) INVARIANT (natija o'zgarmagan): qo'llashdan OLDIN paket natijasini saqlang, keyin solishtiring (jsonb tengligi kutiladi).
-- 3) vaqt: explain (analyze) select public.t2_object_ostatka_paket_v1(<kompaniya>, <actor>, (select array_agg(id order by id) from public.t2_obyekt where kompaniya_id = <kompaniya>)); -- < 2 s kutiladi
