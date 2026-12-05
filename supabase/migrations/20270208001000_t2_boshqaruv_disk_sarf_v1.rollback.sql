-- Orqaga qaytarish: Q1 disk sarfi RPC (jadval/ma'lumot yo'q, faqat funksiya).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_boshqaruv_disk_sarf_v1(bigint, integer, integer);
commit;
