-- SINOV-BONUS-HIMOYA-20261215 (egasi: «bepul 1000 token — tasdiqlangan noyob telefon bilan; ko'p akkaunt fermasi yopilsin»).
-- Muammo: 2026-12-14 bitta ip_belgi 6 daqiqada 2 akkaunt (Google, telefon+Telegram) ochdi, ikkalasi 1000 token oldi.
-- Yechim = faqat QACHON chaqirilishi o'zgaradi; pul arifmetikasi YO'Q, mavjud berish funksiyasi (_t2_sinov_bonus) qayta ishlatiladi:
--   1) t2_token_harakat ga BEFORE INSERT darvoza (_t2_token_sinov_darvoza_trg): sinov bonusi qatori (izoh 'Sinov bonusi (bir marta)' | amal 'sinov_boshlangich')
--      faqat tasdiqlangan noyob telefon bilan o'tadi; aks holda qator yozilmaydi (return null — mavjud ON CONFLICT DO NOTHING chaqiruvchilarga mos),
--      ushlab turilgan holat t2_token_sinov_kutish ga yoziladi. Barcha berish yo'llari (sinov_boshlash, shaxsiy_ta_minla, ozi_och, darhol_stir) o'zgarmaydi.
--   2) Telefon tasdiqlangach _t2_token_sinov_chiqar_v1 mavjud _t2_sinov_bonus ni chaqiradi (darvoza bayrog'i t2.sinov_ber bilan).
--   3) Bir telefon_e164 — umrida bir bonus (t2_token_sinov_telefon, PK). Bonus olgan telefon boshqa akkauntda bonus bermaydi; akkaunt bonussiz ishlayveradi.
--   4) Bir ip_belgi dan oynada (sukut 24 soat) 2-chi va keyingi ro'yxat: telefon tasdiqlanguncha avto-bonus yo'q + superadmin ko'rigi uchun belgilanadi.
--   5) Telegram Gateway telefon tasdiqlash: t2_telefon_gateway_* (limitlar: IP / telefon / akkaunt / kunlik byudjet kunlik_limit=200). Telefon manbasi 'gateway'.
--   6) Superadmin: ro'yxat + «bonusni bekor qilish / berish» (bekor — MAVJUD t2_token_toldir_v1 'tuzatish' orqali, audit bilan; sarflangan bo'lsa BALANS_MINUS —
--      faqat ko'rik uchun qoladi). Mavjud akkauntlar o'zgarmaydi, clawback YO'Q.
-- Sozlamalar: t2_token_sinov_sozlama (placeholder=true — egasi tahrirlaydi). RLS yoqiq, funksiyalar faqat service_role, har yozuvda t2_token_sinov_audit qatori. 17-kompaniya tegilmaydi.
-- BEGIN/COMMIT yo'q. Qaytarish: .rollback.sql. Qabul: .acceptance.sql. versiya: texnik — t2_qator o'qilmaydi.
set local statement_timeout = '300s';

-- ═══ 1. Telefon manbasi: 'gateway' (login ulash yo'llari faqat 'telegram' ni taniydi — gateway telefoni hisob egallashga yo'l ochmaydi) ═══
do $$ begin
  if exists (select 1 from pg_constraint where conname = 't2_foydalanuvchi_telefon_manba_chk') then
    alter table public.t2_foydalanuvchi drop constraint t2_foydalanuvchi_telefon_manba_chk;
  end if;
  alter table public.t2_foydalanuvchi add constraint t2_foydalanuvchi_telefon_manba_chk check (telefon_manba is null or telefon_manba in ('admin', 'telegram', 'gateway'));
end $$;

-- ═══ 2. Jadvallar ═══
create table if not exists public.t2_token_sinov_sozlama (
  kalit text primary key, qiymat numeric not null, izoh text not null,
  placeholder boolean not null default true, yangilandi timestamptz not null default now(), yangilovchi bigint);
alter table public.t2_token_sinov_sozlama enable row level security;
revoke all on public.t2_token_sinov_sozlama from anon, authenticated;
comment on table public.t2_token_sinov_sozlama is 'Sinov bonusi himoyasi sozlamalari. placeholder=true — egasi hali belgilamagan (sukut qiymat ishlaydi).';
insert into public.t2_token_sinov_sozlama (kalit, qiymat, izoh) values
  ('telefon_talab', 1, 'Bonus faqat tasdiqlangan noyob telefon bilan (1=ha, 0=yoq: faqat takroriy IP uchun telefon talab qilinadi)'),
  ('ip_oyna_soat', 24, 'Bir ip_belgi dan takroriy royxatni sanash oynasi (soat)'),
  ('ip_chegara', 2, 'Shu oynada nechanchi royxatdan boshlab avto-bonus toxtatiladi va belgilanadi'),
  ('kunlik_limit', 200, 'Telegram Gateway: sutkasiga eng kop kod (xarajat chegarasi)'),
  ('ip_soatlik_limit', 5, 'Telegram Gateway: bir IP dan soatiga kod sorovlari'),
  ('telefon_kunlik_limit', 3, 'Telegram Gateway: bir telefonga sutkasiga kod sorovlari'),
  ('hisob_kunlik_limit', 5, 'Telegram Gateway: bir akkauntdan sutkasiga kod sorovlari'),
  ('kod_urinish', 5, 'Bir kod uchun eng kop kiritish urinishi'),
  ('kod_uzunlik', 6, 'Kod uzunligi (4..8)'),
  ('ttl_soniya', 300, 'Kod amal qilish muddati (30..3600 soniya)')
