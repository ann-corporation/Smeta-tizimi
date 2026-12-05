-- t2_obyekt_jurnal (paket delta jurnali) har kuni tozalanadi: 30 kundan eskisi o'chiriladi (baza 500 MB chegaraga yaqin).
-- Toshkent 02:30 (UTC 21:30) — og'ir kesh vazifalari (22–23 UTC) bilan to'qnashmaydi. Egasi 2026-12-05 tasdiqladi.
do $c$ begin
  if exists (select 1 from cron.job where jobname = 't2_obyekt_jurnal_tozala') then perform cron.unschedule('t2_obyekt_jurnal_tozala'); end if;
  perform cron.schedule('t2_obyekt_jurnal_tozala', '30 21 * * *', $$select public.t2_obyekt_jurnal_tozala_v1(30, 50000)$$);
end $c$;
