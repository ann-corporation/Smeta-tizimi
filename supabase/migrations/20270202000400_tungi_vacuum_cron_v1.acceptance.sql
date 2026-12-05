-- Qabul (faqat o'qish): har bir tungi vacuum job bor, NOFAOL, buyruq bitta VACUUM, vaqti UTC 22:00-23:59 ichida
-- va boshqa joblar bilan bir xil (soat, minut) da emas.
do $$
declare v_n integer; v_x text;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'TUNGI_VACUUM: pg_cron yo''q — o''tkazib yuborildi'; return;
  end if;
  select count(*) into v_n from cron.job where jobname like 't2-tungi-vacuum-%';
  if v_n = 0 then raise exception 'TUNGI_VACUUM: joblar yaratilmagan'; end if;
  select string_agg(jobname, ', ') into v_x from cron.job
   where jobname like 't2-tungi-vacuum-%' and active;
  if v_x is not null then raise exception 'TUNGI_VACUUM: nofaol bo''lishi kerak edi (hali yoqilmagan): %', v_x; end if;
  select string_agg(jobname, ', ') into v_x from cron.job
   where jobname like 't2-tungi-vacuum-%'
     and (command !~* '^vacuum \(analyze, skip_locked, parallel 0\) [a-z0-9_.]+$' or command like '%;%'
          or schedule !~ '^\d+ (22|23) \* \* \*$');
  if v_x is not null then raise exception 'TUNGI_VACUUM: buyruq/jadval noto''g''ri: %', v_x; end if;
  select string_agg(a.jobname || ' ~ ' || b.jobname, '; ') into v_x
    from cron.job a join cron.job b on a.jobid < b.jobid and a.schedule = b.schedule
   where a.jobname like 't2-tungi-vacuum-%';
  if v_x is not null then raise exception 'TUNGI_VACUUM: bir vaqtda ikki job: %', v_x; end if;
end $$;
