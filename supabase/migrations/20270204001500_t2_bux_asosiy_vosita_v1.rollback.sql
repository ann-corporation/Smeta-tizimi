-- ROLLBACK: 20270204001500_t2_bux_asosiy_vosita_v1. Funksiyalar va OS reestri o'chiriladi.
-- XAVFSIZLIK: jurnal o'zgarmas; amortizatsiya provodkalari (manba_tur='amortizatsiya') yozilgan bo'lsa rollback RAD ETILADI
-- (reestrsiz yetim provodka qolmasin) - avval ularni storno qiling (yoki yangi forward migratsiya yozing).
begin;

do $rb$
begin
  if exists (select 1 from public.t2_bux_provodka where manba_tur = 'amortizatsiya') then
    raise exception 'ROLLBACK_RAD: amortizatsiya provodkalari bor - avval storno qiling' using errcode = '55000';
  end if;
end $rb$;

drop function if exists public.t2_bux_amort_yurgiz_v1(bigint, bigint, date, boolean, uuid);
drop function if exists public.t2_bux_os_saqla_v1(bigint, bigint, text, jsonb, uuid);
drop function if exists public.t2_bux_os_v1(bigint, bigint, date, integer);
drop function if exists public._t2_bux_os_jadval(public.t2_bux_os, date);
drop function if exists public._t2_bux_amort_v1(numeric, numeric, integer);
drop table if exists public.t2_bux_os;

commit;
