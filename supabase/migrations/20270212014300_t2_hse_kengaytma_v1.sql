-- 20270212014300_t2_hse_kengaytma_v1 — mehnat muhofazasi (охрана труда), 2-qadam: naryad-dopusk, СИЗ kartochkasi, guvohnoma/attestatsiya reestri,
-- baxtsiz hodisa / xavfli holat (N-1 tuzilmasi) va choralar, kompaniya sozlamasi (takroriy instruktaj davri), muddat eslatmalari.
-- File only: never applied by the author (L0 tests and applies). Depends on: 20270212011100_t2_hse_v1 (t2_hr_hse_instruktaj, _t2_hr_hse_ruxsat_v1),
-- t2_kompaniya, t2_obyekt, t2_kadr_mustaqil, t2_kadr_bog, t2_hr_tabel, t2_audit_yoz, t2_outbox_yoz, t2_outbox_mavzu_ruxsat.
--
-- PUL YO'Q: bu migratsiya hech qanday summa o'qimaydi va hisoblamaydi. Faqat sana matematikasi (muddat = sana + oy, Postgres oy oxirini kesadi).
-- NOMLAR: hech bir jadval _log/_tarix/_audit/_jurnal bilan tugamaydi — bular korxonaning yuridik yozuvlari (naryad, kartochka, akt),
--   avtomatik arxivlanmaydi va o'chirilmaydi. Xato yozuv storno bilan bekor qilinadi (sabab + operatsiya), qator qoladi.
-- RUXSAT (yangi rol massivi yo'q): o'qish = document.read YOKI hr.read; yozish = document.write (mehnat_muhofaza roli, 20270208000700).
-- IDEMPOTENTLIK: har yozuv funksiyasi (kompaniya, operation_id) bo'yicha t2_hse_amal da natijani saqlaydi; takror chaqiriq saqlangan natijani
--   `takror:true` bilan qaytaradi va hech narsa yozmaydi. Rad etilgan chaqiriq (validatsiya) hech narsa saqlamaydi.
-- AUDIT: har muvaffaqiyatli yozuv t2_audit_yoz (modul 'hse').
-- ESLATMA: t2_hse_eslatma_v1 kunlik (pg_cron bo'lsa) — guvohnoma muddati 30 / 14 / 0 kun chelaklari MAVJUD t2_outbox -> t2_bildirishnoma orqali.
-- NORMALAR (mutaxassis tekshiradi): naryad muddati <= 15 kalendar kun, 1 marta <= 15 kunga uzaytiriladi (keng tarqalgan qoida: elektr qurilmalari va
--   balandlikdagi ishlar qoidalari); ish turi bo'yicha talab qilinadigan guvohnomalar `_t2_hse_talab_v1` da (TS: lib/hse/katalog.ts bilan bir xil).
-- NOTHING CHANGES UNTIL APPLIED: web ekran funksiya yo'qligini taniydi (FUNKSIYA_YOQ) va yangi bo'limlarni sababi bilan o'chirib ko'rsatadi.

set local lock_timeout = '3s';

-- 1. Jadvallar -----------------------------------------------------------------------------------------------------------------------
create table if not exists public.t2_hse_sozlama (
  kompaniya_id      bigint primary key references public.t2_kompaniya(id),
  takroriy_davr_oy  integer check (takroriy_davr_oy is null or takroriy_davr_oy between 1 and 60),
  operation_id      uuid,
  yangilagan        bigint,
  yangilandi        timestamptz not null default clock_timestamp()
);

create table if not exists public.t2_hse_amal (
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  operation_id  uuid   not null,
  amal          text   not null check (amal ~ '^[a-z_]{3,40}$'),
  natija        jsonb  not null,
  actor_id      bigint not null,
  yaratildi     timestamptz not null default clock_timestamp(),
  primary key (kompaniya_id, operation_id)
);

create table if not exists public.t2_hse_naryad (
  id                  bigint generated always as identity primary key,
  kompaniya_id        bigint not null references public.t2_kompaniya(id),
  obyekt_id           bigint not null references public.t2_obyekt(id),
  raqam               text   not null check (length(btrim(raqam)) between 1 and 40),
  ish_turi            text   not null,
  ish_nomi            text   not null check (length(btrim(ish_nomi)) between 3 and 300),
  ish_joyi            text   not null check (length(btrim(ish_joyi)) between 2 and 300),
  xavf                text   check (xavf is null or length(xavf) <= 1000),
  dan                 date   not null,
  gacha               date   not null,
  beruvchi            text   not null check (length(btrim(beruvchi)) between 2 and 120),
  rahbar              text   not null check (length(btrim(rahbar)) between 2 and 120),
  ishlab_chiqaruvchi  text   not null check (length(btrim(ishlab_chiqaruvchi)) between 2 and 120),
  choralar            jsonb  not null default '[]'::jsonb check (jsonb_typeof(choralar) = 'array' and jsonb_array_length(choralar) <= 40),
  uzaytirish          jsonb  not null default '[]'::jsonb check (jsonb_typeof(uzaytirish) = 'array'),
  holat               text   not null default 'ochiq' check (holat in ('ochiq', 'yopilgan', 'bekor')),
  yopildi             timestamptz,
  yopish_izoh         text   check (yopish_izoh is null or length(yopish_izoh) <= 300),
  yopgan              bigint,
  versiya             integer not null default 1,
  operation_id        uuid   not null,
  yaratgan            bigint not null,
  yaratildi           timestamptz not null default clock_timestamp(),
  yangilandi          timestamptz not null default clock_timestamp(),
  check (gacha >= dan),
  unique (kompaniya_id, raqam)
);
create index if not exists t2_hse_naryad_obyekt_idx on public.t2_hse_naryad (kompaniya_id, obyekt_id, holat);

create table if not exists public.t2_hse_naryad_azo (
  id          bigint generated always as identity primary key,
  naryad_id   bigint not null references public.t2_hse_naryad(id),
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  kadr_id     bigint not null references public.t2_kadr_mustaqil(id),
  qoshildi    timestamptz not null default clock_timestamp(),
  qoshgan     bigint not null,
  chiqdi      timestamptz,
  chiqardi    bigint
);
create unique index if not exists t2_hse_naryad_azo_faol_uq on public.t2_hse_naryad_azo (naryad_id, kadr_id) where chiqdi is null;
create index if not exists t2_hse_naryad_azo_kadr_idx on public.t2_hse_naryad_azo (kompaniya_id, kadr_id);

create table if not exists public.t2_hse_siz (
  id                 bigint generated always as identity primary key,
  kompaniya_id       bigint not null references public.t2_kompaniya(id),
  kadr_id            bigint not null references public.t2_kadr_mustaqil(id),
  kod                text   not null check (kod ~ '^[a-z_]{2,40}$'),
  nom                text   check (nom is null or length(btrim(nom)) between 2 and 120),
  olcham             text   check (olcham is null or length(olcham) <= 20),
  soni               integer not null check (soni between 1 and 100),
  berildi            date   not null,
  muddat_oy          integer check (muddat_oy is null or muddat_oy between 1 and 120),
  keyingi            date,
  imzo               boolean not null default false,
  operation_id       uuid   not null,
  yaratgan           bigint not null,
  yaratildi          timestamptz not null default clock_timestamp(),
  bekor              timestamptz,
  bekor_sabab        text   check (bekor_sabab is null or length(bekor_sabab) between 3 and 300),
  bekor_operation_id uuid,
  bekor_kim          bigint,
  check ((bekor is null) = (bekor_sabab is null)),
  check ((muddat_oy is null) = (keyingi is null))
);
create index if not exists t2_hse_siz_kadr_idx on public.t2_hse_siz (kompaniya_id, kadr_id, kod, berildi desc);

create table if not exists public.t2_hse_guvohnoma (
  id                 bigint generated always as identity primary key,
  kompaniya_id       bigint not null references public.t2_kompaniya(id),
  kadr_id            bigint not null references public.t2_kadr_mustaqil(id),
  tur                text   not null check (tur ~ '^[a-z_]{2,40}$'),
  raqam              text   check (raqam is null or length(btrim(raqam)) between 1 and 60),
  berilgan           date,
  amal_gacha         date,
  guruh              smallint check (guruh is null or guruh between 1 and 5),
  tashkilot          text   check (tashkilot is null or length(btrim(tashkilot)) between 2 and 200),
  operation_id       uuid   not null,
  yaratgan           bigint not null,
  yaratildi          timestamptz not null default clock_timestamp(),
  bekor              timestamptz,
  bekor_sabab        text   check (bekor_sabab is null or length(bekor_sabab) between 3 and 300),
  bekor_operation_id uuid,
  bekor_kim          bigint,
  check ((bekor is null) = (bekor_sabab is null)),
  check (amal_gacha is null or berilgan is null or amal_gacha >= berilgan),
  check ((tur = 'elektr_guruh') = (guruh is not null))
);
create index if not exists t2_hse_guvohnoma_kadr_idx on public.t2_hse_guvohnoma (kompaniya_id, kadr_id, tur);
create index if not exists t2_hse_guvohnoma_muddat_idx on public.t2_hse_guvohnoma (amal_gacha) where bekor is null and amal_gacha is not null;

create table if not exists public.t2_hse_hodisa (
  id               bigint generated always as identity primary key,
  kompaniya_id     bigint not null references public.t2_kompaniya(id),
  obyekt_id        bigint not null references public.t2_obyekt(id),
  raqam            text   not null check (length(btrim(raqam)) between 1 and 40),
  turi             text   not null check (turi in ('baxtsiz', 'yaqin_xavf', 'mikrotravma')),
  sana             date   not null,
  soat             text   check (soat is null or soat ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  joy              text   not null check (length(btrim(joy)) between 2 and 300),
  hodisa_turi      text   not null,
  ogirlik          text   check (ogirlik is null or ogirlik in ('yengil', 'ogir', 'olim', 'guruhli')),
  tavsif           text   check (tavsif is null or length(tavsif) <= 4000),
  jabrlanuvchilar  jsonb  not null default '[]'::jsonb check (jsonb_typeof(jabrlanuvchilar) = 'array' and jsonb_array_length(jabrlanuvchilar) <= 20),
  guvohlar         jsonb  not null default '[]'::jsonb check (jsonb_typeof(guvohlar) = 'array' and jsonb_array_length(guvohlar) <= 20),
  sabablar         jsonb  not null default '[]'::jsonb check (jsonb_typeof(sabablar) = 'array' and jsonb_array_length(sabablar) <= 20),
  sabab_izoh       text   check (sabab_izoh is null or length(sabab_izoh) <= 2000),
  buzilgan_talab   text   check (buzilgan_talab is null or length(buzilgan_talab) <= 2000),
  javobgarlar      jsonb  not null default '[]'::jsonb check (jsonb_typeof(javobgarlar) = 'array' and jsonb_array_length(javobgarlar) <= 20),
  komissiya        jsonb  not null default '[]'::jsonb check (jsonb_typeof(komissiya) = 'array' and jsonb_array_length(komissiya) <= 20),
  mast             boolean,
  uskuna           text   check (uskuna is null or length(uskuna) <= 500),
  holat            text   not null default 'tergov' check (holat in ('tergov', 'yopildi', 'bekor')),
  versiya          integer not null default 1,
  yopildi          timestamptz,
  bekor_sabab      text   check (bekor_sabab is null or length(bekor_sabab) between 3 and 300),
  operation_id     uuid   not null,
  yaratgan         bigint not null,
  yaratildi        timestamptz not null default clock_timestamp(),
  yangilandi       timestamptz not null default clock_timestamp(),
  check ((holat = 'bekor') = (bekor_sabab is not null)),
  unique (kompaniya_id, raqam)
);
create index if not exists t2_hse_hodisa_obyekt_idx on public.t2_hse_hodisa (kompaniya_id, obyekt_id, sana desc);

create table if not exists public.t2_hse_chora (
  id             bigint generated always as identity primary key,
  kompaniya_id   bigint not null references public.t2_kompaniya(id),
  obyekt_id      bigint references public.t2_obyekt(id),
  manba          text   not null check (manba in ('hodisa', 'naryad', 'tekshiruv')),
  hodisa_id      bigint references public.t2_hse_hodisa(id),
  naryad_id      bigint references public.t2_hse_naryad(id),
  matn           text   not null check (length(btrim(matn)) between 3 and 500),
  masul          text   not null check (length(btrim(masul)) between 2 and 120),
  masul_kadr_id  bigint references public.t2_kadr_mustaqil(id),
  muddat         date   not null,
  holat          text   not null default 'ochiq' check (holat in ('ochiq', 'bajarildi', 'bekor')),
  bajarildi_sana date,
  izoh           text   check (izoh is null or length(izoh) <= 500),
  yopgan         bigint,
  operation_id   uuid   not null,
  yaratgan       bigint not null,
  yaratildi      timestamptz not null default clock_timestamp(),
  yangilandi     timestamptz not null default clock_timestamp(),
  check ((manba = 'hodisa') = (hodisa_id is not null)),
  check (manba <> 'naryad' or naryad_id is not null),
  check ((holat = 'bajarildi') = (bajarildi_sana is not null))
);
create index if not exists t2_hse_chora_ochiq_idx on public.t2_hse_chora (kompaniya_id, obyekt_id, muddat) where holat = 'ochiq';
create index if not exists t2_hse_chora_hodisa_idx on public.t2_hse_chora (hodisa_id) where hodisa_id is not null;

do $$ declare t text; begin
  foreach t in array array['t2_hse_sozlama', 't2_hse_amal', 't2_hse_naryad', 't2_hse_naryad_azo', 't2_hse_siz', 't2_hse_guvohnoma', 't2_hse_hodisa', 't2_hse_chora'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;

-- 2. Katalog kodlari (TS: frontend/src/lib/hse/katalog.ts bilan BIR XIL — vitest SQL faylini o'qib solishtiradi) ---------------------------
create or replace function public._t2_hse_ish_turlari_v1() returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array['balandlik', 'olovli', 'qazish', 'yuk_kotarish', 'yopiq_joy', 'elektr', 'lep_zona', 'gaz_xavfli', 'demontaj', 'bosim_sinov', 'boshqa'] $$;
create or replace function public._t2_hse_guvohnoma_turlari_v1() returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array['mm_bilim', 'tibbiy', 'elektr_guruh', 'balandlik', 'yongin_minimum', 'yopiq_makon', 'stropalchi', 'kran_operator', 'payvandchi',
               'gaz_kesuvchi', 'ekskavator', 'traktor', 'haydovchi', 'bosim_idish', 'birinchi_yordam', 'havoza'] $$;
create or replace function public._t2_hse_siz_kodlari_v1() returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array['kaska', 'podshlemnik', 'kozoynak', 'shchitok', 'payvand_niqob', 'respirator', 'protivogaz', 'naushnik', 'quloq_tiqin',
               'kostyum_ip', 'kostyum_payvand', 'kostyum_qishki', 'jilet_signal', 'plash', 'etik_charm', 'etik_rezina', 'etik_qishki',
               'qolqop_kombi', 'qolqop_polimer', 'qolqop_payvand', 'qolqop_dielektrik', 'bot_dielektrik', 'privyaz', 'strop_amort', 'tizzalik', 'boshqa'] $$;
create or replace function public._t2_hse_hodisa_turlari_v1() returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array['yiqilish_balandlik', 'yiqilish_tekis', 'buyum_tushishi', 'konstruksiya_qulashi', 'tuproq_qulashi', 'mexanizm', 'transport',
               'elektr', 'harorat', 'kimyoviy', 'yongin_portlash', 'zorriqish', 'boshqa'] $$;
create or replace function public._t2_hse_sabablar_v1() returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array['nosoz_uskuna', 'konstruktiv', 'ish_joyi', 'tashkil_etish', 'oqitish_yoq', 'instruktaj_yoq', 'siz_berilmagan', 'siz_ishlatilmadi',
               'texnologiya', 'nazorat', 'ppr_yoq', 'naryad_yoq', 'intizom', 'mast', 'xavfli_harakat', 'tibbiy_yoq', 'ob_havo', 'boshqa'] $$;

-- Ish turi -> majburiy guvohnoma guruhlari (har ichki massiv: shulardan BIRI yetarli; 'tur:N' — guruh >= N).
create or replace function public._t2_hse_talab_v1(p_ish_turi text) returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select (case p_ish_turi
    when 'balandlik'    then '[["tibbiy"],["mm_bilim"],["balandlik"]]'
    when 'olovli'       then '[["tibbiy"],["mm_bilim"],["yongin_minimum"],["payvandchi","gaz_kesuvchi"]]'
    when 'yuk_kotarish' then '[["tibbiy"],["mm_bilim"],["stropalchi","kran_operator"]]'
    when 'yopiq_joy'    then '[["tibbiy"],["mm_bilim"],["yopiq_makon"]]'
    when 'elektr'       then '[["tibbiy"],["mm_bilim"],["elektr_guruh:2"]]'
    when 'lep_zona'     then '[["tibbiy"],["mm_bilim"],["elektr_guruh:2"]]'
    else '[["tibbiy"],["mm_bilim"]]' end)::jsonb $$;

create or replace function public._t2_hse_bugun_v1() returns date language sql stable set search_path = public, pg_temp as $$
  select (now() at time zone 'Asia/Tashkent')::date $$;

-- Eslatma chelagi (sof): muddatgacha 15..30 kun -> 30; 1..14 -> 14; 0 va o'tgan (30 kungacha) -> 0; aks holda null.
create or replace function public._t2_hse_muddat_chelak_v1(p_gacha date, p_bugun date) returns integer language sql immutable set search_path = public, pg_temp as $$
  select case when p_gacha is null or p_bugun is null then null
              when p_gacha - p_bugun between 15 and 30 then 30
              when p_gacha - p_bugun between 1 and 14 then 14
              when p_gacha - p_bugun between -30 and 0 then 0
              else null end $$;

-- 3. Ichki yordamchilar ---------------------------------------------------------------------------------------------------------------
create or replace function public._t2_hse_amal_bor_v1(p_kompaniya_id bigint, p_operation_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select a.natija || jsonb_build_object('takror', true) from public.t2_hse_amal a where a.kompaniya_id = p_kompaniya_id and a.operation_id = p_operation_id $$;

create or replace function public._t2_hse_amal_saqla_v1(p_kompaniya_id bigint, p_operation_id uuid, p_amal text, p_natija jsonb, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.t2_hse_amal (kompaniya_id, operation_id, amal, natija, actor_id) values (p_kompaniya_id, p_operation_id, p_amal, p_natija, p_actor_id);
  perform public.t2_audit_yoz(p_kompaniya_id, 'hse_' || p_amal, 'hse', p_obyekt_id, format('op=%s %s', p_operation_id, left(p_natija::text, 300)), 'actor:' || p_actor_id, null);
  return p_natija;
end $$;

create or replace function public._t2_hse_kadr_faol_v1(p_kompaniya_id bigint, p_kadr_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_kadr_mustaqil k where k.id = p_kadr_id and k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') <> 'bekor') $$;

create or replace function public._t2_hse_obyekt_bor_v1(p_kompaniya_id bigint, p_obyekt_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor') $$;

create or replace function public._t2_hse_matn_v1(p jsonb, k text, p_max integer) returns text language sql immutable set search_path = public, pg_temp as $$
  select nullif(left(btrim(coalesce(p ->> k, '')), p_max), '') $$;

-- Xavfsiz o'giruvchilar: noto'g'ri qiymat — null (istisno emas).
create or replace function public._t2_hse_butun_v1(p text) returns integer language sql immutable set search_path = public, pg_temp as $$
  select case when p ~ '^[0-9]{1,6}$' then p::integer end $$;
create or replace function public._t2_hse_sana_v1(p text) returns date language plpgsql immutable set search_path = public, pg_temp as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return p::date;
exception when others then return null;
end $$;

-- Odamlar massivi [{ism, lavozim?, kadr_id?, tashxis?, buzilish?}] -> tozalangan; ism 2..120 bo'lmasa — null (xato).
create or replace function public._t2_hse_odamlar_v1(p jsonb, p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare e jsonb; v jsonb := '[]'::jsonb; v_ism text; v_k bigint;
begin
  if p is null then return '[]'::jsonb; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 20 then return null; end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return null; end if;
    v_ism := btrim(coalesce(e ->> 'ism', ''));
    if length(v_ism) < 2 or length(v_ism) > 120 then return null; end if;
    v_k := case when coalesce(e ->> 'kadr_id', '') ~ '^[0-9]{1,15}$' then (e ->> 'kadr_id')::bigint end;
    if v_k is not null and not public._t2_hse_kadr_faol_v1(p_kompaniya_id, v_k) then return null; end if;
    v := v || jsonb_strip_nulls(jsonb_build_object('ism', v_ism, 'kadr_id', v_k, 'lavozim', public._t2_hse_matn_v1(e, 'lavozim', 120),
                                                   'tashxis', public._t2_hse_matn_v1(e, 'tashxis', 300), 'buzilish', public._t2_hse_matn_v1(e, 'buzilish', 500)));
  end loop;
  return v;
end $$;

-- Brigada a'zosi naryad muddati OXIRIGACHA (p_gacha) yaroqlimi: sabablar ro'yxati (bo'sh = yaroqli). TS: lib/hse/kengaytma.ts brigadaTekshir.
create or replace function public._t2_hse_brigada_tekshir_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_kadr_id bigint, p_ish_turi text, p_gacha date)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb := '[]'::jsonb; g jsonb; t text; v_tur text; v_min integer; v_ok boolean; v_eng date; v_eng_tur text; v_past integer; v_past_min integer;
  v_davr integer; v_asos date; v_keyingi date; c record;
begin
  if not exists (select 1 from public.t2_kadr_bog b join public.t2_kadr_mustaqil m on m.id = b.kadr_id
                  where b.kadr_id = p_kadr_id and b.obyekt_id = p_obyekt_id and b.holat = 'faol'
                    and m.kompaniya_id = p_kompaniya_id and coalesce(m.holat, 'faol') <> 'bekor') then
    return jsonb_build_array(jsonb_build_object('kod', 'OBYEKTDA_EMAS'));
  end if;
  if not exists (select 1 from public.t2_hr_hse_instruktaj h where h.kompaniya_id = p_kompaniya_id and h.kadr_id = p_kadr_id and h.tur = 'kirish' and h.bekor is null) then
    v := v || jsonb_build_object('kod', 'KIRISH_YOQ');
  end if;
  if not exists (select 1 from public.t2_hr_hse_instruktaj h where h.kompaniya_id = p_kompaniya_id and h.kadr_id = p_kadr_id and h.obyekt_id = p_obyekt_id
                    and h.tur = 'birlamchi' and h.bekor is null) then
    v := v || jsonb_build_object('kod', 'BIRLAMCHI_YOQ');
  end if;
  select s.takroriy_davr_oy into v_davr from public.t2_hse_sozlama s where s.kompaniya_id = p_kompaniya_id;
  if v_davr is not null then
    select max(h.sana) into v_asos from public.t2_hr_hse_instruktaj h
     where h.kompaniya_id = p_kompaniya_id and h.kadr_id = p_kadr_id and h.bekor is null and h.tur in ('birlamchi', 'takroriy');
    if v_asos is not null then
      v_keyingi := (v_asos + make_interval(months => v_davr))::date;
      if v_keyingi < p_gacha then v := v || jsonb_build_object('kod', 'TAKRORIY_TUGAYDI', 'sana', v_keyingi); end if;
    end if;
  end if;
  for g in select value from jsonb_array_elements(public._t2_hse_talab_v1(p_ish_turi)) loop
    v_ok := false; v_eng := null; v_eng_tur := null; v_past := null; v_past_min := null;
    for t in select value from jsonb_array_elements_text(g) loop
      v_tur := split_part(t, ':', 1);
      v_min := nullif(split_part(t, ':', 2), '')::integer;
      for c in select x.amal_gacha, x.guruh from public.t2_hse_guvohnoma x
                where x.kompaniya_id = p_kompaniya_id and x.kadr_id = p_kadr_id and x.tur = v_tur and x.bekor is null loop
        if v_min is not null and coalesce(c.guruh, 0) < v_min then
          v_past := greatest(coalesce(v_past, 0), coalesce(c.guruh, 0)); v_past_min := v_min; continue;
        end if;
        if c.amal_gacha is null or c.amal_gacha >= p_gacha then v_ok := true;
        elsif v_eng is null or c.amal_gacha > v_eng then v_eng := c.amal_gacha; v_eng_tur := v_tur; end if;
      end loop;
    end loop;
    if not v_ok then
      if v_eng is not null then v := v || jsonb_build_object('kod', 'GUVOHNOMA_TUGAYDI', 'tur', v_eng_tur, 'sana', v_eng);
      elsif v_past is not null then v := v || jsonb_build_object('kod', 'GURUH_PAST', 'tur', 'elektr_guruh', 'guruh', v_past, 'kerak', v_past_min);
      else v := v || jsonb_build_object('kod', 'GUVOHNOMA_YOQ', 'turlar', g); end if;
    end if;
  end loop;
  return v;
end $$;

-- Ro'yxatdagi har kadr uchun tekshiruv; rad etilganlar [{kadr_id, sabablar}].
create or replace function public._t2_hse_brigada_rad_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_kadr_ids bigint[], p_ish_turi text, p_gacha date)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('kadr_id', k, 'sabablar', s) order by k), '[]'::jsonb)
    from (select k, public._t2_hse_brigada_tekshir_v1(p_kompaniya_id, p_obyekt_id, k, p_ish_turi, p_gacha) s from unnest(p_kadr_ids) k) x
   where jsonb_array_length(s) > 0 $$;

-- Naryad xavfsizlik choralari: [{kod?, matn, bajarildi}] -> tozalangan yoki null.
create or replace function public._t2_hse_choralar_v1(p jsonb) returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare e jsonb; v jsonb := '[]'::jsonb; v_m text;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) < 1 or jsonb_array_length(p) > 40 then return null; end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return null; end if;
    v_m := btrim(coalesce(e ->> 'matn', ''));
    if length(v_m) < 2 or length(v_m) > 300 then return null; end if;
    v := v || jsonb_strip_nulls(jsonb_build_object('kod', case when coalesce(e ->> 'kod', '') ~ '^[a-z0-9_]{2,40}$' then e ->> 'kod' end,
                                                   'matn', v_m, 'bajarildi', case when jsonb_typeof(e -> 'bajarildi') = 'boolean' then (e ->> 'bajarildi')::boolean else false end));
  end loop;
  return v;
end $$;

-- 4. O'qish ---------------------------------------------------------------------------------------------------------------------------
-- p_qism = 'choralar': faqat choralar (yagona kamchilik ro'yxati uchun yengil o'qish). 'hammasi': HSE muhandisi ekrani uchun to'liq ma'lumot.
create or replace function public.t2_hse_kengaytma_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null, p_qism text default 'hammasi')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_bugun date := public._t2_hse_bugun_v1(); v_oy date; v_kun text; v_kadr bigint[]; v_choralar jsonb;
begin
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.read', 'hr.read']);
  if p_qism is null or p_qism not in ('hammasi', 'choralar') then return jsonb_build_object('ok', false, 'code', 'QISM_NOTOGRI'); end if;
  if p_obyekt_id is not null and not public._t2_hse_obyekt_bor_v1(p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  v_oy := date_trunc('month', v_bugun)::date; v_kun := extract(day from v_bugun)::integer::text;

  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'obyekt_id', c.obyekt_id, 'manba', c.manba, 'hodisa_id', c.hodisa_id, 'naryad_id', c.naryad_id,
           'matn', c.matn, 'masul', c.masul, 'masul_kadr_id', c.masul_kadr_id, 'muddat', c.muddat, 'holat', c.holat, 'bajarildi_sana', c.bajarildi_sana,
           'izoh', c.izoh, 'yaratildi', c.yaratildi) order by c.muddat, c.id), '[]'::jsonb)
    into v_choralar
    from (select * from public.t2_hse_chora x
           where x.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or x.obyekt_id = p_obyekt_id)
             and (x.holat = 'ochiq' or x.yangilandi > now() - interval '180 days')
           order by x.muddat, x.id limit 500) c;
  if p_qism = 'choralar' then return jsonb_build_object('ok', true, 'bugun', v_bugun, 'choralar', v_choralar); end if;

  select coalesce(array_agg(id order by ism_sharif, id), '{}') into v_kadr from (
    select k.id, k.ism_sharif from public.t2_kadr_mustaqil k
     where k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') <> 'bekor'
       and (p_obyekt_id is null or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = k.id and b.obyekt_id = p_obyekt_id and b.holat = 'faol'))
     order by k.ism_sharif, k.id limit 3000) z;

  return jsonb_build_object('ok', true, 'bugun', v_bugun,
    'sozlama', jsonb_build_object('takroriy_davr_oy', (select s.takroriy_davr_oy from public.t2_hse_sozlama s where s.kompaniya_id = p_kompaniya_id)),
    'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.nom)
                             from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'), '[]'::jsonb),
    'odamlar', coalesce((select jsonb_agg(jsonb_build_object('kadr_id', k.id, 'ism', k.ism_sharif, 'lavozim', k.lavozim,
                            'obyektlar', coalesce((select jsonb_agg(b.obyekt_id order by b.obyekt_id) from public.t2_kadr_bog b where b.kadr_id = k.id and b.holat = 'faol'), '[]'::jsonb))
                          order by k.ism_sharif, k.id)
                           from public.t2_kadr_mustaqil k where k.id = any (v_kadr)), '[]'::jsonb),
    -- Bugun tabelda «K» (keldi) belgilangan odamlar: tabel kalitlari '1'..'31' (eski yozuvlarda '01'..'09' ham bo'lishi mumkin).
    'keldi', coalesce((select jsonb_agg(t.kadr_id order by t.kadr_id) from public.t2_hr_tabel t
                        where t.kompaniya_id = p_kompaniya_id and t.oy = v_oy and t.kadr_id = any (v_kadr)
                          and coalesce(t.kunlar ->> v_kun, t.kunlar ->> lpad(v_kun, 2, '0')) = 'K'), '[]'::jsonb),
    'tabel_bor', exists (select 1 from public.t2_hr_tabel t where t.kompaniya_id = p_kompaniya_id and t.oy = v_oy
                           and (t.kunlar ? v_kun or t.kunlar ? lpad(v_kun, 2, '0'))),
    'instruktaj', coalesce((select jsonb_agg(jsonb_build_object('kadr_id', h.kadr_id, 'tur', h.tur, 'obyekt_id', h.obyekt_id, 'sana', h.sana) order by h.kadr_id, h.tur, h.obyekt_id)
                              from (select x.kadr_id, x.tur, x.obyekt_id, max(x.sana) sana from public.t2_hr_hse_instruktaj x
                                     where x.kompaniya_id = p_kompaniya_id and x.kadr_id = any (v_kadr) and x.bekor is null group by 1, 2, 3) h), '[]'::jsonb),
    'guvohnomalar', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'kadr_id', g.kadr_id, 'tur', g.tur, 'raqam', g.raqam, 'berilgan', g.berilgan,
                                'amal_gacha', g.amal_gacha, 'guruh', g.guruh, 'tashkilot', g.tashkilot, 'bekor', g.bekor is not null) order by g.kadr_id, g.tur, g.amal_gacha nulls last, g.id)
                                from (select * from public.t2_hse_guvohnoma x where x.kompaniya_id = p_kompaniya_id and x.kadr_id = any (v_kadr) order by x.id desc limit 5000) g), '[]'::jsonb),
    'siz', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'kadr_id', s.kadr_id, 'kod', s.kod, 'nom', s.nom, 'olcham', s.olcham, 'soni', s.soni,
                       'berildi', s.berildi, 'muddat_oy', s.muddat_oy, 'keyingi', s.keyingi, 'imzo', s.imzo, 'bekor', s.bekor is not null) order by s.kadr_id, s.kod, s.berildi, s.id)
                       from (select * from public.t2_hse_siz x where x.kompaniya_id = p_kompaniya_id and x.kadr_id = any (v_kadr) order by x.id desc limit 5000) s), '[]'::jsonb),
    'naryadlar', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'obyekt_id', n.obyekt_id, 'raqam', n.raqam, 'ish_turi', n.ish_turi, 'ish_nomi', n.ish_nomi,
                             'ish_joyi', n.ish_joyi, 'xavf', n.xavf, 'dan', n.dan, 'gacha', n.gacha, 'beruvchi', n.beruvchi, 'rahbar', n.rahbar,
                             'ishlab_chiqaruvchi', n.ishlab_chiqaruvchi, 'choralar', n.choralar, 'uzaytirish', n.uzaytirish, 'holat', n.holat,
                             'yopildi', n.yopildi, 'yopish_izoh', n.yopish_izoh, 'versiya', n.versiya,
                             'azolar', coalesce((select jsonb_agg(jsonb_build_object('kadr_id', a.kadr_id, 'faol', a.chiqdi is null) order by a.id)
                                                   from public.t2_hse_naryad_azo a where a.naryad_id = n.id), '[]'::jsonb)) order by n.dan desc, n.id desc)
                             from (select * from public.t2_hse_naryad x where x.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or x.obyekt_id = p_obyekt_id)
                                     and (x.holat = 'ochiq' or x.yangilandi > now() - interval '90 days') order by x.id desc limit 300) n), '[]'::jsonb),
    'hodisalar', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'obyekt_id', h.obyekt_id, 'raqam', h.raqam, 'turi', h.turi, 'sana', h.sana, 'soat', h.soat,
                             'joy', h.joy, 'hodisa_turi', h.hodisa_turi, 'ogirlik', h.ogirlik, 'tavsif', h.tavsif, 'jabrlanuvchilar', h.jabrlanuvchilar,
                             'guvohlar', h.guvohlar, 'sabablar', h.sabablar, 'sabab_izoh', h.sabab_izoh, 'buzilgan_talab', h.buzilgan_talab,
                             'javobgarlar', h.javobgarlar, 'komissiya', h.komissiya, 'mast', h.mast, 'uskuna', h.uskuna, 'holat', h.holat, 'versiya', h.versiya)
                           order by h.sana desc, h.id desc)
                             from (select * from public.t2_hse_hodisa x where x.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or x.obyekt_id = p_obyekt_id)
                                    order by x.sana desc, x.id desc limit 200) h), '[]'::jsonb),
    'choralar', v_choralar);
