-- Rollback: 20270212010200_t2_raqam_nazorat_v1 (faqat o'qish funksiyalari; ma'lumotga tegmaydi).
-- Kesh qatorlari (t2_hisob_kesh, tur='raqam_nazorat') kunlik tozalash bilan o'zi o'chadi; xohlasangiz pastdagini oching.
begin;
drop function if exists public.t2_raqam_hisob_izoh_v1(bigint, bigint, bigint);
drop function if exists public.t2_kesh_raqam_nazorat_v1(bigint, bigint, bigint, integer);
drop function if exists public.t2_raqam_nazorat_v1(bigint, bigint, bigint);
drop function if exists public._t2_raqam_nazorat_hisob_v1(bigint);
-- delete from public.t2_hisob_kesh where tur = 'raqam_nazorat';
commit;
