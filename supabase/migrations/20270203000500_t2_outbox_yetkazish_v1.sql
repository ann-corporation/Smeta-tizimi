-- T2 OUTBOX YETKAZISH v1 — t2_outbox → t2_bildirishnoma (mavjud) → Telegram (mavjud, kengaytiriladi) va PUSH (yangi kanal, shu navbat shakli).
-- Holat: QO'LLANMAGAN (egasi qo'llaydi). CRON YARATILMAYDI. Faqat qo'shimcha; mavjud jadval/funksiyalarga faqat `create or replace` / `add column`.
-- Talab: 20261203000500 (t2_bildirishnoma_tg + navbat/natija RPC), 20261108000000 (t2_bildirishnoma, t2_azolik).
--
-- Ikkinchi outbox YO'Q: manba o'sha t2_outbox → t2_outbox_ishlov_v1 → t2_bildirishnoma. Bu yerda faqat yetkazish holati kengayadi:
--  1. Yetkaziladigan mavzular ro'yxati bitta funksiyada (t2_bildirishnoma_yetkaz_mavzu_v1): hujjat.* (avvalgidek) + taqdim (tomon.taqdim,
--     tekshiruv.yuborildi), qaror (tomon.qaror, tekshiruv.qaror, chizma.qaror). Murojaat: hujjat.xat_keldi (avvaldan) va murojaat_id li tomon.* hodisalari.
--  2. Qayta urinish BACKOFF: t2_bildirishnoma_tg.keyingi_urinish (15 → 30 → 60 daqiqa, eng ko'pi 4 soat); max urinishdan keyin xato_yakuniy (dead-letter).
--  3. PUSH: t2_bildirishnoma_qurilma (qurilma tokenlari) + t2_bildirishnoma_push (bildirishnoma boshiga bitta qator, Telegram bilan bir xil holat mashinasi).
--     Qurilma tokeni bo'lmagan foydalanuvchi uchun qator ochilmaydi. Foydalanuvchi sozlamasi: qurilma qatori `faol=false` — push kelmaydi;
--     Telegram sozlamasi — mavjud t2_telegram_ulanish.bildirishnoma ('topshiriq' kaliti, t2_telegram_manzil_v1).
--  4. Idempotentlik: (bildirishnoma_id, kanal) bo'yicha bitta qator; claim = FOR UPDATE SKIP LOCKED + darhol «yuborilmoqda»; yuborildi/nomalum/otkazildi
--     qayta ochilmaydi; javob kelmagan so'rov = nomalum (QAYTA YUBORILMAYDI).
--  5. IO: qisqa partiya (default 25), indeks: t2_bildirishnoma_yangi_idx (yaratildi, faqat o'qilmagan) + ochiq-holat qisman indekslari.
-- Pul summalari xabarda YO'Q (matn faqat qat'iy i18n jumla; push da hatto hujjat raqami ham yo'q — qulflangan ekran).
--
-- JADVALLASH (yaratilmaydi, faqat tavsiya): mavjud GitHub Actions `bildirishnoma-yetkaz` (har 15 daqiqa) → POST /api/bildirishnoma-yetkaz endi
-- Telegram va push partiyasini shu endpointning o'zida bajaradi (yangi workflow/cron kerak emas). Tozalash:
--   select public.t2_bildirishnoma_yetkaz_tozala_v1(90)  -- haftada bir, pg_cron `t2-bildirishnoma-tg-tozala` kabi (hozir yoqilmaydi)

begin;

-- ───────────────────────── 1. Mavzular ro'yxati ─────────────────────────
create or replace function public.t2_bildirishnoma_yetkaz_mavzu_v1(p_mavzu text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(p_mavzu like 'hujjat.%' or p_mavzu in ('tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror'), false)
$$;

create index if not exists t2_bildirishnoma_yangi_idx on public.t2_bildirishnoma (yaratildi) where oqildi is null;

-- ───────────────────────── 2. Telegram: backoff ─────────────────────────
alter table public.t2_bildirishnoma_tg add column if not exists keyingi_urinish timestamptz;

create or replace function public.t2_bildirishnoma_tg_navbat_v1(p_limit integer default 50, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10);
  v_yangi integer; v_otkaz integer; v_nomalum integer; v jsonb;
begin
  insert into public.t2_bildirishnoma_tg (bildirishnoma_id)
  select b.id from public.t2_bildirishnoma b
   where public.t2_bildirishnoma_yetkaz_mavzu_v1(b.mavzu) and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
  on conflict (bildirishnoma_id) do nothing;
  get diagnostics v_yangi = row_count;

  update public.t2_bildirishnoma_tg g set holat = 'otkazildi', oxirgi_xato = 'OQILGAN_YOKI_AZO_EMAS', yangilandi = now()
    from public.t2_bildirishnoma b
   where b.id = g.bildirishnoma_id and g.holat in ('navbat', 'xato')
     and (b.oqildi is not null or (b.kompaniya_id is not null and not exists (
           select 1 from public.t2_azolik a where a.foydalanuvchi_id = b.foydalanuvchi_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol')));
  get diagnostics v_otkaz = row_count;

  update public.t2_bildirishnoma_tg set holat = 'nomalum', oxirgi_xato = 'NATIJA_KELMADI', yangilandi = now()
   where holat = 'yuborilmoqda' and yangilandi < now() - interval '30 minutes';
  get diagnostics v_nomalum = row_count;

  with tanlov as (
    select g.bildirishnoma_id from public.t2_bildirishnoma_tg g
     where g.holat in ('navbat', 'xato') and g.urinish < v_max
       and (g.keyingi_urinish is null or g.keyingi_urinish <= now())
     order by g.bildirishnoma_id
     limit v_lim
     for update skip locked
  ), olindi as (
    update public.t2_bildirishnoma_tg g set holat = 'yuborilmoqda', urinish = g.urinish + 1, keyingi_urinish = null, yangilandi = now()
      from tanlov t where g.bildirishnoma_id = t.bildirishnoma_id
    returning g.bildirishnoma_id, g.urinish
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'foydalanuvchi_id', b.foydalanuvchi_id, 'mavzu', b.mavzu,
                                               'parametrlar', b.parametrlar, 'urinish', o.urinish) order by b.id), '[]'::jsonb)
    into v
    from olindi o join public.t2_bildirishnoma b on b.id = o.bildirishnoma_id;

  return jsonb_build_object('ok', true, 'qatorlar', v, 'navbatga', v_yangi, 'otkazildi', v_otkaz, 'nomalum', v_nomalum);
end $$;

create or replace function public.t2_bildirishnoma_tg_natija_v1(p_natijalar jsonb, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10); v_n integer;
begin
  if p_natijalar is null or jsonb_typeof(p_natijalar) <> 'array' or jsonb_array_length(p_natijalar) > 500 then
    return jsonb_build_object('ok', false, 'code', 'ROYXAT');
  end if;
  with n as (
    select distinct on ((e ->> 'id')::bigint) (e ->> 'id')::bigint as id, e ->> 'holat' as holat, left(e ->> 'xato', 200) as xato
      from jsonb_array_elements(p_natijalar) e
     where jsonb_typeof(e) = 'object' and (e ->> 'id') ~ '^[0-9]{1,18}$' and (e ->> 'holat') in ('yuborildi', 'xato', 'otkazildi', 'nomalum')
     order by (e ->> 'id')::bigint
  )
  update public.t2_bildirishnoma_tg g
     set holat = case when n.holat = 'xato' and g.urinish >= v_max then 'xato_yakuniy' else n.holat end,
         oxirgi_xato = case when n.holat = 'yuborildi' then null else n.xato end,
         keyingi_urinish = case when n.holat = 'xato' and g.urinish < v_max
                                then now() + least(interval '4 hours', interval '15 minutes' * power(2, greatest(g.urinish - 1, 0))) end,
         yangilandi = now()
    from n
   where g.bildirishnoma_id = n.id and g.holat = 'yuborilmoqda';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'yangilandi', v_n);
end $$;

-- ───────────────────────── 3. Push: qurilmalar ─────────────────────────
create table if not exists public.t2_bildirishnoma_qurilma (
  id               bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id),
  platforma        text   not null check (platforma in ('android', 'web')),
  token            text   not null check (length(token) between 20 and 4096),
  til              text   check (til is null or til in ('uz', 'ru', 'en')),
  faol             boolean not null default true,
  xato_soni        integer not null default 0 check (xato_soni >= 0),
  yaratildi        timestamptz not null default now(),
  yangilandi       timestamptz not null default now(),
  unique (token)
);
create index if not exists t2_bildirishnoma_qurilma_foyd_idx on public.t2_bildirishnoma_qurilma (foydalanuvchi_id) where faol;
alter table public.t2_bildirishnoma_qurilma enable row level security;
revoke all on table public.t2_bildirishnoma_qurilma from anon, authenticated;

-- Ro'yxatga olish (idempotent): token boshqa foydalanuvchida bo'lsa shu foydalanuvchiga ko'chadi; bitta foydalanuvchida eng ko'pi 10 faol qurilma.
create or replace function public.t2_bildirishnoma_qurilma_yoz_v1(p_actor_id bigint, p_platforma text, p_token text, p_til text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if p_platforma is null or p_platforma not in ('android', 'web') or p_token is null or length(p_token) not between 20 and 4096
     or (p_til is not null and p_til not in ('uz', 'ru', 'en')) then
    return jsonb_build_object('ok', false, 'code', 'QURILMA_NOTOGRI');
  end if;
  if not exists (select 1 from public.t2_foydalanuvchi f where f.id = p_actor_id and f.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED');
  end if;
  insert into public.t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token, til) values (p_actor_id, p_platforma, p_token, p_til)
  on conflict (token) do update set foydalanuvchi_id = excluded.foydalanuvchi_id, platforma = excluded.platforma, til = excluded.til,
                                    faol = true, xato_soni = 0, yangilandi = now();
  update public.t2_bildirishnoma_qurilma set faol = false, yangilandi = now()
   where id in (select id from public.t2_bildirishnoma_qurilma where foydalanuvchi_id = p_actor_id and faol order by yangilandi desc, id desc offset 10);
  return jsonb_build_object('ok', true);
end $$;

-- Foydalanuvchi sozlamasi: push ni o'chirish (token bo'yicha yoki hammasini).
create or replace function public.t2_bildirishnoma_qurilma_ochir_v1(p_actor_id bigint, p_token text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  update public.t2_bildirishnoma_qurilma set faol = false, yangilandi = now()
   where foydalanuvchi_id = p_actor_id and faol and (p_token is null or token = p_token);
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'ochirildi', v_n);
end $$;

-- ───────────────────────── 4. Push: yetkazish holati ─────────────────────────
create table if not exists public.t2_bildirishnoma_push (
  bildirishnoma_id bigint primary key references public.t2_bildirishnoma(id) on delete cascade,
  holat            text   not null default 'navbat'
                   check (holat in ('navbat','yuborilmoqda','yuborildi','xato','xato_yakuniy','otkazildi','nomalum')),
  urinish          integer not null default 0 check (urinish between 0 and 10),
  keyingi_urinish  timestamptz,
  oxirgi_xato      text   check (oxirgi_xato is null or length(oxirgi_xato) <= 200),
  yaratildi        timestamptz not null default now(),
  yangilandi       timestamptz not null default now()
);
create index if not exists t2_bildirishnoma_push_ochiq_idx on public.t2_bildirishnoma_push (holat, bildirishnoma_id)
  where holat in ('navbat','xato','yuborilmoqda');
alter table public.t2_bildirishnoma_push enable row level security;
revoke all on table public.t2_bildirishnoma_push from anon, authenticated;

create or replace function public.t2_bildirishnoma_push_navbat_v1(p_limit integer default 25, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10);
  v_yangi integer; v_otkaz integer; v_nomalum integer; v jsonb;
begin
  -- Faqat faol qurilmasi bor foydalanuvchilarga qator ochiladi.
  insert into public.t2_bildirishnoma_push (bildirishnoma_id)
  select b.id from public.t2_bildirishnoma b
   where public.t2_bildirishnoma_yetkaz_mavzu_v1(b.mavzu) and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
     and exists (select 1 from public.t2_bildirishnoma_qurilma q where q.foydalanuvchi_id = b.foydalanuvchi_id and q.faol)
  on conflict (bildirishnoma_id) do nothing;
  get diagnostics v_yangi = row_count;

  update public.t2_bildirishnoma_push g set holat = 'otkazildi', oxirgi_xato = 'OQILGAN_YOKI_AZO_EMAS', yangilandi = now()
    from public.t2_bildirishnoma b
   where b.id = g.bildirishnoma_id and g.holat in ('navbat', 'xato')
     and (b.oqildi is not null or (b.kompaniya_id is not null and not exists (
           select 1 from public.t2_azolik a where a.foydalanuvchi_id = b.foydalanuvchi_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol')));
  get diagnostics v_otkaz = row_count;

  update public.t2_bildirishnoma_push set holat = 'nomalum', oxirgi_xato = 'NATIJA_KELMADI', yangilandi = now()
   where holat = 'yuborilmoqda' and yangilandi < now() - interval '30 minutes';
  get diagnostics v_nomalum = row_count;

  with tanlov as (
    select g.bildirishnoma_id from public.t2_bildirishnoma_push g
     where g.holat in ('navbat', 'xato') and g.urinish < v_max
       and (g.keyingi_urinish is null or g.keyingi_urinish <= now())
     order by g.bildirishnoma_id
     limit v_lim
     for update skip locked
  ), olindi as (
    update public.t2_bildirishnoma_push g set holat = 'yuborilmoqda', urinish = g.urinish + 1, keyingi_urinish = null, yangilandi = now()
      from tanlov t where g.bildirishnoma_id = t.bildirishnoma_id
    returning g.bildirishnoma_id, g.urinish
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'foydalanuvchi_id', b.foydalanuvchi_id, 'mavzu', b.mavzu, 'parametrlar', b.parametrlar,
           'urinish', o.urinish,
           'qurilmalar', coalesce((select jsonb_agg(jsonb_build_object('token', q.token, 'til', q.til) order by q.id)
                                     from (select * from public.t2_bildirishnoma_qurilma x where x.foydalanuvchi_id = b.foydalanuvchi_id and x.faol order by x.id limit 5) q), '[]'::jsonb)
         ) order by b.id), '[]'::jsonb)
    into v
    from olindi o join public.t2_bildirishnoma b on b.id = o.bildirishnoma_id;

  return jsonb_build_object('ok', true, 'qatorlar', v, 'navbatga', v_yangi, 'otkazildi', v_otkaz, 'nomalum', v_nomalum);
end $$;

-- natija elementi: {id, holat, xato?, yaroqsiz?: [token...]} — yaroqsiz tokenlar (UNREGISTERED) o'chiriladi.
create or replace function public.t2_bildirishnoma_push_natija_v1(p_natijalar jsonb, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10); v_n integer; v_q integer := 0;
begin
  if p_natijalar is null or jsonb_typeof(p_natijalar) <> 'array' or jsonb_array_length(p_natijalar) > 500 then
    return jsonb_build_object('ok', false, 'code', 'ROYXAT');
  end if;
  with n as (
    select distinct on ((e ->> 'id')::bigint) (e ->> 'id')::bigint as id, e ->> 'holat' as holat, left(e ->> 'xato', 200) as xato
      from jsonb_array_elements(p_natijalar) e
     where jsonb_typeof(e) = 'object' and (e ->> 'id') ~ '^[0-9]{1,18}$' and (e ->> 'holat') in ('yuborildi', 'xato', 'otkazildi', 'nomalum')
     order by (e ->> 'id')::bigint
  )
  update public.t2_bildirishnoma_push g
     set holat = case when n.holat = 'xato' and g.urinish >= v_max then 'xato_yakuniy' else n.holat end,
         oxirgi_xato = case when n.holat = 'yuborildi' then null else n.xato end,
         keyingi_urinish = case when n.holat = 'xato' and g.urinish < v_max
                                then now() + least(interval '4 hours', interval '15 minutes' * power(2, greatest(g.urinish - 1, 0))) end,
         yangilandi = now()
    from n
   where g.bildirishnoma_id = n.id and g.holat = 'yuborilmoqda';
  get diagnostics v_n = row_count;

  update public.t2_bildirishnoma_qurilma set faol = false, yangilandi = now()
   where faol and token in (
     select t.v from jsonb_array_elements(p_natijalar) e, jsonb_array_elements_text(case when jsonb_typeof(e -> 'yaroqsiz') = 'array' then e -> 'yaroqsiz' else '[]'::jsonb end) t(v)
      where jsonb_typeof(e) = 'object');
  get diagnostics v_q = row_count;
  return jsonb_build_object('ok', true, 'yangilandi', v_n, 'qurilma_ochirildi', v_q);
end $$;

-- ───────────────────────── 5. Tozalash (yakuniy holatlar; jadvalga ulanmagan) ─────────────────────────
create or replace function public.t2_bildirishnoma_yetkaz_tozala_v1(p_kun integer default 90)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kun integer := least(greatest(coalesce(p_kun, 90), 7), 3650); a integer; b integer;
begin
  delete from public.t2_bildirishnoma_tg where holat in ('yuborildi','xato_yakuniy','otkazildi','nomalum') and yangilandi < now() - make_interval(days => v_kun);
  get diagnostics a = row_count;
  delete from public.t2_bildirishnoma_push where holat in ('yuborildi','xato_yakuniy','otkazildi','nomalum') and yangilandi < now() - make_interval(days => v_kun);
  get diagnostics b = row_count;
  return jsonb_build_object('ok', true, 'tg', a, 'push', b);
end $$;

-- ───────────────────────── 6. Grantlar ─────────────────────────
revoke all on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_tg_navbat_v1(integer, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_tg_natija_v1(jsonb, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_qurilma_yoz_v1(bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_qurilma_ochir_v1(bigint, text) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_push_navbat_v1(integer, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_push_natija_v1(jsonb, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_yetkaz_tozala_v1(integer) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_yetkaz_mavzu_v1(text) to service_role;
grant execute on function public.t2_bildirishnoma_tg_navbat_v1(integer, integer) to service_role;
grant execute on function public.t2_bildirishnoma_tg_natija_v1(jsonb, integer) to service_role;
grant execute on function public.t2_bildirishnoma_qurilma_yoz_v1(bigint, text, text, text) to service_role;
grant execute on function public.t2_bildirishnoma_qurilma_ochir_v1(bigint, text) to service_role;
grant execute on function public.t2_bildirishnoma_push_navbat_v1(integer, integer) to service_role;
grant execute on function public.t2_bildirishnoma_push_natija_v1(jsonb, integer) to service_role;
grant execute on function public.t2_bildirishnoma_yetkaz_tozala_v1(integer) to service_role;

commit;