end $$;

-- 5. Sozlama: takroriy instruktaj davri (oy) — avval brauzerda edi, endi kompaniya darajasida (bir marta kiritiladi) ---------------------------
create or replace function public.t2_hse_sozlama_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_takroriy_davr_oy integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if p_takroriy_davr_oy is not null and (p_takroriy_davr_oy < 1 or p_takroriy_davr_oy > 60) then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  insert into public.t2_hse_sozlama (kompaniya_id, takroriy_davr_oy, operation_id, yangilagan) values (p_kompaniya_id, p_takroriy_davr_oy, p_operation_id, p_actor_id)
  on conflict (kompaniya_id) do update set takroriy_davr_oy = excluded.takroriy_davr_oy, operation_id = excluded.operation_id,
    yangilagan = excluded.yangilagan, yangilandi = clock_timestamp();
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'sozlama', jsonb_build_object('ok', true, 'takroriy_davr_oy', p_takroriy_davr_oy), p_actor_id, null);
end $$;

-- 6. Naryad-dopusk: ochish ----------------------------------------------------------------------------------------------------------
create or replace function public.t2_hse_naryad_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_ish_turi text, p_ish_nomi text, p_ish_joyi text, p_xavf text,
  p_dan date, p_gacha date, p_beruvchi text, p_rahbar text, p_ishlab_chiqaruvchi text, p_choralar jsonb, p_kadr_ids bigint[], p_raqam text default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; v_ids bigint[]; v_ch jsonb; v_rad jsonb; v_raqam text := nullif(btrim(coalesce(p_raqam, '')), ''); v_n integer; v_id bigint;
  v_bugun date := public._t2_hse_bugun_v1();
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if p_ish_turi is null or not (p_ish_turi = any (public._t2_hse_ish_turlari_v1())) then return jsonb_build_object('ok', false, 'code', 'ISH_TURI_NOTOGRI'); end if;
  if length(btrim(coalesce(p_ish_nomi, ''))) not between 3 and 300 then return jsonb_build_object('ok', false, 'code', 'ISH_NOMI_KERAK'); end if;
  if length(btrim(coalesce(p_ish_joyi, ''))) not between 2 and 300 then return jsonb_build_object('ok', false, 'code', 'ISH_JOYI_KERAK'); end if;
  if p_xavf is not null and length(p_xavf) > 1000 then return jsonb_build_object('ok', false, 'code', 'XAVF_UZUN'); end if;
  if p_dan is null or p_gacha is null or p_gacha < p_dan then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if p_gacha > p_dan + 14 then return jsonb_build_object('ok', false, 'code', 'MUDDAT_15_KUN'); end if;
  if p_gacha < v_bugun then return jsonb_build_object('ok', false, 'code', 'MUDDAT_OTGAN'); end if;
  if length(btrim(coalesce(p_beruvchi, ''))) not between 2 and 120 or length(btrim(coalesce(p_rahbar, ''))) not between 2 and 120
     or length(btrim(coalesce(p_ishlab_chiqaruvchi, ''))) not between 2 and 120 then
    return jsonb_build_object('ok', false, 'code', 'MASULLAR_KERAK');
  end if;
  v_ch := public._t2_hse_choralar_v1(p_choralar);
  if v_ch is null then return jsonb_build_object('ok', false, 'code', 'CHORALAR_KERAK'); end if;
  if v_raqam is not null and length(v_raqam) > 40 then return jsonb_build_object('ok', false, 'code', 'RAQAM_UZUN'); end if;
  if not public._t2_hse_obyekt_bor_v1(p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(coalesce(p_kadr_ids, '{}')) x where x is not null;
  if coalesce(array_length(v_ids, 1), 0) < 1 or array_length(v_ids, 1) > 50 then return jsonb_build_object('ok', false, 'code', 'BRIGADA_KERAK'); end if;
  v_rad := public._t2_hse_brigada_rad_v1(p_kompaniya_id, p_obyekt_id, v_ids, p_ish_turi, p_gacha);
  if jsonb_array_length(v_rad) > 0 then return jsonb_build_object('ok', false, 'code', 'BRIGADA_TEKSHIRUV', 'rad', v_rad); end if;
  perform pg_advisory_xact_lock(hashtextextended('hse-naryad-raqam:' || p_kompaniya_id::text, 0));
  if v_raqam is null then
    select count(*) into v_n from public.t2_hse_naryad where kompaniya_id = p_kompaniya_id and raqam like 'НД-' || to_char(p_dan, 'YYYY') || '-%';
    loop
      v_n := v_n + 1; v_raqam := 'НД-' || to_char(p_dan, 'YYYY') || '-' || lpad(v_n::text, 3, '0');
      exit when not exists (select 1 from public.t2_hse_naryad where kompaniya_id = p_kompaniya_id and raqam = v_raqam);
    end loop;
  elsif exists (select 1 from public.t2_hse_naryad where kompaniya_id = p_kompaniya_id and raqam = v_raqam) then
    return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND');
  end if;
  insert into public.t2_hse_naryad (kompaniya_id, obyekt_id, raqam, ish_turi, ish_nomi, ish_joyi, xavf, dan, gacha, beruvchi, rahbar, ishlab_chiqaruvchi,
                                    choralar, operation_id, yaratgan)
  values (p_kompaniya_id, p_obyekt_id, v_raqam, p_ish_turi, btrim(p_ish_nomi), btrim(p_ish_joyi), nullif(btrim(coalesce(p_xavf, '')), ''), p_dan, p_gacha,
          btrim(p_beruvchi), btrim(p_rahbar), btrim(p_ishlab_chiqaruvchi), v_ch, p_operation_id, p_actor_id)
  returning id into v_id;
  insert into public.t2_hse_naryad_azo (naryad_id, kompaniya_id, kadr_id, qoshgan) select v_id, p_kompaniya_id, k, p_actor_id from unnest(v_ids) k;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'naryad_yoz',
    jsonb_build_object('ok', true, 'id', v_id, 'raqam', v_raqam, 'soni', array_length(v_ids, 1)), p_actor_id, p_obyekt_id);
