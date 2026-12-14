-- «Kamchilik ayting»: foydalanuvchi kamchiligini to'liq yig'ish -> AI triage (fon navbat) -> superadmin navbati -> tasdiqlansa MUKOFOT TOKEN.
-- MAVJUD t2_agent_fikr (Fikr / muammo) KENGAYTIRILADI: har kamchilik shu jadvalga ham yoziladi (fikr_id), takror fikr mexanizmi yaratilmaydi.
-- Pul/token: yangi hisob-kitob YO'Q. Mukofot faqat MAVJUD t2_token_toldir_v1 (tur='bonus', operation_id) orqali; balans/audit shu funksiyada.
-- Yengillik (Nano): bitta yangi jadval + kichik sozlama jadvali; triage ketma-ket partiyada (SKIP LOCKED), polling yo'q; indekslar qisman.
-- HAJM: t2_kamchilik ~ (kunlik <= limit x foydalanuvchi), qator ~2-6 KB (<= 20 harakat + <= 10 xato), skrinshot R2 da (bu yerda faqat id).
set local statement_timeout = '60s';

-- 1. Mukofot va limit sozlamasi (superadmin tahrirlaydi). DIQQAT: boshlang'ich qiymatlar — PLACEHOLDER (egasi belgilaydi).
create table if not exists public.t2_kamchilik_mukofot_sozlama (
  kalit text primary key check (kalit ~ '^[a-z_]{3,40}$'),
  qiymat numeric not null check (qiymat >= 0 and qiymat <= 100000),
  izoh text not null,
  placeholder boolean not null default true,
  yangilandi timestamptz not null default now(),
  yangilagan bigint
);
insert into public.t2_kamchilik_mukofot_sozlama (kalit, qiymat, izoh) values
  ('ogirlik_past', 1, 'Mukofot (token): past darajali tasdiqlangan kamchilik'),
  ('ogirlik_orta', 3, 'Mukofot (token): o''rta daraja'),
  ('ogirlik_yuqori', 7, 'Mukofot (token): yuqori daraja'),
  ('ogirlik_kritik', 15, 'Mukofot (token): kritik daraja'),
  ('kunlik_limit', 20, 'Bitta foydalanuvchiga 24 soatda berilishi mumkin eng ko''p mukofot (token)'),
  ('soatlik_yuborish', 5, 'Bitta foydalanuvchi 1 soatda yuborishi mumkin bo''lgan kamchilik soni'),
  ('kunlik_yuborish', 20, 'Bitta foydalanuvchi 24 soatda yuborishi mumkin bo''lgan kamchilik soni')
on conflict (kalit) do nothing;

