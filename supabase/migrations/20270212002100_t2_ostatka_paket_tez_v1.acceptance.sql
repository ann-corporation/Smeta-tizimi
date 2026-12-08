-- Acceptance (faqat o'qish): 20270212002100_t2_ostatka_paket_tez_v1 qo'llangach. Raqamlarni o'zingiznikiga almashtiring.
-- 1) yangi yadro bor, work_mem funksiya darajasida.
select proname, provolatile, proconfig from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_t2_ostatka_agg_v1', '_t2_ostatka_agg_tez_v1', 't2_object_ostatka_paket_v1');
-- 2) INVARIANT: eski va yangi yadro natijasi aynan bir xil (0 qator farq kutiladi).
-- with ids as (select array_agg(id order by id) a from public.t2_obyekt where kompaniya_id = <kompaniya>)
-- select (select count(*) from (select * from public._t2_ostatka_agg_v1(<kompaniya>, (select a from ids)) except select * from public._t2_ostatka_agg_tez_v1(<kompaniya>, (select a from ids))) x) as eski_minus_yangi,
--        (select count(*) from (select * from public._t2_ostatka_agg_tez_v1(<kompaniya>, (select a from ids)) except select * from public._t2_ostatka_agg_v1(<kompaniya>, (select a from ids))) y) as yangi_minus_eski;
-- 3) vaqt: explain (analyze) select public.t2_object_ostatka_paket_v1(<kompaniya>, <actor>, (select array_agg(id) from public.t2_obyekt where kompaniya_id = <kompaniya>)); -- < 2 s kutiladi
