-- T2-BITIM-REESTR-V1 (3-bosqich «Obyekt va bitim», 04_FABLE_ARXITEKTURA §2.3–2.4, §5.4 #1–2, §6 qator 3; egasi qarorlari 08.12).
-- Hujjat: docs/architecture/ekotizim/E9_BITIM_REESTR.md. QO'LLANMAYDI (egasi tasdiqlaydi). Backfill ISHGA TUSHIRILMAYDI.
--
-- NIMA QO'SHILADI (faqat yupqa reestr, ma'lumot NUSXALANMAYDI):
--   t2_bitim_turi        — bitim turlari KATALOGI (kod emas, qator): 4 tur — pudrat, subpudrat, yetkazib_berish, laboratoriya.
--   t2_bitim_kirish_usul — tashqi tomon kirish usuli abstraksiyasi: havola + telegram (faol), sms (faol=false, keyin yoqiladi).
--   t2_bitim             — bitim = BITTA qator: tur, egasi (manba yozuvi tenanti), ota bitim, manba_jadval + manba_id (manba boshiga bitta).
--                          Nom, summa, holat chizig'i, OBYEKTLAR saqlanmaydi — manbadan jonli hosil qilinadi.
--   t2_bitim_tomon       — bitim tomonlari: buyurtmachi / ijrochi / nazoratchi (mualliflik nazorati — loyihachi);
--                          kompaniya_id yoki hali kirmagan «kutilmoqda» o'rni (havola bilan to'ldiriladi, kompaniya biz tomondan yaratilmaydi).
--   t2_obyekt_pasport    — obyekt pasportidagi hayot sikli bosqichi (qator yo'q = hosila bosqich). t2_obyekt (issiq jadval) O'ZGARMAYDI.
--
-- EGASI QARORLARI (08.12, PR #965 javoblari):
--   * Obyekt <-> bitim KO'P-KO'P: bitta shartnoma = bitta bitim, u o'zining HAR obyektida ko'rinadi. Bog'lanish manbadan jonli:
--     t2_shartnoma_bog (shartnoma), t2_tomon_grant obyekt/loyiha doirasi (aloqa), t2_buyurtma / t2_lab_sinov_sorov obyekt_id.
--   * Texnadzor alohida tomon EMAS: u BUYURTMACHI tomonining vakili, buyurtmachi o'zi tayinlaydi — mavjud t2_tomon_vakolat
--     (beruvchi = buyurtmachi, vakil = texnadzor, obyekt). Bitimni va hujjatlarini ko'radi; PULNI faqat buyurtmachi vakolatda bergan joyda
--     (t2_tomon_ruxsat_bor ning vakil yo'li). Vakil qatori bitim jadvaliga yozilmaydi — t2_tomon_vakolat dan jonli.
--   * Loyihachi (mualliflik nazorati) — pudrat bitimida «nazoratchi» o'rni.
--   * SINOV/test kompaniya, shartnoma va obyektlari backfillga KIRMAYDI (sinovFiltr.ts bilan bir xil so'z qoidasi).
--
-- KO'RINISH QOIDASI (egasi 08.12 #1): obyekt ichida har kim FAQAT o'zi tomon (yoki buyurtmachi tayinlagan vakil) bo'lgan bitimni ko'radi.
--   Egasi tomonda qo'shimcha obyekt doirasi (_t2_obyekt_doira_ok). Shartnoma summasi faqat manba egasiga yoki
--   t2_tomon_ruxsat_bor(..., 'shartnoma_xulosa') ruxsati bor tomonga (OTORITET: tomon ko'rinishi). Pulsiz «shtab» chati — Suhbat, bu yerda EMAS.
-- Pul arifmetikasi YO'Q (summa manbadan o'zgarishsiz uzatiladi). t2_qator o'quvchisi YO'Q (versiya: texnik).
-- Faqat service_role (shlyuz /api/bitim). Xabarlar Postgres'ga yozilmaydi. Hajm: bitim boshiga ~1 + 2-3 tomon qatori (<1 MB/yil).
set local statement_timeout = '120s';

-- ───────────── 1. Katalog jadvallari ─────────────
create table if not exists public.t2_bitim_turi (
  kalit text primary key check (kalit ~ '^[a-z][a-z0-9_]{1,40}$'),
  nom text not null check (length(btrim(nom)) between 2 and 80),
  nom_ru text not null check (length(btrim(nom_ru)) between 2 and 80),
  buyurtmachi_rol text not null,
  ijrochi_rol text not null,
  bosqichlar jsonb not null check (jsonb_typeof(bosqichlar) = 'object' and bosqichlar ?& array['kelishuv','ijro','topshirish','tolov']),
  asboblar jsonb not null default '{}'::jsonb check (jsonb_typeof(asboblar) = 'object'),
  manba_jadvallar text[] not null default '{}',
  hayot_bosqichlari text[] not null default '{}',
  tartib integer not null default 0,
  faol boolean not null default true
);
alter table public.t2_bitim_turi enable row level security;
revoke all on public.t2_bitim_turi from anon, authenticated;

insert into public.t2_bitim_turi (kalit, nom, nom_ru, buyurtmachi_rol, ijrochi_rol, bosqichlar, asboblar, manba_jadvallar, hayot_bosqichlari, tartib) values
  ('pudrat', 'Pudrat', 'Подряд', 'buyurtmachi', 'bosh_pudratchi',
   '{"kelishuv":"Shartnoma + smeta","ijro":"Fakt, AOSR","topshirish":"F-2, F-3","tolov":"To''lov, sverka"}',
   '{"ijrochi":["smeta","fakt","aosr","f2","nakopitelniy","pul"],"buyurtmachi":["zakazchik"],"vakil":["nazorat","zakazchik"],"nazoratchi":["loyihachi"]}',
   array['t2_shartnoma'], array['qurilish'], 10),
  ('subpudrat', 'Subpudrat', 'Субподряд', 'pudratchi', 'subpudratchi',
   '{"kelishuv":"Sub-shartnoma, naryad","ijro":"Kunlik fakt","topshirish":"Sub-akt","tolov":"Hisob-kitob"}',
   '{"buyurtmachi":["subpudrat","fakt","pul"],"ijrochi":["subpudratchi"]}',
   array['t2_tomon_aloqa','t2_sub_topshiriq','t2_sub_akt'], array['qurilish'], 20),
  ('yetkazib_berish', 'Yetkazib berish', 'Поставка', 'xaridor', 'yetkazuvchi',
   '{"kelishuv":"So''rov → buyurtma","ijro":"Yuklash, yo''lda","topshirish":"Nakladnoy, ombor kirimi","tolov":"To''lov, qarz"}',
   '{"buyurtmachi":["zayavka","pul"],"ijrochi":["yetkazuvchi"]}',
   array['t2_tomon_aloqa','t2_buyurtma'], array['qurilish'], 30),
  ('laboratoriya', 'Laboratoriya sinovi', 'Лабораторные испытания', 'pudratchi', 'laboratoriya',
   '{"kelishuv":"So''rov","ijro":"Sinov","topshirish":"Protokol","tolov":"To''lov"}',
   '{"buyurtmachi":["laboratoriya"],"ijrochi":["laboratoriya"]}',
   array['t2_tomon_aloqa','t2_lab_sinov_sorov'], array['qurilish','qabul'], 40)
on conflict (kalit) do nothing;

create table if not exists public.t2_bitim_kirish_usul (
  kalit text primary key check (kalit ~ '^[a-z][a-z0-9_]{1,20}$'),
  nom text not null,
  faol boolean not null default false,
  tartib integer not null default 0
);
alter table public.t2_bitim_kirish_usul enable row level security;
revoke all on public.t2_bitim_kirish_usul from anon, authenticated;
insert into public.t2_bitim_kirish_usul (kalit, nom, faol, tartib) values
  ('havola', 'Havola (taklif linki)', true, 10), ('telegram', 'Telegram', true, 20), ('sms', 'SMS kod', false, 30)
on conflict (kalit) do nothing;

-- ───────────── 2. Bitim reestri ─────────────
create table if not exists public.t2_bitim (
  id bigint generated always as identity primary key,
  turi text not null references public.t2_bitim_turi(kalit),
  egasi_kompaniya_id bigint not null references public.t2_kompaniya(id),
  ota_bitim_id bigint references public.t2_bitim(id),
  manba_jadval text not null check (manba_jadval in ('t2_shartnoma','t2_tomon_aloqa','t2_buyurtma','t2_lab_sinov_sorov','t2_sotuv_bitim')),
  manba_id bigint not null,
  holat text not null default 'faol' check (holat in ('faol','yopilgan','bekor')),
  yaratdi_actor_id bigint references public.t2_foydalanuvchi(id),
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  check (ota_bitim_id is distinct from id)
);
-- Manba boshiga BITTA bitim (ko'p obyektli shartnoma ham bitta bitim; obyektlar manbadan).
create unique index if not exists t2_bitim_manba_uidx on public.t2_bitim (manba_jadval, manba_id);
create index if not exists t2_bitim_egasi_idx on public.t2_bitim (egasi_kompaniya_id, id);
create index if not exists t2_bitim_ota_idx on public.t2_bitim (ota_bitim_id) where ota_bitim_id is not null;
alter table public.t2_bitim enable row level security;
revoke all on public.t2_bitim from anon, authenticated;

create table if not exists public.t2_bitim_tomon (
  id bigint generated always as identity primary key,
  bitim_id bigint not null references public.t2_bitim(id) on delete cascade,
  rol text not null check (rol in ('buyurtmachi','ijrochi','nazoratchi')),
  kompaniya_id bigint references public.t2_kompaniya(id),
  tashqi_nom text check (tashqi_nom is null or length(btrim(tashqi_nom)) between 2 and 200),
  kirish_usuli text references public.t2_bitim_kirish_usul(kalit),
  holat text not null default 'faol' check (holat in ('faol','kutilmoqda','chiqgan')),
  yaratildi timestamptz not null default now(),
  -- tizimga kirmagan tomon «kutilmoqda» o'rni (havola/telegram bilan to'ldiriladi); faol tomon — doim kompaniya.
  check (holat <> 'faol' or kompaniya_id is not null),
  check (holat <> 'kutilmoqda' or kirish_usuli is not null)
);
create unique index if not exists t2_bitim_tomon_uidx on public.t2_bitim_tomon (bitim_id, rol, coalesce(kompaniya_id, 0));
create index if not exists t2_bitim_tomon_kompaniya_idx on public.t2_bitim_tomon (kompaniya_id, bitim_id) where kompaniya_id is not null and holat = 'faol';
alter table public.t2_bitim_tomon enable row level security;
revoke all on public.t2_bitim_tomon from anon, authenticated;

-- Obyekt pasporti: hayot sikli bosqichi. Qator yo'q bo'lsa bosqich hosila (yakuniy_qabul_sana -> qabul, aks holda qurilish).
-- Bosqichni o'zgartirish qoidasi (egasi 08.12): obyekt egasi (bosh pudratchi) YOKI obyektdagi pudrat bitimining buyurtmachisi;
-- har o'zgarish t2_audit_yoz orqali auditga. Yozuvchi RPC — keyingi PR (operation_id + write-command-policy bilan).
create table if not exists public.t2_obyekt_pasport (
  obyekt_id bigint primary key references public.t2_obyekt(id) on delete cascade,
  bosqich text not null check (bosqich in ('goya','loyiha','ekspertiza','tender','qurilish','qabul','sotuv','ekspluatatsiya')),
  boshqaruvchi_kompaniya_id bigint references public.t2_kompaniya(id),
  yangiladi_actor_id bigint references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now()
);
alter table public.t2_obyekt_pasport enable row level security;
revoke all on public.t2_obyekt_pasport from anon, authenticated;

-- ───────────── 3. Ichki yordamchilar (manbadan jonli hosila) ─────────────
-- SINOV/test belgisi (frontend/src/umumiy/kontekst/sinovFiltr.ts bilan bir xil: alohida so'z sinov|test|синов|тест).
create or replace function public._t2_bitim_sinovmi_v1(p_matn text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_matn, '') ~* '(^|[^[:alnum:]])(sinov|test|синов|тест)([^[:alnum:]]|$)'
$$;

-- Bitim obyektlari (KO'P-KO'P, manbadan jonli; nusxa saqlanmaydi).
create or replace function public._t2_bitim_obyektlar_v1(p_bitim_id bigint) returns bigint[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(case b.manba_jadval
      when 't2_shartnoma' then
        (select array_agg(g.obyekt_id order by g.obyekt_id) from public.t2_shartnoma_bog g
          where g.shartnoma_id = b.manba_id and g.holat = 'faol')
      when 't2_tomon_aloqa' then
        (select array_agg(distinct x.oid order by x.oid) from (
           select g.obyekt_id as oid from public.t2_tomon_grant g
            where g.aloqa_id = b.manba_id and g.holat = 'faol' and g.obyekt_id is not null
           union
           select o.id from public.t2_tomon_grant g join public.t2_obyekt o on o.loyiha_id = g.loyiha_id and o.kompaniya_id = g.beruvchi_kompaniya_id
            where g.aloqa_id = b.manba_id and g.holat = 'faol' and g.obyekt_id is null and g.loyiha_id is not null) x)
      when 't2_buyurtma' then (select array[x.obyekt_id] from public.t2_buyurtma x where x.id = b.manba_id and x.obyekt_id is not null)
      when 't2_lab_sinov_sorov' then (select array[x.obyekt_id] from public.t2_lab_sinov_sorov x where x.murojaat_id = b.manba_id and x.obyekt_id is not null)
    end, '{}'::bigint[])
    from public.t2_bitim b where b.id = p_bitim_id
$$;

-- Bitim nomi (manbadan).
create or replace function public._t2_bitim_nom_v1(p_bitim_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    case b.manba_jadval
      when 't2_shartnoma' then (select concat_ws(' — ', s.raqam, s.nom) from public.t2_shartnoma s where s.id = b.manba_id)
      when 't2_tomon_aloqa' then (select coalesce(nullif(btrim(a.nom), ''), a.taklif_rol || ' ↔ ' || a.qabul_rol) from public.t2_tomon_aloqa a where a.id = b.manba_id)
    end, t.nom)
    from public.t2_bitim b join public.t2_bitim_turi t on t.kalit = b.turi
   where b.id = p_bitim_id
$$;

-- Tomon nomi: kompaniya nomi; kirmagan o'rin uchun tashqi_nom, bo'lmasa manba (shartnoma tomoni / zakazchik / aloqa qabul_nom).
create or replace function public._t2_bitim_tomon_nom_v1(p_tomon_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(k.nom, t.tashqi_nom,
    case when b.manba_jadval = 't2_shartnoma' then coalesce(
           (select st.nom from public.t2_shartnoma_tomon st where st.shartnoma_id = b.manba_id
              and lower(st.rol) like case t.rol when 'buyurtmachi' then 'buyurtmachi%' when 'ijrochi' then 'pudratchi%' else 'nazorat%' end
            order by st.tartib nulls last, st.id limit 1),
           (select s.zakazchik_toliq_nom from public.t2_shartnoma s where s.id = b.manba_id and t.rol = 'buyurtmachi'))
         when b.manba_jadval = 't2_tomon_aloqa' then (select a.qabul_nom from public.t2_tomon_aloqa a where a.id = b.manba_id)
    end)
    from public.t2_bitim_tomon t join public.t2_bitim b on b.id = t.bitim_id
    left join public.t2_kompaniya k on k.id = t.kompaniya_id
   where t.id = p_tomon_id
$$;

-- Buyurtmachi tayinlagan vakillar (texnadzor): mavjud t2_tomon_vakolat dan jonli. Faqat pudrat bitimi, faqat bitim obyektlari ichida.
create or replace function public._t2_bitim_vakillar_v1(p_bitim_id bigint) returns table (vakil_kompaniya_id bigint, beruvchi_kompaniya_id bigint, obyekt_id bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct v.vakil_kompaniya_id, v.beruvchi_kompaniya_id, v.obyekt_id
    from public.t2_bitim b
    join public.t2_bitim_tomon t on t.bitim_id = b.id and t.rol = 'buyurtmachi' and t.holat = 'faol'
    join public.t2_tomon_vakolat v on v.beruvchi_kompaniya_id = t.kompaniya_id and v.holat = 'faol'
    join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
   where b.id = p_bitim_id and b.turi = 'pudrat' and b.holat <> 'bekor'
     and v.obyekt_id = any (public._t2_bitim_obyektlar_v1(b.id))
$$;

-- Holat chizig'i (kelishuv → ijro → topshirish-qabul → to'lov): faqat MAVJUDLIK (exists), summa hisoblanmaydi va qaytarilmaydi.
create or replace function public._t2_bitim_holat_v1(p_bitim_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; v_obs bigint[]; v_k boolean := false; v_i boolean := false; v_t boolean := false; v_p boolean := false;
        a public.t2_tomon_aloqa; s public.t2_shartnoma; v_qadam text[] := array['kelishuv','ijro','topshirish','tolov']; v_holat boolean[]; v_joriy text;
begin
  select * into b from public.t2_bitim where id = p_bitim_id;
  if not found then return null; end if;
  v_obs := public._t2_bitim_obyektlar_v1(p_bitim_id);
  if b.manba_jadval = 't2_shartnoma' then
    select * into s from public.t2_shartnoma where id = b.manba_id;
    if found then
      v_k := s.holat in ('faol', 'yopilgan');
      v_i := exists (select 1 from public.t2_akt x where x.kompaniya_id = s.kompaniya_id and x.holat <> 'bekor'
                       and (x.shartnoma_id = s.id or (x.shartnoma_id is null and x.obyekt_id = any (v_obs))));
      v_t := exists (select 1 from public.t2_akt x where x.kompaniya_id = s.kompaniya_id and x.tur = 'f2' and x.holat = 'tasdiqlangan'
                       and (x.shartnoma_id = s.id or (x.shartnoma_id is null and x.obyekt_id = any (v_obs))));
      v_p := exists (select 1 from public.t2_tolov x where x.shartnoma_id = s.id and x.holat = 'faol');
    end if;
  elsif b.manba_jadval = 't2_tomon_aloqa' then
    select * into a from public.t2_tomon_aloqa where id = b.manba_id;
    if found then
      v_k := a.holat in ('faol', 'toxtatilgan', 'yopilgan');
      v_p := exists (select 1 from public.t2_tomon_tolov x where x.aloqa_id = a.id and x.holat = 'tasdiqlangan');
      if b.turi = 'subpudrat' then
        v_i := exists (select 1 from public.t2_sub_topshiriq x where x.aloqa_id = a.id and x.holat = 'faol')
            or exists (select 1 from public.t2_sub_akt x where x.aloqa_id = a.id and x.holat <> 'bekor');
        v_t := exists (select 1 from public.t2_sub_akt x where x.aloqa_id = a.id and x.holat = 'qabul');
      elsif b.turi = 'yetkazib_berish' then
        v_i := exists (select 1 from public.t2_buyurtma x where x.aloqa_id = a.id
                         and x.holat in ('bajarilmoqda','tayyor','topshirildi','qabul_qilindi_yakuniy','qisman'));
        v_t := exists (select 1 from public.t2_buyurtma x where x.aloqa_id = a.id
                         and x.holat in ('topshirildi','qabul_qilindi_yakuniy','qisman'));
      elsif b.turi = 'laboratoriya' then
        v_i := exists (select 1 from public.t2_lab_sinov_sorov x
                        where x.kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.lab_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id));
        v_t := exists (select 1 from public.t2_lab_sinov_sorov x
                        where x.kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.lab_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
                          and (x.natija in ('mos','mos_emas') or x.protokol_raqam is not null));
      end if;
    end if;
  end if;
  v_holat := array[v_k, v_i, v_t, v_p];
  for i in 1..4 loop
    if not v_holat[i] then v_joriy := v_qadam[i]; exit; end if;
  end loop;
  return jsonb_build_object('joriy', v_joriy, 'qadamlar', jsonb_build_array(
    jsonb_build_object('kalit', 'kelishuv', 'bajarildi', v_k), jsonb_build_object('kalit', 'ijro', 'bajarildi', v_i),
    jsonb_build_object('kalit', 'topshirish', 'bajarildi', v_t), jsonb_build_object('kalit', 'tolov', 'bajarildi', v_p)));
end $$;

-- Aktor shu bitimni (p_kompaniya_id nomidan) ko'radimi. Qaytaradi: rol (ijrochi / buyurtmachi / nazoratchi / vakil) yoki NULL.
--   tomon  = kompaniya t2_bitim_tomon da faol;   vakil = buyurtmachi tayinlagan t2_tomon_vakolat (shu obyektda).
--   Egasi tomonda qo'shimcha obyekt doirasi. A'zolik t2_require_permission_v2 da (chaqiruvchi RPC birinchi qatori).
create or replace function public._t2_bitim_korish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_obyekt_id bigint default null) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; v_rol text; v_obs bigint[];
begin
  select * into b from public.t2_bitim where id = p_bitim_id and holat <> 'bekor';
  if not found then return null; end if;
  v_obs := public._t2_bitim_obyektlar_v1(b.id);
  if p_obyekt_id is not null and not (p_obyekt_id = any (v_obs)) then return null; end if;
  select t.rol into v_rol from public.t2_bitim_tomon t
   where t.bitim_id = b.id and t.kompaniya_id = p_kompaniya_id and t.holat = 'faol'
   order by case t.rol when 'ijrochi' then 1 when 'buyurtmachi' then 2 else 3 end limit 1;
  if v_rol is null then
    if exists (select 1 from public._t2_bitim_vakillar_v1(b.id) v
                where v.vakil_kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or v.obyekt_id = p_obyekt_id)) then
      return 'vakil';
    end if;
    return null;
  end if;
  if b.egasi_kompaniya_id = p_kompaniya_id then
    if p_obyekt_id is not null then
      if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then return null; end if;
    elsif cardinality(v_obs) = 0 then
      if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, null) then return null; end if;
    elsif not exists (select 1 from unnest(v_obs) o where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o)) then
      return null;
    end if;
  end if;
  return v_rol;
end $$;

-- Kompaniya ko'rishi mumkin bo'lgan bitim nomzodlari (indeksli oldindan saralash): tomon yoki vakolat beruvchisi tomon bo'lgan pudrat.
create or replace function public._t2_bitim_nomzod_idlar_v1(p_kompaniya_id bigint) returns setof bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select t.bitim_id from public.t2_bitim_tomon t where t.kompaniya_id = p_kompaniya_id and t.holat = 'faol'
  union
  select t.bitim_id from public.t2_tomon_vakolat v
    join public.t2_bitim_tomon t on t.kompaniya_id = v.beruvchi_kompaniya_id and t.rol = 'buyurtmachi' and t.holat = 'faol'
   where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol'
$$;

-- ───────────── 4. RPC: ro'yxat, bitta bitim, obyekt pasporti ─────────────
create or replace function public.t2_bitim_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  with mening as (
    select b.*, public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, b.id, p_obyekt_id) as rol
      from public.t2_bitim b
     where b.holat <> 'bekor' and b.id in (select public._t2_bitim_nomzod_idlar_v1(p_kompaniya_id))
     order by b.id desc limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id, 'turi', m.turi, 'turi_nom', bt.nom, 'turi_nom_ru', bt.nom_ru, 'nom', public._t2_bitim_nom_v1(m.id),
           'mening_rolim', m.rol, 'holat', m.holat, 'ota_bitim_id', m.ota_bitim_id,
           'qarshi_tomon', (select string_agg(public._t2_bitim_tomon_nom_v1(t.id), ', ' order by t.id) from public.t2_bitim_tomon t
                             where t.bitim_id = m.id and t.rol in ('buyurtmachi','ijrochi')
                               and t.rol <> case m.rol when 'vakil' then 'buyurtmachi' when 'nazoratchi' then '' else m.rol end),
           'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.id), '[]'::jsonb)
                           from public.t2_obyekt o where o.id = any (public._t2_bitim_obyektlar_v1(m.id))),
           'holat_chizigi', public._t2_bitim_holat_v1(m.id)) order by m.id desc), '[]'::jsonb)
    into v
    from mening m join public.t2_bitim_turi bt on bt.kalit = m.turi
   where m.rol is not null;
  return jsonb_build_object('ok', true, 'bitimlar', v);