-- 2. Kamchilik (kengaytma: t2_agent_fikr bilan 1:1 bog'langan)
create table if not exists public.t2_kamchilik (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  actor_id bigint not null,
  operation_id uuid not null,
  fikr_id bigint references public.t2_agent_fikr(id) on delete set null,
  matn text not null check (length(matn) between 3 and 4000),
  sahifa text check (sahifa is null or length(sahifa) <= 200),
  obyekt_id bigint,
  rol text check (rol is null or length(rol) <= 40),
  versiya text check (versiya is null or length(versiya) <= 80),
  qurilma jsonb not null default '{}'::jsonb check (jsonb_typeof(qurilma) = 'object'),
  harakatlar jsonb not null default '[]'::jsonb check (jsonb_typeof(harakatlar) = 'array' and jsonb_array_length(harakatlar) <= 20),
  xatolar jsonb not null default '[]'::jsonb check (jsonb_typeof(xatolar) = 'array' and jsonb_array_length(xatolar) <= 10),
  api_xatolar jsonb not null default '[]'::jsonb check (jsonb_typeof(api_xatolar) = 'array' and jsonb_array_length(api_xatolar) <= 10),
  skrin_hujjat_id bigint,
  rozilik boolean not null check (rozilik),
  triage_holat text not null default 'navbat' check (triage_holat in ('navbat', 'jarayonda', 'tayyor', 'xato')),
  triage_urinish integer not null default 0,
  triage_vaqt timestamptz,
  tur text check (tur is null or tur in ('bug', 'ux', 'funksiya', 'malumot_xato', 'savol')),
  ogirlik text check (ogirlik is null or ogirlik in ('past', 'orta', 'yuqori', 'kritik')),
  modul text check (modul is null or modul ~ '^[a-z0-9_]{2,60}$'),
  qadamlar text check (qadamlar is null or length(qadamlar) <= 3000),
  ai_javob text check (ai_javob is null or length(ai_javob) <= 2000),
  takror_id bigint references public.t2_kamchilik(id) on delete set null,
  ai_mukofot numeric check (ai_mukofot is null or ai_mukofot >= 0),
  holat text not null default 'yangi' check (holat in ('yangi', 'korildi', 'tasdiqlandi', 'takror', 'rad', 'tuzatildi')),
  holat_izoh text check (holat_izoh is null or length(holat_izoh) <= 500),
  holat_actor bigint,
  holat_vaqt timestamptz,
  holat_operation_id uuid,
  mukofot_miqdor numeric check (mukofot_miqdor is null or mukofot_miqdor >= 0),
  mukofot_operation_id uuid unique,
  mukofot_vaqt timestamptz,
  xabar_holat text not null default 'yoq' check (xabar_holat in ('yoq', 'navbat', 'yuborildi', 'xato')),
  xabar_urinish integer not null default 0,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (actor_id, operation_id)
);
create index if not exists t2_kamchilik_actor_ix on public.t2_kamchilik (actor_id, yaratildi desc);
create index if not exists t2_kamchilik_holat_ix on public.t2_kamchilik (holat, id desc);
create index if not exists t2_kamchilik_triage_ix on public.t2_kamchilik (id) where triage_holat in ('navbat', 'jarayonda');
create index if not exists t2_kamchilik_xabar_ix on public.t2_kamchilik (id) where xabar_holat = 'navbat';
create index if not exists t2_kamchilik_modul_ix on public.t2_kamchilik (modul, id desc) where holat in ('yangi', 'korildi', 'tasdiqlandi');

alter table public.t2_kamchilik enable row level security;
alter table public.t2_kamchilik_mukofot_sozlama enable row level security;
revoke all on public.t2_kamchilik, public.t2_kamchilik_mukofot_sozlama from public, anon, authenticated;

-- 3. Tozalash: sir va shaxsiy ma'lumot (token, JWT, kalit, email, telefon) — bazada ham (mijoz tozalashiga ishonilmaydi).
create or replace function public._t2_kamchilik_sir_tozala_v1(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select left(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(coalesce(p, ''),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}(\.[A-Za-z0-9_-]*)?', '[token]', 'g'),
      '(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}', '\1 [token]', 'gi'),
      '\m(sb_[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{12,}|[A-Fa-f0-9]{32,}|[A-Za-z0-9_-]{40,})\M', '[kalit]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
      '\+?[0-9][0-9 ()-]{8,}[0-9]', '[tel]', 'g'),
    4000)
$$;

-- Yig'ilgan texnik ma'lumot (jsonb): yuqoridagilar + 6 va undan uzun raqamlar (pul/hujjat raqami) yashiriladi.
create or replace function public._t2_kamchilik_yigim_tozala_v1(p jsonb, p_tur text) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare v_max integer := case p_tur when 'harakatlar' then 20 else 10 end; v jsonb; v_matn text;
begin
  if p is null or jsonb_typeof(p) <> 'array' then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(e.value order by e.ord), '[]'::jsonb) into v
    from jsonb_array_elements(p) with ordinality e(value, ord) where e.ord <= v_max;
  v_matn := regexp_replace(public._t2_kamchilik_sir_tozala_v1(v::text), '[0-9][0-9 ,.]{4,}[0-9]', '[raqam]', 'g');
  begin v := v_matn::jsonb; exception when others then return '[]'::jsonb; end;
  return v;
end $$;

