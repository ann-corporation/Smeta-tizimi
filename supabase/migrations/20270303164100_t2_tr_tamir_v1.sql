-- 20270303164100 t2_tr_tamir_v1 - TEXNIKA: TO (texnik xizmat) qoidalari, bajarilgan TO, ta'mir jurnali, ta'mirga ketgan ombor chiqimlari, hisoblagich qaydi.
-- QO'LLANMAGAN: egasi tasdig'i kerak. Faqat qo'shimcha (additive): mavjud funksiya qayta yozilmaydi, mavjud jadval ustuni o'zgarmaydi.
--
-- MASHINA: yangi mashina jadvali YO'Q. Kanonik mashina - t2_tr_mashina (domen.ts OXSHASHLAR); eski t2_texnika_mustaqil unga t2_tr_mashina.texnika_id orqali bog'lanadi.
-- KO'RSATKICH (odometr/moto-soat): manba - mashina kartasi (t2_tr_mashina.odometr_km / motosoat; reys tugaganda o'zi oshadi), karta bo'sh bo'lsa oxirgi bajarilgan reys.
--   Karta qiymati 0 NOMA'LUM deb olinadi: t2_tr_reys_yurish_v1 faqat bitta hisoblagich kiritilganda ikkinchisiga (NULL edi) 0 yozib qo'yadi - 0 "yangi mashina" ekanini isbotlamaydi.
--   Orqa sanali TO / ta'mir / qo'lda qiymat undan keyingi sanadagi ko'rsatkichni va almashgan hisoblagichni bosib ketmaydi; bekor qilinsa karta qolgan
--   eng yangi qayddan qayta chiqariladi (_t2_tr_hisoblagich_hisobla_v1).
-- MUDDAT: _t2_tr_to_muddat_v1 (frontend lib/texnika-tamir/model.ts bilan bir xil; ikkalasi bitta namunalar faylidan tekshiriladi). Oraliq va "yaqin" chegarasini faqat
--   foydalanuvchi kiritadi - tizim me'yor o'ylab topmaydi. Oxirgi TO yoki ko'rsatkich yo'q bo'lsa holat "nomalum".
-- EHTIYOT QISM: ikkinchi ombor hisobi YO'Q. Ta'mirga mavjud ombor CHIQIM qatori bog'lanadi; nom, birlik, miqdor har doim o'sha qatordan o'qiladi. Bitta chiqim - bitta ta'mir.
-- PUL YO'Q: narx, summa, xarajat bu yerda yo'q (egasi qarori kerak).
-- TA'MIRDAGI MASHINA: to'xtagan ta'mir ochilsa mavjud t2_tr_mashina.holat 'remontda' bo'ladi, tugasa 'faol' ga qaytadi - logistika doskasi buni allaqachon ko'rsatadi.
-- Ruxsat: yozish machinery.write; o'qish machinery.read yoki logistics.read; ombor chiqimlari (ro'yxat ham, ta'mirga bog'langan qismning nomi va miqdori ham) qo'shimcha warehouse.read yoki document.read. Faqat service_role.
-- OBYEKT DOIRASI: ruxsati ayrim obyektlar bilan cheklangan odam (_t2_topshiriq_doira) boshqa obyektdagi ta'mirni yozolmaydi va tafsilotini ko'rmaydi: faqat kunlari
--   va "yopiq" belgisi keladi (mashina ta'mirda ekani yashirilmaydi). Obyektsiz ta'mir, TO va ko'rsatkich - butun park (kompaniya) darajasida.
-- Rollback: .rollback.sql (yozuv bo'lsa jadvallar qoladi). Og'irlik: kichik jadvallar, o'qish bitta kompaniya bo'yicha.
begin;
set local lock_timeout = '3s';

do $pre$
begin
  if to_regclass('public.t2_tr_mashina') is null or to_regclass('public.t2_tr_reys') is null or to_regclass('public.t2_tr_operation') is null
     or to_regclass('public.t2_sklad_harakat') is null or to_regclass('public.t2_maydon_prostoy') is null
     or to_regprocedure('public._t2_tr_son(jsonb,text)') is null or to_regprocedure('public._t2_tr_sana(jsonb,text)') is null
     or to_regprocedure('public.t2_ombor_kalit_v1(text)') is null or to_regprocedure('public._t2_topshiriq_doira(bigint,bigint,bigint)') is null then
    raise exception '20270303164100: oldingi migratsiyalar yetishmaydi (20261108600000, 20261123000000, 20270101000000, 20270212014100)';
  end if;
end $pre$;

-- 1. Jadvallar ------------------------------------------------------------------------------------------------------------------------------
create table if not exists public.t2_tr_to_qoida (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  mashina_id bigint not null references public.t2_tr_mashina(id),
  nom text not null check (length(btrim(nom)) between 2 and 120),
  interval_km numeric(12,1) check (interval_km > 0),
  interval_soat numeric(12,1) check (interval_soat > 0),
  interval_kun integer check (interval_kun between 1 and 36500),
  yaqin_km numeric(12,1) check (yaqin_km >= 0),
  yaqin_soat numeric(12,1) check (yaqin_soat >= 0),
  yaqin_kun integer check (yaqin_kun >= 0),
  izoh text check (izoh is null or length(izoh) <= 500),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 500),
  versiya integer not null default 1,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_tr_to_qoida_interval_check check (interval_km is not null or interval_soat is not null or interval_kun is not null),
  constraint t2_tr_to_qoida_yaqin_check check ((yaqin_km is null or (interval_km is not null and yaqin_km <= interval_km))
    and (yaqin_soat is null or (interval_soat is not null and yaqin_soat <= interval_soat)) and (yaqin_kun is null or (interval_kun is not null and yaqin_kun <= interval_kun))),
  constraint t2_tr_to_qoida_bekor_check check (holat <> 'bekor' or bekor_sabab is not null)
);
comment on table public.t2_tr_to_qoida is 'TO qoidasi: xizmat turi (erkin nom) va oralig''i (km, moto-soat, kun). Oraliq va yaqin chegarasini foydalanuvchi kiritadi; yaqin_* NULL - chegara qo''yilmagan. Muddat saqlanmaydi, hisoblanadi.';
create unique index if not exists t2_tr_to_qoida_nom_uq on public.t2_tr_to_qoida (mashina_id, lower(btrim(nom))) where holat = 'faol';
create index if not exists t2_tr_to_qoida_k_idx on public.t2_tr_to_qoida (kompaniya_id, mashina_id);

create table if not exists public.t2_tr_to_yozuv (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  mashina_id bigint not null references public.t2_tr_mashina(id),
  qoida_id bigint not null references public.t2_tr_to_qoida(id),
  sana date not null,
  km numeric(12,1) check (km >= 0),
  motosoat numeric(12,1) check (motosoat >= 0),
  boshlangich boolean not null default false,
  bajaruvchi text check (bajaruvchi is null or length(bajaruvchi) <= 200),
  izoh text check (izoh is null or length(izoh) <= 1000),
  holat text not null default 'amalda' check (holat in ('amalda', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 500),
  bekor_actor_id bigint,
  bekor_vaqt timestamptz,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  constraint t2_tr_to_yozuv_bekor_check check ((holat = 'bekor') = (bekor_sabab is not null and bekor_actor_id is not null and bekor_vaqt is not null))
);
comment on table public.t2_tr_to_yozuv is 'Bajarilgan TO. "Oxirgi TO" - eng yangi (sana, id) amaldagi yozuv; bekor qilinsa avvalgisi o''zi qaytadi. boshlangich - tizimga kiritishdan oldin bajarilgani.';
create unique index if not exists t2_tr_to_yozuv_kun_uq on public.t2_tr_to_yozuv (qoida_id, sana) where holat = 'amalda';
create index if not exists t2_tr_to_yozuv_m_idx on public.t2_tr_to_yozuv (mashina_id, sana desc, id desc);

create table if not exists public.t2_tr_tamir (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  mashina_id bigint not null references public.t2_tr_mashina(id),
  obyekt_id bigint references public.t2_obyekt(id) on delete set null,
  prostoy_id bigint references public.t2_maydon_prostoy(id) on delete set null,
  buzilgan_sana date not null,
  xabar_bergan text check (xabar_bergan is null or length(xabar_bergan) <= 200),
  tavsif text not null check (length(btrim(tavsif)) between 3 and 2000),
  km numeric(12,1) check (km >= 0),
  motosoat numeric(12,1) check (motosoat >= 0),
  toxtagan_dan date,
  toxtagan_gacha date,
  nima_qilindi text check (nima_qilindi is null or length(nima_qilindi) <= 2000),
  bajaruvchi_turi text check (bajaruvchi_turi in ('oz', 'tashqi')),
  bajaruvchi text check (bajaruvchi is null or length(bajaruvchi) <= 200),
  tugagan_sana date,
  holat text not null default 'xabar' check (holat in ('xabar', 'tamirda', 'tugadi', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 500),
  karta_ozgardi boolean not null default false,
  versiya integer not null default 1,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_tr_tamir_sana_check check ((toxtagan_dan is null or toxtagan_dan >= buzilgan_sana) and (toxtagan_gacha is null or (toxtagan_dan is not null and toxtagan_gacha >= toxtagan_dan))
    and (tugagan_sana is null or tugagan_sana >= buzilgan_sana)),
  constraint t2_tr_tamir_tugadi_check check (holat <> 'tugadi' or (tugagan_sana is not null and nima_qilindi is not null and (toxtagan_dan is null or toxtagan_gacha is not null))),
  constraint t2_tr_tamir_bekor_check check (holat <> 'bekor' or bekor_sabab is not null)
);
comment on table public.t2_tr_tamir is 'Ta''mir jurnali: nosozlik xabari, ishdan chiqqan kunlar, nima qilindi, kim qildi. Pul yo''q. toxtagan_dan NULL - mashina to''xtamagan.';
comment on column public.t2_tr_tamir.toxtagan_gacha is 'Ishlamagan OXIRGI kun (shu kun ham kiradi). To''xtagan kunlar = gacha - dan + 1; ochiq ta''mirda bugungacha.';
comment on column public.t2_tr_tamir.karta_ozgardi is 'Shu ta''mir mashina kartasini faol -> remontda qilgan (bekor qilinsa qaytariladi).';
create index if not exists t2_tr_tamir_m_idx on public.t2_tr_tamir (mashina_id, buzilgan_sana desc, id desc);
create index if not exists t2_tr_tamir_k_idx on public.t2_tr_tamir (kompaniya_id, holat);

create table if not exists public.t2_tr_tamir_qism (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  tamir_id bigint not null references public.t2_tr_tamir(id),
  harakat_id bigint references public.t2_sklad_harakat(id) on delete set null,
  holat text not null default 'faol' check (holat in ('faol', 'ajratildi')),
  actor_id bigint not null,
  yaratildi timestamptz not null default now()
);
comment on table public.t2_tr_tamir_qism is 'Ta''mirga ketgan ehtiyot qism = mavjud ombor CHIQIM qatoriga havola. Nom, birlik, miqdor bu yerda SAQLANMAYDI - t2_sklad_harakat dan o''qiladi.';
create unique index if not exists t2_tr_tamir_qism_harakat_uq on public.t2_tr_tamir_qism (harakat_id) where holat = 'faol' and harakat_id is not null;
create index if not exists t2_tr_tamir_qism_t_idx on public.t2_tr_tamir_qism (tamir_id);

create table if not exists public.t2_tr_hisoblagich (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  mashina_id bigint not null references public.t2_tr_mashina(id),
  sana date not null,
  km numeric(12,1) check (km >= 0),
  motosoat numeric(12,1) check (motosoat >= 0),
  eski_km numeric(12,1),
  eski_motosoat numeric(12,1),
  karta_km numeric(12,1),
  karta_motosoat numeric(12,1),
  reys_keyin_km boolean not null default false,
  reys_keyin_soat boolean not null default false,
  manba text not null check (manba in ('qolda', 'to', 'tamir')),
  manba_id bigint,
  izoh text check (izoh is null or length(izoh) <= 500),
  holat text not null default 'amalda' check (holat in ('amalda', 'bekor')),
  actor_id bigint not null,
  yaratildi timestamptz not null default now()
);
comment on table public.t2_tr_hisoblagich is 'Ko''rsatkich qaydlari (qo''lda, TO, ta''mir). Joriy qiymat - t2_tr_mashina da (bitta haqiqat); u shu qaydlardan _t2_tr_hisoblagich_hisobla_v1 bilan chiqariladi.';
comment on column public.t2_tr_hisoblagich.eski_km is 'Qayd yozilgan paytdagi karta qiymati. Undan oldingi qayddagi karta_km dan farq qilsa - orada reys yoki karta tahriri o''zgartirgan.';
comment on column public.t2_tr_hisoblagich.karta_km is 'Shu qayddan keyingi karta qiymati (bekor qilishda oxirgi qaydda yangilanadi). km dan farq qilsa - qayd faqat tarixda.';
comment on column public.t2_tr_hisoblagich.reys_keyin_km is 'Yozilgan paytda bundan keyingi sanada tugagan reysning kiritilgan km si bor edi: orqa sanali qiymat kartani o''zgartirmaydi.';
create index if not exists t2_tr_hisoblagich_m_idx on public.t2_tr_hisoblagich (mashina_id, sana desc, id desc);

do $rls$
declare t text;
begin
  foreach t in array array['t2_tr_to_qoida', 't2_tr_to_yozuv', 't2_tr_tamir', 't2_tr_tamir_qism', 't2_tr_hisoblagich'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);   -- yozish faqat quyidagi funksiya orqali
  end loop;
end $rls$;

-- 2. Yordamchilar ---------------------------------------------------------------------------------------------------------------------------
create or replace function public._t2_tr_tamir_id_v1(p jsonb, p_kalit text)
returns bigint language plpgsql immutable set search_path = public, pg_temp as $$
declare v text := nullif(btrim(p->>p_kalit), '');
begin
  if v is null then return null; end if;
  if v !~ '^[1-9][0-9]{0,15}$' then raise exception 'TR_RAQAM_NOTOGRI:%', p_kalit using errcode = '22023'; end if;
  return v::bigint;
end $$;

-- Odamga ochiq obyektlar (mavjud doira qoidasi): bir marta hisoblanadi, keyin ro'yxat qatorlari shu massiv bilan solishtiriladi.
create or replace function public._t2_tr_tamir_doira_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns bigint[] language sql stable set search_path = public, pg_temp as $$
  select coalesce(array_agg(o.id), '{}') from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, o.id)
$$;

-- Bitta mezon (km / soat / kun): qoldi < 0 - otgan; 0 - bugun yetdi (chegarasiz ham "yaqin"); chegara ichida - yaqin; aks holda vaqtida. Yetishmasa - nomalum + sabab.
create or replace function public._t2_tr_to_mezon_v1(p_tur text, p_interval numeric, p_yaqin numeric, p_oxirgi numeric, p_hozir numeric)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('tur', p_tur, 'keyingi', p_oxirgi + p_interval,
    'qoldi', case when p_hozir >= p_oxirgi then p_oxirgi + p_interval - p_hozir end,
    'holat', case when p_oxirgi is null or p_hozir is null or p_hozir < p_oxirgi then 'nomalum'
                  when p_oxirgi + p_interval - p_hozir < 0 then 'otgan'
                  when p_oxirgi + p_interval - p_hozir = 0 or p_oxirgi + p_interval - p_hozir <= p_yaqin then 'yaqin' else 'vaqtida' end,
    'sabab', case when p_oxirgi is null then 'oxirgi_yoq' when p_hozir is null then 'korsatkich_yoq' when p_hozir < p_oxirgi then 'hisoblagich_kichik' end,
    'chegara_yoq', p_yaqin is null)
$$;

-- Qoida holati: eng og'iri. Tartib: otgan > yaqin > nomalum > vaqtida (bitta mezon noma'lum bo'lsa "vaqtida" deyilmaydi).
create or replace function public._t2_tr_to_muddat_v1(p_ikm numeric, p_isoat numeric, p_ikun numeric, p_ykm numeric, p_ysoat numeric, p_ykun numeric,
  p_oxirgi_sana date, p_oxirgi_km numeric, p_oxirgi_soat numeric, p_km numeric, p_soat numeric, p_bugun date)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  with m as (
    select 1 as n, public._t2_tr_to_mezon_v1('km', p_ikm, p_ykm, p_oxirgi_km, p_km) as j where p_ikm is not null
    union all select 2, public._t2_tr_to_mezon_v1('soat', p_isoat, p_ysoat, p_oxirgi_soat, p_soat) where p_isoat is not null
    union all select 3, x.j || jsonb_build_object('keyingi', p_oxirgi_sana + p_ikun::integer)
      from (select public._t2_tr_to_mezon_v1('kun', p_ikun, p_ykun, (p_oxirgi_sana - date '2000-01-01')::numeric, (p_bugun - date '2000-01-01')::numeric) as j) x where p_ikun is not null)
  select jsonb_build_object(
    'holat', case when bool_or(j->>'holat' = 'otgan') then 'otgan' when bool_or(j->>'holat' = 'yaqin') then 'yaqin'
                  when bool_or(j->>'holat' = 'nomalum') or count(*) = 0 then 'nomalum' else 'vaqtida' end,
    'mezonlar', coalesce(jsonb_agg(j order by n), '[]'::jsonb)) from m
$$;

-- Mashinaning hozirgi ko'rsatkichlari: karta (0 - noma'lum), karta bo'sh bo'lsa oxirgi bajarilgan reys. sana - shu qiymat qayd etilgan oxirgi kun; NULL - qachonligi noma'lum.
create or replace function public._t2_tr_korsatkich_v1(p_kompaniya_id bigint)
returns table (mashina_id bigint, km numeric, km_sana date, km_manba text, soat numeric, soat_sana date, soat_manba text)
language sql stable set search_path = public, pg_temp as $$
  select m.id, coalesce(nullif(m.odometr_km, 0), rk.v), case when nullif(m.odometr_km, 0) is null then rk.sana else sk.sana end,
         case when nullif(m.odometr_km, 0) is not null then 'karta' when rk.v is not null then 'reys' end,
         coalesce(nullif(m.motosoat, 0), rs.v), case when nullif(m.motosoat, 0) is null then rs.sana else ss.sana end,
         case when nullif(m.motosoat, 0) is not null then 'karta' when rs.v is not null then 'reys' end
    from public.t2_tr_mashina m
    left join lateral (select coalesce(nullif(r.km_oxiri, 0), nullif(r.km_boshi, 0)) as v, r.sana from public.t2_tr_reys r
       where r.mashina_id = m.id and r.holat in ('yolda', 'yetkazildi', 'yopildi') and coalesce(nullif(r.km_oxiri, 0), nullif(r.km_boshi, 0)) is not null order by r.sana desc, r.id desc limit 1) rk on true
    left join lateral (select coalesce(nullif(r.moto_oxiri, 0), nullif(r.moto_boshi, 0)) as v, r.sana from public.t2_tr_reys r
       where r.mashina_id = m.id and r.holat in ('yolda', 'yetkazildi', 'yopildi') and coalesce(nullif(r.moto_oxiri, 0), nullif(r.moto_boshi, 0)) is not null order by r.sana desc, r.id desc limit 1) rs on true
    left join lateral (select max(z.sana) as sana from (
       select r.sana from public.t2_tr_reys r where r.mashina_id = m.id and r.holat in ('yolda', 'yetkazildi', 'yopildi') and m.odometr_km in (r.km_oxiri, r.km_boshi)
       union all select h.sana from public.t2_tr_hisoblagich h where h.mashina_id = m.id and h.holat = 'amalda' and h.km = m.odometr_km) z) sk on true
    left join lateral (select max(z.sana) as sana from (
       select r.sana from public.t2_tr_reys r where r.mashina_id = m.id and r.holat in ('yolda', 'yetkazildi', 'yopildi') and m.motosoat in (r.moto_oxiri, r.moto_boshi)
       union all select h.sana from public.t2_tr_hisoblagich h where h.mashina_id = m.id and h.holat = 'amalda' and h.motosoat = m.motosoat) z) ss on true
   where m.kompaniya_id = p_kompaniya_id
$$;

-- KARTA KO'RSATKICHI bitta joyda chiqariladi (yozishda ham, bekor qilishda ham): qaydlar yozilgan tartibda ko'riladi, bekor qilingani tashlanadi.
--   * bundan KEYINGI sanali ko'rsatkich bor (qayd yoki km si kiritilgan tugagan reys) - orqa sanali qiymat faqat tarixda;
--   * hisoblagich almashgan (qo'lda kamaytirilgan) kundan oldingi, o'sha kunning o'zida esa eski hisoblagichdagidan kichik bo'lmagan qiymat - faqat tarixda;
--   * TO / ta'mir ko'rsatkichi kartani faqat oshiradi, qo'lda yozilgani almashtiradi;
--   * orada reys yoki karta tahriri o'zgartirgan bo'lsa (eski_* oldingi karta_* ga teng emas) - o'sha qiymat yangi asos.
-- p_yangi_id - hozirgina yozilgan qayd (true: u kamida bitta hisoblagichda faqat tarixda qoldi); null - bekor qilingandan keyingi qayta hisob.
create or replace function public._t2_tr_hisoblagich_hisobla_v1(p_mashina_id bigint, p_yangi_id bigint)
returns boolean language plpgsql set search_path = public, pg_temp as $$
declare
  m public.t2_tr_mashina; h record; v_nima text; v_joriy numeric; v_oldingi numeric; v_oldingi_kun date; v_asos timestamptz; v_max date; v_dan date; v_gacha date; v_chegara numeric; v_reys numeric;
  v_karta numeric; v_otdi boolean; v_tarix boolean := false; v_km numeric; v_soat numeric; v_oxirgi bigint;
begin
  select * into m from public.t2_tr_mashina where id = p_mashina_id;
  v_km := m.odometr_km; v_soat := m.motosoat;
  select max(x.id) into v_oxirgi from public.t2_tr_hisoblagich x where x.mashina_id = p_mashina_id;
  if v_oxirgi is null then return false; end if;
  foreach v_nima in array array['km', 'soat'] loop
    v_karta := case v_nima when 'km' then m.odometr_km else m.motosoat end;
    v_asos := null; v_joriy := null; v_oldingi := null; v_max := null; v_dan := null; v_gacha := null; v_chegara := null;
    for h in select x.id, x.sana, x.manba, x.holat, x.yaratildi, (x.yaratildi at time zone 'Asia/Tashkent')::date as kun, case v_nima when 'km' then x.km else x.motosoat end as qiymat,
                    case v_nima when 'km' then x.eski_km else x.eski_motosoat end as eski, case v_nima when 'km' then x.karta_km else x.karta_motosoat end as karta,
                    case v_nima when 'km' then x.reys_keyin_km else x.reys_keyin_soat end as reys_keyin
               from public.t2_tr_hisoblagich x where x.mashina_id = p_mashina_id order by x.id loop
      if v_asos is null or h.eski is distinct from v_oldingi then
        if v_asos is not null and h.eski < v_oldingi then v_dan := v_oldingi_kun; v_gacha := h.kun - 1; v_chegara := v_oldingi; end if;   -- kartada kamaytirilgan: aniq kuni noma'lum
        v_joriy := h.eski; v_asos := h.yaratildi;
      end if;
      if h.holat = 'amalda' and h.qiymat is not null then
        v_otdi := h.reys_keyin or coalesce(v_max > h.sana, false) or coalesce(h.sana < v_dan, false) or (h.manba <> 'qolda' and coalesce(h.sana <= v_gacha and h.qiymat >= v_chegara, false));
        if not v_otdi and h.manba = 'qolda' then
          if h.qiymat < v_joriy then v_dan := h.sana; v_gacha := h.sana; v_chegara := v_joriy; end if;
          v_joriy := h.qiymat;
        elsif not v_otdi and h.qiymat > coalesce(v_joriy, 0) then v_joriy := h.qiymat;
        end if;
        if h.id = p_yangi_id and v_otdi then v_tarix := true; end if;
        v_max := greatest(v_max, h.sana);
      end if;
      v_oldingi := h.karta; v_oldingi_kun := h.kun;
    end loop;
    if p_yangi_id is null then
      if v_oldingi is distinct from v_karta then continue; end if;   -- oxirgi qayddan keyin reys yoki karta tahriri o'zgartirgan: tegilmaydi
      if coalesce(v_joriy, 0) < v_karta then   -- tugagan reysning kiritilgan km si ham ko'rsatkich: undan pastga tushmaydi
        select max(x.v) into v_reys from (select case v_nima when 'km' then r.km_oxiri else r.moto_oxiri end as v, r.sana, r.yaratildi from public.t2_tr_reys r
            where r.mashina_id = p_mashina_id and r.holat in ('yetkazildi', 'yopildi')) x where x.v <= v_karta and (x.v = v_karta or x.yaratildi >= v_asos) and (v_gacha is null or x.sana > v_gacha);
        if v_reys > coalesce(v_joriy, 0) then v_joriy := v_reys; end if;
      end if;
    end if;
    if v_nima = 'km' then v_km := v_joriy; update public.t2_tr_hisoblagich x set karta_km = v_joriy where x.id = v_oxirgi and x.karta_km is distinct from v_joriy;
    else v_soat := v_joriy; update public.t2_tr_hisoblagich x set karta_motosoat = v_joriy where x.id = v_oxirgi and x.karta_motosoat is distinct from v_joriy; end if;
  end loop;
  if v_km is distinct from m.odometr_km or v_soat is distinct from m.motosoat then
    update public.t2_tr_mashina x set odometr_km = v_km, motosoat = v_soat, versiya = x.versiya + 1, yangilandi = now() where x.id = p_mashina_id;
  end if;
  return v_tarix;
end $$;

-- Yangi ko'rsatkich qaydi (TO, ta'mir, qo'lda). true - keyingi sanada ko'rsatkich bor: karta o'zgarmadi, qiymat tarixda.
create or replace function public._t2_tr_hisoblagich_qayd_v1(p_kompaniya_id bigint, p_mashina_id bigint, p_actor_id bigint, p_sana date, p_km numeric, p_soat numeric, p_manba text, p_manba_id bigint, p_izoh text)
returns boolean language plpgsql set search_path = public, pg_temp as $$
declare v_id bigint;
begin
  if p_km is null and p_soat is null then return false; end if;
  insert into public.t2_tr_hisoblagich (kompaniya_id, mashina_id, sana, km, motosoat, eski_km, eski_motosoat, reys_keyin_km, reys_keyin_soat, manba, manba_id, izoh, actor_id)
    select p_kompaniya_id, m.id, p_sana, p_km, p_soat, m.odometr_km, m.motosoat, coalesce(r.km, false), coalesce(r.soat, false), p_manba, p_manba_id, p_izoh, p_actor_id
      from public.t2_tr_mashina m cross join lateral (select bool_or(z.km_oxiri > 0) as km, bool_or(z.moto_oxiri > 0) as soat from public.t2_tr_reys z
             where z.mashina_id = m.id and z.sana > p_sana and z.holat in ('yetkazildi', 'yopildi')) r
     where m.id = p_mashina_id and m.kompaniya_id = p_kompaniya_id returning id into v_id;
  return public._t2_tr_hisoblagich_hisobla_v1(p_mashina_id, v_id);
end $$;

-- Mashina kartasi holati: to'xtagan ochiq ta'mir bor -> remontda; oxirgisi yopilsa -> faol. nofaol mashinaga tegilmaydi.
create or replace function public._t2_tr_tamir_karta_v1(p_mashina_id bigint, p_tamir_id bigint, p_bekor boolean)
returns void language plpgsql set search_path = public, pg_temp as $$
declare v_holat text; t public.t2_tr_tamir; v_boshqa bigint; v_ochiq boolean;
begin
  select holat into v_holat from public.t2_tr_mashina where id = p_mashina_id;
  select * into t from public.t2_tr_tamir where id = p_tamir_id;
  v_ochiq := t.holat in ('xabar', 'tamirda') and t.toxtagan_dan is not null;
  if v_ochiq then
    if v_holat = 'faol' then
      update public.t2_tr_mashina x set holat = 'remontda', versiya = x.versiya + 1, yangilandi = now() where x.id = p_mashina_id;
      update public.t2_tr_tamir set karta_ozgardi = true where id = t.id;
    end if;
    return;
  end if;
  select x.id into v_boshqa from public.t2_tr_tamir x where x.mashina_id = p_mashina_id and x.id <> t.id and x.holat in ('xabar', 'tamirda') and x.toxtagan_dan is not null order by x.id limit 1;
  if v_boshqa is not null then
    if t.karta_ozgardi then
      update public.t2_tr_tamir set karta_ozgardi = true where id = v_boshqa;
      update public.t2_tr_tamir set karta_ozgardi = false where id = t.id;
    end if;
    return;
  end if;
  if v_holat = 'remontda' and (t.karta_ozgardi or (not p_bekor and t.holat = 'tugadi' and t.toxtagan_dan is not null)) then
    update public.t2_tr_mashina x set holat = 'faol', versiya = x.versiya + 1, yangilandi = now() where x.id = p_mashina_id;
  end if;
  if t.karta_ozgardi then update public.t2_tr_tamir set karta_ozgardi = false where id = t.id; end if;
end $$;

-- Ombor CHIQIM qatorlari (faqat o'qish). bekor - ombor uni teskari qilgan yoki to'liq qaytarib olgan; M-29 spisaniyasi, storno va teskari yozuvlar chiqim hisoblanmaydi.
create or replace function public._t2_tr_tamir_chiqim_v1(p_kompaniya_id bigint, p_idlar bigint[])
returns table (id bigint, sana date, nomi text, birligi text, miqdor numeric, qaytgan numeric, kimga text, izoh text, sklad_id bigint, obyekt_id bigint, bekor boolean)
language sql stable set search_path = public, pg_temp as $$
  with q as (select h.c11_juft_id as asl, sum(h.obyomi) as v from public.t2_sklad_harakat h
      where h.kompaniya_id = p_kompaniya_id and h.manba = 'ombor_chiqim_qaytarish_v1' and h.holat = 'faol' and h.c11_juft_id is not null and (p_idlar is null or h.c11_juft_id = any(p_idlar)) group by 1),
  t as (select coalesce(h.c11_storno_of_id, h.c11_juft_id) as asl from public.t2_sklad_harakat h
      where h.kompaniya_id = p_kompaniya_id and h.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and h.holat = 'faol' and (p_idlar is null or coalesce(h.c11_storno_of_id, h.c11_juft_id) = any(p_idlar)) group by 1)
  select h.id, h.sana, h.nomi, h.birligi, h.obyomi, coalesce(q.v, 0), h.qabul_qiluvchi, h.izoh, h.c11_sklad_id, coalesce(h.obyekt_id, h.c11_hedef_obyekt_id),
         h.holat <> 'faol' or t.asl is not null or coalesce(q.v, 0) >= h.obyomi
    from public.t2_sklad_harakat h left join q on q.asl = h.id left join t on t.asl = h.id
   where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'rasxod' and h.m29_hujjat_id is null and h.c11_storno_of_id is null
     and coalesce(h.manba, '') not in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and (p_idlar is null or h.id = any(p_idlar))
$$;

-- 3. Yozish ---------------------------------------------------------------------------------------------------------------------------------
-- p_data.amal: qoida_saqla | qoida_bekor | to_bajarildi | to_bekor | hisoblagich | tamir_och | tamir_tahrir | tamir_tugat | tamir_bekor | qism_bogla | qism_ajrat
create or replace function public.t2_tr_tamir_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_amal text := p_data->>'amal'; v_hash text; v_old record; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_natija jsonb; v_xato text; v_kons text;
  m public.t2_tr_mashina; q public.t2_tr_to_qoida; y public.t2_tr_to_yozuv; t public.t2_tr_tamir; v_mid bigint; v_id bigint; v_ids bigint[]; v_sana date; v_km numeric; v_soat numeric;
  v_ver integer; v_sabab text; v_obyekt bigint; v_prostoy bigint; v_dan date; v_gacha date; v_tur text; v_h text; r record; v_n integer; v_soni integer := 0; v_tarix boolean := false;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'machinery.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 50000
     or coalesce(v_amal, '') not in ('qoida_saqla', 'qoida_bekor', 'to_bajarildi', 'to_bekor', 'hisoblagich', 'tamir_och', 'tamir_tahrir', 'tamir_tugat', 'tamir_bekor', 'qism_bogla', 'qism_ajrat') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'maydon', 'amal'); end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_tr_tamir:' || p_kompaniya_id || ':' || p_operation_id, 0));
  v_hash := md5(jsonb_build_object('a', p_actor_id, 'd', p_data)::text);
  select o.amal, o.natija into v_old from public.t2_tr_operation o where o.kompaniya_id = p_kompaniya_id and o.operation_id = p_operation_id;
  if found then
    if v_old.amal <> 'tamir_' || v_hash then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return v_old.natija || jsonb_build_object('takror', true);
  end if;

  begin  -- xato bo'lsa shu blokdagi hamma yozuv qaytadi
    v_ver := public._t2_tr_tamir_id_v1(p_data, 'versiya')::integer;
    v_sabab := public._t2_tr_matn(p_data, 'sabab', 500);
    v_km := public._t2_tr_son(p_data, 'km'); v_soat := public._t2_tr_son(p_data, 'motosoat');
    if v_km < 0 or v_soat < 0 then raise exception 'KOD:INVALID_INPUT'; end if;

    -- Qaysi mashina (kompaniya chegarasi shu yerda) va qator qulfi
    if v_amal in ('qoida_bekor') or (v_amal = 'qoida_saqla' and public._t2_tr_tamir_id_v1(p_data, 'id') is not null) then
      select * into q from public.t2_tr_to_qoida x where x.id = public._t2_tr_tamir_id_v1(p_data, 'id') and x.kompaniya_id = p_kompaniya_id;
      if not found or q.holat <> 'faol' then raise exception 'KOD:QOIDA_TOPILMADI'; end if; v_mid := q.mashina_id;
    elsif v_amal = 'to_bekor' then
      select * into y from public.t2_tr_to_yozuv x where x.id = public._t2_tr_tamir_id_v1(p_data, 'id') and x.kompaniya_id = p_kompaniya_id;
      if not found then raise exception 'KOD:YOZUV_TOPILMADI'; end if; v_mid := y.mashina_id;
    elsif v_amal in ('tamir_tahrir', 'tamir_tugat', 'tamir_bekor', 'qism_bogla') then
      select * into t from public.t2_tr_tamir x where x.id = public._t2_tr_tamir_id_v1(p_data, 'id') and x.kompaniya_id = p_kompaniya_id;
      if not found then raise exception 'KOD:TAMIR_TOPILMADI'; end if; v_mid := t.mashina_id;
    elsif v_amal = 'qism_ajrat' then
      select x.* into t from public.t2_tr_tamir_qism p join public.t2_tr_tamir x on x.id = p.tamir_id where p.id = public._t2_tr_tamir_id_v1(p_data, 'id') and p.kompaniya_id = p_kompaniya_id and p.holat = 'faol';
      if not found then raise exception 'KOD:YOZUV_TOPILMADI'; end if; v_mid := t.mashina_id;
    else v_mid := public._t2_tr_tamir_id_v1(p_data, 'mashina_id'); end if;
    select * into m from public.t2_tr_mashina x where x.id = v_mid and x.kompaniya_id = p_kompaniya_id for update;
    if not found then raise exception 'KOD:MASHINA_TOPILMADI'; end if;
    -- Qulfdan keyin qayta o'qiladi: kutib turganda boshqa odam o'zgartirgan bo'lishi mumkin
    if q.id is not null then select * into q from public.t2_tr_to_qoida x where x.id = q.id; if q.holat <> 'faol' then raise exception 'KOD:QOIDA_TOPILMADI'; end if; end if;
    if y.id is not null then select * into y from public.t2_tr_to_yozuv x where x.id = y.id; end if;
    if t.id is not null then select * into t from public.t2_tr_tamir x where x.id = t.id; end if;
    if (q.id is not null and q.versiya is distinct from v_ver) or (v_amal in ('tamir_tahrir', 'tamir_tugat', 'tamir_bekor') and t.versiya is distinct from v_ver)
       or (v_amal = 'hisoblagich' and m.versiya is distinct from v_ver) then raise exception 'KOD:VERSIYA_ESKI'; end if;
    if t.obyekt_id is not null and not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, t.obyekt_id) then raise exception 'KOD:DOIRA_YOQ'; end if;
    if v_amal in ('qoida_bekor', 'to_bekor', 'tamir_bekor') and (v_sabab is null or length(v_sabab) < 3) then raise exception 'KOD:SABAB_KERAK'; end if;

    if v_amal = 'qoida_saqla' then
      if q.id is null then
        insert into public.t2_tr_to_qoida (kompaniya_id, mashina_id, nom, interval_km, interval_soat, interval_kun, yaqin_km, yaqin_soat, yaqin_kun, izoh, actor_id)
          values (p_kompaniya_id, m.id, coalesce(public._t2_tr_matn(p_data, 'nom', 120), ''), public._t2_tr_son(p_data, 'interval_km'), public._t2_tr_son(p_data, 'interval_soat'), public._t2_tr_tamir_id_v1(p_data, 'interval_kun')::integer,
            public._t2_tr_son(p_data, 'yaqin_km'), public._t2_tr_son(p_data, 'yaqin_soat'), public._t2_tr_son(p_data, 'yaqin_kun')::integer, public._t2_tr_matn(p_data, 'izoh', 500), p_actor_id) returning * into q;
        v_sana := public._t2_tr_sana(p_data, 'oxirgi_sana');   -- tizimga kiritishdan oldin bajarilgan oxirgi TO (ixtiyoriy)
        if v_sana is null and (v_km is not null or v_soat is not null) then raise exception 'KOD:SANA_KERAK'; end if;
        if v_sana > v_bugun then raise exception 'KOD:DATE_IN_FUTURE'; end if;
        if v_sana = v_bugun and (v_km < coalesce(m.odometr_km, 0) or v_soat < coalesce(m.motosoat, 0)) then raise exception 'KOD:KORSATKICH_KICHIK'; end if;
        if v_sana is not null then
          insert into public.t2_tr_to_yozuv (kompaniya_id, mashina_id, qoida_id, sana, km, motosoat, boshlangich, actor_id) values (p_kompaniya_id, m.id, q.id, v_sana, v_km, v_soat, true, p_actor_id) returning id into v_id;
          v_tarix := public._t2_tr_hisoblagich_qayd_v1(p_kompaniya_id, m.id, p_actor_id, v_sana, v_km, v_soat, 'to', v_id, null);
        end if;
      else
        update public.t2_tr_to_qoida x set nom = coalesce(public._t2_tr_matn(p_data, 'nom', 120), ''), interval_km = public._t2_tr_son(p_data, 'interval_km'), interval_soat = public._t2_tr_son(p_data, 'interval_soat'),
          interval_kun = public._t2_tr_tamir_id_v1(p_data, 'interval_kun')::integer, yaqin_km = public._t2_tr_son(p_data, 'yaqin_km'), yaqin_soat = public._t2_tr_son(p_data, 'yaqin_soat'), yaqin_kun = public._t2_tr_son(p_data, 'yaqin_kun')::integer,
          izoh = public._t2_tr_matn(p_data, 'izoh', 500), versiya = x.versiya + 1, yangilandi = now() where x.id = q.id returning * into q;
      end if;
      v_natija := jsonb_build_object('ok', true, 'id', q.id, 'mashina_id', m.id, 'versiya', q.versiya);

    elsif v_amal = 'qoida_bekor' then
      update public.t2_tr_to_qoida x set holat = 'bekor', bekor_sabab = v_sabab, versiya = x.versiya + 1, yangilandi = now() where x.id = q.id;
      v_natija := jsonb_build_object('ok', true, 'id', q.id, 'mashina_id', m.id);

    elsif v_amal = 'to_bajarildi' then
      v_sana := public._t2_tr_sana(p_data, 'sana');
      if v_sana is null then raise exception 'KOD:SANA_KERAK'; end if;
      if v_sana > v_bugun then raise exception 'KOD:DATE_IN_FUTURE'; end if;
      if v_sana = v_bugun and (v_km < coalesce(m.odometr_km, 0) or v_soat < coalesce(m.motosoat, 0)) then raise exception 'KOD:KORSATKICH_KICHIK'; end if;
      if jsonb_typeof(p_data->'qoida_idlar') is distinct from 'array' or jsonb_array_length(p_data->'qoida_idlar') not between 1 and 50 then raise exception 'KOD:INVALID_INPUT'; end if;
      select array_agg(distinct public._t2_tr_tamir_id_v1(jsonb_build_object('i', e), 'i')) into v_ids from jsonb_array_elements_text(p_data->'qoida_idlar') e;
      select count(*) into v_n from public.t2_tr_to_qoida x where x.id = any(v_ids) and x.mashina_id = m.id and x.holat = 'faol';
      if v_n <> cardinality(v_ids) then raise exception 'KOD:QOIDA_TOPILMADI'; end if;
      for r in select x.id from public.t2_tr_to_qoida x where x.id = any(v_ids) order by x.id loop
        insert into public.t2_tr_to_yozuv (kompaniya_id, mashina_id, qoida_id, sana, km, motosoat, bajaruvchi, izoh, actor_id)
          values (p_kompaniya_id, m.id, r.id, v_sana, v_km, v_soat, public._t2_tr_matn(p_data, 'bajaruvchi', 200), public._t2_tr_matn(p_data, 'izoh', 1000), p_actor_id) returning id into v_id;
        v_tarix := public._t2_tr_hisoblagich_qayd_v1(p_kompaniya_id, m.id, p_actor_id, v_sana, v_km, v_soat, 'to', v_id, null);
      end loop;
      v_natija := jsonb_build_object('ok', true, 'mashina_id', m.id, 'soni', v_n);

    elsif v_amal = 'to_bekor' then
      if y.holat = 'bekor' then raise exception 'KOD:ALREADY_REVERSED'; end if;
      update public.t2_tr_to_yozuv set holat = 'bekor', bekor_sabab = v_sabab, bekor_actor_id = p_actor_id, bekor_vaqt = now() where id = y.id;
      update public.t2_tr_hisoblagich x set holat = 'bekor' where x.mashina_id = m.id and x.manba = 'to' and x.manba_id = y.id and x.holat = 'amalda';
      if found then perform public._t2_tr_hisoblagich_hisobla_v1(m.id, null); end if;
      v_natija := jsonb_build_object('ok', true, 'id', y.id, 'mashina_id', m.id);

    elsif v_amal = 'hisoblagich' then
      v_sana := coalesce(public._t2_tr_sana(p_data, 'sana'), v_bugun);
      if v_sana > v_bugun then raise exception 'KOD:DATE_IN_FUTURE'; end if;
      if v_km is null and v_soat is null or v_km = 0 or v_soat = 0 then raise exception 'KOD:INVALID_INPUT'; end if;
      v_tarix := public._t2_tr_hisoblagich_qayd_v1(p_kompaniya_id, m.id, p_actor_id, v_sana, v_km, v_soat, 'qolda', null, v_sabab);
      select max(x.id) into v_id from public.t2_tr_hisoblagich x where x.mashina_id = m.id;
      -- Kartani kamaytirish faqat sabab bilan (hisoblagich almashgan yoki avval xato kiritilgan); sababsiz bo'lsa shu blokdagi yozuv qaytadi
      if (v_sabab is null or length(v_sabab) < 3) and exists (select 1 from public.t2_tr_mashina x where x.id = m.id and (x.odometr_km < m.odometr_km or x.motosoat < m.motosoat)) then raise exception 'KOD:SABAB_KERAK'; end if;
      select * into m from public.t2_tr_mashina x where x.id = m.id;
      v_natija := jsonb_build_object('ok', true, 'id', v_id, 'mashina_id', m.id, 'versiya', m.versiya);

    elsif v_amal in ('tamir_och', 'tamir_tahrir', 'tamir_tugat') then
      if v_amal <> 'tamir_och' and t.holat not in ('xabar', 'tamirda') then raise exception 'KOD:TAMIR_YOPIQ'; end if;
      v_sana := case when v_amal = 'tamir_och' then public._t2_tr_sana(p_data, 'buzilgan_sana') else t.buzilgan_sana end;
      if v_sana is null then raise exception 'KOD:SANA_KERAK'; end if;
      v_obyekt := case when v_amal = 'tamir_och' or p_data ? 'obyekt_id' then public._t2_tr_tamir_id_v1(p_data, 'obyekt_id') else t.obyekt_id end;
      if v_obyekt is not null and not exists (select 1 from public.t2_obyekt o where o.id = v_obyekt and o.kompaniya_id = p_kompaniya_id) then raise exception 'KOD:OBYEKT_BEGONA'; end if;
      if v_obyekt is not null and not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_obyekt) then raise exception 'KOD:DOIRA_YOQ'; end if;
      v_prostoy := case when v_amal = 'tamir_och' or p_data ? 'prostoy_id' then public._t2_tr_tamir_id_v1(p_data, 'prostoy_id') else t.prostoy_id end;
      if v_prostoy is not null and not exists (select 1 from public.t2_maydon_prostoy p where p.id = v_prostoy and p.kompaniya_id = p_kompaniya_id and p.sabab = 'texnika' and (p.id = t.prostoy_id or (p.holat = 'faol' and public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p.obyekt_id)))) then
        raise exception 'KOD:PROSTOY_TOPILMADI'; end if;
      v_dan := case when v_amal = 'tamir_och' or p_data ? 'toxtagan_dan' then public._t2_tr_sana(p_data, 'toxtagan_dan') else t.toxtagan_dan end;
      v_gacha := case when v_amal = 'tamir_tugat' then public._t2_tr_sana(p_data, 'toxtagan_gacha') end;
      if greatest(v_sana, v_dan, v_gacha, public._t2_tr_sana(p_data, 'tugagan_sana')) > v_bugun then raise exception 'KOD:DATE_IN_FUTURE'; end if;
      if v_dan < v_sana or v_gacha < v_dan then raise exception 'KOD:SANA_TARTIBI'; end if;
      v_h := coalesce(nullif(p_data->>'holat', ''), t.holat, 'xabar');
      if v_h not in ('xabar', 'tamirda') then raise exception 'KOD:INVALID_INPUT'; end if;
      v_tur := case when p_data ? 'bajaruvchi_turi' then nullif(p_data->>'bajaruvchi_turi', '') else t.bajaruvchi_turi end;
      if v_amal = 'tamir_och' then
        if v_sana = v_bugun and (v_km < coalesce(m.odometr_km, 0) or v_soat < coalesce(m.motosoat, 0)) then raise exception 'KOD:KORSATKICH_KICHIK'; end if;
        insert into public.t2_tr_tamir (kompaniya_id, mashina_id, obyekt_id, prostoy_id, buzilgan_sana, xabar_bergan, tavsif, km, motosoat, toxtagan_dan, bajaruvchi_turi, bajaruvchi, holat, actor_id)
          values (p_kompaniya_id, m.id, v_obyekt, v_prostoy, v_sana, public._t2_tr_matn(p_data, 'xabar_bergan', 200), coalesce(public._t2_tr_matn(p_data, 'tavsif', 2000), ''), v_km, v_soat, v_dan,
            v_tur, public._t2_tr_matn(p_data, 'bajaruvchi', 200), v_h, p_actor_id) returning * into t;
        v_tarix := public._t2_tr_hisoblagich_qayd_v1(p_kompaniya_id, m.id, p_actor_id, v_sana, v_km, v_soat, 'tamir', t.id, null);
      else
        if v_amal = 'tamir_tugat' then
          if public._t2_tr_sana(p_data, 'tugagan_sana') is null then raise exception 'KOD:SANA_KERAK'; end if;
          if public._t2_tr_sana(p_data, 'tugagan_sana') < v_sana then raise exception 'KOD:SANA_TARTIBI'; end if;
          if v_dan is not null and v_gacha is null then raise exception 'KOD:TOXTAGAN_GACHA_KERAK'; end if;
          if v_dan is null and v_gacha is not null then raise exception 'KOD:SANA_TARTIBI'; end if;
          if coalesce(public._t2_tr_matn(p_data, 'nima_qilindi', 2000), t.nima_qilindi) is null then raise exception 'KOD:NIMA_QILINDI_KERAK'; end if;
        end if;
        update public.t2_tr_tamir x set obyekt_id = v_obyekt, prostoy_id = v_prostoy, toxtagan_dan = v_dan, toxtagan_gacha = v_gacha, bajaruvchi_turi = v_tur,
          tavsif = case when p_data ? 'tavsif' then coalesce(public._t2_tr_matn(p_data, 'tavsif', 2000), '') else x.tavsif end,
          xabar_bergan = case when p_data ? 'xabar_bergan' then public._t2_tr_matn(p_data, 'xabar_bergan', 200) else x.xabar_bergan end,
          nima_qilindi = case when p_data ? 'nima_qilindi' then public._t2_tr_matn(p_data, 'nima_qilindi', 2000) else x.nima_qilindi end,
          bajaruvchi = case when p_data ? 'bajaruvchi' then public._t2_tr_matn(p_data, 'bajaruvchi', 200) else x.bajaruvchi end,
          tugagan_sana = case when v_amal = 'tamir_tugat' then public._t2_tr_sana(p_data, 'tugagan_sana') end,
          holat = case when v_amal = 'tamir_tugat' then 'tugadi' else v_h end, versiya = x.versiya + 1, yangilandi = now() where x.id = t.id returning * into t;
      end if;
      perform public._t2_tr_tamir_karta_v1(m.id, t.id, v_amal = 'tamir_tahrir');
      v_natija := jsonb_build_object('ok', true, 'id', t.id, 'mashina_id', m.id, 'versiya', t.versiya);

    elsif v_amal = 'tamir_bekor' then
      if t.holat = 'bekor' then raise exception 'KOD:ALREADY_REVERSED'; end if;
      update public.t2_tr_tamir x set holat = 'bekor', bekor_sabab = v_sabab, versiya = x.versiya + 1, yangilandi = now() where x.id = t.id;
      update public.t2_tr_tamir_qism set holat = 'ajratildi' where tamir_id = t.id and holat = 'faol';   -- chiqim boshqa ta'mirga bog'lanishi mumkin bo'lsin
      update public.t2_tr_hisoblagich x set holat = 'bekor' where x.mashina_id = m.id and x.manba = 'tamir' and x.manba_id = t.id and x.holat = 'amalda';
      if found then perform public._t2_tr_hisoblagich_hisobla_v1(m.id, null); end if;
      perform public._t2_tr_tamir_karta_v1(m.id, t.id, true);
      v_natija := jsonb_build_object('ok', true, 'id', t.id, 'mashina_id', m.id);

    elsif v_amal = 'qism_bogla' then
      if t.holat = 'bekor' then raise exception 'KOD:TAMIR_YOPIQ'; end if;
      if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read')) then raise exception 'KOD:OMBOR_RUXSAT_YOQ'; end if;
      if jsonb_typeof(p_data->'harakat_idlar') is distinct from 'array' or jsonb_array_length(p_data->'harakat_idlar') not between 1 and 100 then raise exception 'KOD:INVALID_INPUT'; end if;
      select array_agg(distinct public._t2_tr_tamir_id_v1(jsonb_build_object('i', e), 'i')) into v_ids from jsonb_array_elements_text(p_data->'harakat_idlar') e;
      select count(*) into v_n from public._t2_tr_tamir_chiqim_v1(p_kompaniya_id, v_ids) c where not c.bekor and public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, c.obyekt_id);
      if v_n <> cardinality(v_ids) then raise exception 'KOD:CHIQIM_TOPILMADI'; end if;
      if exists (select 1 from public.t2_tr_tamir_qism p where p.harakat_id = any(v_ids) and p.holat = 'faol') then raise exception 'KOD:CHIQIM_BAND'; end if;
      insert into public.t2_tr_tamir_qism (kompaniya_id, tamir_id, harakat_id, actor_id) select p_kompaniya_id, t.id, i, p_actor_id from unnest(v_ids) i order by i;
      v_natija := jsonb_build_object('ok', true, 'id', t.id, 'mashina_id', m.id, 'soni', v_n);

    else  -- qism_ajrat: ko'ra olmaydigan ombor yozuvini ajratib ham bo'lmaydi
      if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read')) then raise exception 'KOD:OMBOR_RUXSAT_YOQ'; end if;
      if exists (select 1 from public.t2_tr_tamir_qism p join public.t2_sklad_harakat h on h.id = p.harakat_id where p.id = public._t2_tr_tamir_id_v1(p_data, 'id')
           and not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, coalesce(h.obyekt_id, h.c11_hedef_obyekt_id))) then raise exception 'KOD:DOIRA_YOQ'; end if;
      update public.t2_tr_tamir_qism set holat = 'ajratildi' where id = public._t2_tr_tamir_id_v1(p_data, 'id') and holat = 'faol';
      get diagnostics v_soni = row_count;
      if v_soni = 0 then raise exception 'KOD:YOZUV_TOPILMADI'; end if;
      v_natija := jsonb_build_object('ok', true, 'id', t.id, 'mashina_id', m.id);
    end if;

    if v_tarix then v_natija := v_natija || jsonb_build_object('faqat_tarix', true); end if;   -- ko'rsatkich yozildi, lekin karta o'zgarmadi (keyingi sanada bor)
    insert into public.t2_tr_operation (kompaniya_id, operation_id, amal, natija) values (p_kompaniya_id, p_operation_id, 'tamir_' || v_hash, v_natija);
    perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_' || v_amal, 'texnika', t.obyekt_id,
      format('mashina_id=%s; id=%s; operation_id=%s', m.id, coalesce(v_natija->>'id', array_to_string(v_ids, ',')), p_operation_id), 'actor:' || p_actor_id, null);
    return v_natija || jsonb_build_object('takror', false);
  exception
    when raise_exception then
      v_xato := sqlerrm;
      if v_xato not like 'KOD:%' then raise; end if;
      v_natija := jsonb_build_object('ok', false, 'code', substr(v_xato, 5));
      if v_xato in ('KOD:VERSIYA_ESKI') then v_natija := v_natija || jsonb_build_object('versiya', case when q.id is not null then q.versiya when t.id is not null then t.versiya else m.versiya end); end if;
      if v_xato = 'KOD:KORSATKICH_KICHIK' then v_natija := v_natija || jsonb_build_object('km', nullif(m.odometr_km, 0), 'motosoat', nullif(m.motosoat, 0)); end if;
      return v_natija;
    when unique_violation then
      get stacked diagnostics v_kons = constraint_name;
      return jsonb_build_object('ok', false, 'code', case v_kons when 't2_tr_to_qoida_nom_uq' then 'QOIDA_BOR' when 't2_tr_to_yozuv_kun_uq' then 'TO_BOR' when 't2_tr_tamir_qism_harakat_uq' then 'CHIQIM_BAND' else 'ZIDDIYAT' end);
    when check_violation then
      get stacked diagnostics v_kons = constraint_name;
      return jsonb_build_object('ok', false, 'code', case v_kons when 't2_tr_to_qoida_interval_check' then 'INTERVAL_KERAK' when 't2_tr_to_qoida_yaqin_check' then 'YAQIN_KATTA' else 'INVALID_INPUT' end, 'maydon', v_kons);
    when invalid_parameter_value then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'maydon', split_part(sqlerrm, ':', 2));
    when datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range or string_data_right_truncation or invalid_text_representation then
      return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end;
