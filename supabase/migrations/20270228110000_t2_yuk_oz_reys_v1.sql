-- LOGISTIKA: tashuvchi firmaning O'Z reysi.
-- 1) O'z qoralama yukiga o'z mashinasi va o'z haydovchisini biriktirish (bron/taklif/narx yaratilmaydi, birjaga chiqmaydi).
-- 2) Haydovchini login-siz, ism + telefon bilan qo'shish; keyin akkauntga bog'lash. Akkaunt yaratilmaydi, SMS/taklif yuborilmaydi.
-- 3) Yukda o'z mijozining ismi va telefoni (faqat yuk egasi kompaniya ko'radi: birja ro'yxatlariga kirmaydi).
-- Mavjud funksiyalar o'zgarmaydi: eski park ro'yxati login-siz haydovchini ko'rsatmaydi (ichki join), tayinla/qabul tegilmagan.
-- Yuk birjaga e'lon qilinsa (holat 'elon') o'z-reys biriktiruvi tozalanadi. Qaytarish: .rollback.sql

set local lock_timeout = '5s';

alter table public.t2_yb_haydovchi alter column foydalanuvchi_id drop not null;
alter table public.t2_yb_haydovchi add column if not exists ism text check (ism is null or length(ism) <= 200);
alter table public.t2_yb_haydovchi add column if not exists telefon text check (telefon is null or length(telefon) <= 30);
alter table public.t2_yb_haydovchi drop constraint if exists t2_yb_haydovchi_kim_chk;
alter table public.t2_yb_haydovchi add constraint t2_yb_haydovchi_kim_chk
  check (foydalanuvchi_id is not null or (coalesce(length(btrim(ism)), 0) >= 2 and telefon is not null));

alter table public.t2_yb_yuk add column if not exists oz_mashina_id bigint references public.t2_yb_mashina(id) on delete set null;
alter table public.t2_yb_yuk add column if not exists oz_haydovchi_id bigint references public.t2_yb_haydovchi(id) on delete set null;
alter table public.t2_yb_yuk add column if not exists mijoz_ism text check (mijoz_ism is null or length(mijoz_ism) <= 200);
alter table public.t2_yb_yuk add column if not exists mijoz_telefon text check (mijoz_telefon is null or length(mijoz_telefon) <= 30);

create or replace function public._t2_yb_oz_elon_trg() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.oz_mashina_id := null; new.oz_haydovchi_id := null;
  return new;
end $$;
drop trigger if exists t2_yb_oz_elon on public.t2_yb_yuk;
create trigger t2_yb_oz_elon before update of holat on public.t2_yb_yuk for each row
  when (new.holat = 'elon' and old.holat is distinct from 'elon') execute function public._t2_yb_oz_elon_trg();

-- Faqat firma profili; aktor shu kompaniyaning faol a'zosi bo'lishi shart (profil egasi firmadan chiqarilgan bo'lsa ham rad).
create or replace function public._t2_yb_oz_firma(p_actor bigint, p_data jsonb) returns public.t2_yb_tashuvchi
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_yb_tashuvchi;
begin
  v := public._t2_yb_tashuvchi_tanla(p_actor, p_data);
  if v.tur <> 'firma' or v.kompaniya_id is null then raise exception 'FAQAT_FIRMA' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_azolik a where a.kompaniya_id = v.kompaniya_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol') then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  return v;
end $$;

-- Login-siz haydovchi kartochkasi (ism + telefon). Shu telefonli login-siz kartochka bo'lsa yangilanadi.
create or replace function public.t2_yb_haydovchi_karta_qosh_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; v_ism text := public._t2_yb_matn(p_data, 'ism', 200);
  v_tel text := regexp_replace(coalesce(public._t2_yb_matn(p_data, 'telefon', 40), ''), '[^0-9+]', '', 'g'); v_id bigint;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'haydovchi_karta_qosh'); if v_t is not null then return v_t; end if;
  if v_ism is null or length(v_ism) < 2 then return jsonb_build_object('ok', false, 'code', 'ISM_KERAK'); end if;
  if v_tel !~ '^\+?[0-9]{7,15}$' then return jsonb_build_object('ok', false, 'code', 'TELEFON_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_yb_haydovchi|' || tsh.id, 0));
  update public.t2_yb_haydovchi set ism = v_ism, holat = 'faol' where tashuvchi_id = tsh.id and foydalanuvchi_id is null and telefon = v_tel returning id into v_id;
  if v_id is null then
    insert into public.t2_yb_haydovchi (tashuvchi_id, ism, telefon) values (tsh.id, v_ism, v_tel) returning id into v_id;
  end if;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'haydovchi_karta_qosh', jsonb_build_object('ok', true, 'haydovchi_karta_id', v_id));
end $$;

