-- ROLLBACK: 20270219180000_t2_tannarx_server_v1. Jadval va trigger yaratilmagan: faqat funksiyalar va kesh qatorlari.
begin;
drop function if exists public.t2_kesh_pul_chiqim_narx_v1(bigint, bigint, bigint);
drop function if exists public.t2_kesh_pul_taminotchi_dalil_v1(bigint, bigint, text);
drop function if exists public._t2_narx_dalil_v1(bigint, text, text);
delete from public.t2_hisob_kesh where tur in ('narx_chiqim', 'narx_dalil');
commit;