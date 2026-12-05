-- BAZA TOZALASH DRY-RUN (faqat SELECT). Inspektor psql (postgres roli) bilan ishga tushiradi: har blok alohida READ ONLY tranzaksiya,
-- statement_timeout 20s, lock_timeout 2s; natijalar agregat (qator mazmuni chiqmaydi), ro'yxatlar LIMIT li. Hech narsa yozilmaydi.
-- Tartib: docs/ops/BAZA_TOZALASH_REJA_2026-12.md §5.

-- D1. Hajm va bo'sh joy (500 MB chegarasiga qancha qoldi)
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select pg_database_size(current_database()) / 1048576 as db_mb, 500 - pg_database_size(current_database()) / 1048576 as bosh_mb;
commit;

-- D2. Eng katta 15 ta jadval (jadval + indeks + TOAST) va o'lik qatorlar
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select n.nspname as sxema, c.relname as jadval, pg_total_relation_size(c.oid) / 1048576 as jami_mb, pg_relation_size(c.oid) / 1048576 as heap_mb,
       coalesce(s.n_live_tup, 0) as tirik, coalesce(s.n_dead_tup, 0) as olik, s.last_autovacuum, s.last_vacuum
  from pg_class c join pg_namespace n on n.oid = c.relnamespace left join pg_stat_user_tables s on s.relid = c.oid
 where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
 order by pg_total_relation_size(c.oid) desc limit 15;
commit;

-- D3. SOVUTISH TO'XTAGANINI TEKSHIRISH: arxivlovchi ish jurnali (so'nggi 7 kun, jadval bo'yicha)
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select jadval, count(*) as ishga_tushish, count(*) filter (where xato is not null) as xatoli, sum(qator) as qator, max(vaqt) as songgi, max(vaqt) filter (where xato is not null) as songgi_xato,
       (array_agg(xato order by vaqt desc) filter (where xato is not null))[1] as songgi_xato_kodi
  from public.t2_arxiv_ish_jurnal where vaqt > now() - interval '7 days' group by jadval order by jadval limit 30;
commit;

-- D4. Snapshot: issiq/sovuq umumiy
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select snapshot.sovuq_statistika() as snapshot_sovuq;
commit;

-- D5. Snapshot: R2 da tasdiqlangan, lekin bazada issiq bloklar (~353 / ~47 MB) - QAYTA SOVUTILADIGANLAR.
--     guruh: songgi = obyektning so'nggi snapshotida bor; yosh = eng yangi snapshotga ishora (kun).
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
with m as (
  select xesh, pg_column_size(qatorlar) as bayt, r2_bayt from snapshot.bolak_mazmun
   where qatorlar is not null and r2_tasdiqlangan is not null and r2_key is not null and r2_sha256 is not null),
ref as (
  select b.xesh, max(s.olingan_vaqt) as eng_yangi, bool_or(s.id = l.mid) as songgida
    from snapshot.obyekt_snapshot_bolak b join snapshot.obyekt_snapshot s on s.id = b.snapshot_id
    join (select obyekt_id, max(id) as mid from snapshot.obyekt_snapshot group by obyekt_id) l on l.obyekt_id = s.obyekt_id
   where b.xesh in (select xesh from m) group by b.xesh)
select coalesce(r.songgida, false) as songgi_snapshotda,
       case when r.eng_yangi is null then 'havolasiz' when r.eng_yangi >= now() - interval '2 days' then '<2 kun'
            when r.eng_yangi >= now() - interval '30 days' then '2-30 kun' else '>30 kun' end as yosh,
       count(*) as blok, sum(m.bayt) / 1048576.0 as mb, sum(m.r2_bayt) / 1048576.0 as r2_mb
  from m left join ref r using (xesh) group by 1, 2 order by 1, 2 limit 20;
commit;

-- D6. t2_onboarding_command_log: oy bo'yicha qator va natija jsonb hajmi (7 kundan eskisi arxiv nomzodi)
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select to_char(date_trunc('month', created_at), 'YYYY-MM') as oy, count(*) as qator, sum(pg_column_size(natija)) / 1048576.0 as natija_mb,
       count(*) filter (where created_at < now() - interval '7 days') as eski_7kun, max(pg_column_size(natija)) as eng_katta_bayt
  from public.t2_onboarding_command_log group by 1 order by 1 limit 24;
commit;

-- D6b. t2_onboarding_command_log: buyruq bo'yicha hajm (7+ kunlik). Xulosalanadigan buyruqlar: docs/ops/BAZA_TOZALASH_REJA_2026-12.md §4.1 jadvalidagi «xavfsiz» qatorlar.
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select command, count(*) as qator, count(*) filter (where created_at < now() - interval '7 days') as eski_7kun,
       sum(pg_column_size(natija)) filter (where created_at < now() - interval '7 days') / 1048576.0 as eski_natija_mb, max(pg_column_size(natija)) as eng_katta_bayt
  from public.t2_onboarding_command_log group by 1 order by 4 desc nulls last limit 60;
commit;

-- D7. t2_addrepl_command, t2_f2_import_draft_qator, t2_signal: arxiv nomzodlari (jadval hajmi bilan)
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select 't2_addrepl_command' as jadval, count(*) as qator, count(*) filter (where created_at < now() - interval '7 days') as nomzod,
       coalesce(sum(pg_column_size(t)) filter (where created_at < now() - interval '7 days'), 0) / 1048576.0 as nomzod_mb
  from public.t2_addrepl_command t
union all
select 't2_f2_import_draft_qator', count(*), count(*) filter (where yaratildi < now() - interval '7 days' and holat is distinct from 'hal_qilinmagan'),
       coalesce(sum(pg_column_size(t)) filter (where yaratildi < now() - interval '7 days' and holat is distinct from 'hal_qilinmagan'), 0) / 1048576.0
  from public.t2_f2_import_draft_qator t
union all
select 't2_signal', count(*), count(*) filter (where state in ('resolved', 'dismissed') and coalesce(resolved_at, updated_at) < now() - interval '14 days' and updated_at < now() - interval '30 days'),
       coalesce(sum(pg_column_size(t)) filter (where state in ('resolved', 'dismissed') and coalesce(resolved_at, updated_at) < now() - interval '14 days' and updated_at < now() - interval '30 days'), 0) / 1048576.0
  from public.t2_signal t;
commit;

-- D8. t2_qator_muhr: har qatorga nechta ochiq muhr (kompaktlash kerakmi?) va issiq/sovuq
begin read only; set local statement_timeout = '20s'; set local lock_timeout = '2s';
select count(*) as jami, count(*) filter (where yopildi is null) as ochiq, count(distinct qator_id) as qator, max(bosqich) as maks_bosqich,
       count(*) filter (where sovuq_id is null) as issiq, count(*) filter (where sovuq_id is not null) as sovuq
  from public.t2_qator_muhr;
commit;

-- D9. (ixtiyoriy; r2-arxiv migratsiyasi 20270202000500 qo'llangan bo'lsa) qator-arxiv jadvallari bo'yicha ko'chadigan qator/bayt
-- begin read only; set local statement_timeout = '30s'; select public.t2_arxiv_reja_v1(); commit;
