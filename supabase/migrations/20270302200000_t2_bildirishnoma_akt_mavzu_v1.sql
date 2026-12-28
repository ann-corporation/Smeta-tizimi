-- T2 BILDIRISHNOMA: akt qarori mavzulari Telegram/push ga yetkaziladi. QO'LLANMAGAN (egasi qo'llaydi). CRON YARATILMAYDI.
-- Hodisalar bazada allaqachon bor (20270212004910: akt.tasdiqlandi/rad_etildi/bekor_qilindi; tekshiruv.akt_yangilandi), lekin
-- yetkazish ro'yxatida yo'q edi — faqat ilova ichida ko'rinardi. Faqat mavzu ro'yxati kengayadi; navbat/natija funksiyalari o'zgarmaydi.
-- Qo'llanganda oxirgi 3 kunlik O'QILMAGAN shu mavzulardagi bildirishnomalar ham bir marta yuboriladi (navbat funksiyasining mavjud oynasi).
-- Xabarda pul summasi va sabab matni yo'q (matn — qat'iy i18n jumla).
begin;

create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror',
    'akt.tasdiqlandi', 'akt.rad_etildi', 'akt.bekor_qilindi', 'tekshiruv.akt_yangilandi'), false)
$$;

revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;

commit;
