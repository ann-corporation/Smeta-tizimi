-- 20270219160000_t2_logistika_markaz_v1 — Logistika markazi (docs/LOGISTIKA.md).
-- 1) t2_lg_joy — kompaniyaning nomli joylar daftari (obyekt, darvoza, ombor, yetkazuvchi, karyer, zavod);
-- 2) t2_lg_bekat — bitta yukda bir nechta tushirish joyi, tartibi va tushirish izi;
-- 3) t2_lg_qadam_joy — haydovchi qadam bosgandagi joylashuv dalili (faqat tugma bosilganda, fon kuzatuvi EMAS);
-- 4) t2_yb_yuk.kerak_vaqt — «qachongacha» (kechikish asosi); 5) doska o'qishi.
-- Mavjud yuk/taklif/bron/qadam/pul funksiyalari O'ZGARMAYDI. Hamma funksiya faqat service_role. BEGIN/COMMIT yo'q.
-- Rollback: 20270219160000_t2_logistika_markaz_v1.rollback.sql

create table if not exists public.t2_lg_joy (
  id bigserial primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  tur text not null default 'boshqa' check (tur in ('obyekt', 'darvoza', 'ombor', 'yetkazuvchi', 'karyer', 'zavod', 'boshqa')),
  obyekt_id bigint references public.t2_obyekt(id) on delete cascade,
  sklad_id bigint,
  kontragent_id bigint references public.t2_kontragent(id) on delete cascade,
  nom text not null check (length(btrim(nom)) between 2 and 200),
  manzil text check (manzil is null or length(manzil) <= 300),
  lat numeric(9, 6) not null check (lat between -90 and 90),
  lng numeric(9, 6) not null check (lng between -180 and 180),
  manba text not null default 'xarita' check (manba in ('xarita', 'qidiruv', 'qurilma')),
  arxiv boolean not null default false,
  versiya integer not null default 1,
  yaratuvchi_id bigint references public.t2_foydalanuvchi(id) on delete set null,
  yangilagan_id bigint references public.t2_foydalanuvchi(id) on delete set null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create index if not exists t2_lg_joy_kompaniya_idx on public.t2_lg_joy (kompaniya_id) where not arxiv;
create unique index if not exists t2_lg_joy_obyekt_uq on public.t2_lg_joy (obyekt_id) where tur = 'obyekt' and obyekt_id is not null and not arxiv;
create unique index if not exists t2_lg_joy_sklad_uq on public.t2_lg_joy (kompaniya_id, sklad_id) where sklad_id is not null and not arxiv;

create table if not exists public.t2_lg_bekat (
  id bigserial primary key,
  yuk_id bigint not null references public.t2_yb_yuk(id) on delete cascade,
  tartib integer not null check (tartib between 1 and 20),
  nom text not null check (length(btrim(nom)) between 1 and 200),
  lat numeric(9, 6) check (lat is null or lat between -90 and 90),
  lng numeric(9, 6) check (lng is null or lng between -180 and 180),
  obyekt_id bigint references public.t2_obyekt(id) on delete set null,
  tonna numeric(10, 3) check (tonna is null or tonna > 0),
  fakt_tonna numeric(10, 3) check (fakt_tonna is null or fakt_tonna >= 0),
  keldi_vaqt timestamptz,
  tushirildi_vaqt timestamptz,
  masofa_m integer check (masofa_m is null or masofa_m >= 0),
  belgilagan_id bigint references public.t2_foydalanuvchi(id) on delete set null,
  check ((lat is null) = (lng is null)),
  check (tushirildi_vaqt is null or keldi_vaqt is not null),
  unique (yuk_id, tartib) deferrable initially deferred
);

create table if not exists public.t2_lg_qadam_joy (
  bron_id bigint not null references public.t2_yb_bron(id) on delete cascade,
  qadam text not null check (qadam in ('keldi', 'yuklandi', 'yolda', 'yetkazdi')),
  lat numeric(9, 6) not null check (lat between -90 and 90),
  lng numeric(9, 6) not null check (lng between -180 and 180),
  aniqlik_m integer check (aniqlik_m is null or aniqlik_m >= 0),
  masofa_m integer check (masofa_m is null or masofa_m >= 0),
  actor_id bigint references public.t2_foydalanuvchi(id) on delete set null,
  vaqt timestamptz not null default now(),
  primary key (bron_id, qadam)
);

alter table public.t2_yb_yuk add column if not exists kerak_vaqt timestamptz;

do $rls$ declare t text; begin
  foreach t in array array['t2_lg_joy', 't2_lg_bekat', 't2_lg_qadam_joy'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $rls$;

-- ───────────── Yordamchi: koordinata juftligi (ikkalasi yo'q — null; chala yoki chegaradan tashqari — xato) ─────────────
create or replace function public._t2_lg_nuqta_togri(p_lat numeric, p_lng numeric) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_lat between -90 and 90 and p_lng between -180 and 180 and not (p_lat = 0 and p_lng = 0), false)
$$;

-- ───────────── 1. Joylar daftari ─────────────
-- Saqlangan joylar + hali saqlanmagan obyekt/ombor/yetkazuvchilar (nuqtasi bo'lsa nuqtasi bilan, bo'lmasa null). Bir marta kiritish: obyekt nuqtasi t2_yb_manzil yoki t2_obyekt dan.
create or replace function public.t2_lg_joylar_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  return jsonb_build_object('ok', true,
    'yoza_oladi', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.write'),
    'joylar', coalesce((select jsonb_agg(to_jsonb(z) order by z.tur, z.nom) from (
      select j.id, j.tur, j.obyekt_id, j.sklad_id, j.kontragent_id, j.nom, j.manzil, j.lat, j.lng, j.versiya, 'daftar'::text as manba
        from public.t2_lg_joy j where j.kompaniya_id = p_kompaniya_id and not j.arxiv
      union all
      select null, 'obyekt', o.id, null, null, o.nom, nullif(btrim(o.manzil), ''), coalesce(m.lat, o.lat), coalesce(m.lng, o.lng), null, 'obyekt'
        from public.t2_obyekt o left join public.t2_yb_manzil m on m.obyekt_id = o.id
        where o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, 'faol') not in ('arxiv', 'bekor', 'ochirilgan')
          and not exists (select 1 from public.t2_lg_joy j where j.obyekt_id = o.id and j.tur = 'obyekt' and not j.arxiv)
      union all
      select null, 'ombor', null, s.id, null, s.nomi, nullif(btrim(s.manzil), ''), null, null, null, 'ombor'
        from public.t2_sklad_mustaqil s where s.kompaniya_id = p_kompaniya_id and s.holat = 'faol' and length(btrim(coalesce(s.nomi, ''))) >= 2
          and not exists (select 1 from public.t2_lg_joy j where j.kompaniya_id = p_kompaniya_id and j.sklad_id = s.id and not j.arxiv)
      union all
      select * from (select null::bigint, 'yetkazuvchi'::text, null::bigint, null::bigint, k.id, k.nom, nullif(btrim(k.manzil), ''), null::numeric, null::numeric, null::integer, 'yetkazuvchi'::text
        from public.t2_kontragent k where k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') = 'faol' and length(btrim(coalesce(k.nom, ''))) >= 2
          and not exists (select 1 from public.t2_lg_joy j where j.kontragent_id = k.id and not j.arxiv)
        order by k.id desc limit 300) kk
    ) z), '[]'::jsonb));
end $$;

create or replace function public.t2_lg_joy_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_id bigint := public._t2_yb_son(p_data, 'id')::bigint; v_ver integer := public._t2_yb_son(p_data, 'versiya')::integer;
  v_nom text := public._t2_yb_matn(p_data, 'nom', 200); v_tur text := coalesce(public._t2_yb_matn(p_data, 'tur', 20), 'boshqa');
  v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng');
  v_manba text := coalesce(public._t2_yb_matn(p_data, 'manba', 20), 'xarita');
  v_o bigint := public._t2_yb_son(p_data, 'obyekt_id')::bigint; v_s bigint := public._t2_yb_son(p_data, 'sklad_id')::bigint; v_k bigint := public._t2_yb_son(p_data, 'kontragent_id')::bigint;
  j public.t2_lg_joy;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'lg_joy_saqla'); if v_t is not null then return v_t; end if;
  if v_id is not null then
    select * into j from public.t2_lg_joy where id = v_id and kompaniya_id = p_kompaniya_id and not arxiv for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'JOY_TOPILMADI'); end if;
    if v_ver is null or v_ver <> j.versiya then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'versiya', j.versiya); end if;
    if coalesce((p_data ->> 'arxiv')::boolean, false) then
      update public.t2_lg_joy set arxiv = true, versiya = versiya + 1, yangilagan_id = p_actor_id, yangilandi = now() where id = j.id returning * into j;
      return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_joy_saqla', jsonb_build_object('ok', true, 'id', j.id, 'versiya', j.versiya, 'arxiv', true));
    end if;
  end if;
  if v_nom is null or length(v_nom) < 2 then return jsonb_build_object('ok', false, 'code', 'NOM_REQUIRED'); end if;
  if v_tur not in ('obyekt', 'darvoza', 'ombor', 'yetkazuvchi', 'karyer', 'zavod', 'boshqa') then return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if v_manba not in ('xarita', 'qidiruv', 'qurilma') then return jsonb_build_object('ok', false, 'code', 'MANBA_NOTOGRI'); end if;
  if not public._t2_lg_nuqta_togri(v_lat, v_lng) then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  if v_id is not null then
    update public.t2_lg_joy set nom = v_nom, manzil = public._t2_yb_matn(p_data, 'manzil', 300), lat = v_lat, lng = v_lng, manba = v_manba,
      versiya = versiya + 1, yangilagan_id = p_actor_id, yangilandi = now() where id = j.id returning * into j;
    return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_joy_saqla', jsonb_build_object('ok', true, 'id', j.id, 'versiya', j.versiya));
  end if;
  if v_tur in ('obyekt', 'darvoza') and v_o is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  if v_o is not null and not exists (select 1 from public.t2_obyekt where id = v_o and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_SCOPE_MISMATCH'); end if;
  if v_s is not null and not exists (select 1 from public.t2_sklad_mustaqil where id = v_s and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OMBOR_SCOPE_MISMATCH'); end if;
  if v_k is not null and not exists (select 1 from public.t2_kontragent where id = v_k and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'KONTRAGENT_SCOPE_MISMATCH'); end if;
  if (v_tur = 'obyekt' and exists (select 1 from public.t2_lg_joy where obyekt_id = v_o and tur = 'obyekt' and not arxiv))
     or (v_s is not null and exists (select 1 from public.t2_lg_joy where kompaniya_id = p_kompaniya_id and sklad_id = v_s and not arxiv)) then
    return jsonb_build_object('ok', false, 'code', 'BOR');
  end if;
  insert into public.t2_lg_joy (kompaniya_id, tur, obyekt_id, sklad_id, kontragent_id, nom, manzil, lat, lng, manba, yaratuvchi_id, yangilagan_id)
  values (p_kompaniya_id, v_tur, v_o, v_s, v_k, v_nom, public._t2_yb_matn(p_data, 'manzil', 300), v_lat, v_lng, v_manba, p_actor_id, p_actor_id) returning * into j;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_joy_saqla', jsonb_build_object('ok', true, 'id', j.id, 'versiya', j.versiya));
exception when unique_violation then return jsonb_build_object('ok', false, 'code', 'BOR');
end $$;

-- ───────────── 2. Bekatlar ─────────────
-- Joylar to'plami faqat QORALAMADA yoziladi: e'londan keyin narx shu joylarga kelishiladi. Keyin faqat TARTIB o'zgaradi (t2_lg_bekat_tartib_v1).
create or replace function public.t2_lg_bekat_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; y public.t2_yb_yuk; e jsonb; v_n integer := 0; v_lat numeric; v_lng numeric; v_o bigint; v_ton numeric; v_nom text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'lg_bekat_saqla'); if v_t is not null then return v_t; end if;
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if y.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', y.holat); end if;
  if jsonb_typeof(p_data -> 'bekatlar') is distinct from 'array' or jsonb_array_length(p_data -> 'bekatlar') not between 2 and 20 then
    return jsonb_build_object('ok', false, 'code', 'BEKAT_SONI');
  end if;
  -- Avval hammasi tekshiriladi, keyin yoziladi: xato kod qaytganda chala ro'yxat qolmaydi.
  for e in select value from jsonb_array_elements(p_data -> 'bekatlar') loop
    v_nom := public._t2_yb_matn(e, 'nom', 200); v_lat := public._t2_yb_son(e, 'lat'); v_lng := public._t2_yb_son(e, 'lng');
    v_o := public._t2_yb_son(e, 'obyekt_id')::bigint; v_ton := public._t2_yb_son(e, 'tonna');
    if v_nom is null then return jsonb_build_object('ok', false, 'code', 'NOM_REQUIRED'); end if;
    if not public._t2_lg_nuqta_togri(v_lat, v_lng) then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
    if v_ton is not null and v_ton <= 0 then return jsonb_build_object('ok', false, 'code', 'TONNA_NOTOGRI'); end if;
    if v_o is not null and not exists (select 1 from public.t2_obyekt where id = v_o and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_SCOPE_MISMATCH'); end if;
  end loop;
  delete from public.t2_lg_bekat where yuk_id = y.id;
  for e in select value from jsonb_array_elements(p_data -> 'bekatlar') loop
    v_n := v_n + 1;
    insert into public.t2_lg_bekat (yuk_id, tartib, nom, lat, lng, obyekt_id, tonna)
    values (y.id, v_n, public._t2_yb_matn(e, 'nom', 200), public._t2_yb_son(e, 'lat'), public._t2_yb_son(e, 'lng'), public._t2_yb_son(e, 'obyekt_id')::bigint, public._t2_yb_son(e, 'tonna'));
  end loop;
  perform public._t2_yb_hodisa(y.id, null, 'bekatlar', p_actor_id, jsonb_build_object('soni', v_n));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_bekat_saqla', jsonb_build_object('ok', true, 'yuk_id', y.id, 'soni', v_n));
end $$;

-- Ko'rish huquqi: yuk egasi (procurement.read) yoki shu yuk bronining qatnashchisi — koordinata bilan;
-- ochiq e'lonni ko'rayotgan tashuvchi — faqat nomi va og'irligi (koordinata brongacha yashirin, mavjud lenta qoidasi bilan bir xil).
create or replace function public.t2_lg_bekat_ol_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ids bigint[]; v_tsh boolean;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if jsonb_typeof(p_data -> 'yuk_ids') is distinct from 'array' then return jsonb_build_object('ok', false, 'code', 'YUK_KERAK'); end if;
  select array_agg(x::bigint) into v_ids from (select x from jsonb_array_elements_text(p_data -> 'yuk_ids') x where x ~ '^[0-9]{1,18}$' limit 100) s;
  v_tsh := exists (select 1 from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id)
    or exists (select 1 from public.t2_yb_haydovchi h where h.foydalanuvchi_id = p_actor_id and h.holat = 'faol');
  return jsonb_build_object('ok', true, 'bekatlar', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'yuk_id', b.yuk_id, 'tartib', b.tartib, 'nom', b.nom, 'tonna', b.tonna,
      'lat', case when k.toliq then b.lat end, 'lng', case when k.toliq then b.lng end, 'fakt_tonna', case when k.toliq then b.fakt_tonna end,
      'keldi_vaqt', case when k.toliq then b.keldi_vaqt end, 'tushirildi_vaqt', case when k.toliq then b.tushirildi_vaqt end,
      'masofa_m', case when k.toliq then b.masofa_m end) order by b.yuk_id, b.tartib)
    from public.t2_yb_yuk y
    cross join lateral (select coalesce(public.t2_permission_allowed_v2(y.kompaniya_id, p_actor_id, 'procurement.read'), false)
      or exists (select 1 from public.t2_yb_bron br where br.yuk_id = y.id and br.holat <> 'bekor' and public._t2_yb_reys_rol_v1(br, p_actor_id) is not null) as toliq) k
    join public.t2_lg_bekat b on b.yuk_id = y.id
    where y.id = any (coalesce(v_ids, '{}'::bigint[])) and (k.toliq or (v_tsh and y.holat in ('elon', 'takliflar')))), '[]'::jsonb));