end $$;

-- 7. Naryad-dopusk: uzaytirish / yopish / bekor / a'zo qo'shish-chiqarish / choralarni belgilash ---------------------------------------------
create or replace function public.t2_hse_naryad_amal_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_id bigint, p_amal text,
  p_gacha date default null, p_izoh text default null, p_kadr_ids bigint[] default null, p_bajarildi boolean[] default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; n public.t2_hse_naryad%rowtype; v_iz text := nullif(btrim(coalesce(p_izoh, '')), ''); v_ids bigint[]; v_rad jsonb; v_ch jsonb; i integer; v_soni integer := 0;
  v_bugun date := public._t2_hse_bugun_v1();
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if p_amal is null or p_amal not in ('uzaytir', 'yop', 'bekor', 'azo_qosh', 'azo_chiqar', 'chora') then return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI'); end if;
  select * into n from public.t2_hse_naryad where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NARYAD_YOQ'); end if;
  if n.holat <> 'ochiq' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', n.holat); end if;
  if v_iz is not null and length(v_iz) > 300 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(coalesce(p_kadr_ids, '{}')) x where x is not null;

  if p_amal = 'uzaytir' then
    if jsonb_array_length(n.uzaytirish) >= 1 then return jsonb_build_object('ok', false, 'code', 'UZAYTIRISH_BIR_MARTA'); end if;
    if p_gacha is null or p_gacha <= n.gacha then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
    if p_gacha > n.gacha + 15 then return jsonb_build_object('ok', false, 'code', 'UZAYTIRISH_15_KUN'); end if;
    if v_iz is null or length(v_iz) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    select coalesce(array_agg(a.kadr_id), '{}') into v_ids from public.t2_hse_naryad_azo a where a.naryad_id = n.id and a.chiqdi is null;
    v_rad := public._t2_hse_brigada_rad_v1(p_kompaniya_id, n.obyekt_id, v_ids, n.ish_turi, p_gacha);
    if jsonb_array_length(v_rad) > 0 then return jsonb_build_object('ok', false, 'code', 'BRIGADA_TEKSHIRUV', 'rad', v_rad); end if;
    update public.t2_hse_naryad set uzaytirish = uzaytirish || jsonb_build_object('eski', n.gacha, 'yangi', p_gacha, 'sabab', v_iz, 'kim', p_actor_id, 'vaqt', clock_timestamp()),
      gacha = p_gacha, versiya = versiya + 1, yangilandi = clock_timestamp() where id = n.id;
  elsif p_amal = 'yop' then
    update public.t2_hse_naryad set holat = 'yopilgan', yopildi = clock_timestamp(), yopish_izoh = v_iz, yopgan = p_actor_id, versiya = versiya + 1, yangilandi = clock_timestamp() where id = n.id;
  elsif p_amal = 'bekor' then
    if v_iz is null or length(v_iz) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    update public.t2_hse_naryad set holat = 'bekor', yopildi = clock_timestamp(), yopish_izoh = v_iz, yopgan = p_actor_id, versiya = versiya + 1, yangilandi = clock_timestamp() where id = n.id;
  elsif p_amal = 'azo_qosh' then
    if coalesce(array_length(v_ids, 1), 0) < 1 or array_length(v_ids, 1) > 50 then return jsonb_build_object('ok', false, 'code', 'BRIGADA_KERAK'); end if;
    if n.gacha < v_bugun then return jsonb_build_object('ok', false, 'code', 'MUDDAT_OTGAN'); end if;
    v_rad := public._t2_hse_brigada_rad_v1(p_kompaniya_id, n.obyekt_id, v_ids, n.ish_turi, n.gacha);
    if jsonb_array_length(v_rad) > 0 then return jsonb_build_object('ok', false, 'code', 'BRIGADA_TEKSHIRUV', 'rad', v_rad); end if;
    insert into public.t2_hse_naryad_azo (naryad_id, kompaniya_id, kadr_id, qoshgan)
      select n.id, p_kompaniya_id, k, p_actor_id from unnest(v_ids) k
       where not exists (select 1 from public.t2_hse_naryad_azo a where a.naryad_id = n.id and a.kadr_id = k and a.chiqdi is null);
    get diagnostics v_soni = row_count;
    update public.t2_hse_naryad set versiya = versiya + 1, yangilandi = clock_timestamp() where id = n.id;
  elsif p_amal = 'azo_chiqar' then
    if coalesce(array_length(v_ids, 1), 0) < 1 then return jsonb_build_object('ok', false, 'code', 'BRIGADA_KERAK'); end if;
    -- Brigadada kamida bitta odam qolishi kerak (bo'sh naryad o'rniga uni yoping yoki bekor qiling).
    if not exists (select 1 from public.t2_hse_naryad_azo a where a.naryad_id = n.id and a.chiqdi is null and not (a.kadr_id = any (v_ids))) then
      return jsonb_build_object('ok', false, 'code', 'BRIGADA_BOSH');
    end if;
    update public.t2_hse_naryad_azo set chiqdi = clock_timestamp(), chiqardi = p_actor_id where naryad_id = n.id and kadr_id = any (v_ids) and chiqdi is null;
    get diagnostics v_soni = row_count;
    update public.t2_hse_naryad set versiya = versiya + 1, yangilandi = clock_timestamp() where id = n.id;
  else -- chora
    if p_bajarildi is null or coalesce(array_length(p_bajarildi, 1), 0) <> jsonb_array_length(n.choralar) then return jsonb_build_object('ok', false, 'code', 'CHORALAR_SONI'); end if;
    v_ch := '[]'::jsonb;
    for i in 0 .. jsonb_array_length(n.choralar) - 1 loop
      v_ch := v_ch || jsonb_set(n.choralar -> i, '{bajarildi}', to_jsonb(coalesce(p_bajarildi[i + 1], false)));
    end loop;
    update public.t2_hse_naryad set choralar = v_ch, versiya = versiya + 1, yangilandi = clock_timestamp() where id = n.id;
  end if;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'naryad_' || p_amal,
    jsonb_build_object('ok', true, 'id', n.id, 'amal', p_amal, 'soni', v_soni), p_actor_id, n.obyekt_id);
