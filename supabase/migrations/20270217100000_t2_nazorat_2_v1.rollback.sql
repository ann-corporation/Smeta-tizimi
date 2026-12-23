-- ROLLBACK: 20270217100000_t2_nazorat_2_v1. Jadval va trigger yaratilmagan: faqat funksiyalar va kesh qatorlari.
begin;
drop function if exists public.t2_kesh_pul_grafik_v1(bigint, bigint);
drop function if exists public.t2_kesh_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]);
drop function if exists public.t2_kesh_pul_material_farq_v1(bigint, bigint);
drop function if exists public.t2_kesh_pul_kechikish_v1(bigint, bigint);
drop function if exists public._t2_pul_nazorat2_versiya_v1(bigint, text, text);
drop function if exists public.t2_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]);
drop function if exists public.t2_pul_material_farq_v1(bigint, bigint);
drop function if exists public.t2_pul_kechikish_v1(bigint, bigint);
drop function if exists public._t2_pul_material_v1(bigint);
delete from public.t2_hisob_kesh where tur in ('pul_kechikish', 'pul_material_farq', 'pul_oy_kerak', 'pul_grafik');
commit;
