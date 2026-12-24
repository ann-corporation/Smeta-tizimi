-- 20270220231000 qaytarish: faqat yangi o'qish funksiyalari. Ma'lumotga tegilmaydi (kesh qatorlari o'zi eskiradi).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_kesh_pul_xarid_narx_v1(bigint, bigint);
drop function if exists public.t2_xarid_narx_tarixi_v1(bigint, bigint);
drop function if exists public._t2_xarid_narx_ruxsat_v1(bigint, bigint);
commit;
