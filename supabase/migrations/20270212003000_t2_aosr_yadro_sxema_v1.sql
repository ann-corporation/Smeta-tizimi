-- 20270212003000 - AOSR yadrosi: SXEMA (faqat qo'shimcha). PTO talablari 1-6, 8
-- (D:\BOG_MIYASI\90_HISOBOTLAR\2026-12-08_QURAI_MUAMMOLAR_PAKETI\AOSR_VA_SINOV_AKTLARI_TALABLAR_2026-12-08.md).
-- Qo'shiladi: seriya (kichik obyekt/subpudratchi bo'yicha raqamlash), komissiya/blank shablon, sinov maydonlari (Rраб/Rисп...), ijro sxemasi (ИС)
-- varaqlari va akt<->varaq bog'i, akt turi 'ustanovka' (АУ), tuzilgan materiallar (jsonb), sinov aktining АОSR/АУ ga havolasi, bosqich (ketma-ketlik).
-- O'zgaradigan MAVJUD narsalar: t2_aosr_tur_check (+ustanovka), t2_aosr_obyekt_tur_raqam_uq (seriyasiz aktlar uchun AYNAN shu qoida; seriyali aktlar o'z
-- seriyasida noyob), t2_aosr_reestr_v2 (faqat oxiriga ustunlar qo'shildi). Mavjud aktlar/bog'lar/F-2/pul/t2_qator/t2_kesh_* ga TEGILMAYDI.
-- Funksiyalar: 20270212003100. Rollback: ...003000.rollback.sql.
set local statement_timeout = '300s';

-- 1. Seriya: «Фонтан» №1-10, «тех. пом.» №1-16, MagicFun №1-4 (obyekt ichida; ixtiyoriy subpudratchi, akt turi)
create table if not exists public.t2_aosr_seriya (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  kod text not null check (btrim(kod) <> '' and length(kod) <= 40),
  nom text not null check (btrim(nom) <> '' and length(nom) <= 200),
  tur text check (tur is null or tur in ('aosr', 'oraliq_qabul', 'sinov', 'ustanovka')),
  subpudratchi_nom text check (subpudratchi_nom is null or (btrim(subpudratchi_nom) <> '' and length(subpudratchi_nom) <= 200)),
  izoh text check (izoh is null or length(izoh) <= 1000),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_aosr_seriya_kod_uq on public.t2_aosr_seriya (obyekt_id, kod);
create index if not exists t2_aosr_seriya_kompaniya_idx on public.t2_aosr_seriya (kompaniya_id);

-- 2. Komissiya va blank shabloni: obyekt (+ ixtiyoriy subpudratchi) bo'yicha standart tarkib
create table if not exists public.t2_aosr_shablon (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  subpudratchi_nom text check (subpudratchi_nom is null or (btrim(subpudratchi_nom) <> '' and length(subpudratchi_nom) <= 200)),
  blank_varianti text not null check (blank_varianti in ('subpudratchili', 'subpudratchisiz')),
  komissiya jsonb not null default '[]'::jsonb check (jsonb_typeof(komissiya) = 'array'),
  kim text,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_aosr_shablon_doira_uq on public.t2_aosr_shablon (obyekt_id, coalesce(subpudratchi_nom, ''));
create index if not exists t2_aosr_shablon_kompaniya_idx on public.t2_aosr_shablon (kompaniya_id);

-- 3. Sinov aktlari maydonlari (tur = 'sinov'): bosim, ushlab turish, manometr, qiyoslash, natija
create table if not exists public.t2_aosr_sinov (
  aosr_id bigint primary key references public.t2_aosr(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  sinov_turi text not null check (sinov_turi in ('gidravlik', 'pnevmatik', 'quvur_yuvish', 'kosa_suv_otkazmaslik', 'uskuna_alohida', 'kompleks', 'izolyatsiya_yerga_ulash')),
  r_ishchi numeric check (r_ishchi is null or (r_ishchi >= 0 and r_ishchi <> 'NaN'::numeric)),
  r_sinov numeric check (r_sinov is null or (r_sinov >= 0 and r_sinov <> 'NaN'::numeric)),
  bosim_birlik text not null default 'MPa' check (btrim(bosim_birlik) <> '' and length(bosim_birlik) <= 20),
  ushlab_turish_daq numeric check (ushlab_turish_daq is null or (ushlab_turish_daq >= 0 and ushlab_turish_daq <> 'NaN'::numeric)),
  bosim_tushishi numeric check (bosim_tushishi is null or (bosim_tushishi >= 0 and bosim_tushishi <> 'NaN'::numeric)),
  manometr_no text check (manometr_no is null or length(manometr_no) <= 100),
  qiyoslash_muddati date,
  natija text check (natija is null or natija in ('ushladi', 'turmadi')),
  yangilandi timestamptz not null default now()
);
create index if not exists t2_aosr_sinov_kompaniya_idx on public.t2_aosr_sinov (kompaniya_id);

-- 4. Ijro sxemasi (ИС) varaqlari va akt <-> varaq bog'i (natural hajm ixtiyoriy)
create table if not exists public.t2_aosr_ijro_varaq (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  kod text not null check (btrim(kod) <> '' and length(kod) <= 40),
  nom text check (nom is null or length(nom) <= 300),
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_aosr_ijro_varaq_kod_uq on public.t2_aosr_ijro_varaq (obyekt_id, kod);
create index if not exists t2_aosr_ijro_varaq_kompaniya_idx on public.t2_aosr_ijro_varaq (kompaniya_id);

create table if not exists public.t2_aosr_ijro_bog (
  id bigint generated always as identity primary key,
  aosr_id bigint not null references public.t2_aosr(id) on delete cascade,
  varaq_id bigint not null references public.t2_aosr_ijro_varaq(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  pozitsiya text check (pozitsiya is null or (btrim(pozitsiya) <> '' and length(pozitsiya) <= 100)),
  hajm_natural numeric check (hajm_natural is null or (hajm_natural >= 0 and hajm_natural <> 'NaN'::numeric)),
  birlik text check (birlik is null or length(birlik) <= 30),
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_aosr_ijro_bog_uq on public.t2_aosr_ijro_bog (aosr_id, varaq_id, coalesce(pozitsiya, ''));
create index if not exists t2_aosr_ijro_bog_varaq_idx on public.t2_aosr_ijro_bog (varaq_id);
create index if not exists t2_aosr_ijro_bog_kompaniya_idx on public.t2_aosr_ijro_bog (kompaniya_id);

-- 5. Faqat service_role (shlyuz) - RLS yoqilgan, anon/authenticated yo'q
do $$
declare t text;
begin
  foreach t in array array['t2_aosr_seriya', 't2_aosr_shablon', 't2_aosr_sinov', 't2_aosr_ijro_varaq', 't2_aosr_ijro_bog'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- 6. t2_aosr / t2_aosr_bog: yangi ustunlar (hammasi nullable - mavjud aktlar o'zgarmaydi)
alter table public.t2_aosr add column if not exists seriya_id bigint references public.t2_aosr_seriya(id) on delete set null;
alter table public.t2_aosr add column if not exists subpudratchi_nom text;
alter table public.t2_aosr add column if not exists asos_aosr_id bigint references public.t2_aosr(id) on delete set null;
alter table public.t2_aosr add column if not exists materiallar_json jsonb;
alter table public.t2_aosr_bog add column if not exists bosqich integer;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_materiallar_json_check') then
    alter table public.t2_aosr add constraint t2_aosr_materiallar_json_check check (materiallar_json is null or jsonb_typeof(materiallar_json) = 'array');
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_subpudratchi_nom_check') then
    alter table public.t2_aosr add constraint t2_aosr_subpudratchi_nom_check check (subpudratchi_nom is null or (btrim(subpudratchi_nom) <> '' and length(subpudratchi_nom) <= 200));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_bog_bosqich_check') then
    alter table public.t2_aosr_bog add constraint t2_aosr_bog_bosqich_check check (bosqich is null or bosqich > 0);
  end if;
  -- akt turi: +ustanovka (АУ, akt установки (монтажа) оборудования)
  if exists (select 1 from pg_constraint where conname = 't2_aosr_tur_check' and conrelid = 'public.t2_aosr'::regclass) then
    alter table public.t2_aosr drop constraint t2_aosr_tur_check;
  end if;
  alter table public.t2_aosr add constraint t2_aosr_tur_check check (tur = any (array['aosr', 'oraliq_qabul', 'sinov', 'ustanovka']));
end $$;
create index if not exists t2_aosr_seriya_idx on public.t2_aosr (seriya_id) where seriya_id is not null;
create index if not exists t2_aosr_asos_idx on public.t2_aosr (asos_aosr_id) where asos_aosr_id is not null;

-- 7. Raqam noyobligi: seriyasiz aktlar - eski qoida (obyekt, tur, raqam); seriyali aktlar - o'z seriyasida noyob (bir obyektda ikki seriyada №1 bo'la oladi)
create unique index if not exists t2_aosr_obyekt_tur_raqam_v2_uq on public.t2_aosr (obyekt_id, tur, raqam)
  where raqam is not null and holat <> 'bekor' and seriya_id is null;
create unique index if not exists t2_aosr_seriya_raqam_uq on public.t2_aosr (seriya_id, raqam)
  where seriya_id is not null and raqam is not null and holat <> 'bekor';
drop index if exists public.t2_aosr_obyekt_tur_raqam_uq;

-- 8. Reestr ko'rinishi: faqat OXIRIGA ustun qo'shildi (mavjud ustunlar va tartib o'zgarmagan)
create or replace view public.t2_aosr_reestr_v2 as
 select a.id, a.kompaniya_id, a.obyekt_id, o.nom as obyekt, a.tur, a.raqam, a.sana, a.ish_nomi, a.ish_tavsifi,
        a.boshlanish_sana, a.tugash_sana, a.bajarilgan, a.blank_varianti, a.loyiha_tashkiloti, a.loyiha_hujjati,
        a.materiallar, a.chetlanishlar, a.keyingi_ishlar, a.komissiya, a.pdf_url, a.izoh, a.holat, a.versiya,
        a.yaratildi, a.yangilandi,
        (select count(*) from public.t2_aosr_bog b where b.aosr_id = a.id) as boglangan_ish_soni,
        (select count(*) from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.holat <> 'bekor' where pb.aosr_id = a.id) as protokol_soni,
        a.seriya_id, sr.kod as seriya_kod, sr.nom as seriya_nom, a.subpudratchi_nom, a.asos_aosr_id, a.materiallar_json
   from public.t2_aosr a
   join public.t2_obyekt o on o.id = a.obyekt_id
   left join public.t2_aosr_seriya sr on sr.id = a.seriya_id;
