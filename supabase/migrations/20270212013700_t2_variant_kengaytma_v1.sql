-- 20270212013700_t2_variant_kengaytma_v1 - tanlov ro'yxatlari (kasb, texnika, birlik, hujjat, material) uchun SERVER cheklovlarini kengaytirish.
-- HOLAT: FAYL - QO'LLANMAGAN (egasi qarorigacha). UI bu ustunlarga ULANMAGAN (FUNKSIYA_YOQ qoidasi): ulash alohida ish
--   (docs/VARIANTLAR_KASB_TEXNIKA.md, docs/VARIANTLAR_HUJJAT_MATERIAL.md "Migratsiya kerak" bo'limlari).
-- FAQAT QO'SHISH: nullable ustunlar + kengaytirilgan CHECK; mavjud ruxsat etilgan hech qaysi qiymat olib tashlanmaydi, mavjud qator o'zgarmaydi.
-- Nima kengayadi:
--   1. t2_tr_mashina.tur_kod (yangi, nullable): batafsil texnika turi (frontend lib/texnika/reestr kodi, 100+). turi (10 qiymat) OTA tur bo'lib qoladi.
--   2. t2_yb_yuk.mashina_sinf va yuk birjasi mashina turi t2_yb_mashina.turi: eski qiymatlar + kuzov turlari (bortli, fura, treyler, tsisterna ...);
--      t2_yb_p1_yuk_qosh_v1 ichidagi qattiq ro'yxat ham kengaytiriladi (aks holda server baribir rad etadi).
--   3. t2_ish_kartasi.birlik: 7 ta eski kirill birlik + reestr (lib/birlik/reestr) ruscha belgilari; t2_ish_kartasi_saqla_v1 ichidagi ro'yxat ham.
--      Eski -> reestr kodi xaritasi: public.t2_amaliy_birlik_kod_v1(text) (immutable).
--   4. t2_bz_elon.material_kategoriya (yangi): material daraxti kodi (lib/material-katalog, `guruh` yoki `guruh.kichik`). Eski `kategoriya` (13 kalit) TEGILMAYDI.
--   5. t2_sklad_harakat.kategoriya va t2_erp_taminot.kategoriya (yangi): xuddi shu daraxt kodi (ombor kirimi/chiqimi, zayavka qatori).
--   6. t2_hm_fayl.turi (yangi): Disk faylining hujjat turi kodi (lib/hujjat-katalog kodi yoki 'kompaniya_*').
-- Shuningdek: bu migratsiya RPC larni QABUL QILISHGA o'rgatmaydi (tur_kod, material_kategoriya, kategoriya, turi ustunlari uchun) - u UI ulanishi bilan birga.
begin;
set local lock_timeout = '10s';
set local statement_timeout = '120s';

-- ============================================================ yordamchi: nom bo'yicha emas, ta'rif bo'yicha CHECK ni topib tashlash
create or replace function pg_temp._cheklov_tashla(p_jadval regclass, p_qismlar text[]) returns int language plpgsql as $f$
declare c record; n int := 0;
begin
  for c in select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid = p_jadval and contype = 'c' loop
    if (select bool_and(position(q in c.d) > 0) from unnest(p_qismlar) q) then
      execute format('alter table %s drop constraint %I', p_jadval, c.conname); n := n + 1;
    end if;
  end loop;
  return n;
end $f$;

-- ============================================================ 1. texnika: batafsil tur kodi
alter table public.t2_tr_mashina add column if not exists tur_kod text;
alter table public.t2_tr_mashina drop constraint if exists t2_tr_mashina_tur_kod_chk;
alter table public.t2_tr_mashina add constraint t2_tr_mashina_tur_kod_chk check (tur_kod is null or tur_kod ~ '^[a-z0-9_]{2,60}$');
comment on column public.t2_tr_mashina.tur_kod is 'Batafsil texnika turi (frontend reestr kodi). turi - OTA tur (10 qiymat), o''zgarmagan; tur_kod null = eski qator.';

-- ============================================================ 2. yuk birjasi: mashina sinfi va mashina turi (kuzov) kengayishi
-- Yangi qiymatlar (eski qiymatlar saqlanadi): bortli, fura, treyler, tsisterna, konteyner, platforma, manipulyator, beton_mikser, boshqa.
alter table public.t2_yb_yuk drop constraint if exists t2_yb_yuk_mashina_sinf_chk;
alter table public.t2_yb_yuk add constraint t2_yb_yuk_mashina_sinf_chk check (mashina_sinf is null or mashina_sinf in
  ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref',
   'bortli', 'fura', 'treyler', 'tsisterna', 'konteyner', 'platforma', 'manipulyator', 'beton_mikser', 'boshqa'));

