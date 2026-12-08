-- Acceptance (faqat o'qish): 20270211000100_t2_ostatka_paket_v1 qo'llangach. Obyekt/kompaniya raqamlarini o'zingiznikiga almashtiring.
-- 1) funksiyalar bor.
select proname, provolatile from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_t2_ostatka_agg_v1', 't2_object_ostatka_paket_v1');
-- 2) INVARIANT: paket.ustamasiz = t2_object_financials_v1.ostatka.known (ta'rif o'zgarmagan); ustamali >= ustamasiz kutiladi (ustama qo'shilgan).
-- select o->>'obyekt_id', o->'paket'->>'ustamasiz', o->'paket'->>'ustamali', o->'paket'->>'qqs_bilan'
--   from jsonb_array_elements(public.t2_object_ostatka_paket_v1(<kompaniya>, <actor>, array[<obyekt>]::bigint[])->'objects') o;
-- select o->'ostatka'->>'known' from jsonb_array_elements(public.t2_object_financials_v1(<kompaniya>, <actor>, array[<obyekt>]::bigint[])->'objects') o;