end $$;

-- 4. O'qish ---------------------------------------------------------------------------------------------------------------------------------
-- Doiradan tashqari obyektdagi ta'mir: faqat kunlar va holat (yopiq = true); tavsif, odam ismi, obyekt, qismlar berilmaydi.
-- Ehtiyot qism - ombor yozuvi: p_ombor (warehouse.read yoki document.read) bo'lmasa yoki chiqim boshqa (yopiq) obyektniki bo'lsa nom, miqdor, ombor berilmaydi - faqat borligi (yopiq = true).
create or replace function public._t2_tr_tamir_json_v1(t public.t2_tr_tamir, p_bugun date, p_doira bigint[], p_ombor boolean)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with j as (select to_jsonb(t) - 'kompaniya_id' - 'karta_ozgardi' - 'actor_id' as asl, t.obyekt_id is not null and not (t.obyekt_id = any(p_doira)) as yopiq,
    case when t.toxtagan_dan is null or t.holat = 'bekor' then null when t.toxtagan_gacha is not null then t.toxtagan_gacha - t.toxtagan_dan + 1 else greatest(p_bugun - t.toxtagan_dan + 1, 1) end as kunlar)
  select case when j.yopiq then (select jsonb_object_agg(e.key, case when e.key in ('id', 'mashina_id', 'buzilgan_sana', 'toxtagan_dan', 'toxtagan_gacha', 'tugagan_sana', 'holat', 'versiya') then e.value end) from jsonb_each(j.asl) e)
      || jsonb_build_object('yopiq', true, 'obyekt', null, 'prostoy', null, 'toxtagan_kun', j.kunlar, 'qismlar', '[]'::jsonb)
    else j.asl || jsonb_build_object('yopiq', false,
    'obyekt', (select o.nom from public.t2_obyekt o where o.id = t.obyekt_id),
    'prostoy', (select jsonb_build_object('id', p.id, 'sana', p.sana, 'soat', p.soat, 'holat', p.holat) from public.t2_maydon_prostoy p where p.id = t.prostoy_id),
    'toxtagan_kun', j.kunlar,
    'qismlar', coalesce((select jsonb_agg(case when not p_ombor or (c.obyekt_id is not null and not (c.obyekt_id = any(p_doira))) then jsonb_build_object('id', q.id, 'harakat_id', null, 'sana', null, 'nomi', null, 'birligi', null,
        'miqdor', null, 'qaytgan', null, 'ombor', null, 'yoq', false, 'bekor', false, 'yopiq', true) else jsonb_build_object('yopiq', false, 'id', q.id, 'harakat_id', q.harakat_id, 'sana', c.sana, 'nomi', c.nomi, 'birligi', c.birligi, 'miqdor', c.miqdor, 'qaytgan', c.qaytgan,
        'ombor', (select s.nomi from public.t2_sklad_mustaqil s where s.id = c.sklad_id), 'yoq', c.id is null, 'bekor', coalesce(c.bekor, false)) end order by q.id)
      from public.t2_tr_tamir_qism q left join public._t2_tr_tamir_chiqim_v1(t.kompaniya_id, (select array_agg(z.harakat_id) from public.t2_tr_tamir_qism z where z.tamir_id = t.id and z.holat = 'faol' and z.harakat_id is not null)) c on c.id = q.harakat_id
     where q.tamir_id = t.id and q.holat = 'faol'), '[]'::jsonb)) end from j
