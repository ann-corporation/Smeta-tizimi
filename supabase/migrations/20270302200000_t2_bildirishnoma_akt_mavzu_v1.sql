-- T2 BILDIRISHNOMA: «F-2 tasdiqlandi» xabari Telegram/push ga yetkaziladi. QO'LLANMAGAN (egasi qo'llaydi). CRON YARATILMAYDI.
-- Hodisa bazada allaqachon bor (20270212004910: akt.tasdiqlandi), lekin yetkazish ro'yxatida yo'q edi - faqat ilova ichida ko'rinardi.
-- Mavzu ro'yxati kengayadi; navbat/natija/ishlov funksiyalari o'zgarmaydi. Qayta yozilgan mavjud funksiya: t2_bildirishnoma_yetkaz_mavzu_v1.
-- ATAYLAB KIRMADI (ilova ichida avvalgidek ko'rinadi):
--   akt.rad_etildi / akt.bekor_qilindi - buyurtmachi kompaniyasining hamma rahbar/PTO siga ham boradi, hatto topshirilmagan qoralama uchun: egasi qarori kutiladi;
--   tekshiruv.akt_yangilandi - har qoralama saqlanganda yoziladi (bir xil xabarlar ketma-ket ketar edi).
-- ESKILARI YUBORILMAYDI (egasi, 28.12). Prodda fon ishi `t2-outbox-bildirishnoma` 2026-12-01 dan o'chiq (2026-12-31 da o'qildi): hodisalar t2_outbox da
-- to'plangan. Ular oddiy yo'l bilan ishlansa, qator sanasi now() bo'ladi va haftalik eski xabarlar bugungi sana bilan Telegramga ketadi. Shuning uchun
-- navbatni bo'shatish, sanasini tiklash va «otkazildi» (ESKI_YUBORILMAYDI) belgisi SHU BITTA tranzaksiyada (t2_bildirishnoma_eski_yop_v1, YANGI funksiya):
--   * hodisalar ilova ichidagi qo'ng'iroqchaga O'Z SANASI bilan tushadi (egasi/PTO o'tkazib yuborganini ko'radi);
--   * yetkaziladigan BARCHA mavzular (hujjat.*, taqdim, qaror, akt...) Telegram va push uchun yopiladi.
-- Qo'lda oldindan hech narsa yurgizilmaydi: t2_outbox_ishlov_v1 ni alohida chaqirish eski xabarlarni yuboradi.
-- So'nggi 60 soniyadagi akt.tasdiqlandi hodisasi navbatda qolsa migratsiya T2_ESKI_NAVBAT bilan TO'XTAYDI (hammasi qaytadi) - bir daqiqadan keyin qayta qo'llanadi.
-- Fon ishini YOQISH bu yerda YO'Q (egasi qarori): supabase/manual/NOT_APPLIED_bildirishnoma_fon_ishini_yoqish.sql.
-- Xabarda pul summasi va sabab matni yo'q (matn - qat'iy i18n jumla). Talab: 20261217700000 (t2_outbox_ishlov_v1), 20270212010600.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror',
    'akt.tasdiqlandi'), false)
$$;

revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;

-- To'planib qolgan navbatni xabar yubormasdan bo'shatadi. Faqat SHU chaqiruvda ishlangan hodisalarga tegadi; mavjud bildirishnoma va yetkazish qatorlari o'zgarmaydi.
create or replace function public.t2_bildirishnoma_eski_yop_v1() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $fn$
declare v_bosh bigint; v_oxir bigint; r jsonb; v_hodisa integer := 0; v_bild integer := 0; v_tg integer; v_push integer; i integer := 0;
begin
  insert into public.t2_outbox_kursor (iste_molchi) values ('bildirishnoma') on conflict do nothing;
  select oxirgi_id into v_bosh from public.t2_outbox_kursor where iste_molchi = 'bildirishnoma' for update;
  loop
    r := public.t2_outbox_ishlov_v1('bildirishnoma', 2000);
    if (r->>'ok')::boolean is not true then raise exception 'T2_NAVBAT_ISHLOV: %', r; end if;
    exit when (r->>'hodisa')::integer = 0;
    v_hodisa := v_hodisa + (r->>'hodisa')::integer; v_bild := v_bild + (r->>'bildirishnoma')::integer; i := i + 1;
    if i >= 100 then raise exception 'T2_NAVBAT_KATTA: 200000 hodisadan keyin ham bo''shamadi'; end if;
  end loop;
  select oxirgi_id into v_oxir from public.t2_outbox_kursor where iste_molchi = 'bildirishnoma';

  -- Qator bugun yozildi, voqea esa eski: odam haqiqiy sanani ko'rsin.
  update public.t2_bildirishnoma b set yaratildi = o.yaratildi
    from public.t2_outbox o
   where o.id = b.outbox_id and b.outbox_id > v_bosh and b.outbox_id <= v_oxir and b.yaratildi > o.yaratildi;

  insert into public.t2_bildirishnoma_tg (bildirishnoma_id, holat, oxirgi_xato)
  select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
   where b.outbox_id > v_bosh and b.outbox_id <= v_oxir and public.t2_bildirishnoma_yetkaz_mavzu_v1(b.mavzu)
  on conflict (bildirishnoma_id) do nothing;
  get diagnostics v_tg = row_count;
  -- Push: qurilma keyinroq ulansa ham eski xabar ketmasin - qurilmasi yo'qlar ham belgilanadi.
  insert into public.t2_bildirishnoma_push (bildirishnoma_id, holat, oxirgi_xato)
  select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
   where b.outbox_id > v_bosh and b.outbox_id <= v_oxir and public.t2_bildirishnoma_yetkaz_mavzu_v1(b.mavzu)
  on conflict (bildirishnoma_id) do nothing;
  get diagnostics v_push = row_count;
  return jsonb_build_object('ok', true, 'hodisa', v_hodisa, 'bildirishnoma', v_bild, 'tg_yopildi', v_tg, 'push_yopildi', v_push);
end $fn$;

revoke all on function public.t2_bildirishnoma_eski_yop_v1() from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_eski_yop_v1() to service_role;

do $navbat$
declare r jsonb;
begin
  r := public.t2_bildirishnoma_eski_yop_v1();
  raise notice 'navbat: %', r;
  if exists (select 1 from public.t2_outbox o
              where o.mavzu = 'akt.tasdiqlandi'
                and o.id > (select k.oxirgi_id from public.t2_outbox_kursor k where k.iste_molchi = 'bildirishnoma')) then
    raise exception 'T2_ESKI_NAVBAT: oxirgi daqiqada yozilgan akt.tasdiqlandi hodisasi bor. Bir daqiqadan keyin qayta qo''llang';
  end if;
end $navbat$;

-- Navbatdan OLDIN yozilgan (ilgari faqat ilova ichida ko'ringan) akt.tasdiqlandi xabarlari ham ketmaydi: navbat funksiyasi oxirgi 3 kunlik o'qilmaganlarni oladi.
insert into public.t2_bildirishnoma_tg (bildirishnoma_id, holat, oxirgi_xato)
select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
 where b.mavzu = 'akt.tasdiqlandi' and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
on conflict (bildirishnoma_id) do nothing;
insert into public.t2_bildirishnoma_push (bildirishnoma_id, holat, oxirgi_xato)
select b.id, 'otkazildi', 'ESKI_YUBORILMAYDI' from public.t2_bildirishnoma b
 where b.mavzu = 'akt.tasdiqlandi' and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
on conflict (bildirishnoma_id) do nothing;

commit;