end $$;

-- 8. СИЗ berish kartochkasi: bitta odamga bir operatsiyada bir nechta buyum -------------------------------------------------------------
create or replace function public.t2_hse_siz_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_kadr_id bigint, p_berildi date,
  p_qatorlar jsonb, p_imzo boolean) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; e jsonb; v_kod text; v_nom text; v_ol text; v_soni integer; v_oy integer; v_n integer := 0; v_bugun date := public._t2_hse_bugun_v1();
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if not public._t2_hse_kadr_faol_v1(p_kompaniya_id, p_kadr_id) then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
  if p_berildi is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  if p_berildi > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAK'); end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) < 1 or jsonb_array_length(p_qatorlar) > 30 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_KERAK');
  end if;
  for e in select value from jsonb_array_elements(p_qatorlar) loop
    if jsonb_typeof(e) <> 'object' then return jsonb_build_object('ok', false, 'code', 'QATOR_NOTOGRI'); end if;
    v_kod := e ->> 'kod';
    if v_kod is null or not (v_kod = any (public._t2_hse_siz_kodlari_v1())) then return jsonb_build_object('ok', false, 'code', 'SIZ_KOD_NOTOGRI'); end if;
    v_nom := public._t2_hse_matn_v1(e, 'nom', 120);
    if v_kod = 'boshqa' and (v_nom is null or length(v_nom) < 2) then return jsonb_build_object('ok', false, 'code', 'SIZ_NOM_KERAK'); end if;
    v_ol := public._t2_hse_matn_v1(e, 'olcham', 20);
    v_soni := public._t2_hse_butun_v1(e ->> 'soni');
    if v_soni is null or v_soni not between 1 and 100 then return jsonb_build_object('ok', false, 'code', 'SONI_NOTOGRI'); end if;
    v_oy := public._t2_hse_butun_v1(e ->> 'muddat_oy');
    if e ->> 'muddat_oy' is not null and (v_oy is null or v_oy not between 1 and 120) then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  end loop;
  for e in select value from jsonb_array_elements(p_qatorlar) loop
    v_oy := public._t2_hse_butun_v1(e ->> 'muddat_oy');
    insert into public.t2_hse_siz (kompaniya_id, kadr_id, kod, nom, olcham, soni, berildi, muddat_oy, keyingi, imzo, operation_id, yaratgan)
    values (p_kompaniya_id, p_kadr_id, e ->> 'kod', public._t2_hse_matn_v1(e, 'nom', 120), public._t2_hse_matn_v1(e, 'olcham', 20), public._t2_hse_butun_v1(e ->> 'soni'),
            p_berildi, v_oy, case when v_oy is null then null else (p_berildi + make_interval(months => v_oy))::date end, coalesce(p_imzo, false), p_operation_id, p_actor_id);
    v_n := v_n + 1;
  end loop;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'siz_yoz', jsonb_build_object('ok', true, 'soni', v_n), p_actor_id, null);
