-- Orqaga: tungi vacuum joblari olib tashlanadi (boshqa cron'lar tegilmaydi).
do $cron$
declare j record;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    for j in select jobid from cron.job where jobname like 't2-tungi-vacuum-%' loop
      perform cron.unschedule(j.jobid);
    end loop;
  end if;
end $cron$;
