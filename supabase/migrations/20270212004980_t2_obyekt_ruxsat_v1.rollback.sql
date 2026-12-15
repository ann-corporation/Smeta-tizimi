-- Rollback: obyekt ruxsat/TSh reestri (20270212004980). DIQQAT: t2_obyekt_ruxsat dagi yozuvlar yo'qoladi (fayllar t2_hm_fayl da qoladi). Kerak bo'lsa avval eksport qiling.
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2-obyekt-ruxsat-eslatma') then perform cron.unschedule('t2-obyekt-ruxsat-eslatma'); end if;
  end if;
end $$;
drop function if exists public.t2_obyekt_ruxsat_eslatma_v1();
drop function if exists public.t2_obyekt_ruxsat_royxat_v1(bigint, bigint, bigint, integer);
drop function if exists public.t2_obyekt_ruxsat_saqla_v1(bigint, bigint, bigint, bigint, text, text, text, date, date, text, bigint, bigint, text, uuid);
drop table if exists public.t2_obyekt_ruxsat;
drop function if exists public._t2_obyekt_ruxsat_tahrir_ok_v1(bigint, bigint);
drop function if exists public._t2_obyekt_ruxsat_holat_v1(text, date);
drop function if exists public._t2_obyekt_ruxsat_guruh_v1(text);
commit;
