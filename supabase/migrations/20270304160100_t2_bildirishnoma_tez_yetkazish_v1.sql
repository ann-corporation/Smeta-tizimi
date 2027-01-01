-- T2 BILDIRISHNOMA TEZ YETKAZISH: Telegram/push navbatini baza o'zi turtadi. QO'LLANMAGAN (egasi qo'llaydi).
-- Muammo: yuborishni faqat GitHub jadvali (bildirishnoma-yetkaz.yml, «har 15 daqiqa») ishga tushirardi, amalda u 4-10 soatda bir yuradi (2026-12-27..31 o'lchandi).
-- Yechim: pg_cron har 5 daqiqada navbatga qaraydi; yuboriladigan narsa BO'LSAGINA pg_net orqali saytning shu /api/bildirishnoma-yetkaz eshigini chaqiradi.
-- GitHub ishi zaxira bo'lib qoladi; ikkalasi birga yursa ham xabar ikki marta ketmaydi (navbat `for update skip locked` bilan olinadi).
-- KALIT KERAK EMAS: baza bir martalik chipta yaratadi (jadvalda faqat xeshi, 5 daqiqa yaroqli), sayt uni t2_bildirishnoma_chipta_ol_v1 bilan sarflaydi.
-- Telegram tokeni bazaga yozilmaydi. So'rov tanasi bo'sh, javobda faqat sonlar. Yangi kengaytma: pg_net (Supabase tarkibida, bepul).
-- Qayta yozilgan mavjud funksiya: YO'Q. Kod oldin yoki keyin chiqsa ham xavfsiz: eski kod chiptani 403 qiladi, chipta eskiradi.
-- TO'XTATISH: select cron.alter_job(jobid, active := false) from cron.job where jobname = 't2-bildirishnoma-turt';
begin;
set local lock_timeout = '3s';

-- pg_net umuman yo'q bazada (mahalliy sinov) migratsiya to'xtamaydi: turtki shunchaki PG_NET_YOQ qaytaradi. Prodda acceptance `pg_net_bor` ni tekshiradi.
do $net$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
end $net$;

create table if not exists public.t2_bildirishnoma_chipta (
  xesh       text primary key check (xesh ~ '^[0-9a-f]{64}$'),
  yaratildi  timestamptz not null default now(),
  ishlatildi timestamptz
);
alter table public.t2_bildirishnoma_chipta enable row level security;
revoke all on public.t2_bildirishnoma_chipta from public, anon, authenticated;

-- Navbatda hozir yuboriladigan narsa bormi (t2_bildirishnoma_{tg,push}_navbat_v1 shartlari bilan bir xil; hech narsani o'zgartirmaydi).
-- 3 kundan eski qator turtmaydi: kanal o'chib qolsa sayt har 5 daqiqada bekorga chaqirilmasin.
-- Push uchun qator ochilishini kutmaydi: qurilma sozlanmagan bo'lsa bekorga chaqirilmasin; yangi xabarda Telegram qatori baribir turtadi va push birga ketadi.
create or replace function public._t2_bildirishnoma_navbat_bormi_v1() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_bildirishnoma b
                  where b.yaratildi >= now() - interval '3 days' and b.oqildi is null and public.t2_bildirishnoma_yetkaz_mavzu_v1(b.mavzu)
                    and not exists (select 1 from public.t2_bildirishnoma_tg g where g.bildirishnoma_id = b.id))
      or exists (select 1 from public.t2_bildirishnoma_tg g
                  where g.holat in ('navbat', 'xato') and g.urinish < 3 and g.yaratildi >= now() - interval '3 days' and (g.keyingi_urinish is null or g.keyingi_urinish <= now()))
      or exists (select 1 from public.t2_bildirishnoma_push g
                  where g.holat in ('navbat', 'xato') and g.urinish < 3 and g.yaratildi >= now() - interval '3 days' and (g.keyingi_urinish is null or g.keyingi_urinish <= now()))
$$;
revoke all on function public._t2_bildirishnoma_navbat_bormi_v1() from public, anon, authenticated;

create or replace function public.t2_bildirishnoma_turt_v1() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $fn$
declare v_chipta text;
begin
  delete from public.t2_bildirishnoma_chipta where yaratildi < now() - interval '1 day';
  if not public._t2_bildirishnoma_navbat_bormi_v1() then return jsonb_build_object('ok', true, 'turtildi', false); end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return jsonb_build_object('ok', false, 'code', 'PG_NET_YOQ', 'turtildi', false); end if;
  v_chipta := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.t2_bildirishnoma_chipta (xesh) values (encode(sha256(convert_to(v_chipta, 'UTF8')), 'hex'));
  -- So'rov tranzaksiya yakunlangach ketadi (pg_net navbati), shuning uchun sayt chiptani albatta ko'radi.
  perform net.http_post(url := 'https://qurai.uz/api/bildirishnoma-yetkaz', body := '{}'::jsonb, params := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Yetkaz-Chipta', v_chipta), timeout_milliseconds := 55000);
  return jsonb_build_object('ok', true, 'turtildi', true);
end $fn$;
revoke all on function public.t2_bildirishnoma_turt_v1() from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_turt_v1() to service_role;

-- Chiptani bir marta sarflaydi. Noto'g'ri, eskirgan yoki ishlatilgan - ok:false.
create or replace function public.t2_bildirishnoma_chipta_ol_v1(p_chipta text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $fn$
begin
  if p_chipta is null or p_chipta !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false); end if;
  update public.t2_bildirishnoma_chipta set ishlatildi = now()
   where xesh = encode(sha256(convert_to(p_chipta, 'UTF8')), 'hex') and ishlatildi is null and yaratildi > now() - interval '5 minutes';
  return jsonb_build_object('ok', found);
end $fn$;
revoke all on function public.t2_bildirishnoma_chipta_ol_v1(text) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_chipta_ol_v1(text) to service_role;

-- t2-outbox-bildirishnoma (1-59/5) dan bir daqiqa keyin: yangi xabar shu aylanadayoq ketadi.
select cron.schedule('t2-bildirishnoma-turt', '2-59/5 * * * *', 'select public.t2_bildirishnoma_turt_v1()');
commit;