end $$;

-- 9. Guvohnoma / attestatsiya / tibbiy ko'rik ---------------------------------------------------------------------------------------------
create or replace function public.t2_hse_guvohnoma_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_kadr_id bigint, p_tur text,
  p_raqam text, p_berilgan date, p_amal_gacha date, p_guruh integer, p_tashkilot text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; v_id bigint; v_r text := nullif(btrim(coalesce(p_raqam, '')), ''); v_t text := nullif(btrim(coalesce(p_tashkilot, '')), ''); v_bugun date := public._t2_hse_bugun_v1();
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if not public._t2_hse_kadr_faol_v1(p_kompaniya_id, p_kadr_id) then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
  if p_tur is null or not (p_tur = any (public._t2_hse_guvohnoma_turlari_v1())) then return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if (p_tur = 'elektr_guruh') <> (p_guruh is not null) or (p_guruh is not null and p_guruh not between 1 and 5) then return jsonb_build_object('ok', false, 'code', 'GURUH_NOTOGRI'); end if;
  if p_tur in ('tibbiy', 'mm_bilim', 'elektr_guruh') and p_amal_gacha is null then return jsonb_build_object('ok', false, 'code', 'MUDDAT_KERAK'); end if;
  if p_berilgan is not null and p_berilgan > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAK'); end if;
  if p_berilgan is not null and p_amal_gacha is not null and p_amal_gacha < p_berilgan then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if v_r is not null and length(v_r) > 60 then return jsonb_build_object('ok', false, 'code', 'RAQAM_UZUN'); end if;
  if v_t is not null and length(v_t) not between 2 and 200 then return jsonb_build_object('ok', false, 'code', 'TASHKILOT_NOTOGRI'); end if;
  insert into public.t2_hse_guvohnoma (kompaniya_id, kadr_id, tur, raqam, berilgan, amal_gacha, guruh, tashkilot, operation_id, yaratgan)
  values (p_kompaniya_id, p_kadr_id, p_tur, v_r, p_berilgan, p_amal_gacha, p_guruh, v_t, p_operation_id, p_actor_id) returning id into v_id;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'guvohnoma_yoz', jsonb_build_object('ok', true, 'id', v_id), p_actor_id, null);
