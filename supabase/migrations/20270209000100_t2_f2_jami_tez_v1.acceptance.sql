-- Acceptance (faqat o'qish): 20270209000100_t2_f2_jami_tez_v1 qo'llangach.
-- 1) atributlar: ikkala funksiya plpgsql, stable, custom reja.
select p.proname, l.lanname, p.provolatile, p.proconfig
  from pg_proc p join pg_language l on l.oid = p.prolang
 where p.pronamespace = 'public'::regnamespace and p.proname in ('_t2_summa_agg_v1', '_t2_transport_chiqar_v1') and (p.proname <> '_t2_summa_agg_v1' or p.pronargs = 7);
-- 2) indeks bor va kichik (~16 kB).
select indexname, pg_size_pretty(pg_relation_size(('public.' || indexname)::regclass)) as hajm from pg_indexes where indexname = 't2_qator_transport_usul_ix';
-- 3) obyekt 151 'f2' paketi tez (oldin ~1.2 s sovuq): reja + vaqt.
explain (analyze, timing off) select * from public._t2_summa_paket_v1(array[151::bigint], 'f2');
-- 4) tenglik (qo'llashdan OLDIN olingan raqamlar bilan solishtiring): 151/153/166 uchun paket matni.
select obyekt_id, paket::text from public._t2_summa_paket_v1(array[151::bigint, 153, 166], 'f2') order by 1;