on conflict (kalit) do nothing;

create table if not exists public.t2_token_sinov_telefon (
  telefon_e164 text primary key check (telefon_e164 ~ '^\+998[2-9][0-9]{8}$'),
  foydalanuvchi_id bigint not null, kompaniya_id bigint, manba text not null default 'tasdiqlangan',
  yaratildi timestamptz not null default now());
alter table public.t2_token_sinov_telefon enable row level security;
revoke all on public.t2_token_sinov_telefon from anon, authenticated;
comment on table public.t2_token_sinov_telefon is 'Bir telefon_e164 — umrida bir sinov bonusi (akkaunt telefonni almashtirsa/o''chirsa ham qayta berilmaydi).';

create table if not exists public.t2_token_sinov_kutish (
  foydalanuvchi_id bigint primary key,
  kompaniya_id bigint, miqdor numeric(14,2) not null default 0,
  holat text not null default 'kutmoqda' check (holat in ('kutmoqda', 'berildi', 'rad', 'bekor')),
  sabab text, ip_belgi text, shubha text[] not null default '{}',
  yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
alter table public.t2_token_sinov_kutish enable row level security;
revoke all on public.t2_token_sinov_kutish from anon, authenticated;
create index if not exists t2_token_sinov_kutish_holat_idx on public.t2_token_sinov_kutish (holat, yaratildi desc);

create table if not exists public.t2_token_sinov_audit (
  id bigint generated always as identity primary key, amal text not null,
  foydalanuvchi_id bigint, kompaniya_id bigint, telefon_e164 text, actor_id bigint, operation_id uuid unique,
  tafsilot jsonb not null default '{}'::jsonb, yaratildi timestamptz not null default now());
alter table public.t2_token_sinov_audit enable row level security;
revoke all on public.t2_token_sinov_audit from anon, authenticated;

create table if not exists public.t2_telefon_gateway_log (
  id bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null, telefon_e164 text not null check (telefon_e164 ~ '^\+998[2-9][0-9]{8}$'),
  ip_belgi text, request_id text, operation_id uuid not null unique,
  holat text not null default 'yuborilmoqda' check (holat in ('yuborilmoqda', 'yuborildi', 'tasdiqlandi', 'xato', 'bekor')),
  urinish integer not null default 0, xato text,
  yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
alter table public.t2_telefon_gateway_log enable row level security;
revoke all on public.t2_telefon_gateway_log from anon, authenticated;
create index if not exists t2_telefon_gateway_log_ip_idx on public.t2_telefon_gateway_log (ip_belgi, yaratildi desc);
create index if not exists t2_telefon_gateway_log_tel_idx on public.t2_telefon_gateway_log (telefon_e164, yaratildi desc);
create index if not exists t2_telefon_gateway_log_hisob_idx on public.t2_telefon_gateway_log (foydalanuvchi_id, yaratildi desc);

-- ═══ 3. Yordamchilar ═══
create or replace function public._t2_token_sinov_s_v1(p_kalit text) returns numeric
language sql stable security definer set search_path = public, pg_temp as $f$
  select qiymat from public.t2_token_sinov_sozlama where kalit = p_kalit $f$;

create or replace function public._t2_token_sinov_audit_v1(p_amal text, p_uid bigint, p_kid bigint, p_tel text, p_actor bigint, p_tafsilot jsonb, p_op uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  insert into public.t2_token_sinov_audit (amal, foydalanuvchi_id, kompaniya_id, telefon_e164, actor_id, operation_id, tafsilot)
  values (p_amal, p_uid, p_kid, p_tel, p_actor, p_op, coalesce(p_tafsilot, '{}'::jsonb)) on conflict (operation_id) do nothing;
end $f$;

/* Tasdiqlangan telefon: telefon_manba 'telegram' (bot kontakti) yoki 'gateway' (Telegram Gateway kodi). 'admin' (aytilgan, tasdiqlanmagan) hisoblanmaydi. */
create or replace function public._t2_token_sinov_tel_v1(p_uid bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $f$
  select u.telefon_e164 from public.t2_foydalanuvchi u
   where u.id = p_uid and u.telefon_e164 is not null and coalesce(u.telefon_tasdiqlangan, false) and u.telefon_manba in ('telegram', 'gateway') $f$;

/* Shu foydalanuvchi o'z ip_belgi dan oynada NECHANCHI ro'yxat: oldingilar soni + 1 >= ip_chegara bo'lsa — takroriy. */
create or replace function public._t2_token_sinov_ip_shubha_v1(p_uid bigint) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_ip text; v_t timestamptz; v_id bigint; v_n integer;
begin
  select l.ip_belgi, l.yaratildi, l.id into v_ip, v_t, v_id from public.t2_ozi_royxat_log l where l.foydalanuvchi_id = p_uid and l.ip_belgi is not null order by l.id limit 1;
  if v_ip is null then return false; end if;
  select count(distinct l.foydalanuvchi_id) into v_n from public.t2_ozi_royxat_log l
   where l.ip_belgi = v_ip and l.foydalanuvchi_id is not null and l.foydalanuvchi_id <> p_uid and l.id < v_id
     and l.yaratildi > v_t - make_interval(hours => greatest(coalesce(public._t2_token_sinov_s_v1('ip_oyna_soat'), 24), 1)::int);
  return v_n + 1 >= coalesce(public._t2_token_sinov_s_v1('ip_chegara'), 2);
end $f$;

/* Qaror (yozmaydi): {ok, sabab, telefon}. */
create or replace function public._t2_token_sinov_ruxsat_v1(p_uid bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_tel text := public._t2_token_sinov_tel_v1(p_uid);
begin
  if v_tel is not null then
    if exists (select 1 from public.t2_token_sinov_telefon where telefon_e164 = v_tel and foydalanuvchi_id <> p_uid) then
      return jsonb_build_object('ok', false, 'sabab', 'telefon_band', 'telefon', v_tel);
    end if;
    return jsonb_build_object('ok', true, 'telefon', v_tel);
  end if;
  if coalesce(public._t2_token_sinov_s_v1('telefon_talab'), 1) >= 1 then return jsonb_build_object('ok', false, 'sabab', 'telefon_kerak'); end if;
  if public._t2_token_sinov_ip_shubha_v1(p_uid) then return jsonb_build_object('ok', false, 'sabab', 'ip_takror'); end if;
  return jsonb_build_object('ok', true);
end $f$;

-- ═══ 4. Darvoza: sinov bonusi qatori faqat ruxsat bilan yoziladi ═══
create or replace function public._t2_token_sinov_darvoza_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_r jsonb; v_tel text; v_sabab text;
begin
  if coalesce(current_setting('t2.sinov_ber', true), '') = '1' then return new; end if;   -- ruxsatli chiqarish yo'li
  if exists (select 1 from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = new.foydalanuvchi_id) then return new; end if;   -- bir-marta triggeri o'zi rad etadi
  v_r := public._t2_token_sinov_ruxsat_v1(new.foydalanuvchi_id);
  if coalesce((v_r->>'ok')::boolean, false) then
    v_tel := v_r->>'telefon';
    if v_tel is not null then
      insert into public.t2_token_sinov_telefon (telefon_e164, foydalanuvchi_id, kompaniya_id) values (v_tel, new.foydalanuvchi_id, new.kompaniya_id) on conflict (telefon_e164) do nothing;
      if not exists (select 1 from public.t2_token_sinov_telefon where telefon_e164 = v_tel and foydalanuvchi_id = new.foydalanuvchi_id) then
        v_r := jsonb_build_object('ok', false, 'sabab', 'telefon_band', 'telefon', v_tel);
      end if;
    end if;
  end if;
  if coalesce((v_r->>'ok')::boolean, false) then return new; end if;
  v_sabab := coalesce(v_r->>'sabab', 'telefon_kerak');
  insert into public.t2_token_sinov_kutish (foydalanuvchi_id, kompaniya_id, miqdor, holat, sabab)
  values (new.foydalanuvchi_id, new.kompaniya_id, new.miqdor, case when v_sabab = 'telefon_band' then 'rad' else 'kutmoqda' end, v_sabab)
  on conflict (foydalanuvchi_id) do update set kompaniya_id = coalesce(excluded.kompaniya_id, public.t2_token_sinov_kutish.kompaniya_id), miqdor = excluded.miqdor,
    sabab = excluded.sabab, yangilandi = now(),
    holat = case when public.t2_token_sinov_kutish.holat in ('berildi', 'bekor') then public.t2_token_sinov_kutish.holat when excluded.sabab = 'telefon_band' then 'rad' else 'kutmoqda' end;
  perform public._t2_token_sinov_audit_v1('ushlandi', new.foydalanuvchi_id, new.kompaniya_id, v_r->>'telefon', null, jsonb_build_object('sabab', v_sabab, 'miqdor', new.miqdor));
  return null;   -- qator yozilmaydi; caller (ON CONFLICT DO NOTHING) davom etadi
end $f$;
revoke all on function public._t2_token_sinov_darvoza_trg() from public, anon, authenticated;
drop trigger if exists t2_sinov_bonus_a_darvoza on public.t2_token_harakat;
-- nomi 't2_sinov_bonus_bir_marta' dan alifbo bo'yicha OLDIN (BEFORE triggerlar nom tartibida): rad etilsa bir-marta jadvaliga yozilmaydi.
create trigger t2_sinov_bonus_a_darvoza before insert on public.t2_token_harakat
  for each row when (new.tur = 'bonus' and new.foydalanuvchi_id is not null and (new.izoh = 'Sinov bonusi (bir marta)' or new.amal = 'sinov_boshlangich'))
  execute function public._t2_token_sinov_darvoza_trg();

-- ═══ 5. Takroriy IP belgisi: ro'yxat jurnaliga yozilganda (bonus avval yoki keyin berilishidan qat'i nazar) ═══
create or replace function public._t2_token_sinov_ip_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_bor boolean;
begin
  if not public._t2_token_sinov_ip_shubha_v1(new.foydalanuvchi_id) then return new; end if;
  v_bor := exists (select 1 from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = new.foydalanuvchi_id);
  insert into public.t2_token_sinov_kutish (foydalanuvchi_id, kompaniya_id, miqdor, holat, sabab, ip_belgi, shubha)
  values (new.foydalanuvchi_id, new.kompaniya_id, coalesce((select royxat_bonus_token from public.t2_token_sozlama where id = 1), 0),
          case when v_bor then 'berildi' else 'kutmoqda' end, 'ip_takror', new.ip_belgi, array['ip_takror'])
  on conflict (foydalanuvchi_id) do update set ip_belgi = coalesce(public.t2_token_sinov_kutish.ip_belgi, excluded.ip_belgi), yangilandi = now(),
    shubha = (select coalesce(array_agg(distinct x), '{}') from unnest(public.t2_token_sinov_kutish.shubha || array['ip_takror']) x);
  perform public._t2_token_sinov_audit_v1('ip_belgilandi', new.foydalanuvchi_id, new.kompaniya_id, null, null, jsonb_build_object('ip_belgi', new.ip_belgi, 'bonus_berilgan', v_bor));
  return new;
end $f$;
revoke all on function public._t2_token_sinov_ip_trg() from public, anon, authenticated;
drop trigger if exists t2_ozi_royxat_sinov_ip on public.t2_ozi_royxat_log;
create trigger t2_ozi_royxat_sinov_ip after insert on public.t2_ozi_royxat_log
  for each row when (new.foydalanuvchi_id is not null and new.ip_belgi is not null)
  execute function public._t2_token_sinov_ip_trg();

-- ═══ 6. Chiqarish: ushlab turilgan bonusni MAVJUD _t2_sinov_bonus orqali berish ═══
create or replace function public._t2_token_sinov_chiqar_v1(p_uid bigint, p_kuch boolean default false, p_admin bigint default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare k public.t2_token_sinov_kutish%rowtype; v_r jsonb; v_kid bigint; v_tel text;
begin
  if exists (select 1 from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = p_uid) then return jsonb_build_object('ok', true, 'bonus', 'berilgan'); end if;
  select * into k from public.t2_token_sinov_kutish where foydalanuvchi_id = p_uid for update;
  if not found or k.holat in ('bekor') then return jsonb_build_object('ok', true, 'bonus', 'keyin'); end if;   -- ushlangan yozuv yo'q: oddiy yo'l (kirishda ta'minlash) o'zi beradi
  v_kid := coalesce(k.kompaniya_id, (select id from public.t2_kompaniya where shaxsiy_egasi_id = p_uid));
  if v_kid is null then return jsonb_build_object('ok', true, 'bonus', 'keyin'); end if;
  v_tel := public._t2_token_sinov_tel_v1(p_uid);
  if not coalesce(p_kuch, false) then
    v_r := public._t2_token_sinov_ruxsat_v1(p_uid);
    if coalesce((v_r->>'ok')::boolean, false) is not true or v_tel is null then
      update public.t2_token_sinov_kutish set holat = case when v_r->>'sabab' = 'telefon_band' then 'rad' else holat end, sabab = coalesce(v_r->>'sabab', sabab), yangilandi = now() where foydalanuvchi_id = p_uid;
      return jsonb_build_object('ok', true, 'bonus', case when v_r->>'sabab' = 'telefon_band' then 'rad' else 'kutmoqda' end, 'sabab', v_r->>'sabab');
    end if;
  end if;
  if v_tel is not null then
    insert into public.t2_token_sinov_telefon (telefon_e164, foydalanuvchi_id, kompaniya_id) values (v_tel, p_uid, v_kid) on conflict (telefon_e164) do nothing;
  end if;
  perform set_config('t2.sinov_ber', '1', true);
  perform public._t2_sinov_bonus(v_kid, p_uid);
  perform set_config('t2.sinov_ber', '0', true);
  if exists (select 1 from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = p_uid) then
    update public.t2_token_sinov_kutish set holat = 'berildi', sabab = case when p_kuch then 'superadmin' else sabab end, yangilandi = now() where foydalanuvchi_id = p_uid;
    perform public._t2_token_sinov_audit_v1(case when p_kuch then 'admin_berdi' else 'chiqarildi' end, p_uid, v_kid, v_tel, p_admin, jsonb_build_object('kuch', coalesce(p_kuch, false)));
    return jsonb_build_object('ok', true, 'bonus', 'berildi');
  end if;
  return jsonb_build_object('ok', true, 'bonus', 'yoq');   -- royxat_bonus_token = 0
end $f$;

-- ═══ 7. Telegram Gateway: yuborish rezervi, yozuv, kod urinishi, tasdiqlash ═══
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
  if exists (select 1 from public.t2_foydalanuvchi where telefon_e164 = v_tel and id <> p_actor_id) then return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND'); end if;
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

create or replace function public.t2_telefon_gateway_yozuv_v1(p_log_id bigint, p_holat text, p_request_id text, p_xato text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_r public.t2_telefon_gateway_log%rowtype;
begin
  if p_holat not in ('yuborildi', 'xato', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  update public.t2_telefon_gateway_log set holat = p_holat, request_id = coalesce(left(p_request_id, 128), request_id), xato = left(p_xato, 200), yangilandi = now()
   where id = p_log_id and holat = 'yuborilmoqda' returning * into v_r;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform public._t2_token_sinov_audit_v1('gateway_' || p_holat, v_r.foydalanuvchi_id, null, v_r.telefon_e164, v_r.foydalanuvchi_id, jsonb_build_object('log_id', p_log_id, 'xato', left(p_xato, 200)));
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.t2_telefon_gateway_kod_v1(p_actor_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r public.t2_telefon_gateway_log%rowtype; v_ttl numeric := least(greatest(coalesce(public._t2_token_sinov_s_v1('ttl_soniya'), 300), 30), 3600);
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select * into r from public.t2_telefon_gateway_log where foydalanuvchi_id = p_actor_id and holat = 'yuborildi' and yaratildi > now() - make_interval(secs => v_ttl + 60) order by id desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if r.urinish >= coalesce(public._t2_token_sinov_s_v1('kod_urinish'), 5) then
    update public.t2_telefon_gateway_log set holat = 'bekor', yangilandi = now() where id = r.id;
    perform public._t2_token_sinov_audit_v1('gateway_urinish_tugadi', p_actor_id, null, r.telefon_e164, p_actor_id, jsonb_build_object('log_id', r.id));
    return jsonb_build_object('ok', false, 'code', 'LIMIT_URINISH');
  end if;
  update public.t2_telefon_gateway_log set urinish = urinish + 1, yangilandi = now() where id = r.id;
  return jsonb_build_object('ok', true, 'log_id', r.id, 'request_id', r.request_id, 'telefon', r.telefon_e164);
end $f$;

create or replace function public.t2_telefon_gateway_tasdiqla_v1(p_actor_id bigint, p_log_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r public.t2_telefon_gateway_log%rowtype; v_b jsonb;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_tasdiq:' || p_actor_id, 0));
  select * into r from public.t2_telefon_gateway_log where id = p_log_id and foydalanuvchi_id = p_actor_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if r.holat = 'tasdiqlandi' then return jsonb_build_object('ok', true, 'takror', true, 'bonus', (public._t2_token_sinov_chiqar_v1(p_actor_id, false, null))->>'bonus'); end if;
  if r.holat <> 'yuborildi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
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

-- ═══ 8. Foydalanuvchi holati (faqat o'qish) ═══
create or replace function public.t2_token_sinov_holat_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_u public.t2_foydalanuvchi%rowtype; v_k public.t2_token_sinov_kutish%rowtype; v_miqdor numeric; v_bonus text; v_tel text;
begin
  select * into v_u from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if p_actor_id is null or not found then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select royxat_bonus_token into v_miqdor from public.t2_token_sozlama where id = 1;
  v_tel := public._t2_token_sinov_tel_v1(p_actor_id);
  select * into v_k from public.t2_token_sinov_kutish where foydalanuvchi_id = p_actor_id;
  if exists (select 1 from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = p_actor_id) then v_bonus := 'berilgan';
  elsif coalesce(v_miqdor, 0) <= 0 or exists (select 1 from public.t2_azolik a join public.t2_kompaniya c on c.id = a.kompaniya_id where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and c.turi <> 'shaxsiy') then v_bonus := 'yoq';
  elsif v_k.holat = 'rad' then v_bonus := 'rad';
  elsif v_tel is not null then v_bonus := 'keyin';
  else v_bonus := 'kutmoqda'; end if;
  return jsonb_build_object('ok', true, 'telefon_tasdiqlangan', v_tel is not null, 'telefon_manba', v_u.telefon_manba, 'bonus', v_bonus, 'miqdor', coalesce(v_miqdor, 0), 'sabab', v_k.sabab);
end $f$;

-- ═══ 9. Superadmin: sozlama, ro'yxat, bekor qilish / berish ═══
create or replace function public.t2_token_sinov_sozlama_saqla_v1(p_actor_id bigint, p_kalit text, p_qiymat numeric, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_min numeric; v_max numeric;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if exists (select 1 from public.t2_token_sinov_audit where operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  if not exists (select 1 from public.t2_token_sinov_sozlama where kalit = p_kalit) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select case p_kalit when 'telefon_talab' then 0 when 'kod_uzunlik' then 4 when 'ttl_soniya' then 30 else 1 end,
         case p_kalit when 'telefon_talab' then 1 when 'kod_uzunlik' then 8 when 'ttl_soniya' then 3600 when 'ip_oyna_soat' then 720 when 'ip_chegara' then 100 when 'kod_urinish' then 20 else 100000 end into v_min, v_max;
  if p_qiymat is null or p_qiymat <> trunc(p_qiymat) or p_qiymat < v_min or p_qiymat > v_max then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  update public.t2_token_sinov_sozlama set qiymat = p_qiymat, placeholder = false, yangilandi = now(), yangilovchi = p_actor_id where kalit = p_kalit;
  perform public._t2_token_sinov_audit_v1('sozlama', null, null, null, p_actor_id, jsonb_build_object('kalit', p_kalit, 'qiymat', p_qiymat), p_operation_id);
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.t2_token_sinov_shubhali_royxat_v1(p_actor_id bigint, p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then raise exception 'SUPERADMIN_KERAK' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true,
    'sozlama', (select coalesce(jsonb_agg(jsonb_build_object('kalit', s.kalit, 'qiymat', s.qiymat, 'izoh', s.izoh, 'placeholder', s.placeholder) order by s.kalit), '[]'::jsonb) from public.t2_token_sinov_sozlama s),
    'qatorlar', (select coalesce(jsonb_agg(x order by (x->>'yaratildi') desc), '[]'::jsonb) from (
      select jsonb_build_object('foydalanuvchi_id', k.foydalanuvchi_id, 'login', f.login, 'ism', f.ism, 'holat', k.holat, 'sabab', k.sabab, 'shubha', to_jsonb(k.shubha),
        'ip_belgi', k.ip_belgi, 'ip_hisoblar', (select count(distinct l.foydalanuvchi_id) from public.t2_ozi_royxat_log l where k.ip_belgi is not null and l.ip_belgi = k.ip_belgi),
        'telefon_tasdiqlangan', public._t2_token_sinov_tel_v1(k.foydalanuvchi_id) is not null, 'kompaniya_id', k.kompaniya_id,
        'bonus_berilgan', exists (select 1 from public.t2_token_sinov_bonus_hisob h where h.foydalanuvchi_id = k.foydalanuvchi_id),
        'balans', case when k.kompaniya_id is null then null else public.t2_token_balans(k.kompaniya_id) end, 'miqdor', k.miqdor, 'yaratildi', k.yaratildi) x
        from public.t2_token_sinov_kutish k join public.t2_foydalanuvchi f on f.id = k.foydalanuvchi_id
       where cardinality(k.shubha) > 0 or k.holat in ('rad', 'bekor') or k.sabab in ('telefon_band', 'ip_takror', 'superadmin')
       order by k.yaratildi desc limit greatest(least(coalesce(p_limit, 100), 200), 1)) q));
end $f$;

create or replace function public.t2_token_sinov_amal_v1(p_actor_id bigint, p_foydalanuvchi_id bigint, p_amal text, p_sabab text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_sabab text := btrim(coalesce(p_sabab, '')); k public.t2_token_sinov_kutish%rowtype; h public.t2_token_harakat%rowtype; v_r jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if exists (select 1 from public.t2_token_sinov_audit where operation_id = p_operation_id) or exists (select 1 from public.t2_token_harakat where operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  if length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if p_amal not in ('bekor', 'ber') then return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_amal:' || p_foydalanuvchi_id, 0));
  select * into k from public.t2_token_sinov_kutish where foydalanuvchi_id = p_foydalanuvchi_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p_amal = 'ber' then
    if k.holat not in ('kutmoqda', 'rad') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
    v_r := public._t2_token_sinov_chiqar_v1(p_foydalanuvchi_id, true, p_actor_id);
    if v_r->>'bonus' <> 'berildi' then return jsonb_build_object('ok', false, 'code', 'BERILMADI', 'bonus', v_r->>'bonus'); end if;
    perform public._t2_token_sinov_audit_v1('admin_ber_sabab', p_foydalanuvchi_id, k.kompaniya_id, null, p_actor_id, jsonb_build_object('sabab', left(v_sabab, 300)), p_operation_id);
    return jsonb_build_object('ok', true, 'bonus', 'berildi');
  end if;
  -- bekor: MAVJUD daftar funksiyasi (t2_token_toldir_v1 'tuzatish', manfiy) — ledger o'zgarmas, yangi qator; sarflangan bo'lsa BALANS_MINUS (ko'rik uchun qoladi)
  select * into h from public.t2_token_harakat where foydalanuvchi_id = p_foydalanuvchi_id and tur = 'bonus' and (izoh = 'Sinov bonusi (bir marta)' or amal = 'sinov_boshlangich') order by id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'BONUS_YOQ'); end if;
  if k.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_BEKOR'); end if;
  v_r := public.t2_token_toldir_v1(p_actor_id, h.kompaniya_id, -h.miqdor, 'tuzatish', 'Sinov bonusi bekor: ' || left(v_sabab, 200), p_operation_id);
  if coalesce((v_r->>'ok')::boolean, false) is not true then return v_r || jsonb_build_object('korik', true); end if;
  update public.t2_token_sinov_kutish set holat = 'bekor', sabab = 'superadmin', yangilandi = now() where foydalanuvchi_id = p_foydalanuvchi_id;
  perform public._t2_token_sinov_audit_v1('admin_bekor', p_foydalanuvchi_id, h.kompaniya_id, null, p_actor_id, jsonb_build_object('sabab', left(v_sabab, 300), 'miqdor', h.miqdor), p_operation_id);
  return jsonb_build_object('ok', true, 'bonus', 'bekor', 'balans', v_r->'balans');
end $f$;

-- ═══ 9b. Telegram bot orqali telefon tasdiqlash (Gateway yoqilmagan bo'lsa ham ishlaydi, bepul) ═══
-- Nonce MAVJUD t2_tg_dokaz_boshla_v1 bilan ochiladi (actor sessiyadan); bot kontaktni mavjud t2_tg_kirish_kontakt_v1 orqali yozadi (contact.user_id = from.id tekshiruvi
-- o'sha yerda). Bu funksiya nonce tasdiqlangach telefonni JORIY akkauntga (telefon_manba='telegram') yozadi — boshqa akkauntga birlashtirish YO'Q.
create or replace function public.t2_telefon_telegram_tasdiqla_v1(p_actor_id bigint, p_nonce_xesh text, p_brauzer_xesh text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v public.t2_kirish_nonce%rowtype; v_u public.t2_foydalanuvchi%rowtype; v_b jsonb;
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

-- ═══ 9c. t2_sinov_boshlash_v1: javob HAQIQIY bonus holatini aytadi (berilgan / kutmoqda (telefon tasdig'i kerak) / rad / yoq) ═══
-- Oldingi ta'rif (20270210000100) bilan bir xil, FAQAT javob: bonus_token = haqiqatan berilgan miqdor (ushlansa 0), bonus_kutmoqda = va'da qilingan, bonus_holat, bonus_sabab, balans — haqiqiy.
create or replace function public.t2_sinov_boshlash_v1(p_actor_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_ism text; v_k jsonb; v_kid bigint; v_res jsonb; v_bonus numeric; v_ip text; v_old jsonb; v_h jsonb; v_hb text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'sinov_boshlash' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select ism into v_ism from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_boshlash:' || p_actor_id, 0));
  -- Bir foydalanuvchi — bir sinov (boshqa operation_id bilan qayta chaqirilsa ham: oldingi natija, bonus qayta berilmaydi).
  select natija into v_old from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'sinov_boshlash' order by created_at limit 1;
  if v_old is not null then return v_old || '{"takror":true}'::jsonb; end if;
  if exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_actor_id and holat = 'faol')
     or exists (select 1 from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_ozi_och') then
    return jsonb_build_object('ok', false, 'code', 'SINOV_KERAKMAS', 'xato', 'Sizda allaqachon ish joyi bor.');
  end if;
  -- Suiiste'mol chegarasi: umumiy sutkalik (DB hajmi) va IP-xesh bo'yicha (ro'yxat jurnalidagi belgi).
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_limit', 0));
  if (select count(*) from public.t2_onboarding_command_log where command = 'sinov_boshlash' and created_at > now() - interval '24 hours') >= 300 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'xato', 'Bugungi sinov joylari tugadi. Ertaga urinib ko''ring yoki kompaniya so''rovini yuboring.');
  end if;
  select ip_belgi into v_ip from public.t2_ozi_royxat_log where foydalanuvchi_id = p_actor_id and ip_belgi is not null order by id limit 1;
  if v_ip is not null and (select count(*) from public.t2_onboarding_command_log c join public.t2_ozi_royxat_log r on r.foydalanuvchi_id = c.actor_id
        where c.command = 'sinov_boshlash' and c.created_at > now() - interval '24 hours' and r.ip_belgi = v_ip) >= 5 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'xato', 'Bu qurilmadan bugun sinov limiti tugadi. Ertaga urinib ko''ring.');
  end if;

  v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, 'Sinov — ' || coalesce(nullif(btrim(left(v_ism, 80)), ''), 'foydalanuvchi'), null, null);
  if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
  v_kid := (v_k->>'kompaniya_id')::bigint;
  update public.t2_kompaniya set turi = 'shaxsiy' where id = v_kid;
  select coalesce(nullif(royxat_bonus_token, 0), 1000) into v_bonus from public.t2_token_sozlama where id = 1;
  v_bonus := coalesce(v_bonus, 1000);
  insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, meta, operation_id)
  values (v_kid, p_actor_id, v_bonus, 'bonus', 'sinov_boshlangich', 'sinov_boshlangich', jsonb_build_object('sabab', 'sinov_boshlangich'),
          md5('sinov_boshlangich:' || p_actor_id)::uuid)
  on conflict (operation_id) do nothing;
  -- Haqiqiy holat (darvoza qatorni ushlab qolgan bo'lishi mumkin): javob «berildi» deb va'da qilmaydi.
  v_h := public.t2_token_sinov_holat_v1(p_actor_id);
  v_hb := case when exists (select 1 from public.t2_token_harakat where foydalanuvchi_id = p_actor_id and tur = 'bonus' and amal = 'sinov_boshlangich') then 'berilgan' else coalesce(v_h->>'bonus', 'kutmoqda') end;
  if v_hb = 'keyin' then v_hb := 'kutmoqda'; end if;
  perform public.t2_audit_yoz(v_kid, 'sinov_boshlash', 'onboarding', null, format('kompaniya=%s bonus=%s holat=%s (bir martalik, sinov_boshlangich)', v_kid, v_bonus, v_hb), 'actor:' || p_actor_id, v_ip);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'kod', v_k->>'kod', 'rol', 'boss',
    'bonus_holat', v_hb,
    'bonus_token', case when v_hb = 'berilgan' then v_bonus else 0 end,
    'bonus_kutmoqda', case when v_hb = 'kutmoqda' then v_bonus else 0 end,
    'bonus_sabab', case when v_hb = 'kutmoqda' then coalesce(nullif(v_h->>'sabab', ''), 'telefon_kerak') else null end,
    'balans', public.t2_token_balans(v_kid));
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sinov_boshlash', v_res);
  return v_res;
end $f$;

-- ═══ 10. Grantlar: faqat service_role ═══
revoke all on function public._t2_token_sinov_s_v1(text) from public, anon, authenticated;
revoke all on function public._t2_token_sinov_audit_v1(text, bigint, bigint, text, bigint, jsonb, uuid) from public, anon, authenticated;
revoke all on function public._t2_token_sinov_tel_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_token_sinov_ip_shubha_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_token_sinov_ruxsat_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_token_sinov_chiqar_v1(bigint, boolean, bigint) from public, anon, authenticated;
revoke all on function public.t2_telefon_gateway_boshla_v1(bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_telefon_gateway_yozuv_v1(bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.t2_telefon_gateway_kod_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_telefon_gateway_tasdiqla_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_telefon_telegram_tasdiqla_v1(bigint, text, text) from public, anon, authenticated;
revoke all on function public.t2_sinov_boshlash_v1(bigint, uuid) from public, anon, authenticated;
revoke all on function public.t2_token_sinov_holat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_token_sinov_sozlama_saqla_v1(bigint, text, numeric, uuid) from public, anon, authenticated;
revoke all on function public.t2_token_sinov_shubhali_royxat_v1(bigint, integer) from public, anon, authenticated;
revoke all on function public.t2_token_sinov_amal_v1(bigint, bigint, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_telefon_gateway_boshla_v1(bigint, text, text, uuid) to service_role;
grant execute on function public.t2_telefon_gateway_yozuv_v1(bigint, text, text, text) to service_role;
grant execute on function public.t2_telefon_gateway_kod_v1(bigint) to service_role;
grant execute on function public.t2_telefon_gateway_tasdiqla_v1(bigint, bigint) to service_role;
grant execute on function public.t2_telefon_telegram_tasdiqla_v1(bigint, text, text) to service_role;
grant execute on function public.t2_sinov_boshlash_v1(bigint, uuid) to service_role;
grant execute on function public.t2_token_sinov_holat_v1(bigint) to service_role;
grant execute on function public.t2_token_sinov_sozlama_saqla_v1(bigint, text, numeric, uuid) to service_role;
grant execute on function public.t2_token_sinov_shubhali_royxat_v1(bigint, integer) to service_role;
grant execute on function public.t2_token_sinov_amal_v1(bigint, bigint, text, text, uuid) to service_role;
-- Saqlash siyosati reyestri (TS: functions/_shared/arxiv-siyosat.ts bilan mos bo'lishi shart). Reyestr jadvali bo'lmasa (izolyatsiya testlari) o'tkazib yuboriladi.
do $$
begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_token_sinov_audit', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'sinov bonusi himoyasi audit izi: kichik, moliyaviy dalil - o''chirilmaydi va arxivga o''tkazilmaydi'),
  ('t2_telefon_gateway_log', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'telefon tasdiqlash so''rovlari (IP xeshi, holat): limit/byudjet hisobi shu jadvaldan; kichik, sovuq arxivga o''tkazilmaydi')
    on conflict (jadval) do nothing;
  end if;
end $$;

notify pgrst, 'reload schema';
