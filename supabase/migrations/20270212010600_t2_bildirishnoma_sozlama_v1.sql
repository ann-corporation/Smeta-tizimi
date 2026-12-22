-- T2 BILDIRISHNOMA SOZLAMA v1 — har foydalanuvchi qaysi bildirishnoma qaysi kanalda kelishini va tinch soatni o'zi belgilaydi.
-- Holat: QO'LLANMAGAN (egasi qo'llaydi). CRON YARATILMAYDI. Talab: 20270203000500 (t2_bildirishnoma_tg/push + navbat/natija RPC).
--
-- Qoidalar:
--  * Qator YO'Q = bugungi xatti-harakat (hamma kanal yoqiq, tinch soat yo'q). Faqat o'zgartirilgan qiymatlar saqlanadi.
--  * Ilova ichidagi bildirishnoma (t2_bildirishnoma) HAR DOIM yoziladi — bu migratsiya unga tegmaydi. Sozlama faqat push va Telegram uchun.
--  * Tinch soat: Asia/Tashkent (UTC+5, yozgi vaqt yo'q), yarim tundan o'tishi mumkin. Boshi kiradi, oxiri kirmaydi. Hisob TS tomonda
--    (src/lib/bildirishnoma-sozlama.ts); baza faqat qiymatni saqlaydi va tekshiradi.
--  * Ushlash: yangi natija holati `ushlandi` — qator «navbat» ga qaytadi, keyingi_urinish = tinch soat oxiri, urinish sanog'i sarflanmaydi.
--    Yangi cron YO'Q: shu 15 daqiqalik tik tinch soat tugagach oladi. Navbat RPC endi `ushlangan` belgisini ham qaytaradi (umumiy xabar uchun).
--    Foydalanuvchi ilovada o'qisa, ushlangan qator mavjud qoida bilan «otkazildi» bo'ladi (OQILGAN_YOKI_AZO_EMAS).
--  * Yetkazuvchi sozlamani BITTA so'rov bilan o'qiydi (t2_bildirishnoma_sozlama_toplam_v1, <= 400 foydalanuvchi): qator boshiga so'rov yo'q.
--  * Faqat service_role; actor = sessiyadagi foydalanuvchi; o'zga foydalanuvchi qatori rad etiladi.
--  * Tur guruhlari (hujjat, akt, tomon, chizma, narx, bitim) — src/lib/bildirishnoma-sozlama.ts GURUHLAR bilan bir xil (repo testi tekshiradi).
begin;
set local lock_timeout = '3s';

create table if not exists public.t2_bildirishnoma_sozlama (
  foydalanuvchi_id bigint primary key references public.t2_foydalanuvchi(id) on delete cascade,
  guruhlar         jsonb not null default '{}'::jsonb check (jsonb_typeof(guruhlar) = 'object'),   -- {guruh: {push?: false, telegram?: false}}; faqat o'chirilganlar
  tinch_yoqilgan   boolean not null default false,
  tinch_boshi      time not null default '22:00',
  tinch_oxiri      time not null default '07:00',
  operation_id     uuid,
  yaratildi        timestamptz not null default now(),
  yangilandi       timestamptz not null default now()
);
alter table public.t2_bildirishnoma_sozlama enable row level security;
revoke all on table public.t2_bildirishnoma_sozlama from public, anon, authenticated;

-- Tur guruhlari (tekshiruv uchun).
create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim'] $$;

-- Foydalanuvchi o'z sozlamasini o'qiydi.
create or replace function public.t2_bildirishnoma_sozlama_ol_v1(p_actor_id bigint, p_foydalanuvchi_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_bildirishnoma_sozlama;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if p_foydalanuvchi_id is not null and p_foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'BEGONA_QATOR'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi f where f.id = p_actor_id and f.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select * into r from public.t2_bildirishnoma_sozlama s where s.foydalanuvchi_id = p_actor_id;
  if not found then
    return jsonb_build_object('ok', true, 'mavjud', false, 'guruhlar', '{}'::jsonb,
      'tinch', jsonb_build_object('yoqilgan', false, 'boshi', '22:00', 'oxiri', '07:00'));
  end if;
  return jsonb_build_object('ok', true, 'mavjud', true, 'guruhlar', r.guruhlar,
    'tinch', jsonb_build_object('yoqilgan', r.tinch_yoqilgan, 'boshi', to_char(r.tinch_boshi, 'HH24:MI'), 'oxiri', to_char(r.tinch_oxiri, 'HH24:MI')));
end $$;

-- Foydalanuvchi o'z sozlamasini yozadi (to'liq holat; takror operation_id — qayta yozilmaydi; o'zgarmasa — yozuv yo'q).
create or replace function public.t2_bildirishnoma_sozlama_yoz_v1(p_actor_id bigint, p_guruhlar jsonb, p_tinch jsonb,
  p_operation_id uuid default null, p_foydalanuvchi_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_g jsonb := '{}'::jsonb; v_k text; v_kn text; v_v jsonb; v_gk jsonb;
  v_yoq boolean := false; v_bosh time := '22:00'; v_okh time := '07:00';
  v_bor public.t2_bildirishnoma_sozlama; v_n integer;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if p_foydalanuvchi_id is not null and p_foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'BEGONA_QATOR'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi f where f.id = p_actor_id and f.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;

  if p_guruhlar is not null then
    if jsonb_typeof(p_guruhlar) <> 'object' then return jsonb_build_object('ok', false, 'code', 'GURUH_NOTOGRI'); end if;
    for v_k, v_v in select * from jsonb_each(p_guruhlar) loop
      if not (v_k = any (public._t2_bildirishnoma_guruhlar_v1())) or jsonb_typeof(v_v) <> 'object' then
        return jsonb_build_object('ok', false, 'code', 'GURUH_NOTOGRI'); end if;
      v_gk := '{}'::jsonb;
      for v_kn in select jsonb_object_keys(v_v) loop
        if v_kn not in ('push', 'telegram') or jsonb_typeof(v_v -> v_kn) <> 'boolean' then
          return jsonb_build_object('ok', false, 'code', 'KANAL_NOTOGRI'); end if;
        if (v_v ->> v_kn) = 'false' then v_gk := v_gk || jsonb_build_object(v_kn, false); end if;   -- faqat o'chirilganlar saqlanadi
      end loop;
      if v_gk <> '{}'::jsonb then v_g := v_g || jsonb_build_object(v_k, v_gk); end if;
    end loop;
  end if;

  if p_tinch is not null then
    if jsonb_typeof(p_tinch) <> 'object' or jsonb_typeof(p_tinch -> 'yoqilgan') is distinct from 'boolean' then
      return jsonb_build_object('ok', false, 'code', 'TINCH_NOTOGRI'); end if;
    v_yoq := (p_tinch ->> 'yoqilgan')::boolean;
    if coalesce(p_tinch ->> 'boshi', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(p_tinch ->> 'oxiri', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      return jsonb_build_object('ok', false, 'code', 'TINCH_NOTOGRI'); end if;
    v_bosh := (p_tinch ->> 'boshi')::time; v_okh := (p_tinch ->> 'oxiri')::time;
    if v_yoq and v_bosh = v_okh then return jsonb_build_object('ok', false, 'code', 'TINCH_NOTOGRI'); end if;
  end if;

  select * into v_bor from public.t2_bildirishnoma_sozlama s where s.foydalanuvchi_id = p_actor_id;
  if found and p_operation_id is not null and v_bor.operation_id = p_operation_id then
    return jsonb_build_object('ok', true, 'takror', true);
  end if;
  -- p_guruhlar / p_tinch null — o'sha qism o'zgarmaydi.
  if found then
    if p_guruhlar is null then v_g := v_bor.guruhlar; end if;
    if p_tinch is null then v_yoq := v_bor.tinch_yoqilgan; v_bosh := v_bor.tinch_boshi; v_okh := v_bor.tinch_oxiri; end if;
  end if;

  insert into public.t2_bildirishnoma_sozlama as s (foydalanuvchi_id, guruhlar, tinch_yoqilgan, tinch_boshi, tinch_oxiri, operation_id)
  values (p_actor_id, v_g, v_yoq, v_bosh, v_okh, p_operation_id)
  on conflict (foydalanuvchi_id) do update
    set guruhlar = excluded.guruhlar, tinch_yoqilgan = excluded.tinch_yoqilgan, tinch_boshi = excluded.tinch_boshi, tinch_oxiri = excluded.tinch_oxiri,
        operation_id = excluded.operation_id, yangilandi = now()
    where (s.guruhlar, s.tinch_yoqilgan, s.tinch_boshi, s.tinch_oxiri) is distinct from (excluded.guruhlar, excluded.tinch_yoqilgan, excluded.tinch_boshi, excluded.tinch_oxiri);
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'takror', false, 'yozildi', v_n) || public.t2_bildirishnoma_sozlama_ol_v1(p_actor_id) - 'ok';
end $$;

-- Yetkazuvchi uchun: partiyadagi foydalanuvchilar sozlamasi, BITTA so'rov (PK bo'yicha). Qatori yo'q foydalanuvchi qaytmaydi (= bugungidek).
create or replace function public.t2_bildirishnoma_sozlama_toplam_v1(p_users bigint[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_users is null or coalesce(array_length(p_users, 1), 0) > 400 then return jsonb_build_object('ok', false, 'code', 'ROYXAT'); end if;
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object('foydalanuvchi_id', s.foydalanuvchi_id, 'guruhlar', s.guruhlar,
             'tinch', jsonb_build_object('yoqilgan', s.tinch_yoqilgan, 'boshi', to_char(s.tinch_boshi, 'HH24:MI'), 'oxiri', to_char(s.tinch_oxiri, 'HH24:MI')))
           order by s.foydalanuvchi_id)
      from public.t2_bildirishnoma_sozlama s where s.foydalanuvchi_id = any (p_users)), '[]'::jsonb));
