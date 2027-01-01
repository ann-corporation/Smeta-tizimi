-- 20270304130000 - PLANYORKA BAYONI: obyekt yig'ilishi qarorlari pudratchi, buyurtmachi va nazoratda bitta bo'lib ko'rinadi.
-- YANGI TOPSHIRIQ TIZIMI YO'Q: bayon yakunlanganda mas'uli bor har qaror MAVJUD t2_topshiriq bo'ladi (t2_topshiriq_ber_v1 orqali). Muddat, holat,
--   rad va tasdiq faqat o'sha yerda yuradi; bayon ularni jonli o'qiydi (ikkinchi holat saqlanmaydi).
-- Jadvallar: t2_planyorka (bosh qism), t2_planyorka_tomon (qatnashgan kompaniyalar), t2_planyorka_band (qaror yoki ma'lumot).
-- KIM YOZADI: faqat obyekt egasi bo'lgan kompaniya (hamkor yozishi egasi qaroriga ko'ra yopiq). KIM KO'RADI: obyekt egasi va bayonda qatnashgan,
--   obyekt hali ham unga ochiq kompaniya; qoralama faqat egasiga. Aloqa yoki ruxsat tugasa bayon ham yopiladi.
-- Begona xodim ismi ko'rsatilmaydi (faqat kompaniya nomi). PUL YO'Q. Yakunlangan bayon o'zgarmaydi: o'zgarish keyingi bayonda yoziladi.
-- MAVJUD FUNKSIYAGA TEGISH: _t2_kutilmoqda_asos ning faqat oxirgi return satri yamaladi («muddati o'tgan qaror» kartasi qo'shiladi).
--   Rollback aynan o'sha satrni qaytaradi. #1352 (20270303210000) dan oldin ham, keyin ham qo'llansa bo'ladi.
-- Bog'liqlik: 20261106200000 (aloqa), 20261108600000 (topshiriq), 20261218300000 (vakolat), 20270227100000 (_t2_kutilmoqda_asos).

create table if not exists public.t2_planyorka (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  raqam integer check (raqam is null or raqam > 0),            -- yakunlanganda beriladi (qoralama raqam band qilmaydi)
  sana date not null,
  joy text check (joy is null or length(joy) <= 200),
  izoh text check (izoh is null or length(izoh) <= 2000),
  holat text not null default 'qoralama' check (holat in ('qoralama', 'yakunlandi', 'bekor')),
  versiya integer not null default 1 check (versiya > 0),
  operation_id uuid not null,
  yaratdi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  yakunladi_actor_id bigint references public.t2_foydalanuvchi(id),
  yakunlandi timestamptz,
  unique (kompaniya_id, operation_id),
  unique (obyekt_id, raqam),
  check (holat <> 'yakunlandi' or (raqam is not null and yakunlandi is not null))
);
create index if not exists t2_planyorka_k_o_idx on public.t2_planyorka (kompaniya_id, obyekt_id, id desc);
comment on table public.t2_planyorka is 'Planyorka (obyekt yig''ilishi) bayoni. Qarorlar holati t2_topshiriq da; bu yerda faqat bayonning o''zi.';

create table if not exists public.t2_planyorka_tomon (
  planyorka_id bigint not null references public.t2_planyorka(id),
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  vakillar text check (vakillar is null or length(vakillar) <= 500),
  primary key (planyorka_id, kompaniya_id)
);
create index if not exists t2_planyorka_tomon_k_idx on public.t2_planyorka_tomon (kompaniya_id, planyorka_id desc);

create table if not exists public.t2_planyorka_band (
  id bigint generated always as identity primary key,
  planyorka_id bigint not null references public.t2_planyorka(id),
  tartib integer not null check (tartib between 1 and 100),
  matn text not null check (length(btrim(matn)) between 3 and 1000),
  ijrochi_kompaniya_id bigint references public.t2_kompaniya(id),            -- NULL = ma'lumot uchun, topshiriq bo'lmaydi
  ijrochi_foydalanuvchi_id bigint references public.t2_foydalanuvchi(id),    -- faqat obyekt egasining o'z xodimi
  muddat date,
  topshiriq_id bigint references public.t2_topshiriq(id),
  unique (planyorka_id, tartib),
  check (ijrochi_foydalanuvchi_id is null or ijrochi_kompaniya_id is not null)
);
create unique index if not exists t2_planyorka_band_topshiriq_uq on public.t2_planyorka_band (topshiriq_id) where topshiriq_id is not null;

