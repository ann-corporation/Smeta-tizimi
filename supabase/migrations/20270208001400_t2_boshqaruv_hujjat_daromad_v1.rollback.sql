-- Orqaga qaytarish: Q1 hujjat daromadi RPC (jadval/ma'lumot yo'q, faqat funksiya).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_boshqaruv_hujjat_daromad_v1(bigint, date, date);
commit;
