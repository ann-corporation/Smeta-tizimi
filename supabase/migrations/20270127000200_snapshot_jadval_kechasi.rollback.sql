-- Rollback: kunduzgi cron olib tashlanadi; snapshot.ol dedupe oynasi 10 daqiqaga qaytadi (20270127000100 holati).
begin;
do $cron$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 't2-obyekt-snapshot-kunduzi') then
    perform cron.unschedule('t2-obyekt-snapshot-kunduzi');
  end if;
end $cron$;
-- snapshot.ol ni 20270127000100_snapshot_ol_tezlash.sql dagi ta'rif bilan qayta yarating.
commit;