alter table public.t2_planyorka enable row level security;
alter table public.t2_planyorka_tomon enable row level security;
alter table public.t2_planyorka_band enable row level security;
revoke all on public.t2_planyorka, public.t2_planyorka_tomon, public.t2_planyorka_band from public, anon, authenticated;

-- ───────────── yordamchilar ─────────────
create or replace function public._t2_planyorka_bugun() returns date language sql stable set search_path = public, pg_temp as $$
  select (now() at time zone 'Asia/Tashkent')::date $$;

/* Obyektga hozir aloqador kompaniyalar: obyekt ochilgan tomonlar, shu obyektda ishi bor subpudratchilar, buyurtmachi tayinlagan nazoratchi.
   aloqa_id NULL = obyekt egasi bilan bevosita aloqasi yo'q (vakil): qatnashadi va ko'radi, lekin unga topshiriq berilmaydi. */
create or replace function public._t2_planyorka_tomonlar(p_egasi bigint, p_obyekt_id bigint)
returns table (kompaniya_id bigint, rol text, aloqa_id bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select distinct on (x.k) x.k, x.rol, x.aloqa_id from (
    select y.k, y.rol, y.aloqa_id, 0 as navbat from (
      select case when a.taklif_kompaniya_id = p_egasi then a.qabul_kompaniya_id else a.taklif_kompaniya_id end as k,
             case when a.taklif_kompaniya_id = p_egasi then a.qabul_rol else a.taklif_rol end as rol, a.id as aloqa_id
        from public.t2_tomon_aloqa a
       where a.holat = 'faol' and (a.taklif_kompaniya_id = p_egasi or a.qabul_kompaniya_id = p_egasi)) y
     where y.k is not null
       and (exists (select 1 from public.t2_sub_topshiriq s where s.kompaniya_id = p_egasi and s.obyekt_id = p_obyekt_id and s.holat = 'faol' and s.aloqa_id = y.aloqa_id)
            or exists (select 1 from public.t2_tomon_grant g where g.aloqa_id = y.aloqa_id and g.holat = 'faol' and g.beruvchi_kompaniya_id = p_egasi and g.resurs = 'obyekt_holat')
               and public.t2_tomon_ruxsat_bor(y.k, p_egasi, 'obyekt_holat', 'korish', p_obyekt_id))
    union all
    select v.vakil_kompaniya_id, 'texnadzor', null::bigint, 1
      from public.t2_tomon_vakolat v
     where v.holat = 'faol' and v.obyekt_id = p_obyekt_id and v.vakil_kompaniya_id <> p_egasi
       and public.t2_tomon_ruxsat_bor(v.vakil_kompaniya_id, p_egasi, 'obyekt_holat', 'korish', p_obyekt_id)
  ) x order by x.k, x.navbat, x.aloqa_id desc $$;

/* Ko'ra oladigan rol. Dala rollari (usta, brigadir ...) bayonni emas, o'z topshirig'ini ko'radi. */
create or replace function public._t2_planyorka_rol(p_actor_id bigint, p_kompaniya_id bigint, p_yozish boolean)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
begin
  if p_yozish then
    if not public._t2_tomon_rol_ok(v_rol, 'murojaat') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  elsif not (public._t2_tomon_rol_ok(v_rol, 'murojaat') or v_rol in ('bugalter', 'kuzatuvchi')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  return v_rol;
end $$;

/* Shu kompaniya va odam bu bayonni hozir ko'ra oladimi. */
create or replace function public._t2_planyorka_korinadi(p_actor_id bigint, p_kompaniya_id bigint, p public.t2_planyorka)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p.id is null or p.holat = 'bekor' then false
    when p.kompaniya_id = p_kompaniya_id then public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p.obyekt_id)
    else p.holat = 'yakunlandi'
         and exists (select 1 from public.t2_planyorka_tomon q where q.planyorka_id = p.id and q.kompaniya_id = p_kompaniya_id)
         and exists (select 1 from public._t2_planyorka_tomonlar(p.kompaniya_id, p.obyekt_id) o where o.kompaniya_id = p_kompaniya_id)
  end $$;

/* Bitta qaror: holati har doim t2_topshiriq dan. Izoh faqat ikki tomonga, odam ismi faqat o'z kompaniyasiga (va bayon egasining o'z xodimi - egasiga). */
create or replace function public._t2_planyorka_band_json(p_kompaniya_id bigint, p_egasi bigint, b public.t2_planyorka_band)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', b.id, 'tartib', b.tartib, 'matn', b.matn, 'ijrochi_kompaniya_id', b.ijrochi_kompaniya_id,
    'ijrochi_nom', (select k.nom from public.t2_kompaniya k where k.id = b.ijrochi_kompaniya_id),
    'ijrochi_foydalanuvchi_id', case when b.ijrochi_kompaniya_id = p_kompaniya_id then coalesce(t.ijrochi_foydalanuvchi_id, b.ijrochi_foydalanuvchi_id) end,
    'ijrochi_ism', case when b.ijrochi_kompaniya_id = p_kompaniya_id
                        then (select coalesce(nullif(btrim(f.ism), ''), f.login) from public.t2_foydalanuvchi f where f.id = coalesce(t.ijrochi_foydalanuvchi_id, b.ijrochi_foydalanuvchi_id)) end,
    'muddat', coalesce(t.muddat, b.muddat), 'topshiriq_id', b.topshiriq_id, 'holat', t.holat,
    'topshiriq_versiya', case when p_kompaniya_id in (t.kompaniya_id, t.ijrochi_kompaniya_id) then t.versiya end,
    'yonalish', case when t.ijrochi_kompaniya_id = p_kompaniya_id and t.kompaniya_id = p_kompaniya_id then 'ichki'
                     when t.ijrochi_kompaniya_id = p_kompaniya_id then 'menga' when t.kompaniya_id = p_kompaniya_id then 'mendan' end,
    'izoh', case when p_kompaniya_id in (t.kompaniya_id, t.ijrochi_kompaniya_id) then t.oxirgi_izoh end,
    'kechikkan', coalesce(t.muddat < public._t2_planyorka_bugun() and t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi'), false))
    from (select 1) x left join public.t2_topshiriq t on t.id = b.topshiriq_id $$;

-- ───────────── yozish (faqat obyekt egasi) ─────────────
/* Qoralama yaratish (p_id NULL) yoki to'liq almashtirish. Tomon va mas'ul faqat hozir shu obyektga aloqador kompaniyalardan. */
create or replace function public.t2_planyorka_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_id bigint, p_kutilgan_versiya integer, p_obyekt_id bigint,
  p_sana date, p_joy text, p_izoh text, p_tomonlar jsonb, p_bandlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_planyorka; e jsonb; v_n integer := 0; v_k bigint; v_u bigint; v_m text; v_d date; v_bugun date := public._t2_planyorka_bugun();
begin
  perform public._t2_planyorka_rol(p_actor_id, p_kompaniya_id, true);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  if p_sana is null or p_sana < v_bugun - 366 or p_sana > v_bugun + 31 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if jsonb_typeof(coalesce(p_tomonlar, '[]')) <> 'array' or jsonb_typeof(coalesce(p_bandlar, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_tomonlar, '[]')) > 30 or jsonb_array_length(coalesce(p_bandlar, '[]')) > 100 then
    return jsonb_build_object('ok', false, 'code', 'ROYXAT_NOTOGRI');
  end if;
  if p_id is null then
    select * into p from public.t2_planyorka where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'takror', true, 'id', p.id, 'versiya', p.versiya); end if;
    if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
    end if;
    if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  else
    select * into p from public.t2_planyorka where id = p_id and kompaniya_id = p_kompaniya_id for update;
    if not found or not public._t2_planyorka_korinadi(p_actor_id, p_kompaniya_id, p) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if p.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'YAKUNLANGAN'); end if;
    if p_kutilgan_versiya is distinct from p.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', p.versiya); end if;
    if p_obyekt_id is distinct from p.obyekt_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_OZGARMAYDI'); end if;
  end if;
  -- avval hammasi tekshiriladi, keyin yoziladi: xato bo'lsa yarim saqlanmaydi
  for e in select * from jsonb_array_elements(coalesce(p_tomonlar, '[]')) loop
    v_k := (e->>'kompaniya_id')::bigint;
    if v_k is null or (v_k <> p_kompaniya_id and not exists (select 1 from public._t2_planyorka_tomonlar(p_kompaniya_id, p_obyekt_id) o where o.kompaniya_id = v_k)) then
      return jsonb_build_object('ok', false, 'code', 'TOMON_BEGONA');
    end if;
  end loop;
  for e in select * from jsonb_array_elements(coalesce(p_bandlar, '[]')) loop
    v_n := v_n + 1; v_m := btrim(coalesce(e->>'matn', '')); v_k := (e->>'ijrochi_kompaniya_id')::bigint; v_u := (e->>'ijrochi_foydalanuvchi_id')::bigint; v_d := (e->>'muddat')::date;
    if length(v_m) not between 3 and 1000 then return jsonb_build_object('ok', false, 'code', 'MATN_NOTOGRI', 'band', v_n); end if;
    if v_u is not null and v_k is distinct from p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'IJROCHI_BEGONA', 'band', v_n); end if;
    if v_k is not null and v_k <> p_kompaniya_id and not exists (
      select 1 from jsonb_array_elements(coalesce(p_tomonlar, '[]')) q join public._t2_planyorka_tomonlar(p_kompaniya_id, p_obyekt_id) o on o.kompaniya_id = (q->>'kompaniya_id')::bigint
       where o.kompaniya_id = v_k and o.aloqa_id is not null) then
      return jsonb_build_object('ok', false, 'code', 'IJROCHI_BEGONA', 'band', v_n);
    end if;
    if v_u is not null and not exists (select 1 from public.t2_azolik z where z.kompaniya_id = v_k and z.foydalanuvchi_id = v_u and z.holat = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'IJROCHI_AZO_EMAS', 'band', v_n);
    end if;
    if v_d is not null and v_d < p_sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI', 'band', v_n); end if;
  end loop;
  if p_id is null then
    insert into public.t2_planyorka (kompaniya_id, obyekt_id, sana, joy, izoh, operation_id, yaratdi_actor_id)
    values (p_kompaniya_id, p_obyekt_id, p_sana, left(nullif(btrim(p_joy), ''), 200), left(nullif(btrim(p_izoh), ''), 2000), p_operation_id, p_actor_id) returning * into p;
  else
    update public.t2_planyorka set sana = p_sana, joy = left(nullif(btrim(p_joy), ''), 200), izoh = left(nullif(btrim(p_izoh), ''), 2000), versiya = versiya + 1, yangilandi = now()
     where id = p.id returning * into p;
    delete from public.t2_planyorka_tomon where planyorka_id = p.id;
    delete from public.t2_planyorka_band where planyorka_id = p.id;
  end if;
  insert into public.t2_planyorka_tomon (planyorka_id, kompaniya_id, vakillar)
  select p.id, x.k, max(x.v) from (
    select p_kompaniya_id as k, null::text as v
    union all select (q->>'kompaniya_id')::bigint, left(nullif(btrim(q->>'vakillar'), ''), 500) from jsonb_array_elements(coalesce(p_tomonlar, '[]')) q) x group by x.k;
  insert into public.t2_planyorka_band (planyorka_id, tartib, matn, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, muddat)
  select p.id, q.n, btrim(q.b->>'matn'), (q.b->>'ijrochi_kompaniya_id')::bigint, (q.b->>'ijrochi_foydalanuvchi_id')::bigint, (q.b->>'muddat')::date
    from jsonb_array_elements(coalesce(p_bandlar, '[]')) with ordinality q(b, n);
  return jsonb_build_object('ok', true, 'id', p.id, 'versiya', p.versiya);