end $$;

create or replace function public.t2_bitim_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; bt public.t2_bitim_turi; v_rol text; v_obs bigint[]; v_summa numeric; v_summa_bor boolean := false;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  -- Tomon bo'lmagan kompaniyaga bitim mavjudligi ham bildirilmaydi.
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into b from public.t2_bitim where id = p_bitim_id;
  select * into bt from public.t2_bitim_turi where kalit = b.turi;
  v_obs := public._t2_bitim_obyektlar_v1(b.id);
  -- Summa: faqat shartnoma manbasi; egasi yoki 'shartnoma_xulosa' ruxsati (grant; vakil uchun — buyurtmachi bergan vakolat ∩ grant).
  -- Yagona manba: t2_tomon_ruxsat_bor. Hisob YO'Q.
  if b.manba_jadval = 't2_shartnoma' and (b.egasi_kompaniya_id = p_kompaniya_id
       or exists (select 1 from unnest(v_obs) o where public.t2_tomon_ruxsat_bor(p_kompaniya_id, b.egasi_kompaniya_id, 'shartnoma_xulosa', 'korish', o))) then
    select s.summa_bez_nds into v_summa from public.t2_shartnoma s where s.id = b.manba_id;
    v_summa_bor := true;
  end if;
  return jsonb_build_object('ok', true, 'bitim', jsonb_build_object(
      'id', b.id, 'turi', b.turi, 'turi_nom', bt.nom, 'turi_nom_ru', bt.nom_ru, 'nom', public._t2_bitim_nom_v1(b.id),
      'holat', b.holat, 'mening_rolim', v_rol, 'egasimi', b.egasi_kompaniya_id = p_kompaniya_id,
      'manba_jadval', b.manba_jadval, 'manba_id', b.manba_id, 'ota_bitim_id', b.ota_bitim_id,
      'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.id), '[]'::jsonb)
                      from public.t2_obyekt o where o.id = any (v_obs)),
      'tomonlar', (select coalesce(jsonb_agg(x.e order by x.tartib, x.nom), '[]'::jsonb) from (
                     select jsonb_build_object('rol', t.rol, 'nom', public._t2_bitim_tomon_nom_v1(t.id), 'holat', t.holat,
                                               'kirish_usuli', t.kirish_usuli, 'ozimiz', t.kompaniya_id = p_kompaniya_id) as e,
                            case t.rol when 'buyurtmachi' then 1 when 'ijrochi' then 2 else 4 end as tartib, public._t2_bitim_tomon_nom_v1(t.id) as nom
                       from public.t2_bitim_tomon t where t.bitim_id = b.id and t.holat <> 'chiqgan'
                     union all
                     select jsonb_build_object('rol', 'vakil', 'nom', k.nom, 'holat', 'faol', 'kirish_usuli', null,
                                               'ozimiz', v.vakil_kompaniya_id = p_kompaniya_id, 'vakil_qilgan', kb.nom), 3, k.nom
                       from (select distinct vakil_kompaniya_id, beruvchi_kompaniya_id from public._t2_bitim_vakillar_v1(b.id)) v
                       join public.t2_kompaniya k on k.id = v.vakil_kompaniya_id
                       join public.t2_kompaniya kb on kb.id = v.beruvchi_kompaniya_id) x),
      'bosqichlar', bt.bosqichlar,
      'holat_chizigi', public._t2_bitim_holat_v1(b.id),
      'asboblar', coalesce(bt.asboblar -> v_rol, '[]'::jsonb))
    || case when v_summa_bor then jsonb_build_object('summa_qqs_siz', v_summa) else '{}'::jsonb end);
