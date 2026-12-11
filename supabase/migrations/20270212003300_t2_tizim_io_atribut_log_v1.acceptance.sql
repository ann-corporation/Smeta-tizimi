-- Acceptance: atribut jurnali ikki marta yoziladi, o'qish funksiyasi qator qaytaradi, cron soatiga bir marta. BITTA tranzaksiya, ROLLBACK.
-- Faqat migratsiya qo'llangandan keyin ishga tushiriladi (jadval/funksiyalar mavjud bo'lishi kerak).
begin;

do $$
declare a bigint; b bigint; n int; c text;
begin
  a := public.t2_tizim_io_snapshot_yoz_v1();
  b := public.t2_tizim_io_snapshot_yoz_v1();
  if b <= a then raise exception 'snapshot id o''smadi'; end if;
  select count(*) into n from public.t2_tizim_io_atribut_v1(24);
  if n < 2 then raise exception 'atribut o''qish funksiyasi % qator qaytardi (kutilgan >= 2)', n; end if;
  select schedule into c from cron.job where jobname = 't2_tizim_io_atribut_soatlik';
  if c is distinct from '7 * * * *' then raise exception 'cron jadvali noto''g''ri: %', c; end if;
  raise notice 'snapshot % va % yozildi, atribut % qator, cron % -- OK', a, b, n, c;
end $$;

rollback;