end $$;

/* Yakunlash: raqam beriladi va mas'uli bor har qaror topshiriqqa aylanadi. Bitta qaror o'tmasa hech narsa yozilmaydi. */
create or replace function public.t2_planyorka_yakunla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_planyorka; b public.t2_planyorka_band; r jsonb; v_aloqa bigint; v_raqam integer; v_son integer := 0; v_xato jsonb;
begin
  perform public._t2_planyorka_rol(p_actor_id, p_kompaniya_id, true);
  select * into p from public.t2_planyorka where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found or not public._t2_planyorka_korinadi(p_actor_id, p_kompaniya_id, p) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p.holat = 'yakunlandi' then return jsonb_build_object('ok', true, 'takror', true, 'id', p.id, 'raqam', p.raqam, 'versiya', p.versiya); end if;
  if p_kutilgan_versiya is distinct from p.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', p.versiya); end if;
  if not exists (select 1 from public.t2_planyorka_band where planyorka_id = p.id) then return jsonb_build_object('ok', false, 'code', 'BAND_YOQ'); end if;
  for b in select * from public.t2_planyorka_band where planyorka_id = p.id and ijrochi_kompaniya_id is not null and muddat is null order by tartib limit 1 loop
    return jsonb_build_object('ok', false, 'code', 'MUDDAT_KERAK', 'band', b.tartib);
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('t2_planyorka', p.obyekt_id));
  select coalesce(max(raqam), 0) + 1 into v_raqam from public.t2_planyorka where obyekt_id = p.obyekt_id;
  begin
    for b in select * from public.t2_planyorka_band where planyorka_id = p.id and ijrochi_kompaniya_id is not null order by tartib loop
      v_aloqa := null;
      if b.ijrochi_kompaniya_id <> p_kompaniya_id then
        select o.aloqa_id into v_aloqa from public._t2_planyorka_tomonlar(p_kompaniya_id, p.obyekt_id) o where o.kompaniya_id = b.ijrochi_kompaniya_id;
        if v_aloqa is null then v_xato := jsonb_build_object('ok', false, 'code', 'IJROCHI_BEGONA', 'band', b.tartib); raise exception 'PLANYORKA' using errcode = 'PL001'; end if;
      end if;
      r := public.t2_topshiriq_ber_v1(p_actor_id, p_kompaniya_id, md5('t2_planyorka_band:' || b.id)::uuid, 'ish', b.ijrochi_kompaniya_id, b.ijrochi_foydalanuvchi_id, v_aloqa, p.obyekt_id,
        left(b.matn, 200), case when length(b.matn) > 200 then b.matn end, b.muddat,
        jsonb_build_object('tur', 'planyorka', 'planyorka_id', p.id, 'band_id', b.id, 'raqam', v_raqam), null);
      if (r->>'ok') is distinct from 'true' then
        v_xato := jsonb_build_object('ok', false, 'code', coalesce(r->>'code', 'TOPSHIRIQ_XATO'), 'band', b.tartib); raise exception 'PLANYORKA' using errcode = 'PL001';
      end if;
      update public.t2_planyorka_band set topshiriq_id = (r->>'id')::bigint where id = b.id;
      v_son := v_son + 1;
    end loop;
    update public.t2_planyorka set holat = 'yakunlandi', raqam = v_raqam, yakunlandi = now(), yakunladi_actor_id = p_actor_id, versiya = versiya + 1, yangilandi = now() where id = p.id returning * into p;
  exception when sqlstate 'PL001' then return v_xato;
  end;
  return jsonb_build_object('ok', true, 'id', p.id, 'raqam', p.raqam, 'versiya', p.versiya, 'topshiriq_soni', v_son);
