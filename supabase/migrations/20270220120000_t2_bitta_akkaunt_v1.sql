-- T2-BITTA-AKKAUNT-V1 (20270220120000): BITTA ODAM = BITTA AKKAUNT nazorati. Hujjat: docs/BITTA_AKKAUNT.md. Additiv, BEGIN/COMMIT yo'q, versiya: texnik.
-- Bor narsa takrorlanmaydi: telefon_e164 yagonaligi (t2_foydalanuvchi_telefon_e164_uq), kirish usullari (t2_kirish_usul) va foydalanuvchining o'zi birlashtirishi
-- (t2_hisob_birlashtir_v2) joyida qoladi. Bu migratsiya qo'shadi:
--   1) tasdiqlangan telefon to'qnashuvi: raqam bandligi faqat raqamga egalik ISBOTLANGACH aytiladi (kod so'rash bosqichida emas) va belgi (signal) yoziladi;
--   2) belgilar: telefon izi, push-qurilma izi (faqat tuzli xesh). Qurilma — BELGI, hech qachon to'siq emas: umumiy telefonda ishlaydigan ishchilar bloklanmaydi;
--   3) superadmin: shubhali juftliklar (faqat o'qish), «boshqa odam» belgisi, birlashtirish (sinov rejimi, to'liq jurnal) va muddat ichida qaytarish;
--   4) t2_asosiy_akkaunt_v1 — baho/bepul limit modullari uchun yagona savol: «bu odamning asosiy akkauntimi?».
-- Hech kim avtomatik bloklanmaydi, mavjud akkauntlar o'zgarmaydi. Telefon majburiyligi SUKUTDA O'CHIQ (telefon_majburiy_dan is null).
set local statement_timeout = '60s';

-- ═══ 1. Jadvallar ═══
create table if not exists public.t2_akkaunt_sozlama (
  id smallint primary key default 1 check (id = 1),
  telefon_majburiy_dan timestamptz,                                          -- null = o'chiq; sana qo'yilsa FAQAT shundan keyin ochilgan akkauntga tegadi
  qaytarish_kun integer not null default 30 check (qaytarish_kun between 1 and 365),
  tuz text not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')) check (length(tuz) = 64));
insert into public.t2_akkaunt_sozlama (id) values (1) on conflict (id) do nothing;

-- Tasdiqlangan telefon qaysi akkauntlarda bo'lgan (raqam bo'shatilib boshqa akkauntga o'tsa ko'rinadi). Raqamning o'zi emas, tuzli xeshi.
create table if not exists public.t2_akkaunt_telefon_izi (
  telefon_xesh text not null check (telefon_xesh ~ '^[0-9a-f]{64}$'),
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  yaratildi timestamptz not null default now(),
  primary key (telefon_xesh, foydalanuvchi_id));
create index if not exists t2_akkaunt_telefon_izi_foyd_idx on public.t2_akkaunt_telefon_izi (foydalanuvchi_id);

-- Bir push-qurilma tokeni qaysi akkauntlarda ro'yxatga olingan (tuzli xesh).
create table if not exists public.t2_akkaunt_qurilma_izi (
  qurilma_xesh text not null check (qurilma_xesh ~ '^[0-9a-f]{64}$'),
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  yaratildi timestamptz not null default now(),
  primary key (qurilma_xesh, foydalanuvchi_id));

create table if not exists public.t2_akkaunt_signal (
  id bigint generated always as identity primary key,
  tur text not null check (tur in ('telefon_toqnash')),
  a_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  b_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  yaratildi timestamptz not null default now(),
  check (a_id < b_id), unique (tur, a_id, b_id));

-- Superadmin qarori: «boshqa odam». belgilar — qaror paytida ko'ringan belgilar; YANGI belgi chiqsa juftlik qayta ko'rinadi.
create table if not exists public.t2_akkaunt_juftlik (
  a_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  b_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  belgilar text[] not null default '{}',
  sabab text not null check (length(sabab) between 3 and 300),
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  operation_id uuid not null unique,
  yaratildi timestamptz not null default now(),
  primary key (a_id, b_id), check (a_id < b_id));

create table if not exists public.t2_akkaunt_birlashtirish (
  id bigint generated always as identity primary key,
  asosiy_id bigint not null references public.t2_foydalanuvchi(id),
  ikkinchi_id bigint not null references public.t2_foydalanuvchi(id),
  holat text not null default 'bajarildi' check (holat in ('bajarildi', 'qaytarildi')),
  sabab text not null check (length(sabab) between 3 and 300),
  natija jsonb not null default '{}'::jsonb,
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  operation_id uuid not null unique,
  yaratildi timestamptz not null default now(),
  qaytarish_muddati timestamptz not null,
  qaytardi_actor_id bigint references public.t2_foydalanuvchi(id),
  qaytarish_sabab text, qaytarish_natija jsonb, qaytarish_operation_id uuid unique, qaytarildi timestamptz,
  check (asosiy_id <> ikkinchi_id));
create index if not exists t2_akkaunt_birlashtirish_juft_idx on public.t2_akkaunt_birlashtirish (ikkinchi_id, asosiy_id);

-- Har o'zgargan qator: nima edi, nima bo'ldi. Qaytarish aynan shu jurnaldan ishlaydi.
create table if not exists public.t2_akkaunt_birlashtirish_jurnal (
  id bigint generated always as identity primary key,
  birlashtirish_id bigint not null references public.t2_akkaunt_birlashtirish(id) on delete cascade,
  amal text not null check (amal in ('yangilandi', 'qoshildi', 'olindi')),
  jadval text not null, kalit_ustun text not null, kalit text not null,
  eski jsonb, yangi jsonb, yaratildi timestamptz not null default now());
create index if not exists t2_akkaunt_birlashtirish_jurnal_idx on public.t2_akkaunt_birlashtirish_jurnal (birlashtirish_id, id);

do $rls$ declare t text; begin
  foreach t in array array['t2_akkaunt_sozlama', 't2_akkaunt_telefon_izi', 't2_akkaunt_qurilma_izi', 't2_akkaunt_signal', 't2_akkaunt_juftlik', 't2_akkaunt_birlashtirish', 't2_akkaunt_birlashtirish_jurnal'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $rls$;

-- ═══ 2. Yordamchilar ═══
create or replace function public._t2_akkaunt_xesh_v1(p_tur text, p_qiymat text) returns text
language sql stable security definer set search_path = public, pg_temp as $f$
  select encode(sha256(convert_to(s.tuz || '|' || p_tur || '|' || p_qiymat, 'UTF8')), 'hex') from public.t2_akkaunt_sozlama s where s.id = 1 and p_qiymat is not null $f$;

-- Ism kaliti: lotin/kirill va tartib farqsiz so'zlar («Ali Valiyev» = «ВАЛИЕВ АЛИ»). 3 harfdan qisqa so'z hisobga olinmaydi.
create or replace function public._t2_ism_kalit_v1(p_ism text) returns text[]
language sql immutable set search_path = public, pg_temp as $f$
  select coalesce(array_agg(distinct w), '{}') from unnest(regexp_split_to_array(
    translate(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(coalesce(p_ism, '')),
      'ё', 'yo'), 'ж', 'j'), 'ц', 's'), 'ч', 'ch'), 'ш', 'sh'), 'щ', 'sh'), 'ю', 'yu'), 'я', 'ya'), 'ye', 'e'), 'iye', 'ie'),
      'абвгдезийклмнопрстуфхыэўқғҳъь''’‘ʻʼ`', 'abvgdeziyklmnoprstufxieoqgh'), '[^a-z]+')) w where length(w) >= 3 $f$;

