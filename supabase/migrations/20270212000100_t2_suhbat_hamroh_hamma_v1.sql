-- Suhbat: tizimdagi HAR BIR faol akkaunt bilan Telegramdagidek yozishish (egasi qarori 2026-12-08) + Telegram'dagi kabi maxfiylik sozlamalari.
-- Kompaniya ichi bilan cheklanmaydi. Barcha qoidalar SERVERDA (BFF /api/suhbat, service_role); mijozga ishonilmaydi.
--  * t2_suhbat_hamroh_ruxsat_v1 (imzo o'zgarmaydi): faol (holat='faol'), o'zi emas, ikki yo'nalishda blok yo'q, va qabul qiluvchining «kim menga yoza oladi» qoidasi ruxsat beradi.
--  * t2_suhbat_guruh_ruxsat_v1: guruhga qo'shish — «kim meni guruhga qo'sha oladi» (ruxsat / taklif_kerak). Kompaniya guruhi ichki bo'lib qoladi.
--  * t2_suhbat_odam_qidir_v1: aniq @username / telefon (telefon_topish + telefon_qidiruv hurmat) yoki ism prefiksi (>=3 belgi), <=20 natija, soatiga 300; blok hisobga olinadi.
--  * Sozlamalar BITTA kichik jadvalda (t2_suhbat_sozlama, jsonb), blok va kontaktlar — ikki kichik jadval. Kalitlar: yozish, guruh, telefon_topish, telefon_korish, faollik, rasm.
--    Qoida: {m: hamma|kontakt|hech, doim: [id..], hech: [id..]}; «kontakt» = men saqlagan kontakt YOKI umumiy faol kompaniyadosh. Ustuvorlik: blok > hech-ro'yxat > doim-ro'yxat > m.
-- Telefon/email boshqalar uchun faqat t2_suhbat_telefon_korish_v1 orqali va FAQAT «telefon_korish» ruxsat bergan bo'lsa (sukut: hech kim) qaytadi.
-- Chaqiruvchi: BFF /api/suhbat (service_role). Migratsiyada begin/commit yo'q.

create table if not exists public.t2_suhbat_sozlama (
  foydalanuvchi_id bigint primary key references public.t2_foydalanuvchi(id) on delete cascade,
  s jsonb not null default '{}'::jsonb,
  yangilandi timestamptz not null default now());
create table if not exists public.t2_suhbat_blok (
  egasi_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  blok_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  primary key (egasi_id, blok_id), check (egasi_id <> blok_id));
create index if not exists t2_suhbat_blok_blok_idx on public.t2_suhbat_blok (blok_id);
create table if not exists public.t2_suhbat_kontakt (
  egasi_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  kontakt_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  primary key (egasi_id, kontakt_id), check (egasi_id <> kontakt_id));
alter table public.t2_suhbat_sozlama enable row level security;
alter table public.t2_suhbat_blok enable row level security;
alter table public.t2_suhbat_kontakt enable row level security;
revoke all on public.t2_suhbat_sozlama, public.t2_suhbat_blok, public.t2_suhbat_kontakt from public, anon, authenticated;

-- ───────── ichki yordamchilar ─────────
create or replace function public._t2_suhbat_blok_v1(p_a bigint, p_b bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.t2_suhbat_blok where (egasi_id = p_a and blok_id = p_b) or (egasi_id = p_b and blok_id = p_a)) $f$;

create or replace function public._t2_suhbat_kontakt_v1(p_egasi bigint, p_x bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.t2_suhbat_kontakt where egasi_id = p_egasi and kontakt_id = p_x) or public._t2_azo_kompaniyadosh_v1(p_egasi, p_x) $f$;

-- p_egasi sozlamasi bo'yicha p_kim p_kalit'ni qila oladimi (egasi — ma'lumot/qabul egasi). Sukut: yozish/telefon_topish/faollik/rasm = hamma, guruh = kontakt, telefon_korish = hech.
create or replace function public._t2_suhbat_qoida_v1(p_egasi bigint, p_kim bigint, p_kalit text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_q jsonb; v_m text;
begin
  if p_egasi = p_kim then return true; end if;
  if public._t2_suhbat_blok_v1(p_egasi, p_kim) then return false; end if;
  select s -> p_kalit into v_q from public.t2_suhbat_sozlama where foydalanuvchi_id = p_egasi;
  v_m := coalesce(v_q ->> 'm', case p_kalit when 'guruh' then 'kontakt' when 'telefon_korish' then 'hech' else 'hamma' end);
  if coalesce(v_q -> 'hech', '[]'::jsonb) @> to_jsonb(p_kim) then return false; end if;
  if coalesce(v_q -> 'doim', '[]'::jsonb) @> to_jsonb(p_kim) then return true; end if;
  return case v_m when 'hamma' then true when 'kontakt' then public._t2_suhbat_kontakt_v1(p_egasi, p_kim) else false end;
end $f$;

-- ───────── ruxsat ─────────
create or replace function public.t2_suhbat_hamroh_ruxsat_v1(p_actor_id bigint, p_idlar bigint[], p_kompaniya_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_ok bigint[]; v_prof jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_idlar is null or cardinality(p_idlar) = 0 or cardinality(p_idlar) > 200 then return jsonb_build_object('ok', false, 'code', 'IDLAR_NOTOGRI'); end if;
  if p_kompaniya_id is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol') then
    return jsonb_build_object('ok', true, 'ruxsat', '[]'::jsonb, 'profillar', '{}'::jsonb);
  end if;
  select coalesce(array_agg(u.id order by u.id), '{}'), coalesce(jsonb_object_agg(u.id::text, public._t2_profil_min_v1(u.id)), '{}'::jsonb)
    into v_ok, v_prof
    from public.t2_foydalanuvchi u
   where u.id = any (p_idlar) and u.id <> p_actor_id and coalesce(u.holat, 'faol') = 'faol'
     and not public._t2_suhbat_blok_v1(p_actor_id, u.id)
     and case when p_kompaniya_id is null then public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'yozish')
              else exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = u.id and a.holat = 'faol') end;
  return jsonb_build_object('ok', true, 'ruxsat', to_jsonb(v_ok), 'profillar', v_prof);
end $f$;

-- Yangi guruhga qo'shish: ruxsat (qo'shish mumkin) va taklif_kerak (maxfiylik sozlamasi tufayli to'g'ridan-to'g'ri qo'shib bo'lmaydi — taklif havolasi). Bloklanganlar hech qaysisida ko'rinmaydi.
create or replace function public.t2_suhbat_guruh_ruxsat_v1(p_actor_id bigint, p_idlar bigint[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_ok bigint[]; v_taklif bigint[]; v_prof jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_idlar is null or cardinality(p_idlar) = 0 or cardinality(p_idlar) > 200 then return jsonb_build_object('ok', false, 'code', 'IDLAR_NOTOGRI'); end if;
  select coalesce(array_agg(u.id order by u.id) filter (where public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'guruh') and public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'yozish')), '{}'),
         coalesce(array_agg(u.id order by u.id) filter (where not (public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'guruh') and public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'yozish'))), '{}'),
         coalesce(jsonb_object_agg(u.id::text, public._t2_profil_min_v1(u.id)), '{}'::jsonb)
    into v_ok, v_taklif, v_prof
    from public.t2_foydalanuvchi u
   where u.id = any (p_idlar) and u.id <> p_actor_id and coalesce(u.holat, 'faol') = 'faol' and not public._t2_suhbat_blok_v1(p_actor_id, u.id);
  return jsonb_build_object('ok', true, 'ruxsat', to_jsonb(v_ok), 'taklif_kerak', to_jsonb(v_taklif), 'profillar', v_prof);
