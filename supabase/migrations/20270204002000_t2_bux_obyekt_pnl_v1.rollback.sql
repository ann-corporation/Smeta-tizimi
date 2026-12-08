-- ROLLBACK: 20270204002000_t2_bux_obyekt_pnl_v1. Faqat o'qish RPC; ma'lumotga ta'sir qilmaydi.
begin;
drop function if exists public.t2_bux_obyekt_pnl_v1(bigint, bigint, bigint, date, date, text, integer);
commit;