end $$;

-- 10. Hodisa (N-1 tuzilmasi): yaratish yoki tergov davomida yangilash (versiya bilan), yopish ------------------------------------------------
create or replace function public.t2_hse_hodisa_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_id bigint, p_kutilgan_versiya integer, p_hodisa jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; h public.t2_hse_hodisa%rowtype; p jsonb := coalesce(p_hodisa, '{}'::jsonb); v_ob bigint; v_turi text; v_sana date; v_soat text; v_joy text;
  v_ht text; v_og text; v_jab jsonb; v_guv jsonb; v_jav jsonb; v_kom jsonb; v_sab jsonb; v_holat text; v_mast boolean; v_id bigint; v_raqam text; v_n integer;
  v_bugun date := public._t2_hse_bugun_v1(); s text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if jsonb_typeof(p) <> 'object' then return jsonb_build_object('ok', false, 'code', 'HODISA_NOTOGRI'); end if;
  if p_id is not null then
    select * into h from public.t2_hse_hodisa where id = p_id and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'HODISA_YOQ'); end if;
    if h.holat <> 'tergov' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', h.holat); end if;
    if p_kutilgan_versiya is distinct from h.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', h.versiya); end if;
  end if;
  v_ob := case when coalesce(p ->> 'obyekt_id', '') ~ '^[0-9]{1,15}$' then (p ->> 'obyekt_id')::bigint end;
  if v_ob is null or not public._t2_hse_obyekt_bor_v1(p_kompaniya_id, v_ob) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  v_turi := p ->> 'turi';
  if v_turi is null or v_turi not in ('baxtsiz', 'yaqin_xavf', 'mikrotravma') then return jsonb_build_object('ok', false, 'code', 'TURI_NOTOGRI'); end if;
  if p_id is not null and v_turi <> h.turi then return jsonb_build_object('ok', false, 'code', 'TURI_OZGARMAYDI'); end if;
  v_sana := public._t2_hse_sana_v1(p ->> 'sana');
  if v_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  if v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAK'); end if;
  v_soat := nullif(btrim(coalesce(p ->> 'soat', '')), '');
  if v_soat is not null and v_soat !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
  v_joy := public._t2_hse_matn_v1(p, 'joy', 300);
  if v_joy is null or length(v_joy) < 2 then return jsonb_build_object('ok', false, 'code', 'JOY_KERAK'); end if;
  v_ht := p ->> 'hodisa_turi';
  if v_ht is null or not (v_ht = any (public._t2_hse_hodisa_turlari_v1())) then return jsonb_build_object('ok', false, 'code', 'HODISA_TURI_NOTOGRI'); end if;
  v_og := nullif(p ->> 'ogirlik', '');
  if v_og is not null and v_og not in ('yengil', 'ogir', 'olim', 'guruhli') then return jsonb_build_object('ok', false, 'code', 'OGIRLIK_NOTOGRI'); end if;
  if v_turi <> 'baxtsiz' then v_og := null; end if;
  v_jab := public._t2_hse_odamlar_v1(p -> 'jabrlanuvchilar', p_kompaniya_id);
  v_guv := public._t2_hse_odamlar_v1(p -> 'guvohlar', p_kompaniya_id);
  v_jav := public._t2_hse_odamlar_v1(p -> 'javobgarlar', p_kompaniya_id);
  v_kom := public._t2_hse_odamlar_v1(p -> 'komissiya', p_kompaniya_id);
  if v_jab is null or v_guv is null or v_jav is null or v_kom is null then return jsonb_build_object('ok', false, 'code', 'ODAMLAR_NOTOGRI'); end if;
  v_sab := coalesce(p -> 'sabablar', '[]'::jsonb);
  if jsonb_typeof(v_sab) <> 'array' or jsonb_array_length(v_sab) > 20 then return jsonb_build_object('ok', false, 'code', 'SABAB_NOTOGRI'); end if;
  for s in select value from jsonb_array_elements_text(v_sab) loop
    if not (s = any (public._t2_hse_sabablar_v1())) then return jsonb_build_object('ok', false, 'code', 'SABAB_NOTOGRI'); end if;
  end loop;
  select coalesce(jsonb_agg(distinct x), '[]'::jsonb) into v_sab from jsonb_array_elements_text(v_sab) x;
  if coalesce(p ->> 'tavsif', '') <> '' and length(p ->> 'tavsif') > 4000 then return jsonb_build_object('ok', false, 'code', 'TAVSIF_UZUN'); end if;
  v_mast := case when jsonb_typeof(p -> 'mast') = 'boolean' then (p ->> 'mast')::boolean end;
  v_holat := coalesce(nullif(p ->> 'holat', ''), 'tergov');
  if v_holat not in ('tergov', 'yopildi') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if v_turi = 'baxtsiz' and jsonb_array_length(v_jab) < 1 then return jsonb_build_object('ok', false, 'code', 'JABRLANUVCHI_KERAK'); end if;
  if v_holat = 'yopildi' then
    -- Akt yopilishi: holat tavsifi, kamida bitta sabab, kamida bitta chora; baxtsiz hodisada — og'irlik va kamida 3 kishilik komissiya.
    if length(btrim(coalesce(p ->> 'tavsif', ''))) < 10 then return jsonb_build_object('ok', false, 'code', 'YOPISH_TAVSIF_KERAK'); end if;
    if jsonb_array_length(v_sab) < 1 then return jsonb_build_object('ok', false, 'code', 'YOPISH_SABAB_KERAK'); end if;
    if p_id is null or not exists (select 1 from public.t2_hse_chora c where c.hodisa_id = p_id and c.holat <> 'bekor') then
      return jsonb_build_object('ok', false, 'code', 'YOPISH_CHORA_KERAK');
    end if;
    if v_turi = 'baxtsiz' and (v_og is null or jsonb_array_length(v_kom) < 3) then return jsonb_build_object('ok', false, 'code', 'YOPISH_KOMISSIYA_KERAK'); end if;
  end if;
  if p_id is null then
    perform pg_advisory_xact_lock(hashtextextended('hse-hodisa-raqam:' || p_kompaniya_id::text, 0));
    select count(*) into v_n from public.t2_hse_hodisa where kompaniya_id = p_kompaniya_id and raqam like (case when v_turi = 'baxtsiz' then 'Н1-' else 'ПР-' end) || to_char(v_sana, 'YYYY') || '-%';
    loop
      v_n := v_n + 1; v_raqam := (case when v_turi = 'baxtsiz' then 'Н1-' else 'ПР-' end) || to_char(v_sana, 'YYYY') || '-' || lpad(v_n::text, 3, '0');
      exit when not exists (select 1 from public.t2_hse_hodisa where kompaniya_id = p_kompaniya_id and raqam = v_raqam);
    end loop;
    insert into public.t2_hse_hodisa (kompaniya_id, obyekt_id, raqam, turi, sana, soat, joy, hodisa_turi, ogirlik, tavsif, jabrlanuvchilar, guvohlar, sabablar,
                                      sabab_izoh, buzilgan_talab, javobgarlar, komissiya, mast, uskuna, holat, operation_id, yaratgan)
    values (p_kompaniya_id, v_ob, v_raqam, v_turi, v_sana, v_soat, v_joy, v_ht, v_og, public._t2_hse_matn_v1(p, 'tavsif', 4000), v_jab, v_guv, v_sab,
            public._t2_hse_matn_v1(p, 'sabab_izoh', 2000), public._t2_hse_matn_v1(p, 'buzilgan_talab', 2000), v_jav, v_kom, v_mast,
            public._t2_hse_matn_v1(p, 'uskuna', 500), 'tergov', p_operation_id, p_actor_id)
    returning id into v_id;
  else
    v_id := h.id; v_raqam := h.raqam;
    update public.t2_hse_hodisa set obyekt_id = v_ob, sana = v_sana, soat = v_soat, joy = v_joy, hodisa_turi = v_ht, ogirlik = v_og,
      tavsif = public._t2_hse_matn_v1(p, 'tavsif', 4000), jabrlanuvchilar = v_jab, guvohlar = v_guv, sabablar = v_sab,
      sabab_izoh = public._t2_hse_matn_v1(p, 'sabab_izoh', 2000), buzilgan_talab = public._t2_hse_matn_v1(p, 'buzilgan_talab', 2000),
      javobgarlar = v_jav, komissiya = v_kom, mast = v_mast, uskuna = public._t2_hse_matn_v1(p, 'uskuna', 500), holat = v_holat,
      yopildi = case when v_holat = 'yopildi' then clock_timestamp() end, versiya = versiya + 1, yangilandi = clock_timestamp()
     where id = h.id;
  end if;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'hodisa_yoz',
    jsonb_build_object('ok', true, 'id', v_id, 'raqam', v_raqam, 'holat', v_holat), p_actor_id, v_ob);
