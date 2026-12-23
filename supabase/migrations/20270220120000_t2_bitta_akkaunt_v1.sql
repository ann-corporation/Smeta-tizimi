-- T2-BITTA-AKKAUNT-V1 (20270220120000): BITTA ODAM = BITTA AKKAUNT nazorati. Hujjat: docs/BITTA_AKKAUNT.md. Additiv, BEGIN/COMMIT yo'q, versiya: texnik.
-- Bor narsa takrorlanmaydi: telefon_e164 yagonaligi (t2_foydalanuvchi_telefon_e164_uq), kirish usullari (t2_kirish_usul) joyida qoladi.
-- Odamning o'zi birlashtirishi (t2_hisob_birlashtir_v1 — parol, v2 — email/Google/Telegram) isbotini saqlaydi, lekin ko'chirish endi shu yerdagi yadrodan o'tadi. Bu migratsiya qo'shadi:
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

-- Har domen nimani ko'chirgani: bog' (jadval.ustun), soni va kalitlar ro'yxati. Qaytarish aynan shundan ishlaydi (eski qiymat = ikkinchi_id, yangi = asosiy_id).
create table if not exists public.t2_akkaunt_birlashtirish_jurnal (
  id bigint generated always as identity primary key,
  birlashtirish_id bigint not null references public.t2_akkaunt_birlashtirish(id) on delete cascade,
  domen text not null, bog text not null, soni integer not null check (soni > 0), iz jsonb not null,
  yaratildi timestamptz not null default now(), unique (birlashtirish_id, domen, bog));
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

-- ═══ 6. Birlashtirish: har domen O'Z jadvalini o'zi ko'chiradi ═══
-- Kelishuv (hamma _t2_<domen>_akkaunt_kochir_v1 uchun bir xil), kirish: (p_eski, p_yangi, p_dry). Natija:
--   rad   — [{kod, soni, ...}]: odam hal qiladigan to'qnashuv. Bitta bo'lsa ham shu domen HECH NARSA ko'chirmaydi, umumiy birlashtirish ham bajarilmaydi.
--   iz    — {"jadval.ustun": [ko'chgan kalitlar]}: hisob va qaytarish aynan shu ro'yxatdan. Obyekt qiymat — bitta maxsus o'zgarish (profil yopilishi va h.k.).
--   qoldi — {"jadval.ustun": n}: asosiyda shundayi bor, ikkinchi akkauntda qolgan qatorlar (o'chirilmaydi).
-- p_dry (null ham): aynan shu kod ishlaydi va ichki blok bilan darhol qaytariladi — sinov va haqiqiy natija bir xil bo'ladi.
-- Muallif ustunlari (kim yaratdi, imzoladi, tasdiqladi; audit) KO'CHMAYDI: eski id qoladi, kimligi t2_asosiy_akkaunt_v1 orqali topiladi.
-- Har ustunning guruhi: frontend/src/lib/reestr/akkaunt-tasnif.ts (yangi jadval guruhsiz qolsa test yiqiladi).
create or replace function public._t2_akkaunt_iz_v1(p_iz jsonb, p_bog text) returns bigint[]
language sql immutable set search_path = public, pg_temp as $f$
  select coalesce(array_agg(x::bigint), '{}') from jsonb_array_elements_text(case when jsonb_typeof(p_iz -> p_bog) = 'array' then p_iz -> p_bog else '[]'::jsonb end) x $f$;

-- Qaytarish sanog'i: p_n ta qator qaytdi, qolgani (keyin o'zgargani) «qoldi» ga yoziladi.
create or replace function public._t2_akkaunt_sanoq_v1(p_natija jsonb, p_iz jsonb, p_bog text, p_n bigint) returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select jsonb_build_object('qaytdi', coalesce((p_natija ->> 'qaytdi')::bigint, 0) + p_n,
    'qoldi', coalesce(p_natija -> 'qoldi', '{}'::jsonb) || case when x.jami > p_n then jsonb_build_object(p_bog, x.jami - p_n) else '{}'::jsonb end)
    from (select case jsonb_typeof(p_iz -> p_bog) when 'array' then jsonb_array_length(p_iz -> p_bog) when 'object' then 1 else 0 end as jami) x $f$;

-- 6.1 PUL (platforma: token, obuna, bonus, referal). HECH NARSA ko'chirmaydi va qo'shmaydi: ikkinchi akkauntda pul izi bo'lsa birlashtirish RAD (egasi qarorigacha).
create or replace function public._t2_token_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_rad jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('kod', x.kod, 'soni', x.soni) order by x.kod), '[]'::jsonb) into v_rad from (
    select 'OBUNA_SHAXSIY' as kod, (select count(*) from public.t2_obuna_faol where foydalanuvchi_id = p_eski) + (select count(*) from public.t2_obuna_sorov where foydalanuvchi_id = p_eski and holat = 'kutilmoqda') as soni
    union all select 'OBUNA_LIMIT', (select count(*) from public.t2_obuna_oyna where foydalanuvchi_id = p_eski)
    union all select 'SINOV_BONUS', (select count(*) from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = p_eski) + (select count(*) from public.t2_token_sinov_telefon where foydalanuvchi_id = p_eski)
      + (select count(*) from public.t2_token_sinov_kutish where foydalanuvchi_id = p_eski)
    union all select 'REFERAL', (select count(*) from public.t2_token_referal where taklif_qiluvchi_id = p_eski or taklif_qilingan_id = p_eski) + (select count(*) from public.t2_token_referal_kod where foydalanuvchi_id = p_eski)
    union all select 'TOLOV_OCHIQ', (select count(*) from public.t2_tolov_sorov where foydalanuvchi_id = p_eski and holat = 'kutilmoqda') + (select count(*) from public.t2_token_saga where foydalanuvchi_id = p_eski and holat = 'band')
    union all select 'SHAXSIY_TOKEN', (select count(*) from public.t2_token_harakat h join public.t2_kompaniya k on k.id = h.kompaniya_id where k.shaxsiy_egasi_id = p_eski)
      + (select count(*) from public.t2_obuna_faol o join public.t2_kompaniya k on k.id = o.kompaniya_id where k.shaxsiy_egasi_id = p_eski)) x where x.soni > 0;
  return jsonb_build_object('rad', v_rad, 'iz', '{}'::jsonb, 'qoldi', '{}'::jsonb);
end $f$;

