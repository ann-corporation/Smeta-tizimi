-- ROLLBACK 20270212010600_t2_bildirishnoma_sozlama_v1: navbat/natija RPC lari 20270203000500 dagi ta'rifga qaytadi, sozlama jadvali va RPC lari olib tashlanadi.
-- DIQQAT: sozlama jadvali o'chadi (foydalanuvchilarning tanlovi yo'qoladi). Ushlangan ('navbat' + oxirgi_xato='USHLANDI') qatorlar eski kodda oddiy navbat qatori sifatida
-- keyingi_urinish vaqtida yetkaziladi.
begin;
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

drop function if exists public.t2_bildirishnoma_sozlama_toplam_v1(bigint[]);
drop function if exists public.t2_bildirishnoma_sozlama_yoz_v1(bigint, jsonb, jsonb, uuid, bigint);
drop function if exists public.t2_bildirishnoma_sozlama_ol_v1(bigint, bigint);
drop function if exists public._t2_bildirishnoma_guruhlar_v1();
drop table if exists public.t2_bildirishnoma_sozlama;

commit;