end $$;

-- 11. Choralar (hodisa / naryad / tekshiruv): yaratish yoki holatini o'zgartirish ---------------------------------------------------------
create or replace function public.t2_hse_chora_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_id bigint, p_chora jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; c public.t2_hse_chora%rowtype; p jsonb := coalesce(p_chora, '{}'::jsonb); v_manba text; v_hid bigint; v_nid bigint; v_ob bigint; v_matn text; v_mas text;
  v_mk bigint; v_muddat date; v_holat text; v_iz text; v_id bigint; v_bugun date := public._t2_hse_bugun_v1();
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if jsonb_typeof(p) <> 'object' then return jsonb_build_object('ok', false, 'code', 'CHORA_NOTOGRI'); end if;
  v_iz := public._t2_hse_matn_v1(p, 'izoh', 500);
  if p_id is not null then
    select * into c from public.t2_hse_chora where id = p_id and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'CHORA_YOQ'); end if;
    if c.holat <> 'ochiq' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', c.holat); end if;
    v_holat := p ->> 'holat';
    if v_holat = 'bajarildi' then
      v_muddat := coalesce(public._t2_hse_sana_v1(p ->> 'bajarildi_sana'), v_bugun);
      if v_muddat > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAK'); end if;
      update public.t2_hse_chora set holat = 'bajarildi', bajarildi_sana = v_muddat, izoh = v_iz, yopgan = p_actor_id, yangilandi = clock_timestamp() where id = c.id;
    elsif v_holat = 'bekor' then
      if v_iz is null or length(v_iz) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
      update public.t2_hse_chora set holat = 'bekor', izoh = v_iz, yopgan = p_actor_id, yangilandi = clock_timestamp() where id = c.id;
    else return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
    return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'chora_holat', jsonb_build_object('ok', true, 'id', c.id, 'holat', v_holat), p_actor_id, c.obyekt_id);
  end if;
  v_manba := p ->> 'manba';
  if v_manba is null or v_manba not in ('hodisa', 'naryad', 'tekshiruv') then return jsonb_build_object('ok', false, 'code', 'MANBA_NOTOGRI'); end if;
  v_hid := case when coalesce(p ->> 'hodisa_id', '') ~ '^[0-9]{1,15}$' then (p ->> 'hodisa_id')::bigint end;
  v_nid := case when coalesce(p ->> 'naryad_id', '') ~ '^[0-9]{1,15}$' then (p ->> 'naryad_id')::bigint end;
  v_ob := case when coalesce(p ->> 'obyekt_id', '') ~ '^[0-9]{1,15}$' then (p ->> 'obyekt_id')::bigint end;
  if v_manba = 'hodisa' then
    select obyekt_id into v_ob from public.t2_hse_hodisa where id = v_hid and kompaniya_id = p_kompaniya_id and holat = 'tergov';
    if not found then return jsonb_build_object('ok', false, 'code', 'HODISA_YOQ'); end if;
  elsif v_manba = 'naryad' then
    select obyekt_id into v_ob from public.t2_hse_naryad where id = v_nid and kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'NARYAD_YOQ'); end if;
    v_hid := null;
  else
    v_hid := null; v_nid := null;
    if v_ob is not null and not public._t2_hse_obyekt_bor_v1(p_kompaniya_id, v_ob) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  end if;
  v_matn := public._t2_hse_matn_v1(p, 'matn', 500);
  if v_matn is null or length(v_matn) < 3 then return jsonb_build_object('ok', false, 'code', 'MATN_KERAK'); end if;
  v_mas := public._t2_hse_matn_v1(p, 'masul', 120);
  if v_mas is null or length(v_mas) < 2 then return jsonb_build_object('ok', false, 'code', 'MASUL_KERAK'); end if;
  v_mk := case when coalesce(p ->> 'masul_kadr_id', '') ~ '^[0-9]{1,15}$' then (p ->> 'masul_kadr_id')::bigint end;
  if v_mk is not null and not public._t2_hse_kadr_faol_v1(p_kompaniya_id, v_mk) then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
  v_muddat := public._t2_hse_sana_v1(p ->> 'muddat');
  if v_muddat is null then return jsonb_build_object('ok', false, 'code', 'MUDDAT_KERAK'); end if;
  insert into public.t2_hse_chora (kompaniya_id, obyekt_id, manba, hodisa_id, naryad_id, matn, masul, masul_kadr_id, muddat, operation_id, yaratgan)
  values (p_kompaniya_id, v_ob, v_manba, v_hid, v_nid, v_matn, v_mas, v_mk, v_muddat, p_operation_id, p_actor_id) returning id into v_id;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'chora_yoz', jsonb_build_object('ok', true, 'id', v_id), p_actor_id, v_ob);