select pg_temp._cheklov_tashla('public.t2_yb_mashina'::regclass, array['turi', '''tent''', '''ref''', '''boshqa''']);
alter table public.t2_yb_mashina add constraint t2_yb_mashina_turi_kengaytma_chk check (turi in
  ('yuk', 'samosval', 'tent', 'ref', 'boshqa',
   'bortli', 'fura', 'treyler', 'tsisterna', 'konteyner', 'platforma', 'manipulyator', 'beton_mikser'));

do $patch$
declare d text; eski text := $e$v_sinf not in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref')$e$;
  yangi text := $y$v_sinf not in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref', 'bortli', 'fura', 'treyler', 'tsisterna', 'konteyner', 'platforma', 'manipulyator', 'beton_mikser', 'boshqa')$y$;
begin
  d := pg_get_functiondef('public.t2_yb_p1_yuk_qosh_v1(bigint,bigint,uuid,jsonb)'::regprocedure);
  if position(eski in d) > 0 then execute replace(d, eski, yangi);
  elsif position(yangi in d) = 0 then raise exception 'VARIANT_KENGAYTMA: t2_yb_p1_yuk_qosh_v1 ta''rifi kutilganidan farq qiladi (qo''lda ko''rib chiqing)'; end if;
end $patch$;