-- 4. Yuborish (foydalanuvchi). actor sessiyadan keladi (BFF); a'zolik/obyekt chizig'i baza tekshiradi; rol serverdan.
create or replace function public.t2_kamchilik_yubor_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_matn text, p_sahifa text, p_obyekt_id bigint, p_versiya text, p_qurilma jsonb,
  p_harakatlar jsonb, p_xatolar jsonb, p_api_xatolar jsonb, p_skrin_hujjat_id bigint, p_rozilik boolean, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_id bigint; v_fikr bigint; v_n integer; v_soat numeric; v_kun numeric; v_matn text; v_sahifa text; v_old bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_KERAK'); end if;
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id, null, p_obyekt_id);
  if not (g->>'ok')::boolean then return g; end if;
  select id into v_old from public.t2_kamchilik where actor_id = p_actor_id and operation_id = p_operation_id;
  if v_old is not null then return jsonb_build_object('ok', true, 'takror', true, 'id', v_old); end if;
  if coalesce(p_rozilik, false) is not true then return jsonb_build_object('ok', false, 'code', 'ROZILIK_KERAK'); end if;
  v_matn := btrim(public._t2_kamchilik_sir_tozala_v1(p_matn));
  if length(v_matn) < 3 then return jsonb_build_object('ok', false, 'code', 'MATN_QISQA'); end if;
  select coalesce(max(qiymat) filter (where kalit = 'soatlik_yuborish'), 5), coalesce(max(qiymat) filter (where kalit = 'kunlik_yuborish'), 20)
    into v_soat, v_kun from public.t2_kamchilik_mukofot_sozlama where kalit in ('soatlik_yuborish', 'kunlik_yuborish');
  select count(*) into v_n from public.t2_kamchilik where actor_id = p_actor_id and yaratildi > now() - interval '1 hour';
  if v_n >= v_soat then return jsonb_build_object('ok', false, 'code', 'LIMIT_SOAT'); end if;
  select count(*) into v_n from public.t2_kamchilik where actor_id = p_actor_id and yaratildi > now() - interval '1 day';
  if v_n >= v_kun then return jsonb_build_object('ok', false, 'code', 'LIMIT_KUN'); end if;
  if p_skrin_hujjat_id is not null and not exists (select 1 from public.t2_document_registry where id = p_skrin_hujjat_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SKRIN_BEGONA');
  end if;
  v_sahifa := left(split_part(split_part(coalesce(p_sahifa, ''), '?', 1), '#', 1), 200);
  insert into public.t2_agent_fikr (kompaniya_id, actor_id, tur, matn, sahifa, skrin_hujjat_ids, global_ulashish)
  values (p_kompaniya_id, p_actor_id, 'muammo', v_matn, nullif(v_sahifa, ''), case when p_skrin_hujjat_id is null then '{}' else array[p_skrin_hujjat_id] end, false)
  returning id into v_fikr;
  insert into public.t2_kamchilik (kompaniya_id, actor_id, operation_id, fikr_id, matn, sahifa, obyekt_id, rol, versiya, qurilma, harakatlar, xatolar, api_xatolar, skrin_hujjat_id, rozilik)
  values (p_kompaniya_id, p_actor_id, p_operation_id, v_fikr, v_matn, nullif(v_sahifa, ''), p_obyekt_id, left(g->>'rol', 40), left(public._t2_kamchilik_sir_tozala_v1(p_versiya), 80),
          case when jsonb_typeof(p_qurilma) = 'object' then (public._t2_kamchilik_yigim_tozala_v1(jsonb_build_array(p_qurilma), 'qurilma')->0) else '{}'::jsonb end,
          public._t2_kamchilik_yigim_tozala_v1(p_harakatlar, 'harakatlar'), public._t2_kamchilik_yigim_tozala_v1(p_xatolar, 'xatolar'),
          public._t2_kamchilik_yigim_tozala_v1(p_api_xatolar, 'api'), p_skrin_hujjat_id, true)
  returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'kamchilik_yubor', 'kamchilik', v_id, format('sahifa=%s skrin=%s', coalesce(v_sahifa, '-'), p_skrin_hujjat_id is not null), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 5. Foydalanuvchi o'z kamchiliklarini ko'radi (faqat o'ziniki).
create or replace function public.t2_kamchilik_mening_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into v from (
    select id, left(matn, 200) as matn, sahifa, holat, tur, case when triage_holat = 'tayyor' then ai_javob end as javob,
           case when holat in ('rad', 'takror') then holat_izoh end as izoh, mukofot_miqdor, yaratildi
      from public.t2_kamchilik where actor_id = p_actor_id order by id desc limit 50) z;
  return jsonb_build_object('ok', true, 'natija', v);
end $$;

-- 6. Triage (fon navbat; faqat service_role): partiya olish. SKIP LOCKED, qotib qolganlar 15 daqiqadan keyin qaytadi, <= 3 urinish.
create or replace function public.t2_kamchilik_triage_ol_v1(p_limit integer default 3) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  with olinadi as (
    select id from public.t2_kamchilik
     where (triage_holat = 'navbat' or (triage_holat = 'jarayonda' and triage_vaqt < now() - interval '15 minutes')) and triage_urinish < 3
     order by id for update skip locked limit greatest(1, least(coalesce(p_limit, 3), 5))
  ), y as (
    update public.t2_kamchilik k set triage_holat = 'jarayonda', triage_urinish = k.triage_urinish + 1, triage_vaqt = now()
      from olinadi o where k.id = o.id
    returning k.id, k.matn, k.sahifa, k.rol, k.versiya, k.qurilma, k.harakatlar, k.xatolar, k.api_xatolar
  )
  select coalesce(jsonb_agg(to_jsonb(y) order by y.id), '[]'::jsonb) into v from y;
  return jsonb_build_object('ok', true, 'natija', v);
end $$;

-- Takror nomzodlari: shu modul, ochiq holat (matni QISQA va tozalangan; AI ga berilmaydi — o'xshashlik serverda hisoblanadi).
create or replace function public.t2_kamchilik_nomzod_v1(p_id bigint, p_modul text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into v from (
    select id, left(matn, 400) as matn from public.t2_kamchilik
     where id <> p_id and modul = p_modul and takror_id is null and holat in ('yangi', 'korildi', 'tasdiqlandi') order by id desc limit 40) z;
  return jsonb_build_object('ok', true, 'natija', v);
end $$;

create or replace function public.t2_kamchilik_triage_yoz_v1(
  p_id bigint, p_ok boolean, p_tur text, p_ogirlik text, p_modul text, p_qadamlar text, p_javob text, p_takror_id bigint, p_xato_kod text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_kamchilik%rowtype; v_takror bigint; v_miqdor numeric;
begin
  select * into k from public.t2_kamchilik where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if k.triage_holat <> 'jarayonda' then return jsonb_build_object('ok', true, 'takror', true); end if;
  if coalesce(p_ok, false) is not true then
    update public.t2_kamchilik set triage_holat = case when triage_urinish >= 3 then 'xato' else 'navbat' end, yangilandi = now() where id = p_id;
    perform public.t2_audit_yoz(k.kompaniya_id, 'kamchilik_triage_xato', 'kamchilik', p_id, left(coalesce(p_xato_kod, 'XATO'), 60), 'tizim:triage', null);
    return jsonb_build_object('ok', true, 'holat', 'qayta');
  end if;
  if p_tur not in ('bug', 'ux', 'funksiya', 'malumot_xato', 'savol') or p_ogirlik not in ('past', 'orta', 'yuqori', 'kritik') or p_modul is null or p_modul !~ '^[a-z0-9_]{2,60}$' then
    return jsonb_build_object('ok', false, 'code', 'TRIAGE_INVALID');
  end if;
  -- takror: faqat o'sha modul va ochiq hisobot (AI/server xatosi mukofot yo'lini ochmasin)
  select id into v_takror from public.t2_kamchilik where id = p_takror_id and id <> p_id and modul = p_modul and takror_id is null and holat in ('yangi', 'korildi', 'tasdiqlandi');
  select case when v_takror is not null then 0 else qiymat end into v_miqdor from public.t2_kamchilik_mukofot_sozlama where kalit = 'ogirlik_' || p_ogirlik;
  update public.t2_kamchilik set triage_holat = 'tayyor', tur = p_tur, ogirlik = p_ogirlik, modul = p_modul,
         qadamlar = left(public._t2_kamchilik_sir_tozala_v1(p_qadamlar), 3000), ai_javob = left(public._t2_kamchilik_sir_tozala_v1(p_javob), 2000),
         takror_id = v_takror, ai_mukofot = coalesce(v_miqdor, 0), yangilandi = now()
   where id = p_id;
  perform public.t2_audit_yoz(k.kompaniya_id, 'kamchilik_triage', 'kamchilik', p_id, format('tur=%s ogirlik=%s modul=%s takror=%s', p_tur, p_ogirlik, p_modul, coalesce(v_takror::text, '-')), 'tizim:triage', null);
  return jsonb_build_object('ok', true, 'takror_id', v_takror);
end $$;

-- 7. Superadmin: ro'yxat (filtrlar), paket, sozlama.
create or replace function public.t2_kamchilik_royxat_v1(p_actor_id bigint, p_holat text default null, p_ogirlik text default null, p_modul text default null,
  p_tur text default null, p_oldin_id bigint default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_soni jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into v from (
    select k.id, k.kompaniya_id, left(k.matn, 600) as matn, k.sahifa, k.rol, k.versiya, k.tur, k.ogirlik, k.modul, k.holat, k.triage_holat, k.takror_id,
           k.ai_mukofot, k.mukofot_miqdor, k.qadamlar, k.ai_javob, k.holat_izoh, k.skrin_hujjat_id, k.xabar_holat, k.yaratildi,
           jsonb_array_length(k.xatolar) as xato_soni, jsonb_array_length(k.api_xatolar) as api_xato_soni
      from public.t2_kamchilik k
     where (p_holat is null or k.holat = p_holat) and (p_ogirlik is null or k.ogirlik = p_ogirlik) and (p_modul is null or k.modul = p_modul)
       and (p_tur is null or k.tur = p_tur) and (p_oldin_id is null or k.id < p_oldin_id)
     order by k.id desc limit greatest(1, least(coalesce(p_limit, 50), 100))) z;
  select coalesce(jsonb_object_agg(holat, n), '{}'::jsonb) into v_soni from (select holat, count(*) n from public.t2_kamchilik group by holat) s;
  return jsonb_build_object('ok', true, 'natija', jsonb_build_object('qatorlar', v, 'soni', v_soni));
end $$;

create or replace function public.t2_kamchilik_paket_v1(p_actor_id bigint, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare k public.t2_kamchilik%rowtype;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  select * into k from public.t2_kamchilik where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'natija', jsonb_build_object(
    'turi', 'kamchilik_vazifa_paketi', 'versiya', 1, 'kamchilik_id', k.id,
    'sarlavha', left(coalesce(k.modul, 'umumiy') || ': ' || k.matn, 120), 'tur', k.tur, 'ogirlik', k.ogirlik, 'modul', k.modul,
    'tavsif', k.matn, 'qayta_hosil_qilish', k.qadamlar, 'holat', k.holat,
    'kontekst', jsonb_build_object('sahifa', k.sahifa, 'rol', k.rol, 'ilova_versiya', k.versiya, 'qurilma', k.qurilma),
    'iz', jsonb_build_object('harakatlar', k.harakatlar, 'konsol_xatolari', k.xatolar, 'api_xatolari', k.api_xatolar),
    'skrinshot_hujjat_id', k.skrin_hujjat_id,
    'takrorlar', coalesce((select jsonb_agg(t.id order by t.id) from public.t2_kamchilik t where t.takror_id = k.id), '[]'::jsonb),
    'yaratildi', k.yaratildi));
end $$;

create or replace function public.t2_kamchilik_sozlama_ol_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object('ok', true, 'natija', coalesce((select jsonb_agg(to_jsonb(s) order by s.kalit) from public.t2_kamchilik_mukofot_sozlama s), '[]'::jsonb));
end $$;

create or replace function public.t2_kamchilik_sozlama_saqla_v1(p_actor_id bigint, p_kalit text, p_qiymat numeric, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_k bigint;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qiymat is null or p_qiymat < 0 or p_qiymat > 100000 then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  update public.t2_kamchilik_mukofot_sozlama set qiymat = p_qiymat, placeholder = false, yangilandi = now(), yangilagan = p_actor_id where kalit = p_kalit;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select a.kompaniya_id into v_k from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' order by a.id limit 1;
  if v_k is not null then perform public.t2_audit_yoz(v_k, 'kamchilik_sozlama', 'kamchilik', null, format('%s=%s op=%s', p_kalit, p_qiymat, p_operation_id), 'actor:' || p_actor_id, null); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 8. Holat o'zgartirish (superadmin) + MUKOFOT: faqat «tasdiqlandi» da, bir hisobotga bir marta, kunlik limit bilan, MAVJUD token funksiyasi orqali.
create or replace function public.t2_kamchilik_holat_v1(p_actor_id bigint, p_id bigint, p_holat text, p_izoh text, p_mukofot numeric, p_takror_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_kamchilik%rowtype; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_takror bigint; v_miqdor numeric := 0; v_limit numeric; v_ishlatilgan numeric; r jsonb; v_op uuid;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into k from public.t2_kamchilik where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if k.holat_operation_id = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'holat', k.holat); end if;
  if not ((k.holat = 'yangi' and p_holat in ('korildi', 'tasdiqlandi', 'takror', 'rad')) or (k.holat = 'korildi' and p_holat in ('tasdiqlandi', 'takror', 'rad')) or (k.holat = 'tasdiqlandi' and p_holat = 'tuzatildi')) then
    return jsonb_build_object('ok', false, 'code', 'OTISH_YOQ');
  end if;
  if p_holat in ('rad', 'takror') and (v_izoh is null or length(v_izoh) < 3) then return jsonb_build_object('ok', false, 'code', 'IZOH_MAJBURIY'); end if;
  if p_mukofot is not null and (p_mukofot < 0 or p_mukofot > 100000) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if p_holat = 'takror' then
    select id into v_takror from public.t2_kamchilik where id = coalesce(p_takror_id, k.takror_id) and id <> k.id and takror_id is null;
    if v_takror is null then return jsonb_build_object('ok', false, 'code', 'TAKROR_ASOS_KERAK'); end if;
  end if;
  if p_holat = 'tasdiqlandi' and k.mukofot_vaqt is null and k.takror_id is null then
    v_miqdor := coalesce(p_mukofot, k.ai_mukofot, 0);
    select qiymat into v_limit from public.t2_kamchilik_mukofot_sozlama where kalit = 'kunlik_limit';
    select coalesce(sum(mukofot_miqdor), 0) into v_ishlatilgan from public.t2_kamchilik where actor_id = k.actor_id and mukofot_vaqt > now() - interval '1 day';
    v_miqdor := least(v_miqdor, greatest(coalesce(v_limit, 0) - v_ishlatilgan, 0));
    if v_miqdor > 0 then
      v_op := md5('t2_kamchilik_mukofot:' || k.id)::uuid;
      r := public.t2_token_toldir_v1(p_actor_id, k.kompaniya_id, v_miqdor, 'bonus', 'Kamchilik mukofoti #' || k.id, v_op);
      if (r->>'ok')::boolean is not true then return jsonb_build_object('ok', false, 'code', coalesce(r->>'code', 'MUKOFOT_XATO')); end if;
    end if;
  end if;
  update public.t2_kamchilik set holat = p_holat, holat_izoh = coalesce(v_izoh, holat_izoh), holat_actor = p_actor_id, holat_vaqt = now(), holat_operation_id = p_operation_id,
         takror_id = coalesce(v_takror, takror_id), yangilandi = now(),
         mukofot_miqdor = case when p_holat = 'tasdiqlandi' and mukofot_vaqt is null then v_miqdor else mukofot_miqdor end,
         mukofot_operation_id = case when p_holat = 'tasdiqlandi' and mukofot_vaqt is null and v_miqdor > 0 then v_op else mukofot_operation_id end,
         mukofot_vaqt = case when p_holat = 'tasdiqlandi' and mukofot_vaqt is null then now() else mukofot_vaqt end,
         xabar_holat = case when p_holat = 'tuzatildi' then 'navbat' else xabar_holat end
   where id = p_id;
  perform public.t2_audit_yoz(k.kompaniya_id, 'kamchilik_holat', 'kamchilik', p_id, format('%s -> %s mukofot=%s', k.holat, p_holat, v_miqdor), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', p_holat, 'mukofot', case when p_holat = 'tasdiqlandi' then v_miqdor end);
end $$;

-- 9. Foydalanuvchiga suhbatda xabar (fon yetkazish; faqat service_role). «tuzatildi» bo'lganda.
create or replace function public.t2_kamchilik_xabar_ol_v1(p_limit integer default 5) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id), '[]'::jsonb) into v from (
    select id, actor_id, left(matn, 80) as matn, mukofot_miqdor from public.t2_kamchilik
     where xabar_holat = 'navbat' and holat = 'tuzatildi' order by id limit greatest(1, least(coalesce(p_limit, 5), 10))) z;
  return jsonb_build_object('ok', true, 'natija', v);
end $$;

create or replace function public.t2_kamchilik_xabar_belgila_v1(p_id bigint, p_ok boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_kamchilik%rowtype;
begin
  select * into k from public.t2_kamchilik where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if k.xabar_holat <> 'navbat' then return jsonb_build_object('ok', true, 'takror', true); end if;
  update public.t2_kamchilik set xabar_holat = case when p_ok then 'yuborildi' when xabar_urinish + 1 >= 5 then 'xato' else 'navbat' end, xabar_urinish = xabar_urinish + 1, yangilandi = now() where id = p_id;
  perform public.t2_audit_yoz(k.kompaniya_id, 'kamchilik_xabar', 'kamchilik', p_id, case when p_ok then 'yuborildi' else 'xato' end, 'tizim:xabar', null);
  return jsonb_build_object('ok', true);
end $$;

-- 10. Ruxsatlar: faqat service_role (BFF). Foydalanuvchi/anon to'g'ridan chaqira olmaydi.
do $$
declare f text;
begin
  foreach f in array array[
    'public._t2_kamchilik_sir_tozala_v1(text)', 'public._t2_kamchilik_yigim_tozala_v1(jsonb,text)',
    'public.t2_kamchilik_yubor_v1(bigint,bigint,text,text,bigint,text,jsonb,jsonb,jsonb,jsonb,bigint,boolean,uuid)', 'public.t2_kamchilik_mening_v1(bigint)',
    'public.t2_kamchilik_triage_ol_v1(integer)', 'public.t2_kamchilik_nomzod_v1(bigint,text)',
    'public.t2_kamchilik_triage_yoz_v1(bigint,boolean,text,text,text,text,text,bigint,text)',
    'public.t2_kamchilik_royxat_v1(bigint,text,text,text,text,bigint,integer)', 'public.t2_kamchilik_paket_v1(bigint,bigint)',
    'public.t2_kamchilik_sozlama_ol_v1(bigint)', 'public.t2_kamchilik_sozlama_saqla_v1(bigint,text,numeric,uuid)',
    'public.t2_kamchilik_holat_v1(bigint,bigint,text,text,numeric,bigint,uuid)',
    'public.t2_kamchilik_xabar_ol_v1(integer)', 'public.t2_kamchilik_xabar_belgila_v1(bigint,boolean)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

comment on table public.t2_kamchilik is '«Kamchilik ayting»: t2_agent_fikr kengaytmasi (fikr_id). Yig''ilgan iz tozalangan; mukofot FAQAT tasdiqlandi da t2_token_toldir_v1 orqali.';
comment on table public.t2_kamchilik_mukofot_sozlama is 'Mukofot/limit sozlamasi. placeholder=true — egasi hali belgilamagan boshlang''ich qiymat.';