end $$;

-- 12. Storno: СИЗ / guvohnoma yozuvi (sabab bilan, qator qoladi), tergovdagi hodisa ------------------------------------------------------
create or replace function public.t2_hse_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_jadval text, p_id bigint, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; v_s text := btrim(coalesce(p_sabab, '')); v_n integer;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  v := public._t2_hse_amal_bor_v1(p_kompaniya_id, p_operation_id); if v is not null then return v; end if;
  if p_jadval is null or p_jadval not in ('siz', 'guvohnoma', 'hodisa') then return jsonb_build_object('ok', false, 'code', 'JADVAL_NOTOGRI'); end if;
  if length(v_s) < 3 or length(v_s) > 300 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if p_jadval = 'siz' then
    update public.t2_hse_siz set bekor = clock_timestamp(), bekor_sabab = v_s, bekor_operation_id = p_operation_id, bekor_kim = p_actor_id
     where id = p_id and kompaniya_id = p_kompaniya_id and bekor is null;
  elsif p_jadval = 'guvohnoma' then
    update public.t2_hse_guvohnoma set bekor = clock_timestamp(), bekor_sabab = v_s, bekor_operation_id = p_operation_id, bekor_kim = p_actor_id
     where id = p_id and kompaniya_id = p_kompaniya_id and bekor is null;
  else
    update public.t2_hse_hodisa set holat = 'bekor', bekor_sabab = v_s, versiya = versiya + 1, yangilandi = clock_timestamp()
     where id = p_id and kompaniya_id = p_kompaniya_id and holat = 'tergov';
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'code', 'YOZUV_YOQ'); end if;
  return public._t2_hse_amal_saqla_v1(p_kompaniya_id, p_operation_id, 'bekor_' || p_jadval, jsonb_build_object('ok', true, 'id', p_id, 'jadval', p_jadval), p_actor_id, null);
end $$;

-- 13. Muddat eslatmalari: MAVJUD notification mexanizmi (t2_outbox -> t2_outbox_ishlov_v1 -> t2_bildirishnoma) ---------------------------------
-- Har (odam, tur) bo'yicha ENG KECH muddatli bekor qilinmagan guvohnoma; muddatsiz (amal_gacha null) bo'lsa eslatma yo'q.
-- Idempotent: operation_id = md5('hse-g:' || id || ':' || chelak) — har chelak (30 / 14 / 0) bitta xabar. Cron o'tkazib yuborgan kun
-- (masalan migratsiya kech qo'llangan) — muddati 30 kungacha o'tgan guvohnoma 0-chelakda bir marta xabar beradi.
create or replace function public.t2_hse_eslatma_v1(p_bugun date default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_b date := coalesce(p_bugun, public._t2_hse_bugun_v1()); v_c integer; v_n integer := 0;
begin
  for r in select distinct on (g.kompaniya_id, g.kadr_id, g.tur) g.id, g.kompaniya_id, g.kadr_id, g.tur, g.amal_gacha
             from public.t2_hse_guvohnoma g join public.t2_kadr_mustaqil k on k.id = g.kadr_id and k.kompaniya_id = g.kompaniya_id and coalesce(k.holat, 'faol') <> 'bekor'
            where g.bekor is null
            order by g.kompaniya_id, g.kadr_id, g.tur, g.amal_gacha desc nulls first, g.id desc loop
    v_c := public._t2_hse_muddat_chelak_v1(r.amal_gacha, v_b);
    if v_c is null then continue; end if;
    perform public.t2_outbox_yoz(r.kompaniya_id, case when v_c = 0 then 'hse.guvohnoma_tugadi' else 'hse.guvohnoma_yaqin' end, 't2_hse_guvohnoma', r.id,
      jsonb_build_object('guvohnoma_id', r.id, 'kadr_id', r.kadr_id, 'tur', r.tur, 'muddat', r.amal_gacha, 'chelak', v_c),
      null, md5('hse-g:' || r.id || ':' || v_c)::uuid, null, null, array[r.kompaniya_id], '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n, 'bugun', v_b);
end $$;

insert into public.t2_outbox_mavzu_ruxsat (mavzu_naqsh, ruxsatlar, izoh) values
  ('hse.%', array['document.write'], 'mehnat muhofazasi: guvohnoma / tibbiy ko''rik muddati (mehnat_muhofaza roli va hujjat yozuvchilar)')
on conflict (mavzu_naqsh) do nothing;

do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron yoqilmagan — t2-hse-eslatma-kunlik yaratilmadi; tashqi scheduler public.t2_hse_eslatma_v1() ni chaqirishi kerak';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 't2-hse-eslatma-kunlik') then perform cron.unschedule('t2-hse-eslatma-kunlik'); end if;
  perform cron.schedule('t2-hse-eslatma-kunlik', '20 3 * * *', 'select public.t2_hse_eslatma_v1()');
end $cron$;

-- 14. Ruxsatlar: faqat service_role ------------------------------------------------------------------------------------------------------
do $$ declare f text; begin
  foreach f in array array[
    'public._t2_hse_ish_turlari_v1()', 'public._t2_hse_guvohnoma_turlari_v1()', 'public._t2_hse_siz_kodlari_v1()', 'public._t2_hse_hodisa_turlari_v1()',
    'public._t2_hse_sabablar_v1()', 'public._t2_hse_talab_v1(text)', 'public._t2_hse_bugun_v1()', 'public._t2_hse_muddat_chelak_v1(date,date)',
    'public._t2_hse_amal_bor_v1(bigint,uuid)', 'public._t2_hse_amal_saqla_v1(bigint,uuid,text,jsonb,bigint,bigint)', 'public._t2_hse_kadr_faol_v1(bigint,bigint)',
    'public._t2_hse_obyekt_bor_v1(bigint,bigint)', 'public._t2_hse_matn_v1(jsonb,text,integer)', 'public._t2_hse_butun_v1(text)', 'public._t2_hse_sana_v1(text)','public._t2_hse_odamlar_v1(jsonb,bigint)',
    'public._t2_hse_brigada_tekshir_v1(bigint,bigint,bigint,text,date)', 'public._t2_hse_brigada_rad_v1(bigint,bigint,bigint[],text,date)',
    'public._t2_hse_choralar_v1(jsonb)',
    'public.t2_hse_kengaytma_v1(bigint,bigint,bigint,text)',
    'public.t2_hse_sozlama_yoz_v1(bigint,bigint,uuid,integer)',
    'public.t2_hse_naryad_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,text,date,date,text,text,text,jsonb,bigint[],text)',
    'public.t2_hse_naryad_amal_v1(bigint,bigint,uuid,bigint,text,date,text,bigint[],boolean[])',
    'public.t2_hse_siz_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb,boolean)',
    'public.t2_hse_guvohnoma_yoz_v1(bigint,bigint,uuid,bigint,text,text,date,date,integer,text)',
    'public.t2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)',
    'public.t2_hse_chora_yoz_v1(bigint,bigint,uuid,bigint,jsonb)',
    'public.t2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)',
    'public.t2_hse_eslatma_v1(date)']
  loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $$;