end $$;

-- ───────────────────────── Navbat/natija: «ushlandi» ─────────────────────────
-- 20270203000500 dagi ta'riflar + (navbat) `ushlangan` belgisi + (natija) holat `ushlandi`.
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
    returning g.bildirishnoma_id, g.urinish, (g.oxirgi_xato = 'USHLANDI') as ushlangan
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'foydalanuvchi_id', b.foydalanuvchi_id, 'mavzu', b.mavzu,
                                               'parametrlar', b.parametrlar, 'urinish', o.urinish, 'ushlangan', coalesce(o.ushlangan, false)) order by b.id), '[]'::jsonb)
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
    select distinct on ((e ->> 'id')::bigint) (e ->> 'id')::bigint as id, e ->> 'holat' as holat, left(e ->> 'xato', 200) as xato,
           case when (e ->> 'qadar') ~ '^\d{4}-\d{2}-\d{2}T' then (e ->> 'qadar')::timestamptz end as qadar
      from jsonb_array_elements(p_natijalar) e
     where jsonb_typeof(e) = 'object' and (e ->> 'id') ~ '^[0-9]{1,18}$' and (e ->> 'holat') in ('yuborildi', 'xato', 'otkazildi', 'nomalum', 'ushlandi')
     order by (e ->> 'id')::bigint
  )
  update public.t2_bildirishnoma_tg g
     set holat = case when n.holat = 'ushlandi' then 'navbat'
                      when n.holat = 'xato' and g.urinish >= v_max then 'xato_yakuniy' else n.holat end,
         urinish = case when n.holat = 'ushlandi' then greatest(g.urinish - 1, 0) else g.urinish end,
         oxirgi_xato = case when n.holat = 'yuborildi' then null when n.holat = 'ushlandi' then 'USHLANDI' else n.xato end,
         keyingi_urinish = case when n.holat = 'ushlandi' then least(greatest(coalesce(n.qadar, now() + interval '15 minutes'), now()), now() + interval '14 hours')
                                when n.holat = 'xato' and g.urinish < v_max
                                then now() + least(interval '4 hours', interval '15 minutes' * power(2, greatest(g.urinish - 1, 0))) end,
         yangilandi = now()
    from n
   where g.bildirishnoma_id = n.id and g.holat = 'yuborilmoqda';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'yangilandi', v_n);