-- 6.2 LOGISTIKA: haydovchi profili, mashina, reys, taklif, navbat, ikki tomonlama baho, guvohnoma.
create or replace function public._t2_yb_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare e public.t2_yb_tashuvchi%rowtype; y public.t2_yb_tashuvchi%rowtype; v_iz jsonb := '{}'::jsonb; v_rad jsonb := '[]'::jsonb; v_qoldi jsonb := '{}'::jsonb; v jsonb; n1 bigint; n2 bigint;
begin
  perform 1 from public.t2_yb_tashuvchi where foydalanuvchi_id in (p_eski, p_yangi) order by id for update;
  select * into e from public.t2_yb_tashuvchi where foydalanuvchi_id = p_eski;
  select * into y from public.t2_yb_tashuvchi where foydalanuvchi_id = p_yangi;
  select count(*) into n1 from public.t2_yb_bron where holat not in ('yopildi', 'bekor') and (haydovchi_id = p_eski or tashuvchi_id = e.id);
  select count(*) into n2 from public.t2_yb_bron where holat not in ('yopildi', 'bekor') and (haydovchi_id = p_yangi or tashuvchi_id = y.id);
  if n1 > 0 and n2 > 0 then v_rad := v_rad || jsonb_build_object('kod', 'OCHIQ_REYS_IKKALASIDA', 'soni', n1 + n2); end if;
  select (select count(*) from public.t2_yb_taklif a join public.t2_yb_taklif b on b.yuk_id = a.yuk_id and b.tashuvchi_id = y.id and b.holat = 'faol' where a.tashuvchi_id = e.id and a.holat = 'faol')
       + (select count(*) from public.t2_yb_navbat_taklif a join public.t2_yb_navbat_taklif b on b.yuk_id = a.yuk_id and b.tashuvchi_id = y.id and b.holat in ('kutilmoqda', 'yuborildi') where a.tashuvchi_id = e.id and a.holat in ('kutilmoqda', 'yuborildi')) into n1;
  if n1 > 0 then v_rad := v_rad || jsonb_build_object('kod', 'YUK_TAKLIF_IKKALASIDA', 'soni', n1); end if;
  if e.id is not null and y.id is not null and (e.tur, e.kompaniya_id) is distinct from (y.tur, y.kompaniya_id) then v_rad := v_rad || jsonb_build_object('kod', 'TASHUVCHI_PROFIL_FARQLI', 'soni', 2); end if;
  if (select count(distinct upper(regexp_replace(guvohnoma_raqam, '[^0-9A-Za-zА-Яа-я]', '', 'g'))) from public.t2_yb_haydovchi_hujjat where foydalanuvchi_id in (p_eski, p_yangi) and guvohnoma_raqam is not null) > 1 then
    v_rad := v_rad || jsonb_build_object('kod', 'GUVOHNOMA_FARQLI', 'soni', 2);
  end if;
  if v_rad <> '[]'::jsonb then return jsonb_build_object('rad', v_rad, 'iz', v_iz, 'qoldi', v_qoldi); end if;

  begin
    -- O'zini o'zi baholagan: o'chirilmaydi, moderatorniki kabi «bekor» belgilanadi (hisobga kirmaydi, sababi yozilgan).
    with z as (update public.t2_yb_baho h set bekor_vaqt = now(), bekor_sabab = 'Akkauntlar birlashtirildi: o''zini o''zi baholagan' from public.t2_yb_bron b
      where b.id = h.bron_id and h.bekor_vaqt is null and h.kimdan_id in (p_eski, p_yangi) and (h.kimga_id in (p_eski, p_yangi) or (h.kimdan_turi = 'ega' and b.tashuvchi_id in (e.id, y.id))) returning h.id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_baho.bekor_vaqt', v);
    with z as (update public.t2_yb_baho set kimdan_id = p_yangi where kimdan_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_baho.kimdan_id', v);
    with z as (update public.t2_yb_baho set kimga_id = p_yangi where kimga_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_baho.kimga_id', v);
    if e.id is not null and y.id is null then
      update public.t2_yb_tashuvchi set foydalanuvchi_id = p_yangi where id = e.id; v_iz := v_iz || jsonb_build_object('t2_yb_tashuvchi.foydalanuvchi_id', jsonb_build_array(e.id));
    elsif e.id is not null then
      with z as (update public.t2_yb_bron set tashuvchi_id = y.id where tashuvchi_id = e.id returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_bron.tashuvchi_id', v);
      with z as (update public.t2_yb_taklif set tashuvchi_id = y.id where tashuvchi_id = e.id returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_taklif.tashuvchi_id', v);
      with z as (update public.t2_yb_navbat_taklif x set tashuvchi_id = y.id where x.tashuvchi_id = e.id and not exists (select 1 from public.t2_yb_navbat_taklif q where q.yuk_id = x.yuk_id and q.tashuvchi_id = y.id) returning x.id)
        select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_navbat_taklif.tashuvchi_id', v);
      with z as (update public.t2_yb_mashina x set tashuvchi_id = y.id where x.tashuvchi_id = e.id and not exists (select 1 from public.t2_yb_mashina q where q.davlat_raqami = x.davlat_raqami and q.tashuvchi_id = y.id) returning x.id)
        select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_mashina.tashuvchi_id', v);
      with z as (update public.t2_yb_haydovchi x set tashuvchi_id = y.id where x.tashuvchi_id = e.id and not exists (select 1 from public.t2_yb_haydovchi q where q.foydalanuvchi_id = x.foydalanuvchi_id and q.tashuvchi_id = y.id) returning x.id)
        select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_haydovchi.tashuvchi_id', v);
      -- Bekor qilishlar tarixi yo'qolmaydi; bloklangan profil birlashtirish bilan «oqlanmaydi».
      v_iz := v_iz || jsonb_build_object('t2_yb_tashuvchi.profil', jsonb_build_object('eski_id', e.id, 'yangi_id', y.id, 'eski_holat', e.holat, 'yangi_holat', y.holat, 'eski_onlayn', e.onlayn, 'bekor_soni', e.bekor_soni));
      update public.t2_yb_tashuvchi set bekor_soni = bekor_soni + e.bekor_soni, holat = case when e.holat = 'bloklangan' then e.holat else holat end where id = y.id;
      update public.t2_yb_tashuvchi set holat = 'bloklangan', onlayn = false where id = e.id;
    end if;
    with z as (update public.t2_yb_haydovchi x set foydalanuvchi_id = p_yangi where x.foydalanuvchi_id = p_eski and not exists (select 1 from public.t2_yb_haydovchi q where q.tashuvchi_id = x.tashuvchi_id and q.foydalanuvchi_id = p_yangi) returning x.id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_haydovchi.foydalanuvchi_id', v);
    with z as (update public.t2_yb_bron set haydovchi_id = p_yangi where haydovchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_bron.haydovchi_id', v);
    with z as (update public.t2_yb_haydovchi_hujjat set foydalanuvchi_id = p_yangi where foydalanuvchi_id = p_eski and not exists (select 1 from public.t2_yb_haydovchi_hujjat where foydalanuvchi_id = p_yangi) returning p_eski as id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_yb_haydovchi_hujjat.foydalanuvchi_id', v);
    with z as (update public.t2_tr_haydovchi set foydalanuvchi_id = p_yangi where foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_tr_haydovchi.foydalanuvchi_id', v);
    perform public._t2_yb_reyting_hisobla(t.id) from public.t2_yb_tashuvchi t where t.id in (e.id, y.id);
    v_qoldi := jsonb_strip_nulls(jsonb_build_object('t2_yb_mashina.tashuvchi_id', (select nullif(count(*), 0) from public.t2_yb_mashina where tashuvchi_id = e.id and y.id is not null),
      't2_yb_navbat_taklif.tashuvchi_id', (select nullif(count(*), 0) from public.t2_yb_navbat_taklif where tashuvchi_id = e.id and y.id is not null),
      't2_yb_haydovchi.tashuvchi_id', (select nullif(count(*), 0) from public.t2_yb_haydovchi where tashuvchi_id = e.id and y.id is not null),
      't2_yb_haydovchi.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_yb_haydovchi where foydalanuvchi_id = p_eski),
      't2_yb_haydovchi_hujjat.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_yb_haydovchi_hujjat where foydalanuvchi_id = p_eski)));
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', v_rad, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', v_qoldi);
end $f$;

create or replace function public._t2_yb_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; p jsonb := p_iz -> 't2_yb_tashuvchi.profil'; v_e bigint := (p_iz -> 't2_yb_tashuvchi.profil' ->> 'eski_id')::bigint; v_y bigint := (p_iz -> 't2_yb_tashuvchi.profil' ->> 'yangi_id')::bigint; k text;
begin
  k := 't2_tr_haydovchi.foydalanuvchi_id'; update public.t2_tr_haydovchi set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_yb_haydovchi_hujjat.foydalanuvchi_id'; update public.t2_yb_haydovchi_hujjat set foydalanuvchi_id = p_eski where p_iz ? k and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_yb_bron.haydovchi_id'; update public.t2_yb_bron set haydovchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and haydovchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_yb_haydovchi.foydalanuvchi_id'; update public.t2_yb_haydovchi set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  if p is not null then
    k := 't2_yb_haydovchi.tashuvchi_id'; update public.t2_yb_haydovchi set tashuvchi_id = v_e where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and tashuvchi_id = v_y; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    k := 't2_yb_mashina.tashuvchi_id'; update public.t2_yb_mashina set tashuvchi_id = v_e where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and tashuvchi_id = v_y; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    k := 't2_yb_navbat_taklif.tashuvchi_id'; update public.t2_yb_navbat_taklif set tashuvchi_id = v_e where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and tashuvchi_id = v_y; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    k := 't2_yb_taklif.tashuvchi_id'; update public.t2_yb_taklif set tashuvchi_id = v_e where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and tashuvchi_id = v_y; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    k := 't2_yb_bron.tashuvchi_id'; update public.t2_yb_bron set tashuvchi_id = v_e where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and tashuvchi_id = v_y; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    -- Asosiyga keyin yozilgan bekor qilishlar o'zida qoladi: faqat qo'shilgan son ayriladi. Blok faqat birlashtirish qo'ygan bo'lsa yechiladi.
    update public.t2_yb_tashuvchi set bekor_soni = greatest(bekor_soni - (p ->> 'bekor_soni')::integer, 0),
      holat = case when p ->> 'eski_holat' = 'bloklangan' and p ->> 'yangi_holat' = 'faol' then 'faol' else holat end where id = v_y;
    update public.t2_yb_tashuvchi set holat = p ->> 'eski_holat', onlayn = (p ->> 'eski_onlayn')::boolean where id = v_e and foydalanuvchi_id = p_eski; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, 't2_yb_tashuvchi.profil', n);
  end if;
  k := 't2_yb_tashuvchi.foydalanuvchi_id'; update public.t2_yb_tashuvchi set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_yb_baho.kimga_id'; update public.t2_yb_baho set kimga_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and kimga_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_yb_baho.kimdan_id'; update public.t2_yb_baho set kimdan_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and kimdan_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_yb_baho.bekor_vaqt'; update public.t2_yb_baho set bekor_vaqt = null, bekor_sabab = null where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and bekor_kim is null and bekor_sabab like 'Akkauntlar birlashtirildi:%'; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  perform public._t2_yb_reyting_hisobla(t.id) from public.t2_yb_tashuvchi t where t.foydalanuvchi_id in (p_eski, p_yangi);
  return r;
end $f$;

-- 6.3 BOZOR: vitrina, e'lon, taklif, umumiy baho, mutaxassis profili.
create or replace function public._t2_bz_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare e public.t2_bz_profil%rowtype; y public.t2_bz_profil%rowtype; v_iz jsonb := '{}'::jsonb; v_rad jsonb := '[]'::jsonb; v_qoldi jsonb := '{}'::jsonb; v jsonb; n1 bigint;
begin
  select * into e from public.t2_bz_profil where foydalanuvchi_id = p_eski for update;
  select * into y from public.t2_bz_profil where foydalanuvchi_id = p_yangi for update;
  if e.foydalanuvchi_id is not null and y.foydalanuvchi_id is not null and e.kompaniya_id is distinct from y.kompaniya_id then v_rad := v_rad || jsonb_build_object('kod', 'BOZOR_PROFIL_FARQLI', 'soni', 2); end if;
  select count(*) into n1 from public.t2_bz_taklif a join public.t2_bz_taklif b on b.sorov_id = a.sorov_id and b.sotuvchi_id = p_yangi and b.holat <> 'rad' where a.sotuvchi_id = p_eski and a.holat <> 'rad';
  if n1 > 0 then v_rad := v_rad || jsonb_build_object('kod', 'BOZOR_TAKLIF_IKKALASIDA', 'soni', n1); end if;
  if v_rad <> '[]'::jsonb then return jsonb_build_object('rad', v_rad, 'iz', v_iz, 'qoldi', v_qoldi); end if;

  begin
    if e.foydalanuvchi_id is not null then
      -- E'lon profilga bog'langan (FK): asosiyda profil bo'lmasa nusxasi ochiladi, so'ng e'lonlar o'tadi.
      if y.foydalanuvchi_id is null then
        insert into public.t2_bz_profil (foydalanuvchi_id, kompaniya_id, tur, nom, telefon, hudud, tavsif, holat, yaratildi) values (p_yangi, e.kompaniya_id, e.tur, e.nom, e.telefon, e.hudud, e.tavsif, e.holat, e.yaratildi);
      elsif e.holat = 'bloklangan' then update public.t2_bz_profil set holat = 'bloklangan' where foydalanuvchi_id = p_yangi;
      end if;
      update public.t2_bz_profil set holat = 'bloklangan' where foydalanuvchi_id = p_eski;
      v_iz := v_iz || jsonb_build_object('t2_bz_profil.profil', jsonb_build_object('nusxa', y.foydalanuvchi_id is null, 'eski_holat', e.holat, 'yangi_holat', y.holat));
      with z as (update public.t2_bz_elon set sotuvchi_id = p_yangi where sotuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_bz_elon.sotuvchi_id', v);
      with z as (update public.t2_bz_taklif x set sotuvchi_id = p_yangi where x.sotuvchi_id = p_eski and not exists (select 1 from public.t2_bz_taklif q where q.sorov_id = x.sorov_id and q.sotuvchi_id = p_yangi) returning x.id)
        select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_bz_taklif.sotuvchi_id', v);
    end if;
    -- O'zini o'zi baholagan: bu jadvalda «bekor» ustuni yo'q, shuning uchun qator olinadi va jurnalda TO'LIQ saqlanadi.
    with z as (delete from public.t2_reyting_baho x where x.kimdan_id in (p_eski, p_yangi) and x.kimga_id in (p_eski, p_yangi) returning to_jsonb(x) as q) select jsonb_agg(q) into v from z; v_iz := v_iz || jsonb_build_object('t2_reyting_baho.olindi', v);
    with z as (update public.t2_reyting_baho set kimga_id = p_yangi where kimga_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_reyting_baho.kimga_id', v);
    with z as (update public.t2_reyting_baho x set kimdan_id = p_yangi where x.kimdan_id = p_eski and not exists (select 1 from public.t2_reyting_baho q where q.tur = x.tur and q.bitim_id = x.bitim_id and q.kimdan_id = p_yangi) returning x.id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_reyting_baho.kimdan_id', v);
    with z as (update public.t2_baho set baholangan_foydalanuvchi_id = p_yangi where baholangan_foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_baho.baholangan_foydalanuvchi_id', v);
    with z as (update public.t2_mutaxassis_profil set foydalanuvchi_id = p_yangi where foydalanuvchi_id = p_eski and not exists (select 1 from public.t2_mutaxassis_profil where foydalanuvchi_id = p_yangi) returning p_eski as id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_mutaxassis_profil.foydalanuvchi_id', v);
    v_qoldi := jsonb_strip_nulls(jsonb_build_object('t2_bz_taklif.sotuvchi_id', (select nullif(count(*), 0) from public.t2_bz_taklif where sotuvchi_id = p_eski),
      't2_reyting_baho.kimdan_id', (select nullif(count(*), 0) from public.t2_reyting_baho where kimdan_id = p_eski), 't2_mutaxassis_profil.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_mutaxassis_profil where foydalanuvchi_id = p_eski)));
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', v_rad, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', v_qoldi);
end $f$;

create or replace function public._t2_bz_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text; p jsonb := p_iz -> 't2_bz_profil.profil';
begin
  k := 't2_mutaxassis_profil.foydalanuvchi_id'; update public.t2_mutaxassis_profil set foydalanuvchi_id = p_eski where p_iz ? k and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_baho.baholangan_foydalanuvchi_id'; update public.t2_baho set baholangan_foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and baholangan_foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_reyting_baho.kimdan_id'; update public.t2_reyting_baho set kimdan_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and kimdan_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_reyting_baho.kimga_id'; update public.t2_reyting_baho set kimga_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and kimga_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_reyting_baho.olindi';
  insert into public.t2_reyting_baho (id, tur, bitim_id, kimdan_id, kimga_id, ball, izoh, yaratildi) overriding system value
    select x.id, x.tur, x.bitim_id, x.kimdan_id, x.kimga_id, x.ball, x.izoh, x.yaratildi from jsonb_populate_recordset(null::public.t2_reyting_baho, coalesce(p_iz -> k, '[]'::jsonb)) x on conflict do nothing;
  get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  if p is not null then
    update public.t2_bz_profil set holat = p ->> 'eski_holat' where foydalanuvchi_id = p_eski; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, 't2_bz_profil.profil', n);
    k := 't2_bz_taklif.sotuvchi_id'; update public.t2_bz_taklif set sotuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and sotuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    k := 't2_bz_elon.sotuvchi_id'; update public.t2_bz_elon set sotuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and sotuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
    -- Asosiyga ochilgan nusxa: birlashtirishdan keyin unga yangi e'lon yoki taklif yozilgan bo'lsa QOLADI.
    if (p ->> 'nusxa')::boolean then
      delete from public.t2_bz_profil x where x.foydalanuvchi_id = p_yangi and not exists (select 1 from public.t2_bz_elon where sotuvchi_id = p_yangi) and not exists (select 1 from public.t2_bz_taklif where sotuvchi_id = p_yangi);
    elsif p ->> 'eski_holat' = 'bloklangan' and p ->> 'yangi_holat' = 'faol' then update public.t2_bz_profil set holat = 'faol' where foydalanuvchi_id = p_yangi;
    end if;
  end if;
  return r;
end $f$;

-- 6.4 TOMONLAR: topshiriq (ijrochi va javob kutilayotgan odam), yo'nalishlar, xizmat takliflari.
create or replace function public._t2_tomon_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_iz jsonb := '{}'::jsonb; v_qoldi jsonb := '{}'::jsonb; v jsonb;
begin
  begin
    with z as (update public.t2_topshiriq set ijrochi_foydalanuvchi_id = p_yangi where ijrochi_foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_topshiriq.ijrochi_foydalanuvchi_id', v);
    with z as (update public.t2_topshiriq set kutayotgan_foydalanuvchi_id = p_yangi where kutayotgan_foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_topshiriq.kutayotgan_foydalanuvchi_id', v);
    with z as (update public.t2_shaxs_yonalish x set foydalanuvchi_id = p_yangi where x.foydalanuvchi_id = p_eski and not exists (select 1 from public.t2_shaxs_yonalish q where q.yonalish = x.yonalish and q.foydalanuvchi_id = p_yangi) returning x.yonalish)
      select jsonb_agg(yonalish) into v from z; v_iz := v_iz || jsonb_build_object('t2_shaxs_yonalish.foydalanuvchi_id', v);
    with z as (update public.t2_xizmat_taklif x set mutaxassis_id = p_yangi where x.mutaxassis_id = p_eski
      and (x.holat <> 'yuborildi' or not exists (select 1 from public.t2_xizmat_taklif q where q.kompaniya_id = x.kompaniya_id and q.mutaxassis_id = p_yangi and q.holat = 'yuborildi')) returning x.id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_xizmat_taklif.mutaxassis_id', v);
    v_qoldi := jsonb_strip_nulls(jsonb_build_object('t2_shaxs_yonalish.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_shaxs_yonalish where foydalanuvchi_id = p_eski),
      't2_xizmat_taklif.mutaxassis_id', (select nullif(count(*), 0) from public.t2_xizmat_taklif where mutaxassis_id = p_eski)));
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', '[]'::jsonb, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', v_qoldi);
end $f$;

create or replace function public._t2_tomon_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text;
begin
  k := 't2_xizmat_taklif.mutaxassis_id'; update public.t2_xizmat_taklif set mutaxassis_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and mutaxassis_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_shaxs_yonalish.foydalanuvchi_id'; update public.t2_shaxs_yonalish set foydalanuvchi_id = p_eski where coalesce(p_iz -> k, '[]'::jsonb) ? yonalish and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_topshiriq.kutayotgan_foydalanuvchi_id'; update public.t2_topshiriq set kutayotgan_foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and kutayotgan_foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_topshiriq.ijrochi_foydalanuvchi_id'; update public.t2_topshiriq set ijrochi_foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and ijrochi_foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  return r;
end $f$;

-- 6.5 KADR: xodim kartasi va naryad ustasi. Bitta kompaniyada ikkita faol karta — ish haqi ikki joyda yuradi, buni kadrlar bo'limi hal qiladi.
create or replace function public._t2_kadr_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_iz jsonb := '{}'::jsonb; v jsonb; n1 bigint;
begin
  select count(*) into n1 from public.t2_kadr_mustaqil a join public.t2_kadr_mustaqil b on b.kompaniya_id = a.kompaniya_id and b.foydalanuvchi_id = p_yangi and b.holat = 'faol' where a.foydalanuvchi_id = p_eski and a.holat = 'faol';
  if n1 > 0 then return jsonb_build_object('rad', jsonb_build_array(jsonb_build_object('kod', 'KADR_KARTA_IKKALASIDA', 'soni', n1)), 'iz', v_iz, 'qoldi', '{}'::jsonb); end if;
  begin
    with z as (update public.t2_kadr_mustaqil set foydalanuvchi_id = p_yangi where foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_kadr_mustaqil.foydalanuvchi_id', v);
    with z as (update public.t2_naryad set usta_foydalanuvchi_id = p_yangi where usta_foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_naryad.usta_foydalanuvchi_id', v);
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', '[]'::jsonb, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', '{}'::jsonb);
end $f$;

create or replace function public._t2_kadr_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text;
begin
  k := 't2_naryad.usta_foydalanuvchi_id'; update public.t2_naryad set usta_foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and usta_foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_kadr_mustaqil.foydalanuvchi_id'; update public.t2_kadr_mustaqil set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  return r;
end $f$;

-- 6.6 LOYIHA: loyiha va obyekt ruxsatlari, obyekt ruxsatnomasi mas'uli. Asosiyda ruxsat qatori bor bo'lsa (yopilgani ham) o'shaniki qoladi: huquq oshmaydi.
create or replace function public._t2_loyiha_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_iz jsonb := '{}'::jsonb; v_qoldi jsonb := '{}'::jsonb; v jsonb;
begin
  begin
    with z as (update public.t2_loyiha_foydalanuvchi_ruxsat x set foydalanuvchi_id = p_yangi where x.foydalanuvchi_id = p_eski and not exists (select 1 from public.t2_loyiha_foydalanuvchi_ruxsat q where q.loyiha_id = x.loyiha_id and q.foydalanuvchi_id = p_yangi) returning x.id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_loyiha_foydalanuvchi_ruxsat.foydalanuvchi_id', v);
    with z as (update public.t2_obyekt_foydalanuvchi_ruxsat x set foydalanuvchi_id = p_yangi where x.foydalanuvchi_id = p_eski and not exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat q where q.obyekt_id = x.obyekt_id and q.foydalanuvchi_id = p_yangi) returning x.id)
      select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_obyekt_foydalanuvchi_ruxsat.foydalanuvchi_id', v);
    with z as (update public.t2_obyekt_ruxsat set masul_id = p_yangi where masul_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_obyekt_ruxsat.masul_id', v);
    v_qoldi := jsonb_strip_nulls(jsonb_build_object('t2_loyiha_foydalanuvchi_ruxsat.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_loyiha_foydalanuvchi_ruxsat where foydalanuvchi_id = p_eski),
      't2_obyekt_foydalanuvchi_ruxsat.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_obyekt_foydalanuvchi_ruxsat where foydalanuvchi_id = p_eski)));
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', '[]'::jsonb, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', v_qoldi);
end $f$;

create or replace function public._t2_loyiha_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text;
begin
  k := 't2_obyekt_ruxsat.masul_id'; update public.t2_obyekt_ruxsat set masul_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and masul_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_obyekt_foydalanuvchi_ruxsat.foydalanuvchi_id'; update public.t2_obyekt_foydalanuvchi_ruxsat set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_loyiha_foydalanuvchi_ruxsat.foydalanuvchi_id'; update public.t2_loyiha_foydalanuvchi_ruxsat set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  return r;
end $f$;

-- 6.7 IJRO: nazorat tayinlovi va tekshiruvga berilgan ruxsat. Kim tekshirgani va qarori muallif ustunlarida — o'zgarmaydi.
create or replace function public._t2_nazorat_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_iz jsonb := '{}'::jsonb; v_qoldi jsonb := '{}'::jsonb; v jsonb;
begin
  begin
    with z as (update public.t2_nazorat_tayinlash x set foydalanuvchi_id = p_yangi where x.foydalanuvchi_id = p_eski and (x.holat <> 'faol' or not exists (select 1 from public.t2_nazorat_tayinlash q
      where q.kompaniya_id = x.kompaniya_id and q.obyekt_id = x.obyekt_id and q.foydalanuvchi_id = p_yangi and q.holat = 'faol')) returning x.id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_nazorat_tayinlash.foydalanuvchi_id', v);
    with z as (update public.t2_f2_tekshiruv_ruxsat set foydalanuvchi_id = p_yangi where foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_f2_tekshiruv_ruxsat.foydalanuvchi_id', v);
    v_qoldi := jsonb_strip_nulls(jsonb_build_object('t2_nazorat_tayinlash.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_nazorat_tayinlash where foydalanuvchi_id = p_eski)));
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', '[]'::jsonb, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', v_qoldi);
end $f$;

create or replace function public._t2_nazorat_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text;
begin
  k := 't2_f2_tekshiruv_ruxsat.foydalanuvchi_id'; update public.t2_f2_tekshiruv_ruxsat set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_nazorat_tayinlash.foydalanuvchi_id'; update public.t2_nazorat_tayinlash set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  return r;
end $f$;

-- 6.8 RESURS: moddiy javobgarlik HECH QACHON o'zi o'tmaydi (topshirish akti imzolanadi). Ikkinchi akkauntda ochiq javobgarlik bo'lsa — rad; tugaganlari tarix, tegilmaydi.
create or replace function public._t2_sklad_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare n1 bigint;
begin
  select count(*) into n1 from public.t2_sklad_mjsh where foydalanuvchi_id = p_eski and holat in ('kutilmoqda', 'faol');
  return jsonb_build_object('rad', case when n1 > 0 then jsonb_build_array(jsonb_build_object('kod', 'MODDIY_JAVOBGAR', 'soni', n1)) else '[]'::jsonb end, 'iz', '{}'::jsonb, 'qoldi', '{}'::jsonb);
end $f$;

-- 6.9 HUJJAT: shaxsiy fayl va papkalar, odamga ulashilgan fayllar. Imzo, imzo kaliti va hujjat muallifi — hech qachon.
create or replace function public._t2_hm_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_iz jsonb := '{}'::jsonb; v jsonb; n1 bigint;
begin
  -- Ildizda bir xil nomli ikki fayl (noyob indeks): qaysi biri kerakligini odam hal qiladi, aks holda biri ko'rinmay qoladi.
  select count(*) into n1 from public.t2_hm_fayl a join public.t2_hm_fayl b on b.egasi_foydalanuvchi_id = p_yangi and b.savatda is null and b.papka_id is not distinct from a.papka_id and lower(b.nom) = lower(a.nom) where a.egasi_foydalanuvchi_id = p_eski and a.savatda is null;
  if n1 > 0 then return jsonb_build_object('rad', jsonb_build_array(jsonb_build_object('kod', 'FAYL_NOMI_BIR_XIL', 'soni', n1)), 'iz', v_iz, 'qoldi', '{}'::jsonb); end if;
  begin
    with z as (update public.t2_fayl_papka set egasi_foydalanuvchi_id = p_yangi where egasi_foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_fayl_papka.egasi_foydalanuvchi_id', v);
    with z as (update public.t2_hm_fayl set egasi_foydalanuvchi_id = p_yangi where egasi_foydalanuvchi_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_hm_fayl.egasi_foydalanuvchi_id', v);
    with z as (update public.t2_hm_ulashish set subyekt_id = p_yangi where subyekt_turi = 'foydalanuvchi' and subyekt_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_hm_ulashish.subyekt_id', v);
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', '[]'::jsonb, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', '{}'::jsonb);
end $f$;

create or replace function public._t2_hm_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text;
begin
  k := 't2_hm_ulashish.subyekt_id'; update public.t2_hm_ulashish set subyekt_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and subyekt_turi = 'foydalanuvchi' and subyekt_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_hm_fayl.egasi_foydalanuvchi_id'; update public.t2_hm_fayl set egasi_foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and egasi_foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_fayl_papka.egasi_foydalanuvchi_id'; update public.t2_fayl_papka set egasi_foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and egasi_foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  return r;
end $f$;

-- 6.10 SOTUV: mijoz va bitimga hozir mas'ul menejer (jurnal va narx tarixi muallifi o'zgarmaydi).
create or replace function public._t2_sotuv_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_iz jsonb := '{}'::jsonb; v jsonb;
begin
  begin
    with z as (update public.t2_sotuv_mijoz set masul_actor_id = p_yangi where masul_actor_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_sotuv_mijoz.masul_actor_id', v);
    with z as (update public.t2_sotuv_bitim set masul_actor_id = p_yangi where masul_actor_id = p_eski returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_sotuv_bitim.masul_actor_id', v);
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', '[]'::jsonb, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', '{}'::jsonb);
end $f$;

create or replace function public._t2_sotuv_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text;
begin
  k := 't2_sotuv_bitim.masul_actor_id'; update public.t2_sotuv_bitim set masul_actor_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and masul_actor_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_sotuv_mijoz.masul_actor_id'; update public.t2_sotuv_mijoz set masul_actor_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and masul_actor_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  return r;
end $f$;

-- 6.11 PLATFORMA: a'zolik, taklif, bloklash/kontakt, telefon, Telegram, kirish usullari. Eng OXIRIDA chaqiriladi: ikkinchi akkauntni shu yopadi (eski→yangi bog' = birlashgan_id).
-- Bir kompaniyada ikkalasida ham a'zolik (yopilgani ham) bo'lsa — RAD: rolni kompaniya rahbari hal qiladi.
create or replace function public._t2_platforma_akkaunt_kochir_v1(p_eski bigint, p_yangi bigint, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare a public.t2_foydalanuvchi%rowtype; b public.t2_foydalanuvchi%rowtype; v_iz jsonb := '{}'::jsonb; v_rad jsonb; v_qoldi jsonb := '{}'::jsonb; v_azo jsonb; v jsonb; v_tg bigint; v_tel boolean := false;
begin
  select * into a from public.t2_foydalanuvchi where id = p_yangi;
  select * into b from public.t2_foydalanuvchi where id = p_eski;
  select coalesce(jsonb_agg(jsonb_build_object('kod', 'AZOLIK_IKKALASIDA', 'soni', 1, 'kompaniya_id', x.kompaniya_id, 'asosiy_rol', x.asosiy_rol, 'ikkinchi_rol', x.ikkinchi_rol) order by x.kompaniya_id), '[]'::jsonb) into v_rad from (
    select e.kompaniya_id, min(e.rol) as ikkinchi_rol, min(y.rol) as asosiy_rol from public.t2_azolik e join public.t2_azolik y on y.kompaniya_id = e.kompaniya_id and y.foydalanuvchi_id = p_yangi where e.foydalanuvchi_id = p_eski and e.holat = 'faol' group by e.kompaniya_id) x;
  if v_rad <> '[]'::jsonb then return jsonb_build_object('rad', v_rad, 'iz', v_iz, 'qoldi', v_qoldi, 'azoliklar', '[]'::jsonb); end if;

  begin
    with z as (update public.t2_azolik set foydalanuvchi_id = p_yangi where foydalanuvchi_id = p_eski and holat = 'faol' returning id, kompaniya_id, rol)
      select jsonb_agg(id), jsonb_agg(jsonb_build_object('kompaniya_id', kompaniya_id, 'rol', rol) order by kompaniya_id) into v, v_azo from z; v_iz := v_iz || jsonb_build_object('t2_azolik.foydalanuvchi_id', v);
    with z as (update public.t2_kompaniya_taklif x set taklif_qilingan_id = p_yangi where x.taklif_qilingan_id = p_eski and x.holat = 'kutmoqda' and not exists (select 1 from public.t2_kompaniya_taklif q where q.kompaniya_id = x.kompaniya_id and q.taklif_qilingan_id = p_yangi and q.holat = 'kutmoqda')
      and not exists (select 1 from public.t2_azolik m where m.kompaniya_id = x.kompaniya_id and m.foydalanuvchi_id = p_yangi) returning x.id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_kompaniya_taklif.taklif_qilingan_id', v);
    -- Shaxsiy ish joyi odamga bitta: asosiyda bor bo'lsa ikkinchiniki o'z egasida qoladi, asosiy unga a'zolik orqali kiradi (puli bo'lsa 6.1 allaqachon rad etgan).
    with z as (update public.t2_kompaniya set shaxsiy_egasi_id = p_yangi where shaxsiy_egasi_id = p_eski and not exists (select 1 from public.t2_kompaniya where shaxsiy_egasi_id = p_yangi) returning id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_kompaniya.shaxsiy_egasi_id', v);
    -- Bloklash ko'chadi: bloklangan odam birlashtirish orqali blokdan qutulmaydi.
    with z as (update public.t2_suhbat_blok x set blok_id = p_yangi where x.blok_id = p_eski and x.egasi_id <> p_yangi and not exists (select 1 from public.t2_suhbat_blok q where q.egasi_id = x.egasi_id and q.blok_id = p_yangi) returning x.egasi_id as id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_suhbat_blok.blok_id', v);
    with z as (update public.t2_suhbat_blok x set egasi_id = p_yangi where x.egasi_id = p_eski and x.blok_id <> p_yangi and not exists (select 1 from public.t2_suhbat_blok q where q.blok_id = x.blok_id and q.egasi_id = p_yangi) returning x.blok_id as id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_suhbat_blok.egasi_id', v);
    with z as (update public.t2_suhbat_kontakt x set kontakt_id = p_yangi where x.kontakt_id = p_eski and x.egasi_id <> p_yangi and not exists (select 1 from public.t2_suhbat_kontakt q where q.egasi_id = x.egasi_id and q.kontakt_id = p_yangi) returning x.egasi_id as id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_suhbat_kontakt.kontakt_id', v);
    with z as (update public.t2_suhbat_kontakt x set egasi_id = p_yangi where x.egasi_id = p_eski and x.kontakt_id <> p_yangi and not exists (select 1 from public.t2_suhbat_kontakt q where q.kontakt_id = x.kontakt_id and q.egasi_id = p_yangi) returning x.kontakt_id as id) select jsonb_agg(id) into v from z; v_iz := v_iz || jsonb_build_object('t2_suhbat_kontakt.egasi_id', v);
    -- Telefon va Telegram: asosiyda yo'q bo'lsa ko'chadi. Email/Google/parol ikkinchida qoladi — u bilan kirilsa asosiyga tushadi (_t2_hisob_oxirgi).
    if a.telefon_e164 is null and b.telefon_e164 is not null then
      v_tel := true;
      update public.t2_foydalanuvchi set telefon_e164 = null, telefon_manba = null, telefon_tasdiqlangan = false where id = b.id;
      update public.t2_foydalanuvchi set telefon_e164 = b.telefon_e164, telefon_manba = b.telefon_manba, telefon_tasdiqlangan = coalesce(b.telefon_tasdiqlangan, false) where id = a.id;
    end if;
    select id into v_tg from public.t2_telegram_ulanish where foydalanuvchi_id = b.id and holat = 'faol';
    if v_tg is not null and exists (select 1 from public.t2_telegram_ulanish where foydalanuvchi_id = a.id and holat = 'faol') then
      update public.t2_telegram_ulanish set holat = 'uzildi', uzildi_at = now(), uzish_manba = 'almashtirildi' where id = v_tg; v_iz := v_iz || jsonb_build_object('t2_telegram_ulanish.holat', jsonb_build_array(v_tg));
    elsif v_tg is not null then
      update public.t2_telegram_ulanish set foydalanuvchi_id = a.id where id = v_tg; v_iz := v_iz || jsonb_build_object('t2_telegram_ulanish.foydalanuvchi_id', jsonb_build_array(v_tg));
    end if;
    update public.t2_foydalanuvchi set holat = 'birlashtirildi', birlashgan_id = a.id, sessiya_bekor_dan = now() where id = b.id;      -- sessiya qaytarishda ham tiklanmaydi: eski qurilmalar yopiq qoladi
    v_iz := v_iz || jsonb_build_object('t2_foydalanuvchi.birlashgan_id', jsonb_build_object('telefon_xesh', case when v_tel then public._t2_akkaunt_xesh_v1('telefon', b.telefon_e164) end));
    select jsonb_agg(jsonb_build_object('id', id, 'manba', manba) order by id) into v from public.t2_kirish_usul where foydalanuvchi_id = b.id;
    update public.t2_kirish_usul set foydalanuvchi_id = a.id, manba = 'birlashtirish' where foydalanuvchi_id = b.id; v_iz := v_iz || jsonb_build_object('t2_kirish_usul.foydalanuvchi_id', v);
    perform public._t2_usul_sinxron_v1(a.id);
    v_qoldi := jsonb_strip_nulls(jsonb_build_object('t2_azolik.foydalanuvchi_id', (select nullif(count(*), 0) from public.t2_azolik where foydalanuvchi_id = p_eski), 't2_kompaniya.shaxsiy_egasi_id', (select nullif(count(*), 0) from public.t2_kompaniya where shaxsiy_egasi_id = p_eski),
      't2_kompaniya_taklif.taklif_qilingan_id', (select nullif(count(*), 0) from public.t2_kompaniya_taklif where taklif_qilingan_id = p_eski and holat = 'kutmoqda')));
    if coalesce(p_dry, true) then raise exception 'AKKAUNT_SINOV' using errcode = 'QR001'; end if;
  exception when sqlstate 'QR001' then null;
  end;
  return jsonb_build_object('rad', v_rad, 'iz', jsonb_strip_nulls(v_iz), 'qoldi', v_qoldi, 'azoliklar', coalesce(v_azo, '[]'::jsonb));
end $f$;

create or replace function public._t2_platforma_akkaunt_qaytar_v1(p_eski bigint, p_yangi bigint, p_iz jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r jsonb := '{}'::jsonb; n bigint; k text; a public.t2_foydalanuvchi%rowtype; v_x text := p_iz -> 't2_foydalanuvchi.birlashgan_id' ->> 'telefon_xesh';
begin
  k := 't2_kirish_usul.foydalanuvchi_id';
  update public.t2_kirish_usul u set foydalanuvchi_id = p_eski, manba = x.manba from jsonb_to_recordset(coalesce(p_iz -> k, '[]'::jsonb)) x(id bigint, manba text) where u.id = x.id and u.foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  update public.t2_foydalanuvchi set holat = 'faol', birlashgan_id = null where id = p_eski and holat = 'birlashtirildi' and birlashgan_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, 't2_foydalanuvchi.birlashgan_id', n);
  if n = 0 then raise exception 'AKKAUNT_QAYTMADI'; end if;
  k := 't2_telegram_ulanish.foydalanuvchi_id'; update public.t2_telegram_ulanish set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_telegram_ulanish.holat'; update public.t2_telegram_ulanish x set holat = 'faol', uzildi_at = null, uzish_manba = null where x.id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and x.holat = 'uzildi' and x.foydalanuvchi_id = p_eski
    and not exists (select 1 from public.t2_telegram_ulanish q where q.holat = 'faol' and (q.telegram_user_id = x.telegram_user_id or q.foydalanuvchi_id = p_eski)); get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  -- Telefon: asosiy akkauntda hali ham O'SHA raqam bo'lsa qaytadi (raqamning o'zi jurnalda emas, xeshi).
  if v_x is not null then
    select * into a from public.t2_foydalanuvchi where id = p_yangi;
    if public._t2_akkaunt_xesh_v1('telefon', a.telefon_e164) = v_x then
      update public.t2_foydalanuvchi set telefon_e164 = null, telefon_manba = null, telefon_tasdiqlangan = false where id = p_yangi;
      update public.t2_foydalanuvchi set telefon_e164 = a.telefon_e164, telefon_manba = a.telefon_manba, telefon_tasdiqlangan = coalesce(a.telefon_tasdiqlangan, false) where id = p_eski and telefon_e164 is null;
    else r := jsonb_set(r, '{qoldi,t2_foydalanuvchi.telefon_e164}', '1'::jsonb);
    end if;
  end if;
  k := 't2_suhbat_kontakt.egasi_id'; update public.t2_suhbat_kontakt set egasi_id = p_eski where kontakt_id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and egasi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_suhbat_kontakt.kontakt_id'; update public.t2_suhbat_kontakt set kontakt_id = p_eski where egasi_id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and kontakt_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_suhbat_blok.egasi_id'; update public.t2_suhbat_blok set egasi_id = p_eski where blok_id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and egasi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_suhbat_blok.blok_id'; update public.t2_suhbat_blok set blok_id = p_eski where egasi_id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and blok_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_kompaniya.shaxsiy_egasi_id'; update public.t2_kompaniya set shaxsiy_egasi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and shaxsiy_egasi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_kompaniya_taklif.taklif_qilingan_id'; update public.t2_kompaniya_taklif set taklif_qilingan_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and taklif_qilingan_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  k := 't2_azolik.foydalanuvchi_id'; update public.t2_azolik set foydalanuvchi_id = p_eski where id = any(public._t2_akkaunt_iz_v1(p_iz, k)) and foydalanuvchi_id = p_yangi; get diagnostics n = row_count; r := public._t2_akkaunt_sanoq_v1(r, p_iz, k, n);
  perform public._t2_usul_sinxron_v1(p_yangi); perform public._t2_usul_sinxron_v1(p_eski);
  return r;
end $f$;

-- 6.12 BIRLASHTIRISH: aniq ro'yxatdagi domen funksiyalarini BITTA tranzaksiyada chaqiradi, har birining sanog'ini jurnalga yozadi. O'zi boshqa domen jadvaliga yozmaydi.
-- Sinov va haqiqiy bajarish bir xil domenlar jadvalini qaytaradi. Birorta «rad» bo'lsa haqiqiy bajarish HECH NARSA o'zgartirmaydi (kod RAD_ETILDI).
-- YADRO yopiq: ruxsat va egalik isbotini chaqiruvchi tekshiradi (superadmin — t2_akkaunt_birlashtir_v1; odamning o'zi — t2_hisob_birlashtir_v1/v2). Rad qoidalari hammasiga bir xil.
create or replace function public._t2_akkaunt_birlashtir_yadro_v1(p_actor_id bigint, p_asosiy_id bigint, p_ikkinchi_id bigint, p_sabab text, p_dry boolean, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare
  v_dry boolean := coalesce(p_dry, true); a public.t2_foydalanuvchi%rowtype; b public.t2_foydalanuvchi%rowtype;
  v_bid bigint; v_muddat timestamptz; v_h jsonb := '{}'::jsonb; v_rad jsonb; v_res jsonb;
begin
  if exists (select 1 from public.t2_akkaunt_birlashtirish where operation_id = p_operation_id) then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
  perform 1 from public.t2_foydalanuvchi where id in (p_asosiy_id, p_ikkinchi_id) order by id for update;
  select * into a from public.t2_foydalanuvchi where id = p_asosiy_id;
  select * into b from public.t2_foydalanuvchi where id = p_ikkinchi_id;
  -- Bloklangan ('bekor') akkaunt birlashtirilmaydi: aks holda blok boshqa akkaunt orqali yechilib qolardi.
  if a.id is null or b.id is null or a.holat is distinct from 'faol' or b.holat is distinct from 'faol' then return jsonb_build_object('ok', false, 'code', 'HISOB_FAOL_EMAS'); end if;
  if public.t2_platforma_superadmin(a.id) or public.t2_platforma_superadmin(b.id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_HISOB'); end if;
  select now() + make_interval(days => s.qaytarish_kun) into v_muddat from public.t2_akkaunt_sozlama s where s.id = 1;

  begin
    v_h := v_h || jsonb_build_object('pul', public._t2_token_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('logistika', public._t2_yb_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('bozor', public._t2_bz_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('tomonlar', public._t2_tomon_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('kadr', public._t2_kadr_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('loyiha', public._t2_loyiha_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('ijro', public._t2_nazorat_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('resurs', public._t2_sklad_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('hujjat', public._t2_hm_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('sotuv', public._t2_sotuv_akkaunt_kochir_v1(b.id, a.id, v_dry));
    v_h := v_h || jsonb_build_object('platforma', public._t2_platforma_akkaunt_kochir_v1(b.id, a.id, v_dry));

    select coalesce(jsonb_agg(x.r || jsonb_build_object('domen', d.key) order by d.key, x.r ->> 'kod', x.r ->> 'kompaniya_id'), '[]'::jsonb) into v_rad from jsonb_each(v_h) d cross join lateral jsonb_array_elements(d.value -> 'rad') x(r);
    select jsonb_build_object('ok', true, 'dry_run', v_dry, 'asosiy_id', a.id, 'ikkinchi_id', b.id, 'birlashtirish_id', null, 'rad', v_rad, 'azoliklar', v_h -> 'platforma' -> 'azoliklar',
      'domenlar', jsonb_object_agg(x.domen, jsonb_build_object('kochdi', x.kochdi, 'qoldi', x.qoldi, 'rad', x.rad)), 'jurnal_soni', sum(x.n),
      'ozini_baholagan', coalesce(jsonb_array_length(v_h -> 'logistika' -> 'iz' -> 't2_yb_baho.bekor_vaqt'), 0) + coalesce(jsonb_array_length(v_h -> 'bozor' -> 'iz' -> 't2_reyting_baho.olindi'), 0),
      'qaytarish_muddati', case when v_rad = '[]'::jsonb then v_muddat end) into v_res
      from (select d.key as domen, d.value -> 'qoldi' as qoldi, d.value -> 'rad' as rad, count(i.key) as n,
              coalesce(jsonb_object_agg(i.key, case jsonb_typeof(i.value) when 'array' then jsonb_array_length(i.value) else 1 end) filter (where i.key is not null), '{}'::jsonb) as kochdi
              from jsonb_each(v_h) d left join lateral jsonb_each(d.value -> 'iz') i on true group by d.key, d.value) x;
    if v_dry then return v_res; end if;
    if v_rad <> '[]'::jsonb then
      v_res := jsonb_build_object('ok', false, 'code', 'RAD_ETILDI', 'rad', v_rad);
      raise exception 'AKKAUNT_RAD' using errcode = 'QR002';                                  -- boshqa domenlar yozgani ham qaytadi
    end if;
    insert into public.t2_akkaunt_birlashtirish (asosiy_id, ikkinchi_id, sabab, actor_id, operation_id, qaytarish_muddati) values (a.id, b.id, left(p_sabab, 300), p_actor_id, p_operation_id, v_muddat) returning id into v_bid;
    insert into public.t2_akkaunt_birlashtirish_jurnal (birlashtirish_id, domen, bog, soni, iz)
      select v_bid, d.key, i.key, case jsonb_typeof(i.value) when 'array' then jsonb_array_length(i.value) else 1 end, i.value from jsonb_each(v_h) d cross join lateral jsonb_each(d.value -> 'iz') i order by d.key, i.key;
    v_res := v_res || jsonb_build_object('birlashtirish_id', v_bid);
    update public.t2_akkaunt_birlashtirish set natija = v_res where id = v_bid;
  exception when sqlstate 'QR002' then null;
  end;
  return v_res;
end $f$;

create or replace function public.t2_akkaunt_birlashtir_v1(p_actor_id bigint, p_asosiy_id bigint, p_ikkinchi_id bigint, p_sabab text, p_dry_run boolean, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_s text := btrim(coalesce(p_sabab, '')); v_prev public.t2_akkaunt_birlashtirish%rowtype; v_res jsonb;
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
  v_res := public._t2_akkaunt_birlashtir_yadro_v1(p_actor_id, p_asosiy_id, p_ikkinchi_id, v_s, p_dry_run, p_operation_id);
  if v_res ->> 'birlashtirish_id' is not null then
    perform public._t2_profil_audit(p_asosiy_id, 'akkaunt_birlashtir', format('hisob %s birlashtirildi (superadmin=%s, birlashtirish=%s)', p_ikkinchi_id, p_actor_id, v_res ->> 'birlashtirish_id'));
  end if;
  return v_res;
end $f$;

-- QAYTARISH: birlashtirish KO'CHIRGAN qatorlar ikkinchi akkauntga qaytadi — faqat hali ham asosiyda turganlari. Bu «vaqtni orqaga qaytarish» EMAS:
-- birlashtirishdan keyin asosiy akkauntda qilingan ishlar (yangi reys, baho, a'zolik) asosiyda qoladi, yopilgan sessiyalar ochilmaydi, qaytmagan qatorlar soni «otkazildi» da aytiladi.
create or replace function public.t2_akkaunt_birlashtir_qaytar_v1(p_actor_id bigint, p_birlashtirish_id bigint, p_sabab text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare m public.t2_akkaunt_birlashtirish%rowtype; v_s text := btrim(coalesce(p_sabab, '')); v_iz jsonb; v_h jsonb := '[]'::jsonb; v_res jsonb; e bigint; y bigint;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  select * into m from public.t2_akkaunt_birlashtirish where id = p_birlashtirish_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if m.qaytarish_operation_id = p_operation_id then return m.qaytarish_natija || jsonb_build_object('takror', true); end if;
  if length(v_s) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if m.holat <> 'bajarildi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if m.qaytarish_muddati <= now() then return jsonb_build_object('ok', false, 'code', 'MUDDATI_OTGAN'); end if;
  e := m.ikkinchi_id; y := m.asosiy_id;
  perform 1 from public.t2_foydalanuvchi where id in (e, y) order by id for update;
  if not exists (select 1 from public.t2_foydalanuvchi where id = e and holat = 'birlashtirildi' and birlashgan_id = y) or not exists (select 1 from public.t2_foydalanuvchi where id = y and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI');
  end if;
  select coalesce(jsonb_object_agg(x.domen, x.iz), '{}'::jsonb) into v_iz from (select domen, jsonb_object_agg(bog, iz) as iz from public.t2_akkaunt_birlashtirish_jurnal where birlashtirish_id = m.id group by domen) x;
  v_h := v_h || public._t2_platforma_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'platforma', '{}'::jsonb));
  v_h := v_h || public._t2_sotuv_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'sotuv', '{}'::jsonb));
  v_h := v_h || public._t2_hm_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'hujjat', '{}'::jsonb));
  v_h := v_h || public._t2_nazorat_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'ijro', '{}'::jsonb));
  v_h := v_h || public._t2_loyiha_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'loyiha', '{}'::jsonb));
  v_h := v_h || public._t2_kadr_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'kadr', '{}'::jsonb));
  v_h := v_h || public._t2_tomon_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'tomonlar', '{}'::jsonb));
  v_h := v_h || public._t2_bz_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'bozor', '{}'::jsonb));
  v_h := v_h || public._t2_yb_akkaunt_qaytar_v1(e, y, coalesce(v_iz -> 'logistika', '{}'::jsonb));
  select jsonb_build_object('ok', true, 'qaytarildi', coalesce((select sum((x ->> 'qaytdi')::bigint) from jsonb_array_elements(v_h) x), 0),
    'otkazildi', coalesce((select jsonb_object_agg(q.key, q.value) from jsonb_array_elements(v_h) x cross join lateral jsonb_each(x -> 'qoldi') q), '{}'::jsonb)) into v_res;
  update public.t2_akkaunt_birlashtirish set holat = 'qaytarildi', qaytardi_actor_id = p_actor_id, qaytarish_sabab = left(v_s, 300), qaytarish_natija = v_res, qaytarish_operation_id = p_operation_id, qaytarildi = now() where id = m.id;
  perform public._t2_profil_audit(y, 'akkaunt_birlashtir_qaytar', format('birlashtirish %s qaytarildi (superadmin=%s)', m.id, p_actor_id));
  return v_res;
end $f$;

-- 6.13 ODAMNING O'ZI birlashtirishi (Akkaunt → Kirish usullari). Farqi FAQAT kim boshlashi va ikkinchi akkauntga egalik qanday isbotlanishi: v2 — email kodi, Google yoki Telegram (shlyuz tekshirgan),
-- v1 — login va parol. Ko'chirish, rad qoidalari, jurnal va qaytarish — superadmin yo'li bilan AYNAN bitta yadro. Oldingi ta'riflar rollback faylida.
create or replace function public.t2_hisob_birlashtir_v2(p_actor_id bigint, p_boshqa_id bigint, p_dokaz text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_o public.t2_foydalanuvchi%rowtype; v_y jsonb; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'hisob_birlashtir_v2' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return (v_prev.natija - 'request') || '{"takror":true}'::jsonb;
  end if;
  -- ISBOT turi: aniq oq ro'yxat; null/bo'sh/noma'lum — rad (NULL NOT IN (...) NULL beradi, shuning uchun is null alohida).
  if p_dokaz is null or p_dokaz not in ('email', 'google', 'telegram') then return jsonb_build_object('ok', false, 'code', 'DOKAZ_NOTOGRI'); end if;
  if p_actor_id is null or p_actor_id <= 0 or p_boshqa_id is null or p_boshqa_id <= 0 then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_actor_id = p_boshqa_id then return jsonb_build_object('ok', false, 'code', 'OZI'); end if;
  perform 1 from public.t2_foydalanuvchi where id in (p_actor_id, p_boshqa_id) order by id for update;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into v_o from public.t2_foydalanuvchi where id = p_boshqa_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'HISOB_YOQ'); end if;
  if v_o.holat = 'birlashtirildi' and v_o.birlashgan_id = p_actor_id then return jsonb_build_object('ok', true, 'allaqachon', true, 'birlashtirilgan_id', p_boshqa_id, 'kochirilgan_kompaniyalar', '[]'::jsonb, 'qolgan_rollar', '[]'::jsonb); end if;
  if v_o.holat is distinct from 'faol' then return jsonb_build_object('ok', false, 'code', 'HISOB_YOQ'); end if;
  if public.t2_platforma_superadmin(p_actor_id) is distinct from public.t2_platforma_superadmin(p_boshqa_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_FARQI', 'xato', 'Platforma superadmini belgisi bitta hisobda — bunday hisoblarni platforma administratori qo''lda birlashtiradi.'); end if;

  v_y := public._t2_akkaunt_birlashtir_yadro_v1(p_actor_id, p_actor_id, p_boshqa_id, 'odam o''zi birlashtirdi, isbot: ' || p_dokaz, false, p_operation_id);
  if (v_y ->> 'ok')::boolean is not true then return v_y; end if;                                  -- rad: hech narsa o'zgarmadi, amal raqami ham band emas (to'siq hal bo'lgach qayta urinadi)
  perform public._t2_profil_audit(p_actor_id, 'hisob_birlashtir_v2', format('hisob %s birlashtirildi (dokaz=%s, birlashtirish=%s)', p_boshqa_id, p_dokaz, v_y ->> 'birlashtirish_id'));
  v_res := jsonb_build_object('ok', true, 'birlashtirilgan_id', p_boshqa_id, 'kochirilgan_kompaniyalar', v_y -> 'azoliklar', 'qolgan_rollar', '[]'::jsonb, 'boshqa_jadvallar', v_y -> 'domenlar');
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'hisob_birlashtir_v2', v_res);
  return v_res;
end $f$;

create or replace function public.t2_hisob_birlashtir_v1(p_actor_id bigint, p_login text, p_parol text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_o public.t2_foydalanuvchi%rowtype; v_oid bigint; v_y jsonb;
begin
  if p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if coalesce(btrim(p_login), '') = '' or coalesce(p_parol, '') = '' then return jsonb_build_object('ok', false, 'code', 'LOGIN_PAROL_XATO'); end if;
  select id into v_oid from public.t2_foydalanuvchi where lower(login) = lower(btrim(p_login)) and holat = 'faol';
  if v_oid is null then
    if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
    return jsonb_build_object('ok', false, 'code', 'LOGIN_PAROL_XATO');
  end if;
  if v_oid = p_actor_id then return jsonb_build_object('ok', false, 'code', 'OZI'); end if;
  perform 1 from public.t2_foydalanuvchi where id in (p_actor_id, v_oid) order by id for update;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into v_o from public.t2_foydalanuvchi where id = v_oid and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'LOGIN_PAROL_XATO'); end if;
  if v_o.parol_hash is null then return jsonb_build_object('ok', false, 'code', 'PAROLSIZ_HISOB'); end if;
  if v_o.parol_hash <> extensions.crypt(p_parol, v_o.parol_hash) then return jsonb_build_object('ok', false, 'code', 'LOGIN_PAROL_XATO'); end if;
  -- Isbotdan KEYIN: begona akkaunt haqida (superadminmi, nimasi bor) parolni bilmagan odamga hech narsa aytilmaydi.
  if public.t2_platforma_superadmin(p_actor_id) is distinct from public.t2_platforma_superadmin(v_oid) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_FARQI'); end if;

  v_y := public._t2_akkaunt_birlashtir_yadro_v1(p_actor_id, p_actor_id, v_oid, 'odam o''zi birlashtirdi, isbot: parol', false, gen_random_uuid());
  if (v_y ->> 'ok')::boolean is not true then return v_y; end if;
  perform public._t2_profil_audit(p_actor_id, 'hisob_birlashtir', format('hisob %s birlashtirildi (dokaz=parol, birlashtirish=%s)', v_oid, v_y ->> 'birlashtirish_id'));
  return jsonb_build_object('ok', true, 'birlashtirilgan_id', v_oid, 'kochirilgan_kompaniyalar', v_y -> 'azoliklar', 'qolgan_rollar', '[]'::jsonb, 'boshqa_jadvallar', v_y -> 'domenlar');
end $f$;

-- ═══ 7. Grantlar: hammasi yopiq; shlyuz chaqiradiganlari — service_role ═══
do $g$ declare f text; begin
  foreach f in array array['_t2_akkaunt_xesh_v1(text,text)', '_t2_ism_kalit_v1(text)', '_t2_ism_oxshash_v1(text,text)', '_t2_telefon_band_v1(text,bigint)', '_t2_akkaunt_signal_yoz_v1(text,bigint,bigint)',
    '_t2_akkaunt_telefon_izi_trg()', '_t2_akkaunt_qurilma_izi_trg()', '_t2_akkaunt_belgilar_v1()', '_t2_akkaunt_xulosa_v1(bigint)', '_t2_akkaunt_iz_v1(jsonb,text)', '_t2_akkaunt_sanoq_v1(jsonb,jsonb,text,bigint)',
    '_t2_akkaunt_birlashtir_yadro_v1(bigint,bigint,bigint,text,boolean,uuid)', '_t2_token_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_sklad_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_yb_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_bz_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_tomon_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_kadr_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_loyiha_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_nazorat_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_hm_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_sotuv_akkaunt_kochir_v1(bigint,bigint,boolean)', '_t2_platforma_akkaunt_kochir_v1(bigint,bigint,boolean)',
    '_t2_yb_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_bz_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_tomon_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_kadr_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_loyiha_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_nazorat_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_hm_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_sotuv_akkaunt_qaytar_v1(bigint,bigint,jsonb)', '_t2_platforma_akkaunt_qaytar_v1(bigint,bigint,jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated, service_role';
  end loop;
  foreach f in array array['t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)', 't2_telefon_gateway_tasdiqla_v1(bigint,bigint)', 't2_telefon_telegram_tasdiqla_v1(bigint,text,text)',
    't2_asosiy_akkaunt_v1(bigint)', '_t2_asosiy_akkauntmi_v1(bigint)', 't2_akkaunt_shubha_royxat_v1(bigint,integer)', 't2_akkaunt_boshqa_odam_v1(bigint,bigint,bigint,text,uuid)',
    't2_akkaunt_birlashtir_v1(bigint,bigint,bigint,text,boolean,uuid)', 't2_akkaunt_birlashtir_qaytar_v1(bigint,bigint,text,uuid)', 't2_hisob_birlashtir_v1(bigint,text,text)', 't2_hisob_birlashtir_v2(bigint,bigint,text,uuid)'] loop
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