end $$;

-- Tartibni o'zgartirish: bir xil bekatlar to'plami, boshqa ketma-ketlik. Kelingan yoki tushirilgan bekat o'z o'rnida (boshida) qoladi.
create or replace function public.t2_lg_bekat_tartib_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; y public.t2_yb_yuk; b public.t2_yb_bron; v_ids bigint[]; v_bor bigint[]; v_eski bigint[]; v_boshi integer; v_rux boolean;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'lg_bekat_tartib'); if v_t is not null then return v_t; end if;
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  select * into b from public.t2_yb_bron where yuk_id = y.id and holat <> 'bekor' order by id desc limit 1;
  v_rux := coalesce(public.t2_permission_allowed_v2(y.kompaniya_id, p_actor_id, 'procurement.write'), false);
  if not v_rux and b.id is not null then v_rux := coalesce(public._t2_yb_reys_rol_v1(b, p_actor_id) in ('tashuvchi', 'haydovchi'), false); end if;
  if not v_rux then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if y.holat not in ('qoralama', 'elon', 'takliflar', 'bron', 'yolda') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', y.holat); end if;
  if jsonb_typeof(p_data -> 'ids') is distinct from 'array' then return jsonb_build_object('ok', false, 'code', 'BEKAT_TOPLAMI'); end if;
  select array_agg(x::bigint order by o) into v_ids from jsonb_array_elements_text(p_data -> 'ids') with ordinality as s(x, o) where x ~ '^[0-9]{1,18}$';
  select array_agg(id order by tartib), array_agg(id order by id), count(*) filter (where keldi_vaqt is not null) into v_eski, v_bor, v_boshi from public.t2_lg_bekat where yuk_id = y.id;
  if v_bor is null or v_ids is null or (select array_agg(x order by x) from unnest(v_ids) x) is distinct from v_bor then return jsonb_build_object('ok', false, 'code', 'BEKAT_TOPLAMI'); end if;
  if v_boshi > 0 and v_ids[1:v_boshi] is distinct from v_eski[1:v_boshi] then return jsonb_build_object('ok', false, 'code', 'BEKAT_KELINGAN'); end if;
  update public.t2_lg_bekat q set tartib = u.o from unnest(v_ids) with ordinality as u(id, o) where q.id = u.id;
  perform public._t2_yb_hodisa(y.id, b.id, 'bekat_tartib', p_actor_id, jsonb_build_object('oldin', to_jsonb(v_eski), 'keyin', to_jsonb(v_ids)));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_bekat_tartib', jsonb_build_object('ok', true, 'yuk_id', y.id));