end $$;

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
    returning g.bildirishnoma_id, g.urinish, (g.oxirgi_xato = 'USHLANDI') as ushlangan
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'foydalanuvchi_id', b.foydalanuvchi_id, 'mavzu', b.mavzu, 'parametrlar', b.parametrlar,
           'urinish', o.urinish, 'ushlangan', coalesce(o.ushlangan, false),
           'qurilmalar', coalesce((select jsonb_agg(jsonb_build_object('token', q.token, 'til', q.til) order by q.id)
                                     from (select * from public.t2_bildirishnoma_qurilma x where x.foydalanuvchi_id = b.foydalanuvchi_id and x.faol order by x.id limit 5) q), '[]'::jsonb)
         ) order by b.id), '[]'::jsonb)
    into v
    from olindi o join public.t2_bildirishnoma b on b.id = o.bildirishnoma_id;

  return jsonb_build_object('ok', true, 'qatorlar', v, 'navbatga', v_yangi, 'otkazildi', v_otkaz, 'nomalum', v_nomalum);
end $$;

create or replace function public.t2_bildirishnoma_push_natija_v1(p_natijalar jsonb, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10); v_n integer; v_q integer := 0;
begin
  if p_natijalar is null or jsonb_typeof(p_natijalar) <> 'array' or jsonb_array_length(p_natijalar) > 500 then
    return jsonb_build_object('ok', false, 'code', 'ROYXAT');
  end if;
  with n as (
    select distinct on ((e ->> 'id')::bigint) (e ->> 'id')::bigint as id, e ->> 'holat' as holat, left(e ->> 'xato', 200) as xato,
           case when (e ->> 'qadar') ~ '^\d{4}-\d{2}-\d{2}T' then (e ->> 'qadar')::timestamptz end as qadar
      from jsonb_array_elements(p_natijalar) e
     where jsonb_typeof(e) = 'object' and (e ->> 'id') ~ '^[0-9]{1,18}$' and (e ->> 'holat') in ('yuborildi', 'xato', 'otkazildi', 'nomalum', 'ushlandi')
     order by (e ->> 'id')::bigint
  )
  update public.t2_bildirishnoma_push g
     set holat = case when n.holat = 'ushlandi' then 'navbat'
                      when n.holat = 'xato' and g.urinish >= v_max then 'xato_yakuniy' else n.holat end,
         urinish = case when n.holat = 'ushlandi' then greatest(g.urinish - 1, 0) else g.urinish end,
         oxirgi_xato = case when n.holat = 'yuborildi' then null when n.holat = 'ushlandi' then 'USHLANDI' else n.xato end,
         keyingi_urinish = case when n.holat = 'ushlandi' then least(greatest(coalesce(n.qadar, now() + interval '15 minutes'), now()), now() + interval '14 hours')
                                when n.holat = 'xato' and g.urinish < v_max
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

-- ───────────────────────── Grantlar ─────────────────────────
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_sozlama_ol_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_sozlama_yoz_v1(bigint, jsonb, jsonb, uuid, bigint) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_sozlama_toplam_v1(bigint[]) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_tg_navbat_v1(integer, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_tg_natija_v1(jsonb, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_push_navbat_v1(integer, integer) from public, anon, authenticated;
revoke all on function public.t2_bildirishnoma_push_natija_v1(jsonb, integer) from public, anon, authenticated;
grant execute on function public.t2_bildirishnoma_sozlama_ol_v1(bigint, bigint) to service_role;
grant execute on function public.t2_bildirishnoma_sozlama_yoz_v1(bigint, jsonb, jsonb, uuid, bigint) to service_role;
grant execute on function public.t2_bildirishnoma_sozlama_toplam_v1(bigint[]) to service_role;
grant execute on function public.t2_bildirishnoma_tg_navbat_v1(integer, integer) to service_role;
grant execute on function public.t2_bildirishnoma_tg_natija_v1(jsonb, integer) to service_role;
grant execute on function public.t2_bildirishnoma_push_navbat_v1(integer, integer) to service_role;
grant execute on function public.t2_bildirishnoma_push_natija_v1(jsonb, integer) to service_role;

commit;
