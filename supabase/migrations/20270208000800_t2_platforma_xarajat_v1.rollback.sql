-- Rollback 20270208000800_t2_platforma_xarajat_v1. Qo'lda kiritilgan xarajatlar yo'qoladi: rollbackdan oldin eksport qiling
-- (select * from public.t2_platforma_xarajat).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_boshqaruv_xarajat_saqla_v1(bigint, date, text, text, numeric, text, text, uuid);
drop function if exists public.t2_boshqaruv_xarajat_royxat_v1(bigint, date, date);
drop table if exists public.t2_platforma_xarajat;
commit;