end $$;

/* Faqat qoralama bekor qilinadi; yozuv o'chmaydi. */
create or replace function public.t2_planyorka_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_planyorka;
begin
  perform public._t2_planyorka_rol(p_actor_id, p_kompaniya_id, true);
  select * into p from public.t2_planyorka where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if found and p.holat = 'bekor' then return jsonb_build_object('ok', true, 'takror', true, 'id', p.id); end if;
  if not public._t2_planyorka_korinadi(p_actor_id, p_kompaniya_id, p) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'YAKUNLANGAN'); end if;
  if p_kutilgan_versiya is distinct from p.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', p.versiya); end if;
  update public.t2_planyorka set holat = 'bekor', versiya = versiya + 1, yangilandi = now() where id = p.id;
  return jsonb_build_object('ok', true, 'id', p.id);
end $$;

-- ───────────── o'qish ─────────────
/* Yangi bayon uchun: obyektda qatnashishi mumkin bo'lgan kompaniyalar. Faqat obyekt egasiga. */
create or replace function public.t2_planyorka_tanlov_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_planyorka_rol(p_actor_id, p_kompaniya_id, true);
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol')
     or not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'tomonlar', (
    select coalesce(jsonb_agg(jsonb_build_object('kompaniya_id', o.kompaniya_id, 'nom', k.nom, 'rol', o.rol, 'topshiriq_mumkin', o.aloqa_id is not null) order by k.nom, k.id), '[]'::jsonb)
      from public._t2_planyorka_tomonlar(p_kompaniya_id, p_obyekt_id) o join public.t2_kompaniya k on k.id = o.kompaniya_id));
