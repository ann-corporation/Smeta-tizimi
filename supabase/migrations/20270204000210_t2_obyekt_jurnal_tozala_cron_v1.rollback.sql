do $c$ begin if exists (select 1 from cron.job where jobname = 't2_obyekt_jurnal_tozala') then perform cron.unschedule('t2_obyekt_jurnal_tozala'); end if; end $c$;
