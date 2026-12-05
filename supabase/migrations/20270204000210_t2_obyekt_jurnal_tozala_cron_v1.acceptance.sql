select count(*) = 1 as ok from cron.job where jobname = 't2_obyekt_jurnal_tozala' and active and schedule = '30 21 * * *';