end $f$;

-- DM yuborish vaqtida qayta tekshiruv (blok keyin qo'yilgan bo'lishi mumkin): true = yozish mumkin.
create or replace function public.t2_suhbat_yozish_mumkin_v1(p_actor_id bigint, p_hamroh_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'mumkin', exists (select 1 from public.t2_foydalanuvchi u where u.id = p_hamroh_id and coalesce(u.holat, 'faol') = 'faol')
    and not public._t2_suhbat_blok_v1(p_actor_id, p_hamroh_id));
end $f$;

-- ───────── qidiruv ─────────
create or replace function public.t2_suhbat_odam_qidir_v1(p_actor_id bigint, p_soz text, p_limit integer default 20) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_q text := btrim(coalesce(p_soz, '')); v_lim integer := least(greatest(coalesce(p_limit, 20), 1), 20);
        v_id bigint; v_tur text; v_pref text; v_r jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if length(replace(v_q, '@', '')) < 3 or length(v_q) > 64 then return jsonb_build_object('ok', false, 'code', 'SOZ_QISQA'); end if;
  if not public._t2_kirish_limit_v1('suhbat_qidir', p_actor_id::text, interval '1 hour', 300) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  -- aniq moslik (username yoki telefon; email bo'yicha EMAS): mavjud yadro (telefon_qidiruv) + yangi telefon_topish
  if position('@' in v_q) <= 1 then
    select o_tur, o_id into v_tur, v_id from public._t2_foydalanuvchi_qidir_ichki_v1(p_actor_id, v_q);
    if v_id is not null and v_tur = 'telefon' and not public._t2_suhbat_qoida_v1(v_id, p_actor_id, 'telefon_topish') then v_id := null; end if;
  end if;
  v_pref := lower(replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_'));
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'ism', x.ism, 'username', x.username, 'avatar_rang', x.avatar_rang, 'umumiy_kompaniya', x.umumiy) order by x.aniq desc, x.ism, x.id), '[]'::jsonb)
    into v_r
    from (
      select u.id, coalesce(nullif(btrim(u.ism), ''), u.username, 'Foydalanuvchi') as ism, u.username,
             case when public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'rasm') then u.avatar_rang end as avatar_rang,
             public._t2_azo_kompaniyadosh_v1(p_actor_id, u.id) as umumiy, (u.id = v_id) as aniq
        from public.t2_foydalanuvchi u
       where u.id <> p_actor_id and coalesce(u.holat, 'faol') = 'faol' and not public._t2_suhbat_blok_v1(p_actor_id, u.id)
         and (u.id = v_id
              or (lower(u.ism) like v_pref || '%' escape '\' or lower(u.ism) like '% ' || v_pref || '%' escape '\'))
       order by (u.id = v_id) desc, u.ism, u.id
       limit v_lim) x;
  return jsonb_build_object('ok', true, 'royxat', v_r);
end $f$;

-- ───────── ko'rinish (profil, faollik, telefon) ─────────
-- Ism/avatar: «rasm» qoidasi rad etsa avatar yashiriladi va ism faqat birinchi so'z (blok ham shunday). Telefon/email qaytmaydi.
create or replace function public.t2_suhbat_profillar_v1(p_actor_id bigint, p_idlar bigint[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_r jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_idlar is null or cardinality(p_idlar) > 200 then return jsonb_build_object('ok', false, 'code', 'IDLAR_NOTOGRI'); end if;
  select coalesce(jsonb_object_agg(u.id::text,
           case when public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'rasm') then public._t2_profil_min_v1(u.id)
                else jsonb_set(jsonb_set(public._t2_profil_min_v1(u.id), '{avatar_rang}', 'null'::jsonb), '{ism}', to_jsonb(split_part(coalesce(nullif(btrim(u.ism), ''), 'Foydalanuvchi'), ' ', 1))) end), '{}'::jsonb) into v_r
    from public.t2_foydalanuvchi u where u.id = any (p_idlar);
  return jsonb_build_object('ok', true, 'profillar', v_r);
end $f$;

-- Oxirgi faollik/onlayn: ikki tomonlama (Telegram): men yashirgan odamning faolligini ham ko'rmayman. Qaytadi: ko'rish mumkin bo'lgan idlar.
create or replace function public.t2_suhbat_faollik_korish_v1(p_actor_id bigint, p_idlar bigint[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v bigint[];
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_idlar is null or cardinality(p_idlar) > 200 then return jsonb_build_object('ok', false, 'code', 'IDLAR_NOTOGRI'); end if;
  select coalesce(array_agg(u.id order by u.id), '{}') into v from public.t2_foydalanuvchi u
   where u.id = any (p_idlar) and u.id <> p_actor_id and coalesce(u.holat, 'faol') = 'faol'
     and public._t2_suhbat_qoida_v1(u.id, p_actor_id, 'faollik') and public._t2_suhbat_qoida_v1(p_actor_id, u.id, 'faollik');
  return jsonb_build_object('ok', true, 'korinadi', to_jsonb(v));
end $f$;

-- Boshqa odamning telefoni: faqat uning «telefon_korish» qoidasi ruxsat bersa (sukut: hech kim).
create or replace function public.t2_suhbat_telefon_korish_v1(p_actor_id bigint, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_t text;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_id is null or p_id = p_actor_id or not public._t2_suhbat_qoida_v1(p_id, p_actor_id, 'telefon_korish') then return jsonb_build_object('ok', true, 'telefon', null); end if;
  select u.telefon_e164 into v_t from public.t2_foydalanuvchi u where u.id = p_id and coalesce(u.holat, 'faol') = 'faol';
  return jsonb_build_object('ok', true, 'telefon', v_t);
end $f$;

-- ───────── sozlamalar / blok / kontakt ─────────
create or replace function public.t2_suhbat_sozlama_ol_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_s jsonb; v_bl jsonb; v_ko jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select s into v_s from public.t2_suhbat_sozlama where foydalanuvchi_id = p_actor_id;
  select coalesce(jsonb_agg(public._t2_profil_min_v1(blok_id) order by blok_id), '[]'::jsonb) into v_bl from public.t2_suhbat_blok where egasi_id = p_actor_id;
  select coalesce(jsonb_agg(public._t2_profil_min_v1(kontakt_id) order by kontakt_id), '[]'::jsonb) into v_ko from public.t2_suhbat_kontakt where egasi_id = p_actor_id;
  return jsonb_build_object('ok', true,
    'sozlama', jsonb_build_object('yozish', '{"m":"hamma"}'::jsonb, 'guruh', '{"m":"kontakt"}'::jsonb, 'telefon_topish', '{"m":"hamma"}'::jsonb,
                                  'telefon_korish', '{"m":"hech"}'::jsonb, 'faollik', '{"m":"hamma"}'::jsonb, 'rasm', '{"m":"hamma"}'::jsonb) || coalesce(v_s, '{}'::jsonb),
    'bloklangan', v_bl, 'kontaktlar', v_ko);
end $f$;

-- p_s: {kalit: {m, doim[], hech[]}} — faqat tanilgan kalit/qiymatlar; ro'yxat <=50 ta musbat id. Berilgan kalitlar almashtiriladi, qolganlari saqlanadi.
create or replace function public.t2_suhbat_sozlama_yoz_v1(p_actor_id bigint, p_s jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; e jsonb; v_ruxsat text[];
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_s is null or jsonb_typeof(p_s) <> 'object' or p_s = '{}'::jsonb then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_NOTOGRI'); end if;
  for k, v in select * from jsonb_each(p_s) loop
    if k not in ('yozish', 'guruh', 'telefon_topish', 'telefon_korish', 'faollik', 'rasm') or jsonb_typeof(v) <> 'object' then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_NOTOGRI'); end if;
    if exists (select 1 from jsonb_object_keys(v) kk where kk not in ('m', 'doim', 'hech')) then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_NOTOGRI'); end if;
    v_ruxsat := case when k in ('telefon_topish', 'rasm') then array['hamma', 'kontakt'] else array['hamma', 'kontakt', 'hech'] end;
    if coalesce(jsonb_typeof(v -> 'm'), '') <> 'string' or not ((v ->> 'm') = any (v_ruxsat)) then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_NOTOGRI'); end if;
    for e in select unnest(array[v -> 'doim', v -> 'hech']) loop
      if e is not null and (jsonb_typeof(e) <> 'array' or jsonb_array_length(e) > 50
         or exists (select 1 from jsonb_array_elements(e) x where jsonb_typeof(x) <> 'number' or (x #>> '{}') !~ '^[1-9][0-9]{0,17}$')) then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_NOTOGRI'); end if;
    end loop;
    p_s := jsonb_set(p_s, array[k], jsonb_build_object('m', v ->> 'm', 'doim', coalesce(v -> 'doim', '[]'::jsonb), 'hech', coalesce(v -> 'hech', '[]'::jsonb)));
  end loop;
  insert into public.t2_suhbat_sozlama (foydalanuvchi_id, s) values (p_actor_id, p_s)
    on conflict (foydalanuvchi_id) do update set s = public.t2_suhbat_sozlama.s || excluded.s, yangilandi = now();
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.t2_suhbat_blok_v1(p_actor_id bigint, p_id bigint, p_yoq boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_id is null or p_id = p_actor_id or not exists (select 1 from public.t2_foydalanuvchi where id = p_id) then return jsonb_build_object('ok', false, 'code', 'ID_NOTOGRI'); end if;
  if p_yoq then
    if (select count(*) from public.t2_suhbat_blok where egasi_id = p_actor_id) >= 500 then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
    insert into public.t2_suhbat_blok (egasi_id, blok_id) values (p_actor_id, p_id) on conflict do nothing;
  else delete from public.t2_suhbat_blok where egasi_id = p_actor_id and blok_id = p_id; end if;
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.t2_suhbat_kontakt_v1(p_actor_id bigint, p_id bigint, p_yoq boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_id is null or p_id = p_actor_id or not exists (select 1 from public.t2_foydalanuvchi where id = p_id and coalesce(holat, 'faol') = 'faol') then return jsonb_build_object('ok', false, 'code', 'ID_NOTOGRI'); end if;
  if p_yoq then
    if (select count(*) from public.t2_suhbat_kontakt where egasi_id = p_actor_id) >= 1000 then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
    insert into public.t2_suhbat_kontakt (egasi_id, kontakt_id) values (p_actor_id, p_id) on conflict do nothing;
  else delete from public.t2_suhbat_kontakt where egasi_id = p_actor_id and kontakt_id = p_id; end if;
  return jsonb_build_object('ok', true);
end $f$;

revoke all on function
  public._t2_suhbat_blok_v1(bigint, bigint), public._t2_suhbat_kontakt_v1(bigint, bigint), public._t2_suhbat_qoida_v1(bigint, bigint, text),
  public.t2_suhbat_hamroh_ruxsat_v1(bigint, bigint[], bigint), public.t2_suhbat_guruh_ruxsat_v1(bigint, bigint[]), public.t2_suhbat_yozish_mumkin_v1(bigint, bigint),
  public.t2_suhbat_odam_qidir_v1(bigint, text, integer), public.t2_suhbat_profillar_v1(bigint, bigint[]), public.t2_suhbat_faollik_korish_v1(bigint, bigint[]),
  public.t2_suhbat_telefon_korish_v1(bigint, bigint), public.t2_suhbat_sozlama_ol_v1(bigint), public.t2_suhbat_sozlama_yoz_v1(bigint, jsonb),
  public.t2_suhbat_blok_v1(bigint, bigint, boolean), public.t2_suhbat_kontakt_v1(bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function
  public.t2_suhbat_hamroh_ruxsat_v1(bigint, bigint[], bigint), public.t2_suhbat_guruh_ruxsat_v1(bigint, bigint[]), public.t2_suhbat_yozish_mumkin_v1(bigint, bigint),
  public.t2_suhbat_odam_qidir_v1(bigint, text, integer), public.t2_suhbat_profillar_v1(bigint, bigint[]), public.t2_suhbat_faollik_korish_v1(bigint, bigint[]),
  public.t2_suhbat_telefon_korish_v1(bigint, bigint), public.t2_suhbat_sozlama_ol_v1(bigint), public.t2_suhbat_sozlama_yoz_v1(bigint, jsonb),
  public.t2_suhbat_blok_v1(bigint, bigint, boolean), public.t2_suhbat_kontakt_v1(bigint, bigint, boolean) to service_role;