-- ============================================================ 3. ish kartasi amaliy birliklari (eski 7 + reestr ruscha belgilari)
select pg_temp._cheklov_tashla('public.t2_ish_kartasi'::regclass, array['birlik', 'комплект']);
alter table public.t2_ish_kartasi add constraint t2_ish_kartasi_birlik_kengaytma_chk check (birlik in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг', 'мм', 'см', 'дм', 'км', 'п.м.', 'см²', 'дм²', 'сот.', 'га', 'км²', 'см³', 'мл', 'л', 'г', 'ц', 'пара', 'компл.', 'узел', 'сист.', 'точка', 'усл. ед.', 'тыс. шт', '100 шт', 'кв.', 'объект', 'меш.', 'кор.', 'пач.', 'рулон', 'лист', 'бочка', 'кан.', 'банка', 'балл.', 'карт.', 'под.', 'биг-бэг', 'конт.', 'бар.', 'связка', 'мин', 'ч', 'смена', 'сут.', 'нед.', 'мес.', 'год', 'чел-ч', 'чел-дн', 'маш-ч', 'маш-смена', 'маш-дн', 'мото-ч', 'рейс', 'т·км', 'авто-дн', 'Вт', 'кВт', 'МВт', 'кВт·ч', 'Гкал', 'л.с.'));

do $patch$
declare d text; eski text := $e$v_birlik not in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг')$e$;
  yangi text := $y$v_birlik not in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг', 'мм', 'см', 'дм', 'км', 'п.м.', 'см²', 'дм²', 'сот.', 'га', 'км²', 'см³', 'мл', 'л', 'г', 'ц', 'пара', 'компл.', 'узел', 'сист.', 'точка', 'усл. ед.', 'тыс. шт', '100 шт', 'кв.', 'объект', 'меш.', 'кор.', 'пач.', 'рулон', 'лист', 'бочка', 'кан.', 'банка', 'балл.', 'карт.', 'под.', 'биг-бэг', 'конт.', 'бар.', 'связка', 'мин', 'ч', 'смена', 'сут.', 'нед.', 'мес.', 'год', 'чел-ч', 'чел-дн', 'маш-ч', 'маш-смена', 'маш-дн', 'мото-ч', 'рейс', 'т·км', 'авто-дн', 'Вт', 'кВт', 'МВт', 'кВт·ч', 'Гкал', 'л.с.')$y$;
begin
  d := pg_get_functiondef('public.t2_ish_kartasi_saqla_v1(bigint,bigint,uuid,bigint,integer,jsonb,jsonb)'::regprocedure);
  if position(eski in d) > 0 then execute replace(d, eski, yangi);
  elsif position(yangi in d) = 0 then raise exception 'VARIANT_KENGAYTMA: t2_ish_kartasi_saqla_v1 ta''rifi kutilganidan farq qiladi (qo''lda ko''rib chiqing)'; end if;
end $patch$;

-- Eski (va yangi) amaliy birlik -> reestr kodi (frontend lib/birlik/reestr.ts). Noma'lum -> null.
create or replace function public.t2_amaliy_birlik_kod_v1(p_birlik text) returns text
language sql immutable parallel safe set search_path = public, pg_temp as $$
  select x.kod from (values
    ('м', 'm'),
    ('м²', 'm2'),
    ('м³', 'm3'),
    ('шт', 'dona'),
    ('комплект', 'komplekt'),
    ('т', 'tonna'),
    ('кг', 'kg'),
    ('мм', 'mm'),
    ('см', 'sm'),
    ('дм', 'dm'),
    ('км', 'km'),
    ('п.м.', 'pm'),
    ('см²', 'sm2'),
    ('дм²', 'dm2'),
    ('сот.', 'sotix'),
    ('га', 'ga'),
    ('км²', 'km2'),
    ('см³', 'sm3'),
    ('мл', 'ml'),
    ('л', 'litr'),
    ('г', 'g'),
    ('ц', 'sentner'),
    ('пара', 'juft'),
    ('компл.', 'komplekt'),
    ('узел', 'uzel'),
    ('сист.', 'tizim'),
    ('точка', 'punkt'),
    ('усл. ед.', 'shartli_birlik'),
    ('тыс. шт', 'ming_dona'),
    ('100 шт', 'yuz_dona'),
    ('кв.', 'kvartira'),
    ('объект', 'obyekt'),
    ('меш.', 'qop'),
    ('кор.', 'quti'),
    ('пач.', 'paket'),
    ('рулон', 'rulon'),
    ('лист', 'list'),
    ('бочка', 'bochka'),
    ('кан.', 'bidon'),
    ('банка', 'banka'),
    ('балл.', 'ballon'),
    ('карт.', 'patron'),
    ('под.', 'palet'),
    ('биг-бэг', 'bigbag'),
    ('конт.', 'konteyner'),
    ('бар.', 'bobina'),
    ('связка', 'boglam'),
    ('мин', 'daqiqa'),
    ('ч', 'soat'),
    ('смена', 'smena'),
    ('сут.', 'kun'),
    ('нед.', 'hafta'),
    ('мес.', 'oy'),
    ('год', 'yil'),
    ('чел-ч', 'odam_soat'),
    ('чел-дн', 'odam_kun'),
    ('маш-ч', 'mashina_soat'),
    ('маш-смена', 'mashina_smena'),
    ('маш-дн', 'mashina_kun'),
    ('мото-ч', 'motosoat'),
    ('рейс', 'reys'),
    ('т·км', 'tonna_km'),
    ('авто-дн', 'avtomobil_kun'),
    ('Вт', 'vt'),
    ('кВт', 'kvt'),
    ('МВт', 'mvt'),
    ('кВт·ч', 'kvt_soat'),
    ('Гкал', 'gkal'),
    ('л.с.', 'kvt_ot_kuchi')
  ) as x(belgi, kod) where x.belgi = p_birlik limit 1 $$;
revoke all on function public.t2_amaliy_birlik_kod_v1(text) from public, anon;
grant execute on function public.t2_amaliy_birlik_kod_v1(text) to authenticated, service_role;

-- ============================================================ 4-6. yangi ustunlar (nullable, qiymat kodlari frontend katalogidan)
-- Material daraxti kodi: `guruh` yoki `guruh.kichik` (kichik harf, raqam, pastki chiziq).
alter table public.t2_bz_elon add column if not exists material_kategoriya text;
alter table public.t2_bz_elon drop constraint if exists t2_bz_elon_material_kategoriya_chk;
alter table public.t2_bz_elon add constraint t2_bz_elon_material_kategoriya_chk check (material_kategoriya is null or material_kategoriya ~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$');
create index if not exists t2_bz_elon_material_kategoriya_idx on public.t2_bz_elon (material_kategoriya, id desc) where holat = 'faol' and material_kategoriya is not null;

alter table public.t2_sklad_harakat add column if not exists kategoriya text;
alter table public.t2_sklad_harakat drop constraint if exists t2_sklad_harakat_kategoriya_chk;
alter table public.t2_sklad_harakat add constraint t2_sklad_harakat_kategoriya_chk check (kategoriya is null or kategoriya ~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$') not valid;

alter table public.t2_erp_taminot add column if not exists kategoriya text;
alter table public.t2_erp_taminot drop constraint if exists t2_erp_taminot_kategoriya_chk;
alter table public.t2_erp_taminot add constraint t2_erp_taminot_kategoriya_chk check (kategoriya is null or kategoriya ~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$') not valid;

-- Disk fayli hujjat turi (katalog kodi: f3, jurnal_payvand, kompaniya_* ...). Eski fayllar null.
alter table public.t2_hm_fayl add column if not exists turi text;
alter table public.t2_hm_fayl drop constraint if exists t2_hm_fayl_turi_chk;
alter table public.t2_hm_fayl add constraint t2_hm_fayl_turi_chk check (turi is null or turi ~ '^[a-z0-9_]{2,60}$');

commit;