end $$;

-- Haydovchi bekatda: keldi → tushirildi. Tartib bo'yicha; oldingi bekat tushirilmaguncha keyingisi ochilmaydi. Joylashuv ixtiyoriy (ruxsat berilgan bo'lsa).
create or replace function public.t2_lg_bekat_belgi_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; q public.t2_lg_bekat; b public.t2_yb_bron; v_belgi text := public._t2_yb_matn(p_data, 'belgi', 20); v_m integer;
  v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng'); v_f numeric := public._t2_yb_son(p_data, 'fakt_tonna');
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'lg_bekat_belgi'); if v_t is not null then return v_t; end if;
  if v_belgi is null or v_belgi not in ('keldi', 'tushirildi') then return jsonb_build_object('ok', false, 'code', 'BELGI_NOTOGRI'); end if;
  if v_f is not null and v_f < 0 then return jsonb_build_object('ok', false, 'code', 'TONNA_NOTOGRI'); end if;
  select * into q from public.t2_lg_bekat where id = public._t2_yb_son(p_data, 'bekat_id')::bigint for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BEKAT_TOPILMADI'); end if;
  select * into b from public.t2_yb_bron where yuk_id = q.yuk_id and holat <> 'bekor' order by id desc limit 1;
  if not found or not coalesce(public._t2_yb_p2_bron_ruxsat(b, p_actor_id), false) then return jsonb_build_object('ok', false, 'code', 'BEKAT_TOPILMADI'); end if;
  if b.holat <> 'yolda' then return jsonb_build_object('ok', false, 'code', 'REYS_FAOL_EMAS', 'holat', b.holat); end if;
  if exists (select 1 from public.t2_lg_bekat o where o.yuk_id = q.yuk_id and o.tartib < q.tartib and o.tushirildi_vaqt is null) then return jsonb_build_object('ok', false, 'code', 'BEKAT_TARTIB'); end if;
  if v_belgi = 'keldi' then
    if q.keldi_vaqt is not null then return jsonb_build_object('ok', false, 'code', 'BEKAT_KELINGAN'); end if;
    if public._t2_lg_nuqta_togri(v_lat, v_lng) and q.lat is not null then v_m := round(public._t2_yb_masofa_km(v_lat, v_lng, q.lat, q.lng) * 1000)::integer; end if;
    update public.t2_lg_bekat set keldi_vaqt = now(), masofa_m = v_m, belgilagan_id = p_actor_id where id = q.id returning * into q;
  else
    if q.keldi_vaqt is null or q.tushirildi_vaqt is not null then return jsonb_build_object('ok', false, 'code', 'BEKAT_TARTIB'); end if;
    update public.t2_lg_bekat set tushirildi_vaqt = now(), fakt_tonna = v_f, belgilagan_id = p_actor_id where id = q.id returning * into q;
  end if;
  perform public._t2_yb_hodisa(q.yuk_id, b.id, 'bekat_' || v_belgi, p_actor_id, jsonb_strip_nulls(jsonb_build_object('bekat_id', q.id, 'tartib', q.tartib, 'masofa_m', v_m, 'fakt_tonna', v_f)));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_bekat_belgi', jsonb_build_object('ok', true, 'bekat_id', q.id, 'belgi', v_belgi, 'masofa_m', q.masofa_m));