end $$;

/* Bayonlar ro'yxati: har birida qaror, ochiq va kechikkan soni. */
create or replace function public.t2_planyorkalar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_limit integer, p_keyin_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 30), 1), 100); v_q jsonb; v_son integer; v_oxirgi bigint; v_rol text;
begin
  v_rol := public._t2_planyorka_rol(p_actor_id, p_kompaniya_id, false);
  with nomzod as materialized (
    select p.kompaniya_id, p.obyekt_id, min(p.id) as namuna from public.t2_planyorka p
     where (p.kompaniya_id = p_kompaniya_id or p.id in (select q.planyorka_id from public.t2_planyorka_tomon q where q.kompaniya_id = p_kompaniya_id))
       and p.holat <> 'bekor' and (p_obyekt_id is null or p.obyekt_id = p_obyekt_id) group by 1, 2),
  ochiq as materialized (   -- ruxsat obyekt bo'yicha bir marta tekshiriladi
    select n.kompaniya_id, n.obyekt_id from nomzod n
     where case when n.kompaniya_id = p_kompaniya_id then public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, n.obyekt_id)
                else exists (select 1 from public._t2_planyorka_tomonlar(n.kompaniya_id, n.obyekt_id) o where o.kompaniya_id = p_kompaniya_id) end),
  sahifa as (
    select p.*, row_number() over (order by p.id desc) as rn from public.t2_planyorka p join ochiq o on o.obyekt_id = p.obyekt_id and o.kompaniya_id = p.kompaniya_id
     where p.holat <> 'bekor' and (p_keyin_id is null or p.id < p_keyin_id)
       and (p.kompaniya_id = p_kompaniya_id or (p.holat = 'yakunlandi' and exists (select 1 from public.t2_planyorka_tomon q where q.planyorka_id = p.id and q.kompaniya_id = p_kompaniya_id)))
     order by p.id desc limit v_lim + 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'raqam', s.raqam, 'sana', s.sana, 'joy', s.joy, 'holat', s.holat, 'obyekt_id', s.obyekt_id, 'obyekt_nom', ob.nom,
           'egasi_id', s.kompaniya_id, 'egasi_nom', k.nom, 'egasimi', s.kompaniya_id = p_kompaniya_id, 'jami', c.jami, 'ochiq', c.ochiq, 'kechikkan', c.kechikkan, 'rad', c.rad) order by s.id desc)
           filter (where s.rn <= v_lim), '[]'::jsonb), count(*), min(s.id) filter (where s.rn <= v_lim)
    into v_q, v_son, v_oxirgi
    from sahifa s join public.t2_obyekt ob on ob.id = s.obyekt_id join public.t2_kompaniya k on k.id = s.kompaniya_id
    cross join lateral (
      select count(*) as jami, count(*) filter (where t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi', 'bajarildi')) as ochiq,
             count(*) filter (where t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi') and t.muddat < public._t2_planyorka_bugun()) as kechikkan,
             count(*) filter (where t.holat = 'rad') as rad
        from public.t2_planyorka_band b left join public.t2_topshiriq t on t.id = b.topshiriq_id where b.planyorka_id = s.id) c;
  return jsonb_build_object('ok', true, 'qatorlar', v_q, 'keyingi_id', case when v_son > v_lim then v_oxirgi end,
    'yoza_oladi', public._t2_tomon_rol_ok(v_rol, 'murojaat') and exists (select 1 from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'));
end $$;

/* Bitta bayon: tomonlar, qarorlar (jonli holat) va shu obyektdagi oldingi bayonlardan yopilmagan qarorlar. */
create or replace function public.t2_planyorka_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p public.t2_planyorka; v_egasi boolean;
begin
  perform public._t2_planyorka_rol(p_actor_id, p_kompaniya_id, false);
  select * into p from public.t2_planyorka where id = p_id;
  if not public._t2_planyorka_korinadi(p_actor_id, p_kompaniya_id, p) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  v_egasi := p.kompaniya_id = p_kompaniya_id;
  return jsonb_build_object('ok', true,
    'bayon', jsonb_build_object('id', p.id, 'raqam', p.raqam, 'sana', p.sana, 'joy', p.joy, 'izoh', p.izoh, 'holat', p.holat, 'versiya', p.versiya, 'obyekt_id', p.obyekt_id,
      'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = p.obyekt_id), 'egasi_id', p.kompaniya_id,
      'egasi_nom', (select k.nom from public.t2_kompaniya k where k.id = p.kompaniya_id), 'egasimi', v_egasi, 'yakunlandi', p.yakunlandi),
    'tomonlar', (select coalesce(jsonb_agg(jsonb_build_object('kompaniya_id', q.kompaniya_id, 'nom', k.nom, 'rol', case when q.kompaniya_id = p.kompaniya_id then 'pudratchi' else o.rol end,
                   'vakillar', q.vakillar) order by (q.kompaniya_id <> p.kompaniya_id), k.nom), '[]'::jsonb)
                   from public.t2_planyorka_tomon q join public.t2_kompaniya k on k.id = q.kompaniya_id
                   left join public._t2_planyorka_tomonlar(p.kompaniya_id, p.obyekt_id) o on o.kompaniya_id = q.kompaniya_id where q.planyorka_id = p.id),
    'bandlar', (select coalesce(jsonb_agg(public._t2_planyorka_band_json(p_kompaniya_id, p.kompaniya_id, b) order by b.tartib), '[]'::jsonb) from public.t2_planyorka_band b where b.planyorka_id = p.id),
    'oldingi', (select coalesce(jsonb_agg(x.j order by x.muddat, x.id), '[]'::jsonb) from (
        select public._t2_planyorka_band_json(p_kompaniya_id, p.kompaniya_id, b) || jsonb_build_object('raqam', e.raqam, 'sana', e.sana) as j, t.muddat, b.id
          from public.t2_planyorka e join public.t2_planyorka_band b on b.planyorka_id = e.id join public.t2_topshiriq t on t.id = b.topshiriq_id
         where e.obyekt_id = p.obyekt_id and e.kompaniya_id = p.kompaniya_id and e.holat = 'yakunlandi' and e.id <> p.id and (p.raqam is null or e.raqam < p.raqam)
           and t.holat not in ('tasdiqlandi', 'bekor')
           and (v_egasi or exists (select 1 from public.t2_planyorka_tomon q where q.planyorka_id = e.id and q.kompaniya_id = p_kompaniya_id))
         order by t.muddat, b.id limit 100) x));
end $$;

-- ───────────── birinchi ekran: «Sizdan kutilmoqda» ga muddati o'tgan qarorlar ─────────────
/* Har obyektga bitta karta. O'z kompaniyam bajaradigan qarorlar bu yerda sanalmaydi: ular alohida topshiriq kartasi bo'lib allaqachon chiqadi. */
create or replace function public._t2_planyorka_kechikkan_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v jsonb;
begin
  select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  if v_rol is null or not public._t2_tomon_rol_ok(v_rol, 'murojaat') then return '[]'::jsonb; end if;
  with x as materialized (
    select p.id as pid, p.kompaniya_id, p.obyekt_id, t.muddat, t.holat, t.ijrochi_kompaniya_id, t.yaratildi
      from public.t2_planyorka p join public.t2_planyorka_band b on b.planyorka_id = p.id join public.t2_topshiriq t on t.id = b.topshiriq_id
     where p.holat = 'yakunlandi' and (p_obyekt_id is null or p.obyekt_id = p_obyekt_id) and t.ijrochi_kompaniya_id <> p_kompaniya_id
       and ((t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi') and t.muddat < public._t2_planyorka_bugun()) or (t.holat = 'rad' and p.kompaniya_id = p_kompaniya_id))
       and (p.kompaniya_id = p_kompaniya_id or p.id in (select q.planyorka_id from public.t2_planyorka_tomon q where q.kompaniya_id = p_kompaniya_id))),
  o as (select x.kompaniya_id, x.obyekt_id, count(*) filter (where x.holat <> 'rad') as kech, count(*) filter (where x.holat = 'rad') as rad, min(x.muddat) as muddat, min(x.yaratildi) as yaratilgan,
               (array_agg(x.pid order by x.muddat, x.pid))[1] as pid,
               (select string_agg(k.nom, ', ' order by k.nom) from public.t2_kompaniya k where k.id = any (array_agg(distinct x.ijrochi_kompaniya_id))) as kimdan
          from x group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object('tur', 'javob', 'manba_jadval', 't2_planyorka', 'manba_id', o.pid, 'obyekt_id', o.obyekt_id,
           'sarlavha', concat_ws(', ', case when o.kech > 0 then 'Planyorka: muddati o‘tgan qaror ' || o.kech || ' ta' end,
                                       case when o.rad > 0 then case when o.kech > 0 then 'rad etilgan ' else 'Planyorka: rad etilgan qaror ' end || o.rad || ' ta' end),
           'kimdan', left(o.kimdan, 200), 'muddat', o.muddat, 'holat', 'korildi', 'amallar', '["ochish"]'::jsonb, 'summa', null, 'yaratilgan', o.yaratilgan,
           'kechikkan', o.kech > 0, 'oqilmagan', false, 'bildirishnoma_idlar', '[]'::jsonb,
           'obyekt_nom', (select ob.nom from public.t2_obyekt ob where ob.id = o.obyekt_id)) order by o.muddat, o.obyekt_id), '[]'::jsonb)
    into v from o
   where case when o.kompaniya_id = p_kompaniya_id then public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, o.obyekt_id)
              else exists (select 1 from public._t2_planyorka_tomonlar(o.kompaniya_id, o.obyekt_id) y where y.kompaniya_id = p_kompaniya_id) end;
  return v;
end $$;

/* Navbat javobiga planyorka kartalarini qo'shadi: birinchi sahifa boshida; jami har sahifada bir xil. */
create or replace function public._t2_planyorka_navbat_v1(p_javob jsonb, p_kompaniya_id bigint, p_actor_id bigint, p_offset integer, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb := public._t2_planyorka_kechikkan_v1(p_kompaniya_id, p_actor_id, p_obyekt_id);
begin
  if jsonb_array_length(v) = 0 then return p_javob; end if;
  return p_javob || jsonb_build_object('jami', (p_javob->>'jami')::integer + jsonb_array_length(v),
    'qatorlar', case when coalesce(p_offset, 0) <= 0 then v || (p_javob->'qatorlar') else p_javob->'qatorlar' end);
end $$;

-- Yagona navbat yadrosining oxirgi satri yamaladi (tana ko'chirilmaydi): t2_kutilmoqda_v1 ni boshqa migratsiya qayta yozsa ham karta qoladi.
do $do$
declare f regprocedure := to_regprocedure('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)'); d text;
  v_eski constant text := $q$return jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan);$q$;
  v_yangi constant text := $q$return public._t2_planyorka_navbat_v1(jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan), p_kompaniya_id, p_actor_id, p_offset, p_obyekt_id);$q$;
begin
  if f is null then raise exception '_t2_kutilmoqda_asos yo''q: avval 20270227100000'; end if;
  d := pg_get_functiondef(f);
  if position('_t2_planyorka_navbat_v1' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, v_eski, ''))) <> length(v_eski) then raise exception 'KUTILMAGAN_TANA: _t2_kutilmoqda_asos'; end if;
  execute replace(d, v_eski, v_yangi);
end $do$;

-- ───────────── ruxsatlar ─────────────
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and (p.proname like '\_t2\_planyorka%' or p.proname like 't2\_planyorka%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
