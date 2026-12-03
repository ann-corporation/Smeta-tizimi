-- ROLLBACK: 20270204001400_t2_bux_qqs_esf_v1. Kiritilgan ESF holati/xavf/to'lov sanasi ma'lumoti YO'QOLADI (provodka tegilmaydi).
drop function if exists public.t2_bux_qqs_holat_v1(bigint, bigint, date, date, bigint, bigint, text, integer);
drop function if exists public.t2_bux_qqs_esf_yoz_v1(bigint, bigint, bigint, text, date, text, text, date, uuid);
alter table public.t2_qarz_asos drop constraint if exists t2_qarz_asos_esf_xavf_chk;
alter table public.t2_qarz_asos drop constraint if exists t2_qarz_asos_esf_holat_chk;
alter table public.t2_qarz_asos
  drop column if exists esf_raqam, drop column if exists esf_sana, drop column if exists esf_xavf,
  drop column if exists esf_holat, drop column if exists qqs_tolangan_sana;
