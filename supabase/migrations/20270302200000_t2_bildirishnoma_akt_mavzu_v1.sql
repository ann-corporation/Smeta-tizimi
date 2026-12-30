-- T2 BILDIRISHNOMA: akt qarori mavzulari Telegram/push ga yetkaziladi. QO'LLANMAGAN (egasi qo'llaydi). CRON YARATILMAYDI.
-- Hodisalar bazada allaqachon bor (20270212004910: akt.tasdiqlandi/rad_etildi/bekor_qilindi; tekshiruv.akt_yangilandi), lekin
-- yetkazish ro'yxatida yo'q edi — faqat ilova ichida ko'rinardi. Faqat mavzu ro'yxati kengayadi; navbat/natija funksiyalari o'zgarmaydi.
-- ESKILARI YUBORILMAYDI (egasi, 28.12): navbat funksiyasi oxirgi 3 kunlik o'qilmaganlarni oladi, shuning uchun qo'llash paytigacha yozilgan shu
-- 4 mavzudagi bildirishnomalar SHU tranzaksiyada Telegram va push uchun «otkazildi» (sabab: ESKI_YUBORILMAYDI) deb belgilanadi. Ilova ichida
-- ular o'zgarmaydi. Belgi mavzu ro'yxati kengayishidan OLDIN qo'yiladi: mavjud yetkazish qatoriga tegilmaydi (on conflict do nothing).
-- Yozuv hajmi: faqat oxirgi 3 kun, faqat o'qilmaganlar (t2_bildirishnoma_yangi_idx). Talab: 20270212010600.
-- Xabarda pul summasi va sabab matni yo'q (matn — qat'iy i18n jumla).
begin;
set local lock_timeout = '3s';

-- Push: qurilma keyinroq ulansa ham eski xabar ketmasin — qurilmasi yo'qlar ham belgilanadi.
insert into public.t2_bildirishnoma_tg (bildirishnoma_id, holat, oxirgi_xato)
select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
 where b.mavzu in ('akt.tasdiqlandi', 'akt.rad_etildi', 'akt.bekor_qilindi', 'tekshiruv.akt_yangilandi')
   and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
on conflict (bildirishnoma_id) do nothing;

insert into public.t2_bildirishnoma_push (bildirishnoma_id, holat, oxirgi_xato)
select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
 where b.mavzu in ('akt.tasdiqlandi', 'akt.rad_etildi', 'akt.bekor_qilindi', 'tekshiruv.akt_yangilandi')
   and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
on conflict (bildirishnoma_id) do nothing;

create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror',
    'akt.tasdiqlandi', 'akt.rad_etildi', 'akt.bekor_qilindi', 'tekshiruv.akt_yangilandi'), false)
$$;

revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;

commit;
