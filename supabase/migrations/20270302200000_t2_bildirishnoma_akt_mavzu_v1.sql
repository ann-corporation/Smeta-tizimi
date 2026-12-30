-- T2 BILDIRISHNOMA: «F-2 tasdiqlandi» xabari Telegram/push ga yetkaziladi. QO'LLANMAGAN (egasi qo'llaydi). CRON YARATILMAYDI.
-- Hodisa bazada allaqachon bor (20270212004910: akt.tasdiqlandi), lekin yetkazish ro'yxatida yo'q edi - faqat ilova ichida ko'rinardi.
-- Faqat mavzu ro'yxati kengayadi; navbat/natija funksiyalari o'zgarmaydi. Qayta yozilgan mavjud funksiya: t2_bildirishnoma_yetkaz_mavzu_v1.
-- ATAYLAB KIRMADI (ilova ichida avvalgidek ko'rinadi):
--   akt.rad_etildi / akt.bekor_qilindi - buyurtmachi kompaniyasining hamma rahbar/PTO siga ham boradi, hatto topshirilmagan qoralama uchun: egasi qarori kutiladi;
--   tekshiruv.akt_yangilandi - har qoralama saqlanganda yoziladi (bir xil xabarlar ketma-ket ketar edi).
-- ESKILARI YUBORILMAYDI (egasi, 28.12): navbat funksiyasi oxirgi 3 kunlik o'qilmaganlarni oladi, shuning uchun qo'llash paytigacha yozilgan
-- akt.tasdiqlandi bildirishnomalari SHU tranzaksiyada Telegram va push uchun «otkazildi» (sabab: ESKI_YUBORILMAYDI) deb belgilanadi. Ilova ichida
-- ular o'zgarmaydi. Mavjud yetkazish qatoriga tegilmaydi (on conflict do nothing). Hajm: faqat oxirgi 3 kun, o'qilmaganlar (t2_bildirishnoma_yangi_idx).
-- QO'LLASH TARTIBI: 1) select public.t2_outbox_ishlov_v1('bildirishnoma', 2000) - `hodisa` 0 bo'lguncha (oxirgi 60 soniyadagilar kutadi); 2) shu fayl.
-- Qayta ishlanmagan akt.tasdiqlandi hodisasi qolsa migratsiya TO'XTAYDI (u keyin yangi qator bo'lib, eski xabarni yuborar edi).
-- Xabarda pul summasi va sabab matni yo'q (matn - qat'iy i18n jumla). Talab: 20270212010600.
begin;
set local lock_timeout = '3s';

do $navbat$
begin
  if exists (select 1 from public.t2_outbox o
              where o.mavzu = 'akt.tasdiqlandi'
                and o.id > coalesce((select k.oxirgi_id from public.t2_outbox_kursor k where k.iste_molchi = 'bildirishnoma'), 0)) then
    raise exception 'T2_ESKI_NAVBAT: qayta ishlanmagan akt.tasdiqlandi hodisasi bor. Avval t2_outbox_ishlov_v1 ni navbat bo''shaguncha yurgizing, keyin qayta qo''llang';
  end if;
end $navbat$;

insert into public.t2_bildirishnoma_tg (bildirishnoma_id, holat, oxirgi_xato)
select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
 where b.mavzu = 'akt.tasdiqlandi' and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
on conflict (bildirishnoma_id) do nothing;

-- Push: qurilma keyinroq ulansa ham eski xabar ketmasin - qurilmasi yo'qlar ham belgilanadi.
insert into public.t2_bildirishnoma_push (bildirishnoma_id, holat, oxirgi_xato)
select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
 where b.mavzu = 'akt.tasdiqlandi' and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
on conflict (bildirishnoma_id) do nothing;

create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror',
    'akt.tasdiqlandi'), false)
$$;

revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;

commit;
