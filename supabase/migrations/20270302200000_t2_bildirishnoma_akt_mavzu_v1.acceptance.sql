-- ACCEPTANCE: 20270302200000 (akt mavzulari yetkaziladi) — BEGIN..ROLLBACK, faqat o'qish.
begin;
do $acc$
declare m text;
begin
  foreach m in array array['hujjat.xat_keldi','tomon.taqdim','tomon.qaror','tekshiruv.yuborildi','tekshiruv.qaror','chizma.qaror',
                           'akt.tasdiqlandi'] loop
    if not public.t2_bildirishnoma_yetkaz_mavzu_v1(m) then raise exception 'FAIL yetkazilmaydi: %', m; end if;
  end loop;
  if public.t2_bildirishnoma_yetkaz_mavzu_v1('akt.rad_etildi') or public.t2_bildirishnoma_yetkaz_mavzu_v1('akt.bekor_qilindi')
     or public.t2_bildirishnoma_yetkaz_mavzu_v1('tekshiruv.akt_yangilandi') or public.t2_bildirishnoma_yetkaz_mavzu_v1('narx.sakrash') or public.t2_bildirishnoma_yetkaz_mavzu_v1('izoh.yozildi')
     or public.t2_bildirishnoma_yetkaz_mavzu_v1('nazorat.vakolat') or public.t2_bildirishnoma_yetkaz_mavzu_v1(null) then raise exception 'FAIL ortiqcha mavzu'; end if;
  if has_function_privilege('anon', 'public.t2_bildirishnoma_yetkaz_mavzu_v1(text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_bildirishnoma_yetkaz_mavzu_v1(text)', 'execute') then raise exception 'FAIL grant'; end if;
  if exists (select 1 from public.t2_bildirishnoma_tg g join public.t2_bildirishnoma b on b.id = g.bildirishnoma_id
              where g.oxirgi_xato = 'ESKI_YUBORILMAYDI' and (g.holat <> 'otkazildi' or b.mavzu <> 'akt.tasdiqlandi')) then raise exception 'FAIL eski belgi'; end if;
  raise notice 'OK 20270302200000';
end $acc$;
rollback;