$$;

create or replace function public._t2_tr_to_qoidalar_v1(p_kompaniya_id bigint, p_mashina_id bigint, p_km numeric, p_soat numeric, p_bugun date)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg((to_jsonb(q) - 'kompaniya_id' - 'actor_id' - 'yaratildi' - 'yangilandi' - 'holat' - 'bekor_sabab') || jsonb_build_object(
      'oxirgi', case when o.id is not null then jsonb_build_object('id', o.id, 'sana', o.sana, 'km', o.km, 'motosoat', o.motosoat, 'boshlangich', o.boshlangich) end,
      'muddat', public._t2_tr_to_muddat_v1(q.interval_km, q.interval_soat, q.interval_kun, q.yaqin_km, q.yaqin_soat, q.yaqin_kun, o.sana, o.km, o.motosoat, p_km, p_soat, p_bugun)) order by q.id), '[]'::jsonb)
    from public.t2_tr_to_qoida q
    left join lateral (select y.* from public.t2_tr_to_yozuv y where y.qoida_id = q.id and y.holat = 'amalda' order by y.sana desc, y.id desc limit 1) o on true
   where q.kompaniya_id = p_kompaniya_id and q.mashina_id = p_mashina_id and q.holat = 'faol'
$$;

-- p_bolim: royxat (park: qoidalar + ochiq ta'mirlar) | mashina {id} (to'liq karta) | bandlik {dan,gacha} (to'xtagan kunlar) | chiqimlar {qidir} | prostoylar {id}
create or replace function public.t2_tr_tamir_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f jsonb := coalesce(p_filtr, '{}'::jsonb); v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_id bigint; v_dan date; v_gacha date; v_q text; v_natija jsonb; v_doira bigint[]; v_ombor boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'machinery.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_id := public._t2_tr_tamir_id_v1(f, 'id');
  v_doira := public._t2_tr_tamir_doira_v1(p_kompaniya_id, p_actor_id);
  v_ombor := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read');

  if p_bolim in ('royxat', 'mashina') then
    if p_bolim = 'mashina' and v_id is null then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'maydon', 'id'); end if;
    select jsonb_agg(jsonb_build_object('id', m.id, 'nomi', m.nomi, 'davlat_raqami', m.davlat_raqami, 'turi', m.turi, 'tur_kod', m.tur_kod, 'egalik', m.egalik, 'holat', m.holat, 'texnika_id', m.texnika_id, 'versiya', m.versiya,
        'km', k.km, 'km_sana', k.km_sana, 'km_manba', k.km_manba, 'motosoat', k.soat, 'soat_sana', k.soat_sana, 'soat_manba', k.soat_manba,
        'qoidalar', public._t2_tr_to_qoidalar_v1(p_kompaniya_id, m.id, k.km, k.soat, v_bugun),
        'ochiq', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'buzilgan_sana', t.buzilgan_sana, 'tavsif', case when y.ochiq then t.tavsif end, 'holat', t.holat, 'toxtagan_dan', t.toxtagan_dan, 'yopiq', not y.ochiq,
              'obyekt', case when y.ochiq then (select o.nom from public.t2_obyekt o where o.id = t.obyekt_id) end) order by t.buzilgan_sana, t.id)
            from public.t2_tr_tamir t cross join lateral (select t.obyekt_id is null or t.obyekt_id = any(v_doira) as ochiq) y where t.mashina_id = m.id and t.holat in ('xabar', 'tamirda')), '[]'::jsonb)) order by m.nomi, m.id)
      into v_natija from public.t2_tr_mashina m join public._t2_tr_korsatkich_v1(p_kompaniya_id) k on k.mashina_id = m.id
     where m.kompaniya_id = p_kompaniya_id and (p_bolim = 'royxat' or m.id = v_id);
    if p_bolim = 'royxat' then return jsonb_build_object('ok', true, 'bugun', v_bugun, 'mashinalar', coalesce(v_natija, '[]'::jsonb)); end if;
    if v_natija is null then return jsonb_build_object('ok', false, 'code', 'MASHINA_TOPILMADI'); end if;
    return jsonb_build_object('ok', true, 'bugun', v_bugun, 'mashina', v_natija->0,
      'tamirlar', coalesce((select jsonb_agg(public._t2_tr_tamir_json_v1(t, v_bugun, v_doira, v_ombor) order by t.buzilgan_sana desc, t.id desc) from (select * from public.t2_tr_tamir x where x.mashina_id = v_id and x.kompaniya_id = p_kompaniya_id order by x.buzilgan_sana desc, x.id desc limit 100) t), '[]'::jsonb),
      'tamirlar_jami', (select count(*) from public.t2_tr_tamir x where x.mashina_id = v_id and x.kompaniya_id = p_kompaniya_id),
      'yozuvlar', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'qoida_id', y.qoida_id, 'nom', y.nom, 'sana', y.sana, 'km', y.km, 'motosoat', y.motosoat, 'boshlangich', y.boshlangich, 'bajaruvchi', y.bajaruvchi, 'izoh', y.izoh, 'holat', y.holat, 'bekor_sabab', y.bekor_sabab) order by y.sana desc, y.id desc)
          from (select x.*, q.nom from public.t2_tr_to_yozuv x join public.t2_tr_to_qoida q on q.id = x.qoida_id where x.mashina_id = v_id and x.kompaniya_id = p_kompaniya_id order by x.sana desc, x.id desc limit 100) y), '[]'::jsonb),
      'yozuvlar_jami', (select count(*) from public.t2_tr_to_yozuv x where x.mashina_id = v_id and x.kompaniya_id = p_kompaniya_id),
      'hisoblagich', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'sana', h.sana, 'km', h.km, 'motosoat', h.motosoat, 'eski_km', nullif(h.eski_km, 0), 'eski_motosoat', nullif(h.eski_motosoat, 0), 'karta_km', h.karta_km, 'karta_motosoat', h.karta_motosoat, 'izoh', h.izoh) order by h.id desc)
          from (select * from public.t2_tr_hisoblagich x where x.mashina_id = v_id and x.kompaniya_id = p_kompaniya_id and x.manba = 'qolda' order by x.id desc limit 20) h), '[]'::jsonb));

  elsif p_bolim = 'bandlik' then
    v_dan := public._t2_tr_sana(f, 'dan'); v_gacha := public._t2_tr_sana(f, 'gacha');
    if v_dan is null or v_gacha is null or v_gacha < v_dan then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'maydon', 'dan'); end if;
    return jsonb_build_object('ok', true, 'bugun', v_bugun, 'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('tamir_id', t.id, 'mashina_id', m.id, 'nomi', m.nomi, 'davlat_raqami', m.davlat_raqami, 'obyekt_id', case when t.obyekt_id = any(v_doira) then t.obyekt_id end,
        'dan', t.toxtagan_dan, 'gacha', t.toxtagan_gacha, 'ochiq', t.holat <> 'tugadi') order by t.toxtagan_dan, t.id)
      from public.t2_tr_tamir t join public.t2_tr_mashina m on m.id = t.mashina_id
     where t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.toxtagan_dan <= v_gacha and (t.toxtagan_gacha is null or t.toxtagan_gacha >= v_dan)), '[]'::jsonb));

  elsif p_bolim = 'chiqimlar' then
    if not v_ombor then
      return jsonb_build_object('ok', false, 'code', 'OMBOR_RUXSAT_YOQ'); end if;
    v_q := public.t2_ombor_kalit_v1(public._t2_tr_matn(f, 'qidir', 100));
    with c as materialized (select x.* from public._t2_tr_tamir_chiqim_v1(p_kompaniya_id, null) x
        where not x.bekor and (x.obyekt_id is null or x.obyekt_id = any(v_doira)) and (coalesce(v_q, '') = '' or position(v_q in public.t2_ombor_kalit_v1(x.nomi)) > 0)
          and not exists (select 1 from public.t2_tr_tamir_qism p where p.harakat_id = x.id and p.holat = 'faol'))
    select jsonb_build_object('ok', true, 'jami', (select count(*) from c), 'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'sana', s.sana, 'nomi', s.nomi, 'birligi', s.birligi, 'miqdor', s.miqdor, 'qaytgan', s.qaytgan,
        'kimga', s.kimga, 'izoh', s.izoh, 'ombor', (select w.nomi from public.t2_sklad_mustaqil w where w.id = s.sklad_id), 'obyekt', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id)) order by s.sana desc, s.id desc)
      from (select * from c order by sana desc, id desc limit 50) s), '[]'::jsonb)) into v_natija;
    return v_natija;

  elsif p_bolim = 'prostoylar' then
    -- Faqat havola uchun: "texnika" sababli to'xtalishning kuni, soati, obyekti. Izoh faqat fakt.read bo'lsa.
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'machinery.write');
    return jsonb_build_object('ok', true, 'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'sana', p.sana, 'soat', p.soat, 'obyekt_id', p.obyekt_id, 'obyekt', p.obyekt, 'izoh', p.izoh) order by p.sana desc, p.id desc)
      from (select x.id, x.sana, x.soat, x.obyekt_id, o.nom as obyekt, case when public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read') then x.izoh end as izoh
        from public.t2_maydon_prostoy x join public.t2_obyekt o on o.id = x.obyekt_id
       where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' and x.sabab = 'texnika' and x.obyekt_id = any(v_doira) order by x.sana desc, x.id desc limit 50) p), '[]'::jsonb));
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_INVALID');
end $$;

-- 5. Huquqlar -------------------------------------------------------------------------------------------------------------------------------
do $grant$
declare f text;
begin
  foreach f in array array['public._t2_tr_tamir_id_v1(jsonb,text)', 'public._t2_tr_to_mezon_v1(text,numeric,numeric,numeric,numeric)',
    'public._t2_tr_to_muddat_v1(numeric,numeric,numeric,numeric,numeric,numeric,date,numeric,numeric,numeric,numeric,date)', 'public._t2_tr_korsatkich_v1(bigint)',
    'public._t2_tr_hisoblagich_qayd_v1(bigint,bigint,bigint,date,numeric,numeric,text,bigint,text)', 'public._t2_tr_hisoblagich_hisobla_v1(bigint,bigint)', 'public._t2_tr_tamir_karta_v1(bigint,bigint,boolean)',
    'public._t2_tr_tamir_chiqim_v1(bigint,bigint[])', 'public._t2_tr_tamir_json_v1(public.t2_tr_tamir,date,bigint[],boolean)', 'public._t2_tr_tamir_doira_v1(bigint,bigint)', 'public._t2_tr_to_qoidalar_v1(bigint,bigint,numeric,numeric,date)',
    'public.t2_tr_tamir_yoz_v1(bigint,bigint,uuid,jsonb)', 'public.t2_tr_tamir_ol_v1(bigint,bigint,text,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    if f not like 'public.\_%' then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $grant$;
commit;
