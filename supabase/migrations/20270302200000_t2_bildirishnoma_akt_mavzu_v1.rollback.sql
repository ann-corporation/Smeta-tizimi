-- ROLLBACK: 20270203000500 dagi mavzu ro'yxatiga qaytish. «ESKI_YUBORILMAYDI» belgilari qoladi: bu mavzular ro'yxatdan chiqqach ular hech narsaga ta'sir qilmaydi.
begin;

create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror'), false)
$$;

revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;

commit;
