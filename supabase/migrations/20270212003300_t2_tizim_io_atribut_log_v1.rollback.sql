do $c$ begin
  if exists (select 1 from cron.job where jobname = 't2_tizim_io_atribut_soatlik') then perform cron.unschedule('t2_tizim_io_atribut_soatlik'); end if;
end $c$;
drop function if exists public.t2_tizim_io_atribut_v1(integer);
drop function if exists public.t2_tizim_io_snapshot_yoz_v1();
drop table if exists public.t2_tizim_io_pss_holat;
drop table if exists public.t2_tizim_io_snapshot;