end $$;

-- Obyekt pasporti: egasi kompaniya a'zosi (obyekt doirasi bilan) YOKI obyektdagi biror bitimning tomoni/vakili ko'radi.
-- Ishtirokchilar = obyektdagi bitimlar tomonlari (1-qatlam: hammaga ochiq, PULSIZ); bitimlar soni — faqat o'zinikilar.
create or replace function public.t2_obyekt_pasport_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.t2_obyekt; p public.t2_obyekt_pasport; v_egasi boolean; v_mening integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select * into o from public.t2_obyekt where id = p_obyekt_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  v_egasi := o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id);
  select count(*) into v_mening from public.t2_bitim b
   where b.id in (select public._t2_bitim_nomzod_idlar_v1(p_kompaniya_id))
     and public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, b.id, p_obyekt_id) is not null;
  if not v_egasi and v_mening = 0 then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into p from public.t2_obyekt_pasport where obyekt_id = p_obyekt_id;
  return jsonb_build_object('ok', true, 'pasport', jsonb_build_object(
    'obyekt_id', o.id, 'nom', o.nom, 'tur', o.tur, 'hudud', o.hudud, 'manzil', o.manzil, 'holat', o.holat,
    'bosqich', coalesce(p.bosqich, case when o.yakuniy_qabul_sana is not null then 'qabul' else 'qurilish' end),
    'bosqich_hosila', p.obyekt_id is null,
    'boshqaruvchi', (select k.nom from public.t2_kompaniya k where k.id = coalesce(p.boshqaruvchi_kompaniya_id, o.kompaniya_id)),
    'egasimi', v_egasi,
    'mening_bitimlarim', v_mening,
    'ishtirokchilar', (select coalesce(jsonb_agg(distinct jsonb_build_object('nom', k.nom, 'rol', t.rol, 'turi', b.turi)), '[]'::jsonb)
                         from public.t2_bitim b
                         join public.t2_bitim_tomon t on t.bitim_id = b.id and t.holat = 'faol'
                         join public.t2_kompaniya k on k.id = t.kompaniya_id
                        where b.holat <> 'bekor' and p_obyekt_id = any (public._t2_bitim_obyektlar_v1(b.id)))));