-- Kartochkani mavjud akkauntga bog'lash: login firma a'zosi bo'lishi shart (p2_haydovchi_qosh bilan bir xil qoida).
create or replace function public.t2_yb_haydovchi_bogla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; h public.t2_yb_haydovchi; v_login text := lower(public._t2_yb_matn(p_data, 'login', 80)); u bigint;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'haydovchi_bogla'); if v_t is not null then return v_t; end if;
  select * into h from public.t2_yb_haydovchi where id = public._t2_yb_son(p_data, 'haydovchi_karta_id')::bigint and tashuvchi_id = tsh.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_FIRMANIKI_EMAS'); end if;
  if h.foydalanuvchi_id is not null then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_BOGLANGAN'); end if;
  if v_login is null then return jsonb_build_object('ok', false, 'code', 'LOGIN_KERAK'); end if;
  select id into u from public.t2_foydalanuvchi where lower(login) = v_login and holat = 'faol';
  if u is null then return jsonb_build_object('ok', false, 'code', 'FOYDALANUVCHI_TOPILMADI'); end if;
  if not exists (select 1 from public.t2_azolik a where a.kompaniya_id = tsh.kompaniya_id and a.foydalanuvchi_id = u and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'FIRMA_AZOSI_EMAS');
  end if;
  if exists (select 1 from public.t2_yb_haydovchi x where x.tashuvchi_id = tsh.id and x.foydalanuvchi_id = u) then
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_HAYDOVCHI');
  end if;
  update public.t2_yb_haydovchi set foydalanuvchi_id = u where id = h.id;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'haydovchi_bogla', jsonb_build_object('ok', true, 'haydovchi_karta_id', h.id, 'haydovchi_id', u));
end $$;

-- O'z qoralama yuki: mashina / haydovchi / mijoz. Faqat so'rovda BOR kalit o'zgaradi (null = tozalash).
create or replace function public.t2_yb_oz_reys_saqla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; y public.t2_yb_yuk;
  v_m bigint := public._t2_yb_son(p_data, 'mashina_id')::bigint; v_h bigint := public._t2_yb_son(p_data, 'haydovchi_karta_id')::bigint;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'oz_reys_saqla'); if v_t is not null then return v_t; end if;
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint and kompaniya_id = tsh.kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'YUK_TOPILMADI'); end if;
  if y.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', y.holat); end if;
  if v_m is not null and not exists (select 1 from public.t2_yb_mashina where id = v_m and tashuvchi_id = tsh.id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASHINA_FIRMANIKI_EMAS');
  end if;
  if v_h is not null and not exists (select 1 from public.t2_yb_haydovchi where id = v_h and tashuvchi_id = tsh.id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_FIRMANIKI_EMAS');
  end if;
  update public.t2_yb_yuk set
    oz_mashina_id = case when p_data ? 'mashina_id' then v_m else oz_mashina_id end,
    oz_haydovchi_id = case when p_data ? 'haydovchi_karta_id' then v_h else oz_haydovchi_id end,
    mijoz_ism = case when p_data ? 'mijoz_ism' then public._t2_yb_matn(p_data, 'mijoz_ism', 200) else mijoz_ism end,
    mijoz_telefon = case when p_data ? 'mijoz_telefon' then public._t2_yb_matn(p_data, 'mijoz_telefon', 30) else mijoz_telefon end,
    versiya = versiya + 1
  where id = y.id returning * into y;
  perform public._t2_yb_hodisa(y.id, null, 'oz_reys', p_actor_id, jsonb_strip_nulls(jsonb_build_object('mashina_id', y.oz_mashina_id, 'haydovchi_karta_id', y.oz_haydovchi_id)));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'oz_reys_saqla', jsonb_build_object('ok', true, 'yuk_id', y.id, 'versiya', y.versiya,
    'mashina_id', y.oz_mashina_id, 'haydovchi_karta_id', y.oz_haydovchi_id));
end $$;

-- O'z reys ekrani uchun: barcha haydovchilar (login-siz ham), mashinalar, kompaniyaning o'z qoralama yuklari.
create or replace function public.t2_yb_oz_park_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  return jsonb_build_object('ok', true, 'tashuvchi_id', tsh.id,
    'haydovchilar', coalesce((select jsonb_agg(jsonb_build_object('haydovchi_karta_id', h.id, 'foydalanuvchi_id', h.foydalanuvchi_id, 'ism', coalesce(f.ism, h.ism),
        'telefon', h.telefon, 'boglangan', h.foydalanuvchi_id is not null, 'holat', h.holat) order by h.id)
      from public.t2_yb_haydovchi h left join public.t2_foydalanuvchi f on f.id = h.foydalanuvchi_id where h.tashuvchi_id = tsh.id), '[]'::jsonb),
    'mashinalar', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'davlat_raqami', m.davlat_raqami, 'turi', m.turi, 'yuk_t', m.yuk_t, 'holat', m.holat) order by m.id)
      from public.t2_yb_mashina m where m.tashuvchi_id = tsh.id), '[]'::jsonb),
    'yuklar', coalesce((select jsonb_agg(to_jsonb(z) order by z.id desc) from (
      select y.id, y.nom, y.a_nom, y.b_nom, y.tonna, y.sana_dan, y.sana_gacha, y.holat, y.versiya, y.mijoz_ism, y.mijoz_telefon,
             y.oz_mashina_id as mashina_id, y.oz_haydovchi_id as haydovchi_karta_id
        from public.t2_yb_yuk y where y.kompaniya_id = tsh.kompaniya_id and y.holat = 'qoralama' order by y.id desc limit 50) z), '[]'::jsonb));
end $$;

do $g$ declare f text; begin
  revoke all on function public._t2_yb_oz_elon_trg() from public, anon, authenticated;
  revoke all on function public._t2_yb_oz_firma(bigint, jsonb) from public, anon, authenticated;
  foreach f in array array['t2_yb_haydovchi_karta_qosh_v1(bigint,uuid,jsonb)', 't2_yb_haydovchi_bogla_v1(bigint,uuid,jsonb)',
    't2_yb_oz_reys_saqla_v1(bigint,uuid,jsonb)', 't2_yb_oz_park_v1(bigint,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
