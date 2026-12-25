-- O'LCHOV (read-only). Bir marta OLDIN (qo'llashdan avval) va bir marta KEYIN (kamida 24 soat o'tgach), sokin paytda:
--
-- begin; set transaction read only;
--   select jobid, jobname, schedule, active from cron.job order by 1;
--   select j.jobname, count(*) as yurish, round(sum(extract(epoch from d.end_time - d.start_time))) as jami_s,
--          max(d.end_time - d.start_time) as eng_uzun, count(*) filter (where d.status <> 'succeeded') as xato
--     from cron.job_run_details d join cron.job j using (jobid) where d.start_time > now() - interval '1 day' group by 1 order by 3 desc nulls last;
--   select calls, round(total_exec_time / 1000) as jami_s, round(mean_exec_time) as ortacha_ms, round(max_exec_time) as max_ms, left(query, 100) as sorov
--     from pg_stat_statements order by total_exec_time desc limit 20;
--   select n.obyekt_id, n.kalit, n.oxirgi_ms, n.oxirgi_urinish, n.oxirgi_hisob, n.so_ralgan, n.oxirgi_xato, k.hisoblandi, k.bayt
--     from public.t2_hisob_navbat n left join public.t2_hisob_kesh k using (tur, obyekt_id, kalit) order by n.oxirgi_ms desc nulls last limit 30;
--   select relname, n_live_tup, n_mod_since_analyze, last_autoanalyze from pg_stat_user_tables where relname in ('t2_qator', 't2_akt_qator', 't2_akt');
-- rollback;
--
-- pg_stat_statements yig'ma hisob: OLDIN va KEYIN olingan calls/jami_s farqini vaqt oralig'iga bo'lib solishtiring (reset QILMANG).

-- TEKSHIRUV: hamma qatorda ok = true bo'lishi kerak.
select 'ustun urinish_versiya' as tekshiruv,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_hisob_navbat' and column_name = 'urinish_versiya') as ok
union all
select 'ishchi yangi mantiqda', position('urinish_versiya' in (select prosrc from pg_proc where oid = 'public.t2_kesh_fon_ishchi_v1(integer,integer,interval)'::regprocedure)) > 0
union all
select 'ishchi faqat service_role', not has_function_privilege('authenticated', 'public.t2_kesh_fon_ishchi_v1(integer,integer,interval)', 'execute')
union all
select 'autovacuum 2% (3 jadval)', (select count(*) from pg_class where oid in ('public.t2_qator'::regclass, 'public.t2_akt_qator'::regclass, 'public.t2_akt'::regclass)
       and 'autovacuum_analyze_scale_factor=0.02' = any (reloptions)) = 3;

-- Cron jadvali (pg_cron bo'lgan bazada): schedule = '*/2 * * * *' bo'lishi kerak.
select jobname, schedule, active from cron.job where jobname = 't2_hisob_kesh_fon';
