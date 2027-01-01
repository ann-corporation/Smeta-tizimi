-- Yetkazish yana faqat GitHub jadvaliga qaytadi. pg_net kengaytmasi QOLADI (boshqa narsa ishlatishi mumkin, o'zi hech narsa yubormaydi).
begin;
set local lock_timeout = '3s';
select cron.unschedule(jobid) from cron.job where jobname = 't2-bildirishnoma-turt';
drop function if exists public.t2_bildirishnoma_turt_v1();
drop function if exists public.t2_bildirishnoma_chipta_ol_v1(text);
drop function if exists public._t2_bildirishnoma_navbat_bormi_v1();
drop table if exists public.t2_bildirishnoma_chipta;
commit;
