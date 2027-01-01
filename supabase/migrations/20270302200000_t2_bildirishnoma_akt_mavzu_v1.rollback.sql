-- ROLLBACK: 20270203000500 dagi mavzu ro'yxatiga qaytish. Navbatda turgan (hali yuborilmagan) akt xabarlari ham to'xtatiladi.
-- «ESKI_YUBORILMAYDI» belgilari qoladi: mavzu ro'yxatdan chiqqach ular hech narsaga ta'sir qilmaydi.
-- Bo'shatilgan navbat (kursor) va ilova ichidagi xabarlar qoladi - ularni qaytarish eski xabarlarni yuborar edi.
begin;

drop function if exists public.t2_bildirishnoma_eski_yop_v1();

create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror'), false)
$$;

revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;

update public.t2_bildirishnoma_tg g set holat = 'otkazildi', oxirgi_xato = 'MAVZU_QAYTARILDI', yangilandi = now()
  from public.t2_bildirishnoma b where b.id = g.bildirishnoma_id and b.mavzu = 'akt.tasdiqlandi' and g.holat in ('navbat', 'xato');
update public.t2_bildirishnoma_push g set holat = 'otkazildi', oxirgi_xato = 'MAVZU_QAYTARILDI', yangilandi = now()
  from public.t2_bildirishnoma b where b.id = g.bildirishnoma_id and b.mavzu = 'akt.tasdiqlandi' and g.holat in ('navbat', 'xato');

commit;