end $$;

-- ───────────── 5. Backfill (faqat superadmin; dry_run = true SUKUT; MIGRATSIYA O'ZI ISHGA TUSHIRMAYDI) ─────────────
-- Manbalar (kompaniya p_kompaniya_id = K uchun), SINOV/test qatorlari CHIQARILADI:
--   pudrat          <- t2_shartnoma (kompaniya_id = K, holat <> 'bekor'), shartnoma boshiga BITTA (obyektlar t2_shartnoma_bog dan, ko'p-ko'p):
--                      ijrochi = K; buyurtmachi = zakazchik_kompaniya_id -> t2_shartnoma_tomon.tomon_kompaniya_id -> shu shartnomaga
--                      'shartnoma_xulosa' grant bergan faol aloqaning qarshi tomoni -> aks holda «kutilmoqda» o'rni (havola; kompaniya yaratilmaydi).
--                      nazoratchi = K bilan 'loyihachi' aloqasi bor, grant obyektlari shartnoma obyektlari bilan kesishgan kompaniya.
--   subpudrat / yetkazib_berish / laboratoriya <- t2_tomon_aloqa (K pudratchi tomon, holat='faol', qarshi rol: subpudratchi / taminotchi|yetkazuvchi /
--                      laboratoriya; yoki K subpudratchi, qarshi pudratchi): aloqa boshiga BITTA (obyektlar grantlardan). Buyurtmachi = pudratchi tomon.
--   ota_bitim_id     <- obyektlari kesishgan, K ijrochi bo'lgan YAGONA pudrat bitimi (daraxt: pudrat -> sub/yetkazish/lab).
--   Texnadzor qatori yozilmaydi: u buyurtmachining vakili (t2_tomon_vakolat), jonli ko'rinadi.
--   O'tkaziladi (sabab bilan): zakazchik aloqasi (pudrat shartnomasi kirish kanali), texnadzor (buyurtmachi vakili), mos pudrati yo'q loyihachi, sinov.
-- Idempotent: unique (manba_jadval, manba_id) + tomon unique — qayta ishga tushirish yangi qator yaratmaydi.
create or replace function public._t2_bitim_nomzod_v1(p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with pudrat0 as (
    select s.id as manba_id, s.raqam, s.nom,
           coalesce((select array_agg(g.obyekt_id order by g.obyekt_id) from public.t2_shartnoma_bog g where g.shartnoma_id = s.id and g.holat = 'faol'), '{}'::bigint[]) as obs,
           coalesce(s.zakazchik_kompaniya_id,
             (select st.tomon_kompaniya_id from public.t2_shartnoma_tomon st where st.shartnoma_id = s.id and lower(st.rol) like 'buyurtmachi%'
                 and st.tomon_kompaniya_id is not null order by st.id limit 1),
             (select case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end
                from public.t2_tomon_grant g join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
               where g.shartnoma_id = s.id and g.holat = 'faol' and g.beruvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'shartnoma_xulosa'
               order by a.id limit 1)) as buyurtmachi_id
      from public.t2_shartnoma s
     where s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor'
  ),
  pudrat_sinov as (
    select p.*, (public._t2_bitim_sinovmi_v1(p.raqam) or public._t2_bitim_sinovmi_v1(p.nom)
                 or exists (select 1 from public.t2_kompaniya k where k.id = p.buyurtmachi_id and public._t2_bitim_sinovmi_v1(k.nom))
                 or (cardinality(p.obs) > 0 and not exists (select 1 from public.t2_obyekt o where o.id = any (p.obs) and not public._t2_bitim_sinovmi_v1(o.nom)))) as sinov
      from pudrat0 p
  ),
  aloqa as (
    select a.id,
           lower(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end) as ozim,
           lower(case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_rol else a.taklif_rol end) as qarshi,
           case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end as qarshi_id,
           case when lower(a.taklif_rol) = 'pudratchi' then a.taklif_kompaniya_id else a.qabul_kompaniya_id end as buyurtmachi_id,
           case when lower(a.taklif_rol) = 'pudratchi' then a.qabul_kompaniya_id else a.taklif_kompaniya_id end as ijrochi_id,
           coalesce((select array_agg(distinct g.obyekt_id) from public.t2_tomon_grant g
                      where g.aloqa_id = a.id and g.holat = 'faol' and g.obyekt_id is not null), '{}'::bigint[]) as obs
      from public.t2_tomon_aloqa a
     where a.holat = 'faol' and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
       and a.taklif_kompaniya_id is not null and a.qabul_kompaniya_id is not null
  ),
  aloqa_tur as (
    select x.*, case
             when x.qarshi = 'subpudratchi' and x.ozim = 'pudratchi' then 'subpudrat'
             when x.qarshi = 'pudratchi' and x.ozim = 'subpudratchi' then 'subpudrat'
             when x.qarshi in ('taminotchi', 'yetkazuvchi') and x.ozim = 'pudratchi' then 'yetkazib_berish'
             when x.qarshi = 'laboratoriya' and x.ozim = 'pudratchi' then 'laboratoriya'
           end as turi,
           (exists (select 1 from public.t2_kompaniya k where k.id = x.qarshi_id and public._t2_bitim_sinovmi_v1(k.nom))
            or (cardinality(x.obs) > 0 and not exists (select 1 from public.t2_obyekt o where o.id = any (x.obs) and not public._t2_bitim_sinovmi_v1(o.nom)))) as sinov
      from aloqa x
  ),
  nazoratchi as (
    select p.manba_id, x.qarshi_id as kompaniya_id, x.id as aloqa_id
      from pudrat_sinov p join aloqa_tur x on x.qarshi = 'loyihachi' and x.ozim = 'pudratchi' and not x.sinov and x.obs && p.obs
     where not p.sinov
  ),
  hammasi as (
    select 1 as tartib, 'pudrat'::text as turi, 't2_shartnoma'::text as manba_jadval, p.manba_id, p_kompaniya_id as egasi_id,
           p.buyurtmachi_id, p_kompaniya_id as ijrochi_id, p.obs,
           coalesce((select jsonb_agg(jsonb_build_object('rol', 'nazoratchi', 'kompaniya_id', n.kompaniya_id) order by n.kompaniya_id)
                       from (select distinct kompaniya_id from nazoratchi n0 where n0.manba_id = p.manba_id) n), '[]'::jsonb) as qoshimcha
      from pudrat_sinov p where not p.sinov
    union all
    select 2, x.turi, 't2_tomon_aloqa', x.id, x.buyurtmachi_id, x.buyurtmachi_id, x.ijrochi_id, x.obs, '[]'::jsonb
      from aloqa_tur x where x.turi is not null and not x.sinov
  )
  select jsonb_build_object(
    'royxat', coalesce((select jsonb_agg(jsonb_build_object('turi', h.turi, 'manba_jadval', h.manba_jadval, 'manba_id', h.manba_id,
                 'obyektlar', to_jsonb(h.obs), 'egasi_kompaniya_id', h.egasi_id, 'buyurtmachi_kompaniya_id', h.buyurtmachi_id,
                 'ijrochi_kompaniya_id', h.ijrochi_id, 'buyurtmachi_kutilmoqda', h.buyurtmachi_id is null, 'qoshimcha_tomonlar', h.qoshimcha,
                 'mavjud', exists (select 1 from public.t2_bitim b where b.manba_jadval = h.manba_jadval and b.manba_id = h.manba_id))
               order by h.tartib, h.manba_id) from hammasi h), '[]'::jsonb),
    'otkazildi', coalesce((select jsonb_agg(z.e order by z.k, z.id) from (
                 select 1 as k, p.manba_id as id, jsonb_build_object('manba_jadval', 't2_shartnoma', 'manba_id', p.manba_id, 'sabab', 'sinov') as e
                   from pudrat_sinov p where p.sinov
                 union all
                 select 2, x.id, jsonb_build_object('manba_jadval', 't2_tomon_aloqa', 'manba_id', x.id, 'qarshi_rol', x.qarshi,
                   'sabab', case when x.sinov then 'sinov'
                                 when x.qarshi in ('zakazchik', 'buyurtmachi') then 'pudrat shartnomasining kirish kanali (bitim t2_shartnoma dan)'
                                 when x.qarshi = 'texnadzor' then 'texnadzor buyurtmachining vakili (t2_tomon_vakolat), alohida tomon emas'
                                 when x.qarshi = 'loyihachi' then 'obyekti kesishgan pudrat bitimi yo''q'
                                 else 'katalogda bitim turi yo''q (keyingi bosqich)' end)
                   from aloqa_tur x
                  where x.sinov or (x.turi is null and not (x.qarshi = 'loyihachi' and exists (select 1 from nazoratchi n where n.aloqa_id = x.id)))) z), '[]'::jsonb))
$$;

create or replace function public.t2_bitim_backfill_v1(p_actor_id bigint, p_kompaniya_id bigint, p_dry_run boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n jsonb; v_yangi integer := 0; v_tomon integer := 0; r jsonb; q jsonb; v_id bigint; v_b bigint; v_kut boolean; v_c integer;
        v_rejali_tomon integer;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_REQUIRED', 'error', 'Faqat platforma superadmini.');
  end if;
  if not exists (select 1 from public.t2_kompaniya where id = p_kompaniya_id and faol) then
    return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_YOQ');
  end if;
  if not coalesce(p_dry_run, true) and p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED');
  end if;
  v_n := public._t2_bitim_nomzod_v1(p_kompaniya_id);
  select coalesce(sum(case when (e ->> 'mavjud')::boolean then 0 else 2 end + jsonb_array_length(e -> 'qoshimcha_tomonlar')), 0)
    into v_rejali_tomon from jsonb_array_elements(v_n -> 'royxat') e;

  if not coalesce(p_dry_run, true) then
    for r in select e from jsonb_array_elements(v_n -> 'royxat') e loop
      v_id := null;
      if not (r ->> 'mavjud')::boolean then
        insert into public.t2_bitim (turi, egasi_kompaniya_id, manba_jadval, manba_id, yaratdi_actor_id, operation_id)
        values (r ->> 'turi', (r ->> 'egasi_kompaniya_id')::bigint, r ->> 'manba_jadval', (r ->> 'manba_id')::bigint, p_actor_id, p_operation_id)
        on conflict do nothing
        returning id into v_id;
        if v_id is not null then
          v_yangi := v_yangi + 1;
          v_b := (r ->> 'buyurtmachi_kompaniya_id')::bigint; v_kut := v_b is null;
          insert into public.t2_bitim_tomon (bitim_id, rol, kompaniya_id, holat) values (v_id, 'ijrochi', (r ->> 'ijrochi_kompaniya_id')::bigint, 'faol');
          -- Tizimda yo'q buyurtmachi: «kutilmoqda» o'rni, havola bilan to'ldiriladi (kompaniyani biz yaratmaymiz).
          insert into public.t2_bitim_tomon (bitim_id, rol, kompaniya_id, kirish_usuli, holat)
          values (v_id, 'buyurtmachi', v_b, case when v_kut then 'havola' end, case when v_kut then 'kutilmoqda' else 'faol' end);
          v_tomon := v_tomon + 2;
        end if;
      end if;
      if v_id is null then
        select b.id into v_id from public.t2_bitim b where b.manba_jadval = r ->> 'manba_jadval' and b.manba_id = (r ->> 'manba_id')::bigint;
      end if;
      for q in select x from jsonb_array_elements(r -> 'qoshimcha_tomonlar') x loop
        insert into public.t2_bitim_tomon (bitim_id, rol, kompaniya_id, holat)
        values (v_id, q ->> 'rol', (q ->> 'kompaniya_id')::bigint, 'faol')
        on conflict do nothing;
        get diagnostics v_c = row_count; v_tomon := v_tomon + v_c;
      end loop;
    end loop;
    -- Daraxt: sub/yetkazish/lab -> obyektlari kesishgan, buyurtmachisi ijrochi bo'lgan YAGONA pudrat bitimi.
    update public.t2_bitim c set ota_bitim_id = (
        select min(p.id) from public.t2_bitim p
         where p.turi = 'pudrat' and p.holat <> 'bekor'
           and public._t2_bitim_obyektlar_v1(p.id) && public._t2_bitim_obyektlar_v1(c.id)
           and exists (select 1 from public.t2_bitim_tomon t where t.bitim_id = p.id and t.rol = 'ijrochi' and t.kompaniya_id = c.egasi_kompaniya_id)
        having count(*) = 1)
     where c.operation_id = p_operation_id and c.turi <> 'pudrat' and c.ota_bitim_id is null;
  end if;

  return jsonb_build_object('ok', true, 'dry_run', coalesce(p_dry_run, true), 'kompaniya_id', p_kompaniya_id,
    'jami', jsonb_array_length(v_n -> 'royxat'),
    'yangi', case when coalesce(p_dry_run, true)
                  then (select count(*) from jsonb_array_elements(v_n -> 'royxat') e where not (e ->> 'mavjud')::boolean) else v_yangi end,
    'tomon_qatorlari', case when coalesce(p_dry_run, true) then v_rejali_tomon else v_tomon end,
    'turlar', (select coalesce(jsonb_object_agg(z.turi, z.n), '{}'::jsonb)
                 from (select e ->> 'turi' as turi, count(*) as n from jsonb_array_elements(v_n -> 'royxat') e group by 1) z),
    'royxat', v_n -> 'royxat', 'otkazildi', v_n -> 'otkazildi');
end $$;

-- ───────────── 6. Izohlar va grantlar (faqat service_role; shlyuz /api/bitim) ─────────────
comment on function public.t2_bitim_royxat_v1(bigint,bigint,bigint) is
  'versiya: texnik. Bitim reestri: faqat aktor kompaniyasi TOMON (yoki buyurtmachi vakili) bo''lgan bitimlar (summasiz, holat chizig''i manbadan). t2_qator o''qilmaydi.';
comment on function public.t2_bitim_ol_v1(bigint,bigint,bigint) is
  'versiya: texnik. Bitta bitim: tomonlar, vakillar, holat chizig''i, asboblar; summa faqat egasi yoki shartnoma_xulosa ruxsati bilan. Tomon emas -> TOPILMADI.';
comment on function public.t2_obyekt_pasport_v1(bigint,bigint,bigint) is
  'versiya: texnik. Obyekt pasporti + hayot sikli bosqichi; ishtirokchilar pulsiz. Egasi yoki bitim tomoni/vakili ko''radi.';
comment on function public.t2_bitim_backfill_v1(bigint,bigint,boolean,uuid) is
  'versiya: texnik. Mavjud shartnoma/aloqalardan bitim reestri qatorlari (faqat superadmin, dry_run sukut, sinov chiqariladi). Pul hisoblanmaydi.';

do $$ declare f text; begin
  foreach f in array array[
    'public._t2_bitim_sinovmi_v1(text)',
    'public._t2_bitim_obyektlar_v1(bigint)',
    'public._t2_bitim_nom_v1(bigint)',
    'public._t2_bitim_tomon_nom_v1(bigint)',
    'public._t2_bitim_vakillar_v1(bigint)',
    'public._t2_bitim_holat_v1(bigint)',
    'public._t2_bitim_korish_v1(bigint,bigint,bigint,bigint)',
    'public._t2_bitim_nomzod_idlar_v1(bigint)',
    'public._t2_bitim_nomzod_v1(bigint)',
    'public.t2_bitim_royxat_v1(bigint,bigint,bigint)',
    'public.t2_bitim_ol_v1(bigint,bigint,bigint)',
    'public.t2_obyekt_pasport_v1(bigint,bigint,bigint)',
    'public.t2_bitim_backfill_v1(bigint,bigint,boolean,uuid)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