-- Ism o'xshash: kamida IKKI so'z umumiy. Bitta umumiy ism («Ali») belgi emas.
create or replace function public._t2_ism_oxshash_v1(p_a text, p_b text) returns boolean
language sql immutable set search_path = public, pg_temp as $f$
  select count(*) >= 2 from unnest(public._t2_ism_kalit_v1(p_a)) x where x = any (public._t2_ism_kalit_v1(p_b)) $f$;

-- Raqam boshqa akkauntdami: ustunda (faol/bloklangan/birlashtirilgan farqsiz) yoki usul uzilgan bo'lsa ham login sifatida turibdi.
create or replace function public._t2_telefon_band_v1(p_tel text, p_uid bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $f$
  select u.id from public.t2_foydalanuvchi u where u.id <> p_uid and (u.telefon_e164 = p_tel or (u.login = p_tel and u.telefon_e164 is null and u.holat <> 'birlashtirildi'))
   order by (u.telefon_e164 is not null) desc, u.id limit 1 $f$;

create or replace function public._t2_akkaunt_signal_yoz_v1(p_tur text, p_x bigint, p_y bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  if p_x is null or p_y is null or p_x = p_y then return; end if;
  insert into public.t2_akkaunt_signal (tur, a_id, b_id) values (p_tur, least(p_x, p_y), greatest(p_x, p_y)) on conflict (tur, a_id, b_id) do nothing;
end $f$;

create or replace function public._t2_akkaunt_telefon_izi_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  insert into public.t2_akkaunt_telefon_izi (telefon_xesh, foydalanuvchi_id) values (public._t2_akkaunt_xesh_v1('telefon', new.telefon_e164), new.id) on conflict do nothing;
  return null;
end $f$;
drop trigger if exists t2_akkaunt_telefon_izi on public.t2_foydalanuvchi;
create trigger t2_akkaunt_telefon_izi after insert or update of telefon_e164, telefon_tasdiqlangan on public.t2_foydalanuvchi
  for each row when (new.telefon_tasdiqlangan and new.telefon_e164 is not null) execute function public._t2_akkaunt_telefon_izi_trg();
insert into public.t2_akkaunt_telefon_izi (telefon_xesh, foydalanuvchi_id)
  select public._t2_akkaunt_xesh_v1('telefon', telefon_e164), id from public.t2_foydalanuvchi where telefon_tasdiqlangan and telefon_e164 is not null on conflict do nothing;

create or replace function public._t2_akkaunt_qurilma_izi_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  insert into public.t2_akkaunt_qurilma_izi (qurilma_xesh, foydalanuvchi_id) values (public._t2_akkaunt_xesh_v1('qurilma', new.token), new.foydalanuvchi_id) on conflict do nothing;
  return null;
end $f$;
drop trigger if exists t2_akkaunt_qurilma_izi on public.t2_bildirishnoma_qurilma;
create trigger t2_akkaunt_qurilma_izi after insert or update of foydalanuvchi_id on public.t2_bildirishnoma_qurilma
  for each row execute function public._t2_akkaunt_qurilma_izi_trg();
insert into public.t2_akkaunt_qurilma_izi (qurilma_xesh, foydalanuvchi_id)
  select public._t2_akkaunt_xesh_v1('qurilma', token), foydalanuvchi_id from public.t2_bildirishnoma_qurilma on conflict do nothing;

-- ═══ 3. Telefon tasdig'i: 20270212004950 dagi ta'riflar, FAQAT band raqam qismi o'zgaradi ═══
create or replace function public.t2_telefon_gateway_boshla_v1(p_actor_id bigint, p_telefon text, p_ip_belgi text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_tel text := btrim(coalesce(p_telefon, '')); v_prev public.t2_telefon_gateway_log%rowtype; v_id bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if v_tel !~ '^\+998[2-9][0-9]{8}$' then return jsonb_build_object('ok', false, 'code', 'TELEFON_NOTOGRI'); end if;
  select * into v_prev from public.t2_telefon_gateway_log where operation_id = p_operation_id;
  if found then
    if v_prev.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'log_id', v_prev.id, 'holat', v_prev.holat, 'request_id', v_prev.request_id);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_gateway', 0));
  if public._t2_token_sinov_tel_v1(p_actor_id) = v_tel then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_TASDIQLANGAN'); end if;
  -- Raqam bandligi bu yerda AYTILMAYDI: begona odam raqam ro'yxatdan o'tganini bilib olmasin. Kod raqam egasiga boradi, bandlik kod tasdiqlangach aytiladi.
  if (select count(*) from public.t2_telefon_gateway_log where holat <> 'xato' and yaratildi > now() - interval '24 hours') >= coalesce(public._t2_token_sinov_s_v1('kunlik_limit'), 200) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_KUNLIK');
  end if;
  if p_ip_belgi is not null and (select count(*) from public.t2_telefon_gateway_log where ip_belgi = p_ip_belgi and yaratildi > now() - interval '1 hour') >= coalesce(public._t2_token_sinov_s_v1('ip_soatlik_limit'), 5) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_IP');
  end if;
  if (select count(*) from public.t2_telefon_gateway_log where telefon_e164 = v_tel and yaratildi > now() - interval '24 hours') >= coalesce(public._t2_token_sinov_s_v1('telefon_kunlik_limit'), 3) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_TELEFON');
  end if;
  if (select count(*) from public.t2_telefon_gateway_log where foydalanuvchi_id = p_actor_id and yaratildi > now() - interval '24 hours') >= coalesce(public._t2_token_sinov_s_v1('hisob_kunlik_limit'), 5) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_HISOB');
  end if;
  insert into public.t2_telefon_gateway_log (foydalanuvchi_id, telefon_e164, ip_belgi, operation_id) values (p_actor_id, v_tel, p_ip_belgi, p_operation_id) returning id into v_id;
  perform public._t2_token_sinov_audit_v1('gateway_rezerv', p_actor_id, null, v_tel, p_actor_id, jsonb_build_object('log_id', v_id));
  return jsonb_build_object('ok', true, 'log_id', v_id,
    'kod_uzunlik', least(greatest(coalesce(public._t2_token_sinov_s_v1('kod_uzunlik'), 6), 4), 8)::int,
    'ttl', least(greatest(coalesce(public._t2_token_sinov_s_v1('ttl_soniya'), 300), 30), 3600)::int);
end $f$;

create or replace function public.t2_telefon_gateway_tasdiqla_v1(p_actor_id bigint, p_log_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r public.t2_telefon_gateway_log%rowtype; v_b jsonb; v_band bigint;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_tasdiq:' || p_actor_id, 0));
  select * into r from public.t2_telefon_gateway_log where id = p_log_id and foydalanuvchi_id = p_actor_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if r.holat = 'tasdiqlandi' then return jsonb_build_object('ok', true, 'takror', true, 'bonus', (public._t2_token_sinov_chiqar_v1(p_actor_id, false, null))->>'bonus'); end if;
  if r.holat <> 'yuborildi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  -- Raqam boshqa akkauntda: egalik endi isbotlandi, shuning uchun ayta olamiz; juftlik superadmin ko'rigiga belgi bo'lib yoziladi.
  v_band := public._t2_telefon_band_v1(r.telefon_e164, p_actor_id);
  if v_band is not null then
    perform public._t2_akkaunt_signal_yoz_v1('telefon_toqnash', p_actor_id, v_band);
    update public.t2_telefon_gateway_log set holat = 'bekor', xato = 'TELEFON_BAND', yangilandi = now() where id = r.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND');
  end if;
  begin
    update public.t2_foydalanuvchi set telefon_e164 = r.telefon_e164, telefon = r.telefon_e164, telefon_manba = 'gateway', telefon_tasdiqlangan = true where id = p_actor_id and holat = 'faol';
  exception when unique_violation then
    update public.t2_telefon_gateway_log set holat = 'bekor', xato = 'TELEFON_BAND', yangilandi = now() where id = r.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND');
  end;
  if not found then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  update public.t2_telefon_gateway_log set holat = 'tasdiqlandi', yangilandi = now() where id = r.id;
  perform public._t2_token_sinov_audit_v1('telefon_tasdiqlandi', p_actor_id, null, r.telefon_e164, p_actor_id, jsonb_build_object('manba', 'gateway', 'log_id', r.id));
  v_b := public._t2_token_sinov_chiqar_v1(p_actor_id, false, null);
  return jsonb_build_object('ok', true, 'telefon', r.telefon_e164, 'bonus', v_b->>'bonus', 'sabab', v_b->>'sabab');
end $f$;

create or replace function public.t2_telefon_telegram_tasdiqla_v1(p_actor_id bigint, p_nonce_xesh text, p_brauzer_xesh text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v public.t2_kirish_nonce%rowtype; v_u public.t2_foydalanuvchi%rowtype; v_b jsonb; v_band bigint;
begin
  if p_actor_id is null or p_actor_id <= 0 or coalesce(p_nonce_xesh, '') !~ '^[0-9a-f]{64}$' or coalesce(p_brauzer_xesh, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_tasdiq:' || p_actor_id, 0));
  select * into v from public.t2_kirish_nonce where nonce_xesh = p_nonce_xesh for update;
  if not found or v.maqsad <> 'dokaz' or v.actor_id is distinct from p_actor_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.brauzer_xesh <> p_brauzer_xesh then
    update public.t2_kirish_nonce set xato_urinish = xato_urinish + 1, holat = case when xato_urinish + 1 >= 5 and holat <> 'ishlatildi' then 'bekor' else holat end where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
  end if;
  if v.holat in ('ishlatildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.sorov_soni >= 400 then
    update public.t2_kirish_nonce set holat = 'bekor' where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'LIMIT');
  end if;
  update public.t2_kirish_nonce set sorov_soni = sorov_soni + 1 where id = v.id;
  if v.tugaydi <= now() then
    update public.t2_kirish_nonce set holat = 'bekor' where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'MUDDATI_OTGAN');
  end if;
  if v.holat <> 'tasdiqlandi' then return jsonb_build_object('ok', true, 'holat', 'kutmoqda'); end if;
  select * into v_u from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if coalesce(v.telefon_e164, '') !~ '^\+998[2-9][0-9]{8}$' then
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_NOTOGRI');
  end if;
  if public._t2_token_sinov_tel_v1(p_actor_id) is not null and v_u.telefon_e164 is distinct from v.telefon_e164 then
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BOSHQA');
  end if;
  v_band := public._t2_telefon_band_v1(v.telefon_e164, p_actor_id);
  if v_band is not null then
    perform public._t2_akkaunt_signal_yoz_v1('telefon_toqnash', p_actor_id, v_band);
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND');
  end if;
  begin
    update public.t2_foydalanuvchi set telefon_e164 = v.telefon_e164, telefon = v.telefon_e164, telefon_manba = 'telegram', telefon_tasdiqlangan = true where id = p_actor_id;
  exception when unique_violation then
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND');
  end;
  update public.t2_kirish_nonce set holat = 'ishlatildi', ishlatildi_at = now() where id = v.id;
  perform public._t2_token_sinov_audit_v1('telefon_tasdiqlandi', p_actor_id, null, v.telefon_e164, p_actor_id, jsonb_build_object('manba', 'telegram_bot'));
  v_b := public._t2_token_sinov_chiqar_v1(p_actor_id, false, null);
  return jsonb_build_object('ok', true, 'holat', 'tayyor', 'telefon', v.telefon_e164, 'bonus', v_b->>'bonus', 'sabab', v_b->>'sabab');
end $f$;

-- ═══ 4. Yagona savol: «bu odamning asosiy akkauntimi?» ═══
-- asosiy=false faqat ikki holda: (a) boshqa akkauntga birlashtirilgan / faol emas; (b) telefon majburiyligi yoqilgan va akkaunt shundan KEYIN, telefonsiz ochilgan.
-- shubhali=true — jazo emas: ochiq kuchli belgi bor, superadmin hali ko'rmagan. Modul o'zi qaror qiladi (masalan, bahoni «tekshiruvda» deb belgilash).
create or replace function public.t2_asosiy_akkaunt_v1(p_foydalanuvchi_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare u public.t2_foydalanuvchi%rowtype; v_dan timestamptz; v_tel boolean; v_sabab text; v_shubha boolean;
begin
  select * into u from public.t2_foydalanuvchi where id = p_foydalanuvchi_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'HISOB_YOQ'); end if;
  select telefon_majburiy_dan into v_dan from public.t2_akkaunt_sozlama where id = 1;
  v_tel := u.telefon_e164 is not null and coalesce(u.telefon_tasdiqlangan, false) and coalesce(u.telefon_manba in ('telegram', 'gateway'), false);
  v_sabab := case when u.holat = 'birlashtirildi' then 'birlashtirilgan' when u.holat is distinct from 'faol' then 'faol_emas'
                  when not v_tel and v_dan is not null and u.yaratildi >= v_dan then 'telefon_kerak' end;
  v_shubha := exists (
    select 1 from (select case when s.a_id = u.id then s.b_id else s.a_id end as x from public.t2_akkaunt_signal s where u.id in (s.a_id, s.b_id)
                   union select t2.foydalanuvchi_id from public.t2_akkaunt_telefon_izi t1 join public.t2_akkaunt_telefon_izi t2 on t2.telefon_xesh = t1.telefon_xesh and t2.foydalanuvchi_id <> t1.foydalanuvchi_id
                          where t1.foydalanuvchi_id = u.id) j
      join public.t2_foydalanuvchi o on o.id = j.x and o.holat = 'faol'
     where not exists (select 1 from public.t2_akkaunt_juftlik q where q.a_id = least(u.id, o.id) and q.b_id = greatest(u.id, o.id)));
  return jsonb_build_object('ok', true, 'foydalanuvchi_id', u.id, 'asosiy', v_sabab is null, 'asosiy_id', public._t2_hisob_oxirgi(u.id), 'sabab', v_sabab,
    'telefon_tasdiqlangan', v_tel, 'shubhali', v_shubha);
end $f$;
create or replace function public._t2_asosiy_akkauntmi_v1(p_foydalanuvchi_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select coalesce((public.t2_asosiy_akkaunt_v1(p_foydalanuvchi_id) ->> 'asosiy')::boolean, false) $f$;

-- ═══ 5. Shubhali juftliklar (faqat o'qish; superadmin) ═══
-- Belgi — sababning KODI. Telefon, hujjat, davlat raqami yoki qurilma qiymati javobda YO'Q (telefon — niqoblangan).
create or replace function public._t2_akkaunt_belgilar_v1() returns table (a_id bigint, b_id bigint, belgilar text[], kuch text)
language sql stable security definer set search_path = public, pg_temp as $f$
  with f as (select id, login, email, ism, telefon, telefon_e164 from public.t2_foydalanuvchi where holat = 'faol'),
  tel as (select distinct f.id, x.t from f cross join lateral (values (f.telefon_e164), (public.t2_telefon_norm_v1(f.telefon)), (public.t2_telefon_norm_v1(f.login))) x(t) where x.t is not null),
  tel_ok as (select t from tel group by t having count(*) between 2 and 5),                 -- 6+ akkauntda bitta raqam — idora telefoni, belgi emas
  poc as (select distinct f.id, x.e from f cross join lateral (values (lower(btrim(f.email))), (lower(btrim(f.login)))) x(e) where x.e like '%_@_%'),
  guv as (select h.foydalanuvchi_id as id, upper(regexp_replace(h.guvohnoma_raqam, '[^0-9A-Za-zА-Яа-я]', '', 'g')) as r from public.t2_yb_haydovchi_hujjat h where h.guvohnoma_raqam is not null),
  mash as (select distinct t.foydalanuvchi_id as id, upper(regexp_replace(m.davlat_raqami, '[^0-9A-Za-zА-Яа-я]', '', 'g')) as r
             from public.t2_yb_mashina m join public.t2_yb_tashuvchi t on t.id = m.tashuvchi_id where m.holat = 'faol' and t.tur = 'yakka'),
  ip as (select distinct l.foydalanuvchi_id as id, l.ip_belgi as r from public.t2_ozi_royxat_log l where l.ip_belgi is not null and l.foydalanuvchi_id is not null),
  xom as (
    select s.a_id as a, s.b_id as b, s.tur as belgi from public.t2_akkaunt_signal s
    union select x.foydalanuvchi_id, y.foydalanuvchi_id, 'telefon_izi' from public.t2_akkaunt_telefon_izi x join public.t2_akkaunt_telefon_izi y on y.telefon_xesh = x.telefon_xesh and x.foydalanuvchi_id < y.foydalanuvchi_id
    union select x.id, y.id, 'telefon_matn' from tel x join tel_ok k on k.t = x.t join tel y on y.t = x.t and x.id < y.id
    union select x.foydalanuvchi_id, y.foydalanuvchi_id, 'telegram' from public.t2_telegram_ulanish x join public.t2_telegram_ulanish y on y.telegram_user_id = x.telegram_user_id and x.foydalanuvchi_id < y.foydalanuvchi_id
    union select x.id, y.id, 'email' from poc x join poc y on y.e = x.e and x.id < y.id
    union select x.id, y.id, 'guvohnoma' from guv x join guv y on y.r = x.r and x.id < y.id where length(x.r) >= 4
    union select x.id, y.id, 'mashina' from mash x join mash y on y.r = x.r and x.id < y.id where length(x.r) >= 5
    -- qurilma va tarmoq YOLG'IZ belgi emas: faqat ism ham o'xshash bo'lsa (umumiy telefon, umumiy Wi-Fi — qonuniy)
    union select x.foydalanuvchi_id, y.foydalanuvchi_id, 'qurilma_ism' from public.t2_akkaunt_qurilma_izi x join public.t2_akkaunt_qurilma_izi y on y.qurilma_xesh = x.qurilma_xesh and x.foydalanuvchi_id < y.foydalanuvchi_id
            join f fa on fa.id = x.foydalanuvchi_id join f fb on fb.id = y.foydalanuvchi_id where public._t2_ism_oxshash_v1(fa.ism, fb.ism)
    union select x.id, y.id, 'tarmoq_ism' from ip x join ip y on y.r = x.r and x.id < y.id join f fa on fa.id = x.id join f fb on fb.id = y.id where public._t2_ism_oxshash_v1(fa.ism, fb.ism))
  select g.a, g.b, g.bl, case when g.bl && array['telefon_toqnash', 'telefon_izi', 'telegram', 'email', 'guvohnoma'] or cardinality(g.bl) >= 2 then 'kuchli' else 'orta' end
    from (select xom.a, xom.b, array_agg(distinct xom.belgi order by xom.belgi) as bl from xom join f fa on fa.id = xom.a join f fb on fb.id = xom.b group by xom.a, xom.b) g
$f$;

create or replace function public._t2_akkaunt_xulosa_v1(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('id', u.id, 'ism', u.ism, 'yaratildi', u.yaratildi, 'holat', u.holat, 'telefon', public._t2_kirish_niqob_v1(u.telefon_e164),
    'telefon_tasdiqlangan', coalesce(u.telefon_tasdiqlangan, false) and u.telefon_e164 is not null,
    'usullar', (select coalesce(jsonb_agg(distinct k.tur), '[]'::jsonb) from public.t2_kirish_usul k where k.foydalanuvchi_id = u.id),
    'oxirgi_kirish', (select max(k.oxirgi_kirish_at) from public.t2_kirish_usul k where k.foydalanuvchi_id = u.id),
    'kompaniya_soni', (select count(*) from public.t2_azolik a where a.foydalanuvchi_id = u.id and a.holat = 'faol'),
    'haydovchi', exists (select 1 from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = u.id),
    'baho_ortacha', (select round(avg(b.ball), 2) from (select r.ball from public.t2_reyting_baho r where r.kimga_id = u.id
        union all select h.ball from public.t2_yb_baho h join public.t2_yb_bron br on br.id = h.bron_id join public.t2_yb_tashuvchi t on t.id = br.tashuvchi_id where h.kimdan_turi = 'ega' and t.foydalanuvchi_id = u.id) b),
    'baho_soni', (select count(*) from public.t2_reyting_baho r where r.kimga_id = u.id)
        + (select count(*) from public.t2_yb_baho h join public.t2_yb_bron br on br.id = h.bron_id join public.t2_yb_tashuvchi t on t.id = br.tashuvchi_id where h.kimdan_turi = 'ega' and t.foydalanuvchi_id = u.id),
    'superadmin', public.t2_platforma_superadmin(u.id))
  from public.t2_foydalanuvchi u where u.id = p_id $f$;

create or replace function public.t2_akkaunt_shubha_royxat_v1(p_actor_id bigint, p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_lim integer := greatest(least(coalesce(p_limit, 100), 200), 1); v_q jsonb; v_jami integer; v_br jsonb;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then raise exception 'SUPERADMIN_KERAK' using errcode = '42501'; end if;
  with ochiq as (
    select b.* from public._t2_akkaunt_belgilar_v1() b
     where not exists (select 1 from public.t2_akkaunt_juftlik j where j.a_id = b.a_id and j.b_id = b.b_id and b.belgilar <@ j.belgilar)),
  bet as (select * from ochiq order by (kuch = 'kuchli') desc, cardinality(belgilar) desc, b_id desc, a_id desc limit v_lim)
  select (select count(*) from ochiq),
    (select coalesce(jsonb_agg(jsonb_build_object('a', public._t2_akkaunt_xulosa_v1(bet.a_id), 'b', public._t2_akkaunt_xulosa_v1(bet.b_id), 'belgilar', to_jsonb(bet.belgilar), 'kuch', bet.kuch)
              order by (bet.kuch = 'kuchli') desc, cardinality(bet.belgilar) desc, bet.b_id desc, bet.a_id desc), '[]'::jsonb) from bet)
    into v_jami, v_q;
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into v_br from (
    select m.id, jsonb_build_object('id', m.id, 'asosiy_id', m.asosiy_id, 'asosiy_ism', fa.ism, 'ikkinchi_id', m.ikkinchi_id, 'ikkinchi_ism', fi.ism, 'holat', m.holat, 'sabab', m.sabab,
        'yaratildi', m.yaratildi, 'qaytarish_muddati', m.qaytarish_muddati, 'qaytarish_mumkin', m.holat = 'bajarildi' and m.qaytarish_muddati > now()) as j
      from public.t2_akkaunt_birlashtirish m join public.t2_foydalanuvchi fa on fa.id = m.asosiy_id join public.t2_foydalanuvchi fi on fi.id = m.ikkinchi_id order by m.id desc limit 20) x;
  return jsonb_build_object('ok', true, 'jami', v_jami, 'qatorlar', v_q, 'birlashtirilgan', v_br);
end $f$;

create or replace function public.t2_akkaunt_boshqa_odam_v1(p_actor_id bigint, p_a_id bigint, p_b_id bigint, p_sabab text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_a bigint := least(p_a_id, p_b_id); v_b bigint := greatest(p_a_id, p_b_id); v_s text := btrim(coalesce(p_sabab, '')); v_bl text[];
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  if exists (select 1 from public.t2_akkaunt_juftlik where operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  if length(v_s) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if v_a is null or v_b is null or v_a = v_b or (select count(*) from public.t2_foydalanuvchi where id in (v_a, v_b)) <> 2 then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select belgilar into v_bl from public._t2_akkaunt_belgilar_v1() where a_id = v_a and b_id = v_b;
  insert into public.t2_akkaunt_juftlik (a_id, b_id, belgilar, sabab, actor_id, operation_id) values (v_a, v_b, coalesce(v_bl, '{}'), left(v_s, 300), p_actor_id, p_operation_id)
  on conflict (a_id, b_id) do update set belgilar = excluded.belgilar, sabab = excluded.sabab, actor_id = excluded.actor_id, operation_id = excluded.operation_id, yaratildi = now();
  return jsonb_build_object('ok', true);
end $f$;

-- ═══ 6. Birlashtirish: jurnalli yozuvchilar ═══
-- Bitta qatorni o'zgartiradi va eski/yangi qiymatini jurnalga yozadi. Faqat shu migratsiyadagi funksiyalar chaqiradi (jadval nomi — koddan, foydalanuvchidan emas).
create or replace function public._t2_akkaunt_qator_v1(p_bid bigint, p_jadval text, p_kalit_ustun text, p_kalit text, p_ozg jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_qator jsonb; v_eski jsonb; v_set text;
begin
  execute format('select to_jsonb(x) from public.%I x where x.%I::text = $1 for update', p_jadval, p_kalit_ustun) into v_qator using p_kalit;
  if v_qator is null then return; end if;
  select jsonb_object_agg(k, v_qator -> k), string_agg(format('%I = (jsonb_populate_record(null::public.%I, $2)).%I', k, p_jadval, k), ', ') into v_eski, v_set from jsonb_object_keys(p_ozg) k;
  execute format('update public.%I x set %s where x.%I::text = $1', p_jadval, v_set, p_kalit_ustun) using p_kalit, p_ozg;
  insert into public.t2_akkaunt_birlashtirish_jurnal (birlashtirish_id, amal, jadval, kalit_ustun, kalit, eski, yangi)
    values (p_bid, 'yangilandi', p_jadval, p_kalit_ustun, coalesce(p_ozg ->> p_kalit_ustun, p_kalit), v_eski, p_ozg);
end $f$;

create or replace function public._t2_yb_reyting_hisob_v1(p_tashuvchi_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  -- Yopiq yoki bekor qilingan baho o'rtachaga kirmaydi: shu qoida bor bazada (20270220110000) o'shaning hisobi ishlaydi.
  if to_regprocedure('public._t2_yb_reyting_hisobla(bigint)') is not null then execute 'select public._t2_yb_reyting_hisobla($1)' using p_tashuvchi_id; return; end if;
  update public.t2_yb_tashuvchi t set reyting_soni = x.soni, reyting_ortacha = round(x.ort, 2)
    from (select count(*) as soni, avg(h.ball) as ort from public.t2_yb_baho h join public.t2_yb_bron br on br.id = h.bron_id where br.tashuvchi_id = p_tashuvchi_id and h.kimdan_turi = 'ega') x
   where t.id = p_tashuvchi_id;
end $f$;

-- BIRLASHTIRISH. p_dry_run=true: hammasi bajariladi va SHU ZAHOTI qaytariladi — natija aniq, bazada iz qolmaydi.
-- Ko'chadi: kompaniya a'zoliklari, baholar, haydovchi profili/mashina/reys, vazifa, kadr bog'i, ruxsatlar, shaxsiy obuna, kirish usullari (ikkinchi login bilan kirilsa ham asosiyga tushadi).
-- KO'CHMAYDI: imzo, hujjat, jurnal va audit muallifi (tarix o'zgarmaydi), kompaniya token puli (kompaniyaning o'zida), Jarvis shaxsiy suhbati.
create or replace function public.t2_akkaunt_birlashtir_v1(p_actor_id bigint, p_asosiy_id bigint, p_ikkinchi_id bigint, p_sabab text, p_dry_run boolean, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare
  v_s text := btrim(coalesce(p_sabab, '')); v_prev public.t2_akkaunt_birlashtirish%rowtype; a public.t2_foydalanuvchi%rowtype; b public.t2_foydalanuvchi%rowtype; v_bid bigint; v_res jsonb;
  r record; v_ex public.t2_azolik%rowtype; v_tg bigint; v_ta public.t2_yb_tashuvchi%rowtype; v_tb public.t2_yb_tashuvchi%rowtype;
  v_azo jsonb := '[]'::jsonb; v_rol jsonb := '[]'::jsonb; v_jad jsonb := '{}'::jsonb; v_qoldi jsonb := '{}'::jsonb; v_ozbaho integer := 0; v_n integer; v_x integer;
  v_spec text; v_t text; v_c text; v_u text; v_k text; v_shart text; v_kalit text; v_qator jsonb;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  select * into v_prev from public.t2_akkaunt_birlashtirish where operation_id = p_operation_id;
  if found then
    if v_prev.asosiy_id is distinct from p_asosiy_id or v_prev.ikkinchi_id is distinct from p_ikkinchi_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || jsonb_build_object('takror', true);
  end if;
  if length(v_s) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if p_asosiy_id is null or p_ikkinchi_id is null or p_asosiy_id = p_ikkinchi_id then return jsonb_build_object('ok', false, 'code', 'JUFTLIK_NOTOGRI'); end if;
  perform 1 from public.t2_foydalanuvchi where id in (p_asosiy_id, p_ikkinchi_id) order by id for update;
  select * into a from public.t2_foydalanuvchi where id = p_asosiy_id;
  select * into b from public.t2_foydalanuvchi where id = p_ikkinchi_id;
  -- Bloklangan ('bekor') akkaunt birlashtirilmaydi: aks holda blok boshqa akkaunt orqali yechilib qolardi.
  if a.id is null or b.id is null or a.holat is distinct from 'faol' or b.holat is distinct from 'faol' then return jsonb_build_object('ok', false, 'code', 'HISOB_FAOL_EMAS'); end if;
  if public.t2_platforma_superadmin(a.id) or public.t2_platforma_superadmin(b.id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_HISOB'); end if;

  begin
    insert into public.t2_akkaunt_birlashtirish (asosiy_id, ikkinchi_id, sabab, actor_id, operation_id, qaytarish_muddati)
      select a.id, b.id, left(v_s, 300), p_actor_id, p_operation_id, now() + make_interval(days => s.qaytarish_kun) from public.t2_akkaunt_sozlama s where s.id = 1 returning id into v_bid;

    -- 6.1 A'zoliklar. To'qnashuvda ASOSIY akkauntning roli o'zgarmaydi (birlashtirish hech kimga ortiqcha huquq bermaydi); farq natijada ko'rsatiladi.
    for r in select * from public.t2_azolik where foydalanuvchi_id = b.id and holat = 'faol' order by id loop
      select * into v_ex from public.t2_azolik where foydalanuvchi_id = a.id and kompaniya_id = r.kompaniya_id order by (holat = 'faol') desc, id limit 1;
      if v_ex.id is null then
        perform public._t2_akkaunt_qator_v1(v_bid, 't2_azolik', 'id', r.id::text, jsonb_build_object('foydalanuvchi_id', a.id));
        v_azo := v_azo || jsonb_build_object('kompaniya_id', r.kompaniya_id, 'rol', r.rol);
      else
        perform public._t2_akkaunt_qator_v1(v_bid, 't2_azolik', 'id', r.id::text, jsonb_build_object('holat', 'bekor'));
        if v_ex.holat = 'faol' then v_rol := v_rol || jsonb_build_object('kompaniya_id', r.kompaniya_id, 'qoldi', v_ex.rol, 'yopildi', r.rol);
        else
          perform public._t2_akkaunt_qator_v1(v_bid, 't2_azolik', 'id', v_ex.id::text, jsonb_build_object('holat', 'faol', 'rol', r.rol));
          v_azo := v_azo || jsonb_build_object('kompaniya_id', r.kompaniya_id, 'rol', r.rol);
        end if;
      end if;
    end loop;

    -- 6.2 O'zini o'zi baholagan (ikki akkaunt bir-biriga): baho hisobdan OLINADI, o'zi jurnalda to'liq saqlanadi.
    for r in select 't2_reyting_baho' as j, x.id, to_jsonb(x) as q from public.t2_reyting_baho x where x.kimdan_id in (a.id, b.id) and x.kimga_id in (a.id, b.id)
             union all
             select 't2_yb_baho', h.id, to_jsonb(h) from public.t2_yb_baho h join public.t2_yb_bron br on br.id = h.bron_id join public.t2_yb_tashuvchi t on t.id = br.tashuvchi_id join public.t2_yb_yuk y on y.id = br.yuk_id
              where h.kimdan_id in (a.id, b.id) and t.foydalanuvchi_id in (a.id, b.id) and (h.kimdan_turi = 'ega' or y.yaratuvchi_id in (a.id, b.id)) loop
      execute format('delete from public.%I where id = $1', r.j) using r.id;
      insert into public.t2_akkaunt_birlashtirish_jurnal (birlashtirish_id, amal, jadval, kalit_ustun, kalit, eski) values (v_bid, 'olindi', r.j, 'id', r.id::text, r.q);
      v_ozbaho := v_ozbaho + 1;
    end loop;

    -- 6.3 Tashuvchi profili (har odamda bitta): ikkalasida bor bo'lsa reys, taklif, mashina va haydovchilar asosiynikiga o'tadi, ikkinchisi yopiladi.
    select * into v_ta from public.t2_yb_tashuvchi where foydalanuvchi_id = a.id;
    select * into v_tb from public.t2_yb_tashuvchi where foydalanuvchi_id = b.id;

    -- 6.4 Bozor vitrinasi: e'lonlar profilga bog'langan — asosiyda profil bo'lmasa nusxasi ochiladi, so'ng e'lonlar o'tadi.
    if exists (select 1 from public.t2_bz_profil where foydalanuvchi_id = b.id) then
      if not exists (select 1 from public.t2_bz_profil where foydalanuvchi_id = a.id) then
        insert into public.t2_bz_profil select (jsonb_populate_record(null::public.t2_bz_profil, to_jsonb(p) || jsonb_build_object('foydalanuvchi_id', a.id))).* from public.t2_bz_profil p where p.foydalanuvchi_id = b.id;
        select to_jsonb(p) into v_qator from public.t2_bz_profil p where p.foydalanuvchi_id = a.id;
        insert into public.t2_akkaunt_birlashtirish_jurnal (birlashtirish_id, amal, jadval, kalit_ustun, kalit, yangi) values (v_bid, 'qoshildi', 't2_bz_profil', 'foydalanuvchi_id', a.id::text, v_qator);
      end if;
      perform public._t2_akkaunt_qator_v1(v_bid, 't2_bz_profil', 'foydalanuvchi_id', b.id::text, jsonb_build_object('holat', 'bloklangan'));
    end if;

    -- 6.5 Qolgan jonli bog'lar: jadval|ustun|noyoblik (bo'sh = yo'q; * = asosiyda umuman bo'lmasa; ustunlar = shu qiymat asosiyda bo'lmasa)|kalit ustuni|qiymat (F = foydalanuvchi, T = tashuvchi)
    foreach v_spec in array array[
      't2_yb_tashuvchi|foydalanuvchi_id|*|id|F', 't2_yb_bron|tashuvchi_id||id|T', 't2_yb_taklif|tashuvchi_id||id|T', 't2_yb_mashina|tashuvchi_id|davlat_raqami|id|T', 't2_yb_haydovchi|tashuvchi_id|foydalanuvchi_id|id|T',
      't2_yb_haydovchi|foydalanuvchi_id|tashuvchi_id|id|F', 't2_yb_bron|haydovchi_id||id|F', 't2_yb_haydovchi_hujjat|foydalanuvchi_id|*|foydalanuvchi_id|F', 't2_yb_baho|kimdan_id||id|F',
      't2_reyting_baho|kimga_id||id|F', 't2_reyting_baho|kimdan_id|tur,bitim_id|id|F', 't2_baho|baholangan_foydalanuvchi_id||id|F', 't2_bz_elon|sotuvchi_id||id|F',
      't2_tr_haydovchi|foydalanuvchi_id||id|F', 't2_loyiha_foydalanuvchi_ruxsat|foydalanuvchi_id|loyiha_id|id|F', 't2_obyekt_foydalanuvchi_ruxsat|foydalanuvchi_id|obyekt_id|id|F',
      't2_shaxs_yonalish|foydalanuvchi_id|yonalish|yonalish|F', 't2_mutaxassis_profil|foydalanuvchi_id|*|foydalanuvchi_id|F', 't2_kadr_mustaqil|foydalanuvchi_id||id|F',
      't2_topshiriq|ijrochi_foydalanuvchi_id||id|F', 't2_naryad|usta_foydalanuvchi_id||id|F', 't2_kompaniya|shaxsiy_egasi_id|*|id|F',
      't2_obuna_faol|foydalanuvchi_id|*|id|F', 't2_obuna_oyna|foydalanuvchi_id|obuna_id|obuna_id|F', 't2_token_sinov_bonus_hisob|foydalanuvchi_id|*|foydalanuvchi_id|F', 't2_token_sinov_telefon|foydalanuvchi_id||telefon_e164|F'
    ] loop
      v_t := split_part(v_spec, '|', 1); v_c := split_part(v_spec, '|', 2); v_u := split_part(v_spec, '|', 3); v_k := split_part(v_spec, '|', 4);
      if not exists (select 1 from pg_attribute where attrelid = to_regclass('public.' || v_t) and attname = v_c and attnum > 0 and not attisdropped) then continue; end if;
      if split_part(v_spec, '|', 5) = 'T' and (v_ta.id is null or v_tb.id is null) then continue; end if;   -- faqat bittasida profil bor: profilning o'zi ko'chadi
      v_shart := case when v_u = '' then '' when v_u = '*' then format(' and not exists (select 1 from public.%I y where y.%I = $2)', v_t, v_c)
        else format(' and not exists (select 1 from public.%I y where y.%I = $2 and %s)', v_t, v_c, (select string_agg(format('y.%I is not distinct from x.%I', q, q), ' and ') from unnest(string_to_array(v_u, ',')) q)) end;
      v_n := 0; v_x := 0;
      -- «kalit» bir odam doirasida noyob (yonalish, obuna_id) jadvallarda qator (ustun, kalit) juftligi bilan topiladi.
      for v_kalit in execute format('select x.%I::text from public.%I x where x.%I = $1%s order by 1', v_k, v_t, v_c, v_shart)
        using case when split_part(v_spec, '|', 5) = 'T' then v_tb.id else b.id end, case when split_part(v_spec, '|', 5) = 'T' then v_ta.id else a.id end loop
        begin
          if v_t in ('t2_shaxs_yonalish', 't2_obuna_oyna') then
            execute format('update public.%I set %I = $1 where %I = $2 and %I::text = $3', v_t, v_c, v_c, v_k) using a.id, b.id, v_kalit;
            insert into public.t2_akkaunt_birlashtirish_jurnal (birlashtirish_id, amal, jadval, kalit_ustun, kalit, eski, yangi)
              values (v_bid, 'yangilandi', v_t, v_k, v_kalit, jsonb_build_object(v_c, b.id), jsonb_build_object(v_c, a.id));
          else
            perform public._t2_akkaunt_qator_v1(v_bid, v_t, v_k, v_kalit, jsonb_build_object(v_c, case when split_part(v_spec, '|', 5) = 'T' then v_ta.id else a.id end));
          end if;
          v_n := v_n + 1;
        exception when unique_violation or foreign_key_violation or check_violation then v_x := v_x + 1;
        end;
      end loop;
      if v_n > 0 then v_jad := v_jad || jsonb_build_object(v_t || '.' || v_c, v_n); end if;
      if v_x > 0 then v_qoldi := v_qoldi || jsonb_build_object(v_t || '.' || v_c, v_x); end if;
    end loop;
    if v_ta.id is not null and v_tb.id is not null then
      perform public._t2_akkaunt_qator_v1(v_bid, 't2_yb_tashuvchi', 'id', v_ta.id::text, jsonb_build_object('bekor_soni', v_ta.bekor_soni + v_tb.bekor_soni));
      -- Bloklangan profil birlashtirish bilan «oqlanmaydi»: birortasi bloklangan bo'lsa asosiy ham bloklangan qoladi.
      if v_tb.holat = 'bloklangan' and v_ta.holat <> 'bloklangan' then perform public._t2_akkaunt_qator_v1(v_bid, 't2_yb_tashuvchi', 'id', v_ta.id::text, jsonb_build_object('holat', 'bloklangan')); end if;
      if v_tb.holat <> 'bloklangan' then perform public._t2_akkaunt_qator_v1(v_bid, 't2_yb_tashuvchi', 'id', v_tb.id::text, jsonb_build_object('holat', 'bloklangan')); end if;
      perform public._t2_yb_reyting_hisob_v1(v_tb.id);
    end if;
    if coalesce(v_ta.id, v_tb.id) is not null then perform public._t2_yb_reyting_hisob_v1(coalesce(v_ta.id, v_tb.id)); end if;

    -- 6.6 Telefon va Telegram: asosiyda yo'q bo'lsa ko'chadi. Email/Google/parol ikkinchida qoladi — u bilan kirilsa asosiyga tushadi (_t2_hisob_oxirgi).
    if a.telefon_e164 is null and b.telefon_e164 is not null then
      perform public._t2_akkaunt_qator_v1(v_bid, 't2_foydalanuvchi', 'id', b.id::text, jsonb_build_object('telefon_e164', null, 'telefon_manba', null, 'telefon_tasdiqlangan', false));
      perform public._t2_akkaunt_qator_v1(v_bid, 't2_foydalanuvchi', 'id', a.id::text, jsonb_build_object('telefon_e164', b.telefon_e164, 'telefon_manba', b.telefon_manba, 'telefon_tasdiqlangan', coalesce(b.telefon_tasdiqlangan, false)));
    end if;
    select id into v_tg from public.t2_telegram_ulanish where foydalanuvchi_id = b.id and holat = 'faol';
    if v_tg is not null then
      if exists (select 1 from public.t2_telegram_ulanish where foydalanuvchi_id = a.id and holat = 'faol') then
        perform public._t2_akkaunt_qator_v1(v_bid, 't2_telegram_ulanish', 'id', v_tg::text, jsonb_build_object('holat', 'uzildi', 'uzildi_at', now(), 'uzish_manba', 'almashtirildi'));
      else perform public._t2_akkaunt_qator_v1(v_bid, 't2_telegram_ulanish', 'id', v_tg::text, jsonb_build_object('foydalanuvchi_id', a.id)); end if;
    end if;

    perform public._t2_akkaunt_qator_v1(v_bid, 't2_foydalanuvchi', 'id', b.id::text, jsonb_build_object('holat', 'birlashtirildi', 'birlashgan_id', a.id));
    update public.t2_foydalanuvchi set sessiya_bekor_dan = now() where id = b.id;      -- qaytarishda ham tiklanmaydi: eski sessiyalar yopiq qoladi
    for r in select id from public.t2_kirish_usul where foydalanuvchi_id = b.id order by id loop
      perform public._t2_akkaunt_qator_v1(v_bid, 't2_kirish_usul', 'id', r.id::text, jsonb_build_object('foydalanuvchi_id', a.id, 'manba', 'birlashtirish'));
    end loop;
    perform public._t2_usul_sinxron_v1(a.id);

    v_res := jsonb_build_object('ok', true, 'dry_run', coalesce(p_dry_run, true), 'birlashtirish_id', case when coalesce(p_dry_run, true) then null else v_bid end, 'asosiy_id', a.id, 'ikkinchi_id', b.id,
      'azoliklar', v_azo, 'rol_farqi', v_rol, 'jadvallar', v_jad, 'kochmadi', v_qoldi, 'ozini_baholagan', v_ozbaho,
      'jurnal_soni', (select count(*) from public.t2_akkaunt_birlashtirish_jurnal where birlashtirish_id = v_bid),
      'qaytarish_muddati', (select qaytarish_muddati from public.t2_akkaunt_birlashtirish where id = v_bid));
    if coalesce(p_dry_run, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
    update public.t2_akkaunt_birlashtirish set natija = v_res where id = v_bid;
    perform public._t2_profil_audit(a.id, 'akkaunt_birlashtir', format('hisob %s birlashtirildi (superadmin=%s, birlashtirish=%s)', b.id, p_actor_id, v_bid));
  exception when sqlstate 'QR001' then null;                                            -- sinov: ichki blokdagi hamma yozuv qaytarildi, v_res saqlanadi
  end;
  return v_res;
end $f$;

-- QAYTARISH: jurnal teskari tartibda. Birlashtirishdan keyin boshqa narsa o'zgartirgan qatorga TEGILMAYDI (otkazildi sanaladi).
create or replace function public.t2_akkaunt_birlashtir_qaytar_v1(p_actor_id bigint, p_birlashtirish_id bigint, p_sabab text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare m public.t2_akkaunt_birlashtirish%rowtype; v_s text := btrim(coalesce(p_sabab, '')); j public.t2_akkaunt_birlashtirish_jurnal%rowtype; v_set text; v_shart text; v_n bigint; v_ok integer := 0; v_skip jsonb := '{}'::jsonb; v_res jsonb; r record;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  select * into m from public.t2_akkaunt_birlashtirish where id = p_birlashtirish_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if m.qaytarish_operation_id = p_operation_id then return m.qaytarish_natija || jsonb_build_object('takror', true); end if;
  if length(v_s) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if m.holat <> 'bajarildi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if m.qaytarish_muddati <= now() then return jsonb_build_object('ok', false, 'code', 'MUDDATI_OTGAN'); end if;
  perform 1 from public.t2_foydalanuvchi where id in (m.asosiy_id, m.ikkinchi_id) order by id for update;
  if not exists (select 1 from public.t2_foydalanuvchi where id = m.ikkinchi_id and holat = 'birlashtirildi' and birlashgan_id = m.asosiy_id) or not exists (select 1 from public.t2_foydalanuvchi where id = m.asosiy_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI');
  end if;
  for j in select * from public.t2_akkaunt_birlashtirish_jurnal where birlashtirish_id = m.id order by id desc loop
    v_n := 0;
    begin
      if j.amal = 'yangilandi' then
        select string_agg(format('%I = (jsonb_populate_record(null::public.%I, $2)).%I', k, j.jadval, k), ', '), string_agg(format('x.%I is not distinct from (jsonb_populate_record(null::public.%I, $3)).%I', k, j.jadval, k), ' and ')
          into v_set, v_shart from jsonb_object_keys(j.eski) k;
        execute format('update public.%I x set %s where x.%I::text = $1 and %s', j.jadval, v_set, j.kalit_ustun, v_shart) using j.kalit, j.eski, j.yangi;
      elsif j.amal = 'olindi' then
        execute format('insert into public.%I overriding system value select (jsonb_populate_record(null::public.%I, $1)).* on conflict do nothing', j.jadval, j.jadval) using j.eski;
      else
        execute format('delete from public.%I x where x.%I::text = $1', j.jadval, j.kalit_ustun) using j.kalit;
      end if;
      get diagnostics v_n = row_count;
    exception when unique_violation or foreign_key_violation or check_violation then v_n := 0;
    end;
    if v_n > 0 then v_ok := v_ok + 1; else v_skip := v_skip || jsonb_build_object(j.jadval, coalesce((v_skip ->> j.jadval)::integer, 0) + 1); end if;
  end loop;
  if exists (select 1 from public.t2_foydalanuvchi where id = m.ikkinchi_id and holat <> 'faol') then raise exception 'AKKAUNT_QAYTMADI'; end if;
  for r in select id from public.t2_yb_tashuvchi where foydalanuvchi_id in (m.asosiy_id, m.ikkinchi_id) loop perform public._t2_yb_reyting_hisob_v1(r.id); end loop;
  perform public._t2_usul_sinxron_v1(m.asosiy_id); perform public._t2_usul_sinxron_v1(m.ikkinchi_id);
  v_res := jsonb_build_object('ok', true, 'qaytarildi', v_ok, 'otkazildi', v_skip);
  update public.t2_akkaunt_birlashtirish set holat = 'qaytarildi', qaytardi_actor_id = p_actor_id, qaytarish_sabab = left(v_s, 300), qaytarish_natija = v_res, qaytarish_operation_id = p_operation_id, qaytarildi = now() where id = m.id;
  perform public._t2_profil_audit(m.asosiy_id, 'akkaunt_birlashtir_qaytar', format('birlashtirish %s qaytarildi (superadmin=%s)', m.id, p_actor_id));
  return v_res;
end $f$;

-- ═══ 7. Grantlar: hammasi yopiq; shlyuz chaqiradiganlari — service_role ═══
do $g$ declare f text; begin
  foreach f in array array['_t2_akkaunt_xesh_v1(text,text)', '_t2_ism_kalit_v1(text)', '_t2_ism_oxshash_v1(text,text)', '_t2_telefon_band_v1(text,bigint)', '_t2_akkaunt_signal_yoz_v1(text,bigint,bigint)',
    '_t2_akkaunt_telefon_izi_trg()', '_t2_akkaunt_qurilma_izi_trg()', '_t2_akkaunt_belgilar_v1()', '_t2_akkaunt_xulosa_v1(bigint)', '_t2_akkaunt_qator_v1(bigint,text,text,text,jsonb)', '_t2_yb_reyting_hisob_v1(bigint)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated, service_role';
  end loop;
  foreach f in array array['t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)', 't2_telefon_gateway_tasdiqla_v1(bigint,bigint)', 't2_telefon_telegram_tasdiqla_v1(bigint,text,text)',
    't2_asosiy_akkaunt_v1(bigint)', '_t2_asosiy_akkauntmi_v1(bigint)', 't2_akkaunt_shubha_royxat_v1(bigint,integer)', 't2_akkaunt_boshqa_odam_v1(bigint,bigint,bigint,text,uuid)',
    't2_akkaunt_birlashtir_v1(bigint,bigint,bigint,text,boolean,uuid)', 't2_akkaunt_birlashtir_qaytar_v1(bigint,bigint,text,uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $g$;

-- Arxiv siyosati: birlashtirish jurnali doim saqlanadi (egasi 2026-12-23 tasdiqladi).
do $$ begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_akkaunt_birlashtirish_jurnal', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'akkauntlarni birlashtirish jurnali (har ko''chgan qatorning eski/yangi qiymati): qaytarish va audit dalili, kichik, sovuq arxivga o''tkazilmaydi; egasi 2026-12-23 tasdiqladi')
    on conflict (jadval) do nothing;
  end if;
end $$;

notify pgrst, 'reload schema';
