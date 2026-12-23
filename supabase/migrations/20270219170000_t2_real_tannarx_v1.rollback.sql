-- ROLLBACK: 20270219170000_t2_real_tannarx_v1. Jadval va trigger yaratilmagan: faqat funksiyalar va kesh qatorlari.
begin;
drop function if exists public.t2_kesh_pul_narx_tarixi_v1(bigint, bigint);
drop function if exists public.t2_kesh_pul_tannarx_obyekt_v1(bigint, bigint, bigint);
drop function if exists public.t2_kesh_pul_tannarx_v1(bigint, bigint);
drop function if exists public._t2_pul_tannarx_versiya_v1(bigint, bigint);
drop function if exists public.t2_pul_narx_tarixi_v1(bigint, bigint);
drop function if exists public.t2_pul_tannarx_obyekt_v1(bigint, bigint, bigint);
drop function if exists public.t2_pul_tannarx_v1(bigint, bigint);
drop function if exists public._t2_pul_kirim_v1(bigint, bigint[]);
delete from public.t2_hisob_kesh where tur in ('pul_tannarx', 'pul_tannarx_obyekt', 'pul_narx_tarixi');
commit;