end $$;

-- ───────────── 3. Qadam joylashuvi (dalil) ─────────────
-- Faqat bajarilgan qadamga, bir marta. Masofa serverda hisoblanadi: keldi/yuklandi — A nuqtaga, yetkazdi — B nuqtaga; nuqta noma'lum bo'lsa null.
create or replace function public.t2_lg_qadam_joy_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; b public.t2_yb_bron; y public.t2_yb_yuk; v_q text := public._t2_yb_matn(p_data, 'qadam', 20); v_m integer; v_tl numeric; v_tn numeric;
  v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng');
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'lg_qadam_joy'); if v_t is not null then return v_t; end if;
  if v_q is null or v_q not in ('keldi', 'yuklandi', 'yolda', 'yetkazdi') then return jsonb_build_object('ok', false, 'code', 'QADAM_NOTOGRI'); end if;
  if not public._t2_lg_nuqta_togri(v_lat, v_lng) then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint;
  if not found or not coalesce(public._t2_yb_p2_bron_ruxsat(b, p_actor_id), false) then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.qadam <> v_q then return jsonb_build_object('ok', false, 'code', 'QADAM_TARTIB', 'qadam', b.qadam); end if;
  select * into y from public.t2_yb_yuk where id = b.yuk_id;
  if v_q in ('keldi', 'yuklandi') then v_tl := y.a_lat; v_tn := y.a_lng; elsif v_q = 'yetkazdi' then
    select q.lat, q.lng into v_tl, v_tn from public.t2_lg_bekat q where q.yuk_id = y.id order by q.tartib desc limit 1;
    if not found then v_tl := y.b_lat; v_tn := y.b_lng; end if;
  end if;
  if v_tl is not null and v_tn is not null then v_m := round(public._t2_yb_masofa_km(v_lat, v_lng, v_tl, v_tn) * 1000)::integer; end if;
  insert into public.t2_lg_qadam_joy (bron_id, qadam, lat, lng, aniqlik_m, masofa_m, actor_id)
  values (b.id, v_q, v_lat, v_lng, greatest(public._t2_yb_son(p_data, 'aniqlik_m'), 0)::integer, v_m, p_actor_id) on conflict (bron_id, qadam) do nothing;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_qadam_joy', jsonb_build_object('ok', true, 'bron_id', b.id, 'qadam', v_q, 'masofa_m', v_m));
