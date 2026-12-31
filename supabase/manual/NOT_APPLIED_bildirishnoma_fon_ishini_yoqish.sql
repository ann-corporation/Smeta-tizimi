-- BILDIRISHNOMA FON ISHINI QAYTA YOQISH. QO'LLANMAGAN: alohida egasi qarori (20270302200000 ni qo'llash buni YOQMAYDI).
-- Hozir (2026-12-31 da o'qildi): `t2-outbox-bildirishnoma` active = false, 2026-12-01 dan ishlamaydi. U o'chiq ekan, na ilova ichidagi qo'ng'iroqchaga,
-- na Telegram/pushga yangi xabar tushadi. Telegramga yuborish tomoni (GitHub Actions `bildirishnoma-yetkaz`) ishlab turibdi.
-- Yoqilgach (har 5 daqiqada): yangi hodisalar qo'ng'iroqchaga, yetkaziladigan mavzular Telegram/pushga ketadi. Eng ko'pi - kunlik hujjat muddati eslatmalari.
-- TALAB: 20270302200000 qo'llangan bo'lsin. Undan keyin yoqishgacha to'plangan hodisalar ham shu yerda xabarsiz yopiladi - yoqish kuni eski xabar ketmaydi.
-- TARTIB: 1) shu faylni bitta marta yurgizing; 2) 10 daqiqadan keyin tekshiring:
--   select status, start_time from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 't2-outbox-bildirishnoma' order by start_time desc limit 3;
-- TO'XTATISH: select cron.alter_job(jobid, active := false) from cron.job where jobname = 't2-outbox-bildirishnoma';
begin;
set local lock_timeout = '3s';
do $yoq$
declare v_id bigint; r jsonb;
begin
  if to_regprocedure('public.t2_bildirishnoma_eski_yop_v1()') is null then raise exception 'T2_TALAB: avval 20270302200000 ni qo''llang'; end if;
  select jobid into v_id from cron.job where jobname = 't2-outbox-bildirishnoma';
  if v_id is null then raise exception 'T2_JOB_YOQ: t2-outbox-bildirishnoma fon ishi topilmadi'; end if;
  r := public.t2_bildirishnoma_eski_yop_v1();
  perform cron.alter_job(v_id, active := true);
  raise notice 'yoqildi; eski navbat: %', r;
end $yoq$;
commit;