end $$;

-- ───────────── 4. Qachongacha ─────────────
create or replace function public.t2_lg_kerak_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; y public.t2_yb_yuk; v_v timestamptz;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'lg_kerak'); if v_t is not null then return v_t; end if;
  begin v_v := nullif(btrim(p_data ->> 'kerak_vaqt'), '')::timestamptz; exception when others then return jsonb_build_object('ok', false, 'code', 'VAQT_NOTOGRI'); end;
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if y.holat not in ('qoralama', 'elon', 'takliflar', 'bron', 'yolda') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', y.holat); end if;
  update public.t2_yb_yuk set kerak_vaqt = v_v, yangilandi = now() where id = y.id;
  perform public._t2_yb_hodisa(y.id, null, 'kerak_vaqt', p_actor_id, jsonb_build_object('oldin', y.kerak_vaqt, 'keyin', v_v));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'lg_kerak', jsonb_build_object('ok', true, 'yuk_id', y.id, 'kerak_vaqt', v_v));
end $$;

-- ───────────── 5. Logist doskasi ─────────────
-- Bir kompaniya: ochiq yuklar + oxirgi 3 kunda yopilganlar, reysi, oxirgi ma'lum joy, bekatlar; o'z parki bo'sh/band. Pul maydonlari YO'Q.
create or replace function public.t2_lg_doska_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  return jsonb_build_object('ok', true, 'server_vaqt', now(),
    'yuklar', coalesce((select jsonb_agg(z.j order by z.id desc) from (
      select y.id, jsonb_build_object('id', y.id, 'nom', y.nom, 'holat', y.holat, 'tonna', y.tonna, 'hajm_m3', y.hajm_m3,
        'a_nom', y.a_nom, 'a_lat', y.a_lat, 'a_lng', y.a_lng, 'b_nom', y.b_nom, 'b_lat', y.b_lat, 'b_lng', y.b_lng,
        'obyekt_id', coalesce(y.b_obyekt_id, bu.obyekt_id, za.obyekt_id), 'sana_dan', y.sana_dan, 'sana_gacha', y.sana_gacha, 'kerak_vaqt', y.kerak_vaqt,
        'takliflar', (select count(*) from public.t2_yb_taklif t where t.yuk_id = y.id and t.holat = 'faol' and t.kimdan = 'tashuvchi'),
        'bekat_jami', (select count(*) from public.t2_lg_bekat q where q.yuk_id = y.id),
        'bekat_tushirildi', (select count(*) from public.t2_lg_bekat q where q.yuk_id = y.id and q.tushirildi_vaqt is not null),
        'bron', case when b.id is null then null else jsonb_build_object('id', b.id, 'qadam', b.qadam, 'haydovchi', coalesce(f.ism, s.ism), 'telefon', s.telefon, 'mashina', m.davlat_raqami,
          'keldi_vaqt', b.keldi_vaqt, 'yuklandi_vaqt', b.yuklandi_vaqt, 'yetkazildi_vaqt', b.yetkazildi_vaqt) end,
        'joy', case when j.bron_id is null then null else jsonb_build_object('lat', j.lat, 'lng', j.lng, 'vaqt', j.vaqt) end) as j
      from public.t2_yb_yuk y
      left join public.t2_buyurtma bu on bu.id = y.buyurtma_id and bu.kompaniya_id = y.kompaniya_id
      left join public.t2_erp_taminot za on za.id = y.zayavka_id and za.kompaniya_id = y.kompaniya_id
      left join lateral (select * from public.t2_yb_bron x where x.yuk_id = y.id and x.holat <> 'bekor' order by x.id desc limit 1) b on true
      left join public.t2_yb_tashuvchi s on s.id = b.tashuvchi_id
      left join public.t2_yb_mashina m on m.id = b.mashina_id
      left join public.t2_foydalanuvchi f on f.id = b.haydovchi_id
      left join public.t2_yb_joy j on j.bron_id = b.id and b.holat in ('bron', 'yolda')
      where y.kompaniya_id = p_kompaniya_id and (y.holat in ('qoralama', 'elon', 'takliflar', 'bron', 'yolda', 'yetkazildi', 'nizo')
        or (y.holat = 'yopildi' and y.yangilandi > now() - interval '3 days'))
      order by y.id desc limit 200) z), '[]'::jsonb),
    'mashinalar', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nom', t.nomi, 'raqam', t.davlat_raqami, 'turi', t.turi, 'yuk_t', t.yuk_t, 'yuk_m3', t.yuk_m3,
        'holat', case when t.holat <> 'faol' then t.holat
          when exists (select 1 from public.t2_tr_reys r where r.mashina_id = t.id and r.holat = 'yolda') then 'band' else 'bosh' end) order by t.nomi)
      from public.t2_tr_mashina t where t.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

do $grant$ declare f text; begin
  foreach f in array array['public._t2_lg_nuqta_togri(numeric,numeric)', 'public.t2_lg_joylar_ol_v1(bigint,bigint,jsonb)', 'public.t2_lg_joy_saqla_v1(bigint,bigint,uuid,jsonb)',
    'public.t2_lg_bekat_saqla_v1(bigint,bigint,uuid,jsonb)', 'public.t2_lg_bekat_ol_v1(bigint,jsonb)', 'public.t2_lg_bekat_tartib_v1(bigint,uuid,jsonb)',
    'public.t2_lg_bekat_belgi_v1(bigint,uuid,jsonb)', 'public.t2_lg_qadam_joy_v1(bigint,uuid,jsonb)', 'public.t2_lg_kerak_saqla_v1(bigint,bigint,uuid,jsonb)',
    'public.t2_lg_doska_v1(bigint,bigint,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;
do $seq$ declare s text; begin
  foreach s in array array['t2_lg_joy_id_seq', 't2_lg_bekat_id_seq'] loop
    execute format('revoke all on sequence public.%I from public, anon, authenticated', s);
    execute format('grant usage, select on sequence public.%I to service_role', s);
  end loop;
end $seq$;
