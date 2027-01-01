-- 20270303164000 t2_aosr_ijro_reja_v1 - PPR / TEXNOLOGIK KARTA REESTRI, SIFAT REJASI (nazorat nuqtalari) va obyekt ruxsatnomalariga ariza bosqichi.
-- QO'LLANMAGAN: egasi tasdig'i kerak. Pul YO'Q: hech bir narx/summa o'qilmaydi va yozilmaydi. F-2, fakt va smeta qatorlariga TEGILMAYDI.
--
-- 1. PPR (docs/QURUVCHI_QAMROV.md §1.2, DOC-04): t2_aosr_ijro_ppr - hujjat rekviziti (tur, raqam, reviziya, kim va qachon tasdiqlagan, qachondan amal qiladi,
--    fayl = mavjud t2_document_registry id) + t2_aosr_ijro_ppr_ish - qaysi ishlarga (joriy smeta versiyasidagi 'bl' qatorlar).
--    Holat: qoralama -> tasdiqlangan -> almashtirilgan (yangi reviziya tasdiqlanganda) | bekor (sabab bilan). Tasdiqlangan hujjat rekviziti o'zgarmaydi:
--    o'zgarish = yangi reviziya. Eski reviziya yangisi kuchga kirgan kungacha amal qiladi (amal_tugash).
--    Bitta hujjatning reviziyalari - bitta ZANJIR (zanjir_id = birinchi yozuv); bitta zanjirda ko'pi bilan BITTA 'tasdiqlangan' (unikal indeks). Tasdiqda zanjirda
--    hozir amaldagisi almashtiriladi, kim oldingisi bo'lganidan qat'i nazar. Yangi reviziya amaldagisi kuchga kirgan kundan OLDIN boshlanmaydi (AMAL_OLDINGIDAN_ERTA):
--    tizim hujjatni jim «hech qachon amal qilmagan» qilib qo'ymaydi - kerak bo'lsa odam oldingisini sabab bilan bekor qiladi.
--    PPR yo'qligi FAKT KIRITISHNI TO'SMAYDI - faqat ko'rsatiladi (trigger yo'q).
-- 2. SIFAT REJASI: t2_aosr_ijro_nuqta - ish bo'yicha nazorat nuqtasi: nima tekshiriladi, turi, mas'ul, kutilayotgan dalil. Norma, dopusk va davriylik -
--    foydalanuvchi yozadigan ERKIN MATN (tizim taklif qilmaydi). Bajarilgani SAQLANMAYDI: dalil turi ko'rsatilgan nuqta mavjud yozuvlardan hisoblanadi
--    (_t2_aosr_ijro_dalil_v1: AOSR, oraliq qabul, laboratoriya, ijro sxemasi, geodezik akt, material sifat hujjati, foto). Dalil turi ko'rsatilmagan
--    nuqtagina qo'lda (F.I.Sh. va sana bilan) belgilanadi.
-- 3. RUXSATLAR (DOC-18): reestr allaqachon bor (t2_obyekt_ruxsat, 20270212004980) - yangi jadval OCHILMAYDI. Qo'shiladi: ariza sanasi, «tayyorlanmoqda»
--    holati, hujjat katalogining «ruxsat» guruhidan yana 9 tur. QAYTA TA'RIFLANADI (oxirgi ta'rifdan, imzosi o'sha): t2_obyekt_ruxsat_saqla_v1 (faqat tur va
--    holat ro'yxati), t2_obyekt_ruxsat_royxat_v1 (ariza_sana va kengaytma maydonlari). Tizim hech qanday organga hech narsa yubormaydi.
--
-- Ruxsat: a'zolik (t2_actor_kompaniya_azo_tekshir) + document.write / document.read + obyekt doirasi (_t2_obyekt_doira_ok) ICHIDA; yozuv operation_id bilan
-- idempotent (t2_kompaniya_command_log, so'rov izi bilan); audit t2_audit_yoz. Faqat service_role. Rollback: yozuv bo'lsa jadval qoladi.
begin;
set local lock_timeout = '3s';

do $pre$
begin
  if to_regclass('public.t2_aosr_ijro_sxema') is null or to_regclass('public.t2_sklad_kirish_nazorat') is null or to_regclass('public.t2_foto_dalil') is null
     or to_regclass('public.t2_aosr_foto') is null or to_regprocedure('public._t2_aosr_qoralama_sabab_v1(public.t2_aosr)') is null
     or to_regprocedure('public._t2_obyekt_doira_ok(bigint,bigint,bigint)') is null or to_regclass('public.t2_obyekt_ruxsat') is null then
    raise exception '20270303164000: oldingi migratsiyalar yetishmaydi (20261214100000, 20261215100000, 20270212004980, 20270212014200, 20270214021000)';
  end if;
end $pre$;

-- ===================================================================== 1. Jadvallar
create table if not exists public.t2_aosr_ijro_ppr (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  tur text not null check (tur in ('ppr', 'texkarta')),
  nom text not null check (length(btrim(nom)) between 2 and 300),
  raqam text not null check (length(btrim(raqam)) between 1 and 100),
  reviziya text check (reviziya is null or length(btrim(reviziya)) between 1 and 20),
  holat text not null default 'qoralama' check (holat in ('qoralama', 'tasdiqlangan', 'almashtirilgan', 'bekor')),
  tasdiqladi_fio text check (tasdiqladi_fio is null or length(btrim(tasdiqladi_fio)) between 2 and 200),
  tasdiq_sana date,
  amal_boshi date,
  amal_tugash date,
  oldingi_id bigint references public.t2_aosr_ijro_ppr(id),
  zanjir_id bigint references public.t2_aosr_ijro_ppr(id),
  almashtirgan_ppr_id bigint references public.t2_aosr_ijro_ppr(id),
  document_id bigint references public.t2_document_registry(id),
  izoh text check (izoh is null or length(izoh) <= 1000),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 1000),
  versiya integer not null default 1 check (versiya > 0),
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_aosr_ijro_ppr_tasdiq_chk check (holat in ('qoralama', 'bekor') or (tasdiqladi_fio is not null and tasdiq_sana is not null and amal_boshi is not null)),
  constraint t2_aosr_ijro_ppr_almash_chk check ((holat = 'almashtirilgan') = (almashtirgan_ppr_id is not null)),
  constraint t2_aosr_ijro_ppr_amal_chk check (amal_tugash is null or amal_tugash >= amal_boshi),
  constraint t2_aosr_ijro_ppr_bekor_chk check ((holat = 'bekor') = (bekor_sabab is not null))
);
create unique index if not exists t2_aosr_ijro_ppr_raqam_uq on public.t2_aosr_ijro_ppr (obyekt_id, tur, lower(btrim(raqam)), lower(btrim(coalesce(reviziya, '')))) where holat <> 'bekor';
create unique index if not exists t2_aosr_ijro_ppr_oldingi_uq on public.t2_aosr_ijro_ppr (oldingi_id) where oldingi_id is not null and holat <> 'bekor';
create unique index if not exists t2_aosr_ijro_ppr_amalda_uq on public.t2_aosr_ijro_ppr (coalesce(zanjir_id, id)) where holat = 'tasdiqlangan';
comment on table public.t2_aosr_ijro_ppr is 'PPR va texnologik kartalar reestri (rekvizit va fayl id). Pul yo''q. Faqat t2_aosr_ijro_ppr_yoz_v1 yozadi.';
comment on column public.t2_aosr_ijro_ppr.zanjir_id is 'Shu hujjatning birinchi yozuvi (reviziyalar zanjiri). NULL - o''zi birinchi. Zanjirda bittadan ortiq «tasdiqlangan» bo''lmaydi.';
comment on column public.t2_aosr_ijro_ppr.amal_tugash is 'Faqat almashtirilganda: yangi reviziya kuchga kirgan kun (shu kundan eskisi amal qilmaydi).';

create table if not exists public.t2_aosr_ijro_ppr_ish (
  ppr_id bigint not null references public.t2_aosr_ijro_ppr(id) on delete cascade,
  qator_id bigint not null references public.t2_qator(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  primary key (ppr_id, qator_id)
);
create index if not exists t2_aosr_ijro_ppr_ish_qator_ix on public.t2_aosr_ijro_ppr_ish (qator_id);

create table if not exists public.t2_aosr_ijro_nuqta (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  qator_id bigint not null references public.t2_qator(id) on delete cascade,
  tur text not null check (tur in ('kirish', 'operatsion', 'qabul', 'laboratoriya', 'geodeziya', 'korik')),
  nima text not null check (length(btrim(nima)) between 2 and 300),
  masul text check (masul is null or length(masul) <= 200),
  dalil text check (dalil is null or dalil in ('aosr', 'oraliq', 'lab', 'sxema', 'geodez', 'sertifikat', 'foto')),
  talab text check (talab is null or length(talab) <= 500),
  davriylik text check (davriylik is null or length(davriylik) <= 200),
  manba text not null default 'qol' check (manba in ('qol', 'shablon')),
  belgi_fio text check (belgi_fio is null or length(btrim(belgi_fio)) between 2 and 200),
  belgi_sana date,
  belgi_izoh text check (belgi_izoh is null or length(belgi_izoh) <= 500),
  belgi_actor_id bigint,
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 1000),
  versiya integer not null default 1 check (versiya > 0),
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_aosr_ijro_nuqta_belgi_chk check ((belgi_fio is not null) = (belgi_sana is not null) and (belgi_fio is not null) = (belgi_actor_id is not null)),
  -- Dalili tizimda bo'ladigan nuqta qo'lda «bajarildi» qilinmaydi: yozuv yo'qligini belgi yopib qo'ymasin.
  constraint t2_aosr_ijro_nuqta_dalil_chk check (dalil is null or belgi_fio is null)
);
create unique index if not exists t2_aosr_ijro_nuqta_uq on public.t2_aosr_ijro_nuqta (qator_id, tur, lower(btrim(nima))) where holat = 'faol';
create index if not exists t2_aosr_ijro_nuqta_obyekt_ix on public.t2_aosr_ijro_nuqta (obyekt_id) where holat = 'faol';
comment on table public.t2_aosr_ijro_nuqta is 'Sifat rejasi: ish bo''yicha nazorat nuqtalari. talab / davriylik - foydalanuvchi matni. Bajarilgani saqlanmaydi: dalil yozuvlaridan hisoblanadi.';

do $rls$
declare x text;
begin
  foreach x in array array['t2_aosr_ijro_ppr', 't2_aosr_ijro_ppr_ish', 't2_aosr_ijro_nuqta'] loop
    execute format('alter table public.%I enable row level security', x);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', x);
    execute format('grant select on public.%I to service_role', x);   -- yozish faqat quyidagi funksiyalar orqali
  end loop;
end $rls$;

-- ===================================================================== 2. Ichki yordamchilar
create or replace function public._t2_aosr_ijro_matn_v1(p jsonb, p_kalit text) returns text
language sql immutable security definer set search_path = public, pg_temp as $$ select nullif(btrim(coalesce(p->>p_kalit, '')), '') $$;

-- Idempotentlik: shu operation_id bilan oldin yozilganmi. null - yangi; aks holda saqlangan javob yoki OPERATION_ID_CONFLICT (boshqa so'rov).
create or replace function public._t2_aosr_ijro_takror_v1(p_operation_id uuid, p_iz text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_ijro_reja:' || p_operation_id, 0));
  select c.natija into v from public.t2_kompaniya_command_log c where c.operation_id = p_operation_id;
  if not found then return null; end if;
  if v->>'_iz' is distinct from p_iz then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
  return (v - '_iz') || jsonb_build_object('takror', true);
end $$;

-- Berilgan idlardan qaysilari shu obyektning JORIY smeta versiyasidagi ishi ('bl') emas (birinchisi; null - hammasi joyida).
create or replace function public._t2_aosr_ijro_ish_begona_v1(p_obyekt_id bigint, p_ids bigint[]) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select x from unnest(p_ids) x
   where x is null or not exists (select 1 from public.t2_qator q where q.id = x and q.obyekt_id = p_obyekt_id and q.tur = 'bl' and q.versiya_holat = 'faol') limit 1
$$;

-- YAGONA dalil hisobi: ish + dalil turi -> bor | kutilmoqda (yozuv bor, imzo/natija/hujjat raqami yo'q) | muammo. Yozuv umuman yo'q bo'lsa qator qaytmaydi.
-- Qoidalar lib/quruvchi/ijro-toliqlik va sifat.ts (ijroXaritasi) bilan bir xil: avtomatik qoralama akt sanalmaydi; imzo = tasdiqlangan | qogoz;
-- protokol «mos emas» va dopuskdan chetlanish, rad etilgan material - muammo; sifat hujjati raqamsiz bo'lsa - kutilmoqda.
create or replace function public._t2_aosr_ijro_dalil_v1(p_kompaniya_id bigint, p_obyekt_id bigint)
returns table (qator_id bigint, dalil text, holat text, soni integer, raqamlar text)
language sql stable security definer set search_path = public, pg_temp as $$
  -- versiya: tarix (smeta qatori faqat id va ota-bola bog'i bo'yicha; hajm/narx o'qilmaydi)
  with recursive akt as (
    select b.qator_id as qid, a.id, a.raqam, coalesce(a.tur, 'aosr') as tur, a.holat, public._t2_aosr_qoralama_sabab_v1(a) as qoralama
      from public.t2_aosr a join public.t2_aosr_bog b on b.aosr_id = a.id
     where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.holat <> 'bekor'
  ), resurs as (   -- material / fakt qatori -> u turgan ish
    select q.id as asl, q.id as joriy, q.ota_id, q.tur, 0 as d from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.id in (
       select n.qator_id from public.t2_sklad_kirish_nazorat n where n.obyekt_id = p_obyekt_id and n.qator_id is not null
       union select f.manba_id from public.t2_foto_dalil f where f.obyekt_id = p_obyekt_id and f.holat = 'faol' and f.manba_turi = 'qator'
       union select aq.qator_id from public.t2_foto_dalil f join public.t2_akt_qator aq on aq.id = f.manba_id where f.obyekt_id = p_obyekt_id and f.holat = 'faol' and f.manba_turi = 'fakt')
    union all
    select r.asl, q.id, q.ota_id, q.tur, r.d + 1 from resurs r join public.t2_qator q on q.id = r.ota_id where r.tur is distinct from 'bl' and r.tur is distinct from 'rz' and r.d < 8
  ), ish as (select r.asl, r.joriy as qid from resurs r where r.tur = 'bl'),
  xom as (
    select k.qid, case k.tur when 'aosr' then 'aosr' else 'oraliq' end as dalil, case when k.holat in ('tasdiqlangan', 'qogoz') then 'bor' else 'kutilmoqda' end as holat, k.id, k.raqam
      from akt k where k.tur in ('aosr', 'oraliq_qabul') and k.qoralama is null
    union all
    select x.qid, 'lab', case l.natija when 'mos' then 'bor' when 'mos_emas' then 'muammo' else 'kutilmoqda' end, l.id, l.raqam
      from public.t2_lab_protokol l join public.t2_lab_protokol_bog b on b.protokol_id = l.id
      cross join lateral (select b.qator_id as qid where b.qator_id is not null union select k.qid from akt k where k.id = b.aosr_id) x
     where l.obyekt_id = p_obyekt_id and l.kompaniya_id = p_kompaniya_id and l.holat <> 'bekor'
    union all
    select x.qid, 'sxema', case when s.chetda_soni > 0 then 'muammo' else 'bor' end, s.id, s.raqam
      from public.t2_aosr_ijro_sxema s cross join lateral (select s.qator_id as qid where s.qator_id is not null union select k.qid from akt k where k.id = s.aosr_id) x
     where s.obyekt_id = p_obyekt_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'faol'
    union all
    select x.qid, 'geodez', case when g.chetda_soni > 0 then 'muammo' else 'bor' end, g.id, g.raqam
      from public.t2_aosr_ijro_geodez g cross join lateral (select g.qator_id as qid where g.qator_id is not null union select k.qid from akt k where k.id = g.aosr_id) x
     where g.obyekt_id = p_obyekt_id and g.kompaniya_id = p_kompaniya_id and g.holat = 'faol'
    union all
    select i.qid, 'sertifikat', case when n.natija = 'rad' then 'muammo' when n.sertifikat_raqam is not null then 'bor' else 'kutilmoqda' end, n.id, n.sertifikat_raqam
      from public.t2_sklad_kirish_nazorat n join ish i on i.asl = n.qator_id
     where n.obyekt_id = p_obyekt_id and n.kompaniya_id = p_kompaniya_id and n.holat = 'faol'
    union all
    select i.qid, 'foto', 'bor', f.document_id, null
      from public.t2_foto_dalil f left join public.t2_akt_qator aq on f.manba_turi = 'fakt' and aq.id = f.manba_id
      join ish i on i.asl = case f.manba_turi when 'qator' then f.manba_id when 'fakt' then aq.qator_id end
     where f.obyekt_id = p_obyekt_id and f.kompaniya_id = p_kompaniya_id and f.holat = 'faol'
    union all
    select k.qid, 'foto', 'bor', y.document_id, null
      from akt k join (select f.manba_id as aosr_id, f.document_id from public.t2_foto_dalil f where f.obyekt_id = p_obyekt_id and f.holat = 'faol' and f.manba_turi = 'aosr'
                       union select af.aosr_id, af.document_id from public.t2_aosr_foto af where af.kompaniya_id = p_kompaniya_id) y on y.aosr_id = k.id
  )
  select x.qid, x.dalil, case when bool_or(x.holat = 'muammo') then 'muammo' when bool_or(x.holat = 'bor') then 'bor' else 'kutilmoqda' end,
         count(distinct x.id)::integer, left(string_agg(distinct nullif(btrim(x.raqam), ''), ', '), 300)
    from xom x where x.qid is not null group by x.qid, x.dalil
$$;

-- ===================================================================== 3. PPR yozuvi
-- p_amal: saqla (yozuv_id yo'q - yangi qoralama; bor - faqat qoralama tahriri) | reviziya (tasdiqlangandan yangi qoralama) | tasdiqla | bogla (ishlar to'plami) | bekor.
-- p_malumot: tur, nom, raqam, reviziya, izoh | tasdiqladi_fio, tasdiq_sana, amal_boshi | sabab | versiya. p_qator_ids null - ishlar o'zgarmaydi.
create or replace function public.t2_aosr_ijro_ppr_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_amal text, p_yozuv_id bigint, p_document_id bigint, p_qator_ids bigint[], p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m jsonb := coalesce(p_malumot, '{}'::jsonb); v_iz text; v_takror jsonb; v_err text; p public.t2_aosr_ijro_ppr; v_id bigint; v_n jsonb; v_ids bigint[]; v_x bigint;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_tsana date; v_boshi date; v_versiya integer; v_tiklandi bigint; a public.t2_aosr_ijro_ppr; v_qosh integer := 0; v_ayir integer := 0;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) or not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_amal is null or p_amal not in ('saqla', 'reviziya', 'tasdiqla', 'bogla', 'bekor') or jsonb_typeof(m) <> 'object' or (p_amal <> 'saqla' and p_yozuv_id is null) then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  select array_agg(distinct x order by x) into v_ids from unnest(p_qator_ids) x;
  if p_qator_ids is not null then v_ids := coalesce(v_ids, '{}'::bigint[]); end if;
  v_iz := md5(jsonb_build_array('ppr', p_actor_id, p_kompaniya_id, p_obyekt_id, p_amal, p_yozuv_id, p_document_id, to_jsonb(v_ids), m)::text);
  v_takror := public._t2_aosr_ijro_takror_v1(p_operation_id, v_iz);
  if v_takror is not null then return v_takror; end if;

  if p_yozuv_id is not null then
    select * into p from public.t2_aosr_ijro_ppr x where x.id = p_yozuv_id and x.kompaniya_id = p_kompaniya_id and x.obyekt_id = p_obyekt_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if coalesce(m->>'versiya', '') !~ '^[0-9]{1,9}$' or (m->>'versiya')::integer <> p.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', p.versiya); end if;
  end if;
  if p_amal in ('saqla', 'reviziya') then
    v_err := public._t2_aosr_ijro_bog_tekshir(p_kompaniya_id, p_obyekt_id, null, null, p_document_id);
    if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
    if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'nom'), '')) not between 2 and 300 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK'); end if;
    if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'reviziya'), '')) > 20 or length(coalesce(m->>'izoh', '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  end if;
  if v_ids is not null then
    if p_amal not in ('saqla', 'reviziya', 'bogla') or cardinality(v_ids) > 5000 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
    v_x := public._t2_aosr_ijro_ish_begona_v1(p_obyekt_id, v_ids);
    if v_x is not null then return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'qator_id', v_x); end if;
  end if;

  begin   -- unique_violation bo'lsa shu blokdagi yozuvlar qaytadi
    if p_amal = 'saqla' and p_yozuv_id is null then
      if coalesce(m->>'tur', '') not in ('ppr', 'texkarta') then return jsonb_build_object('ok', false, 'code', 'TUR'); end if;
      if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'raqam'), '')) not between 1 and 100 then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK'); end if;
      insert into public.t2_aosr_ijro_ppr (kompaniya_id, obyekt_id, tur, nom, raqam, reviziya, document_id, izoh, actor_id)
        values (p_kompaniya_id, p_obyekt_id, m->>'tur', _t2_aosr_ijro_matn_v1(m, 'nom'), _t2_aosr_ijro_matn_v1(m, 'raqam'), _t2_aosr_ijro_matn_v1(m, 'reviziya'), p_document_id,
          _t2_aosr_ijro_matn_v1(m, 'izoh'), p_actor_id) returning id, versiya into v_id, v_versiya;
    elsif p_amal = 'saqla' then
      if p.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', p.holat); end if;
      if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'raqam'), '')) not between 1 and 100 then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK'); end if;
      if p.oldingi_id is not null and _t2_aosr_ijro_matn_v1(m, 'reviziya') is null then return jsonb_build_object('ok', false, 'code', 'REVIZIYA_KERAK'); end if;
      update public.t2_aosr_ijro_ppr x set nom = _t2_aosr_ijro_matn_v1(m, 'nom'), raqam = case when x.oldingi_id is null then _t2_aosr_ijro_matn_v1(m, 'raqam') else x.raqam end, reviziya = _t2_aosr_ijro_matn_v1(m, 'reviziya'),
        document_id = p_document_id, izoh = _t2_aosr_ijro_matn_v1(m, 'izoh'), versiya = x.versiya + 1, yangilandi = now() where x.id = p.id returning id, versiya into v_id, v_versiya;
    elsif p_amal = 'reviziya' then
      if p.holat <> 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', p.holat); end if;
      if _t2_aosr_ijro_matn_v1(m, 'reviziya') is null then return jsonb_build_object('ok', false, 'code', 'REVIZIYA_KERAK'); end if;
      if exists (select 1 from public.t2_aosr_ijro_ppr x where x.oldingi_id = p.id and x.holat <> 'bekor') then return jsonb_build_object('ok', false, 'code', 'REVIZIYA_BOR'); end if;
      insert into public.t2_aosr_ijro_ppr (kompaniya_id, obyekt_id, tur, nom, raqam, reviziya, oldingi_id, zanjir_id, document_id, izoh, actor_id)
        values (p_kompaniya_id, p_obyekt_id, p.tur, _t2_aosr_ijro_matn_v1(m, 'nom'), p.raqam, _t2_aosr_ijro_matn_v1(m, 'reviziya'), p.id, coalesce(p.zanjir_id, p.id), p_document_id, _t2_aosr_ijro_matn_v1(m, 'izoh'), p_actor_id)
        returning id, versiya into v_id, v_versiya;
      if v_ids is null then   -- ishlar oldingi reviziyadan (faqat joriy smetadagilari)
        select coalesce(array_agg(b.qator_id), '{}'::bigint[]) into v_ids from public.t2_aosr_ijro_ppr_ish b join public.t2_qator q on q.id = b.qator_id
         where b.ppr_id = p.id and q.versiya_holat = 'faol' and q.tur = 'bl';
      end if;
    elsif p_amal = 'tasdiqla' then
      if p.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', p.holat); end if;
      if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'tasdiqladi_fio'), '')) not between 2 and 200 then return jsonb_build_object('ok', false, 'code', 'TASDIQLADI_KERAK'); end if;
      begin v_tsana := _t2_aosr_ijro_matn_v1(m, 'tasdiq_sana')::date; v_boshi := coalesce(_t2_aosr_ijro_matn_v1(m, 'amal_boshi')::date, v_tsana);
      exception when others then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end;
      if v_tsana is null then return jsonb_build_object('ok', false, 'code', 'TASDIQ_SANA_KERAK'); end if;
      if v_tsana > v_bugun or v_boshi < v_tsana then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
      -- Zanjirda hozir amaldagisi (oldingi_id emas: oldingisi bekor bo'lib, undan avvalgisi tiklangan bo'lishi mumkin).
      select * into a from public.t2_aosr_ijro_ppr x where coalesce(x.zanjir_id, x.id) = coalesce(p.zanjir_id, p.id) and x.holat = 'tasdiqlangan' for update;
      if a.id is not null and v_boshi < a.amal_boshi then return jsonb_build_object('ok', false, 'code', 'AMAL_OLDINGIDAN_ERTA', 'amal_boshi', a.amal_boshi, 'raqam', a.raqam, 'reviziya', a.reviziya); end if;
      if a.id is not null then
        update public.t2_aosr_ijro_ppr x set holat = 'almashtirilgan', almashtirgan_ppr_id = p.id, amal_tugash = v_boshi, versiya = x.versiya + 1, yangilandi = now() where x.id = a.id;
      end if;
      update public.t2_aosr_ijro_ppr x set holat = 'tasdiqlangan', oldingi_id = coalesce(a.id, x.oldingi_id), tasdiqladi_fio = _t2_aosr_ijro_matn_v1(m, 'tasdiqladi_fio'), tasdiq_sana = v_tsana, amal_boshi = v_boshi,
        versiya = x.versiya + 1, yangilandi = now() where x.id = p.id returning id, versiya into v_id, v_versiya;
    elsif p_amal = 'bogla' then
      if p.holat not in ('qoralama', 'tasdiqlangan') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', p.holat); end if;
      if v_ids is null then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
      update public.t2_aosr_ijro_ppr x set versiya = x.versiya + 1, yangilandi = now() where x.id = p.id returning id, versiya into v_id, v_versiya;
    else   -- bekor
      if p.holat not in ('qoralama', 'tasdiqlangan') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', p.holat); end if;
      if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'sabab'), '')) not between 3 and 1000 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
      update public.t2_aosr_ijro_ppr x set holat = 'bekor', bekor_sabab = _t2_aosr_ijro_matn_v1(m, 'sabab'), versiya = x.versiya + 1, yangilandi = now() where x.id = p.id returning id, versiya into v_id, v_versiya;
      -- Tasdiqlangan yangi reviziya bekor qilinsa, u almashtirgan oldingisi yana amalda; bekor qilingandan ochilgan qoralama ham o'shanga bog'lanadi.
      update public.t2_aosr_ijro_ppr x set holat = 'tasdiqlangan', almashtirgan_ppr_id = null, amal_tugash = null, versiya = x.versiya + 1, yangilandi = now()
       where x.almashtirgan_ppr_id = p.id and x.holat = 'almashtirilgan' returning x.id into v_tiklandi;
      if v_tiklandi is not null then
        update public.t2_aosr_ijro_ppr x set oldingi_id = v_tiklandi, yangilandi = now() where x.oldingi_id = p.id and x.holat = 'qoralama';
      end if;
    end if;

    if v_ids is not null then   -- faqat farq yoziladi; eski smeta versiyasidagi bog'lar tarix sifatida qoladi
      delete from public.t2_aosr_ijro_ppr_ish b using public.t2_qator q where b.ppr_id = v_id and q.id = b.qator_id and q.versiya_holat = 'faol' and not (b.qator_id = any (v_ids));
      get diagnostics v_ayir = row_count;
      insert into public.t2_aosr_ijro_ppr_ish (ppr_id, qator_id, kompaniya_id, actor_id) select v_id, x, p_kompaniya_id, p_actor_id from unnest(v_ids) x on conflict do nothing;
      get diagnostics v_qosh = row_count;
    end if;
  exception when unique_violation then
    get stacked diagnostics v_err = constraint_name;   -- bir vaqtda ikki kishi: zanjir boshqa reviziya bilan o'zgargan
    return jsonb_build_object('ok', false, 'code', case v_err when 't2_aosr_ijro_ppr_amalda_uq' then 'VERSIYA_ESKI' when 't2_aosr_ijro_ppr_oldingi_uq' then 'REVIZIYA_BOR' else 'RAQAM_BAND' end);
  end;

  v_n := jsonb_build_object('ok', true, 'id', v_id, 'versiya', v_versiya, 'qoshildi', v_qosh, 'ayirildi', v_ayir) || case when v_tiklandi is null then '{}'::jsonb else jsonb_build_object('tiklandi_id', v_tiklandi) end;
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_ppr_yoz_v1', v_n || jsonb_build_object('_iz', v_iz));
  perform public.t2_audit_yoz(p_kompaniya_id, 'ijro_ppr_' || p_amal, 'aosr', p_obyekt_id,
    format('ppr_id=%s; ish+%s; ish-%s; sabab=%s; actor_id=%s', v_id, v_qosh, v_ayir, coalesce(left(m->>'sabab', 200), '-'), p_actor_id), 'actor:' || p_actor_id, null);
  return v_n;
end $$;

-- ===================================================================== 4. Nazorat nuqtasi yozuvi
-- p_amal: qosh (p_qatorlar: [{qator_id, tur, nima, masul, dalil, talab, davriylik, manba}], 1..1000; takrori tashlab ketiladi) | tahrir | belgila (belgi_fio, belgi_sana,
--   belgi_izoh - faqat dalil turi ko'rsatilmagan nuqta) | belgi_yech (sabab) | bekor (sabab). Bittasi xato bo'lsa HECH BIRI yozilmaydi.
create or replace function public.t2_aosr_ijro_nuqta_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_amal text, p_yozuv_id bigint, p_qatorlar jsonb, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m jsonb := coalesce(p_malumot, '{}'::jsonb); v_iz text; v_takror jsonb; n public.t2_aosr_ijro_nuqta; e jsonb; v_i integer := 0; v_ids bigint[]; v_x bigint; v_n jsonb; v_soni integer; v_sana date;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_versiya integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) or not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_amal is null or p_amal not in ('qosh', 'tahrir', 'belgila', 'belgi_yech', 'bekor') or jsonb_typeof(m) <> 'object' or (p_amal <> 'qosh') is distinct from (p_yozuv_id is not null) then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  v_iz := md5(jsonb_build_array('nuqta', p_actor_id, p_kompaniya_id, p_obyekt_id, p_amal, p_yozuv_id, p_qatorlar, m)::text);
  v_takror := public._t2_aosr_ijro_takror_v1(p_operation_id, v_iz);
  if v_takror is not null then return v_takror; end if;

  -- Maydonlar bir joyda tekshiriladi: 'qosh' da har qator, 'tahrir' da p_malumot.
  if p_amal = 'qosh' and (jsonb_typeof(p_qatorlar) is distinct from 'array' or jsonb_array_length(p_qatorlar) not between 1 and 1000) then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if p_amal in ('qosh', 'tahrir') then
    for e in select x from jsonb_array_elements(case p_amal when 'qosh' then p_qatorlar else jsonb_build_array(m) end) x loop
      v_i := v_i + 1;
      if jsonb_typeof(e) <> 'object' or (p_amal = 'qosh' and coalesce(e->>'qator_id', '') !~ '^[1-9][0-9]{0,15}$') then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'qator', v_i); end if;
      if coalesce(e->>'tur', '') not in ('kirish', 'operatsion', 'qabul', 'laboratoriya', 'geodeziya', 'korik') then return jsonb_build_object('ok', false, 'code', 'TUR', 'qator', v_i); end if;
      if length(coalesce(_t2_aosr_ijro_matn_v1(e, 'nima'), '')) not between 2 and 300 then return jsonb_build_object('ok', false, 'code', 'NIMA_KERAK', 'qator', v_i); end if;
      if coalesce(_t2_aosr_ijro_matn_v1(e, 'dalil'), 'aosr') not in ('aosr', 'oraliq', 'lab', 'sxema', 'geodez', 'sertifikat', 'foto') then return jsonb_build_object('ok', false, 'code', 'DALIL', 'qator', v_i); end if;
      if length(coalesce(e->>'masul', '')) > 200 or length(coalesce(e->>'talab', '')) > 500 or length(coalesce(e->>'davriylik', '')) > 200 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN', 'qator', v_i); end if;
    end loop;
  end if;

  if p_amal = 'qosh' then
    select array_agg(distinct (x->>'qator_id')::bigint) into v_ids from jsonb_array_elements(p_qatorlar) x;
    v_x := public._t2_aosr_ijro_ish_begona_v1(p_obyekt_id, v_ids);
    if v_x is not null then return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'qator_id', v_x); end if;
    insert into public.t2_aosr_ijro_nuqta (kompaniya_id, obyekt_id, qator_id, tur, nima, masul, dalil, talab, davriylik, manba, actor_id)
      select p_kompaniya_id, p_obyekt_id, (x->>'qator_id')::bigint, x->>'tur', _t2_aosr_ijro_matn_v1(x, 'nima'), _t2_aosr_ijro_matn_v1(x, 'masul'), _t2_aosr_ijro_matn_v1(x, 'dalil'),
             _t2_aosr_ijro_matn_v1(x, 'talab'), _t2_aosr_ijro_matn_v1(x, 'davriylik'), case when x->>'manba' = 'shablon' then 'shablon' else 'qol' end, p_actor_id
        from jsonb_array_elements(p_qatorlar) with ordinality z(x, o) order by o
      on conflict (qator_id, tur, lower(btrim(nima))) where holat = 'faol' do nothing;
    get diagnostics v_soni = row_count;
    v_n := jsonb_build_object('ok', true, 'qoshildi', v_soni, 'otkazildi', jsonb_array_length(p_qatorlar) - v_soni);
  else
    select * into n from public.t2_aosr_ijro_nuqta x where x.id = p_yozuv_id and x.kompaniya_id = p_kompaniya_id and x.obyekt_id = p_obyekt_id and x.holat = 'faol' for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if coalesce(m->>'versiya', '') !~ '^[0-9]{1,9}$' or (m->>'versiya')::integer <> n.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', n.versiya); end if;
    if p_amal in ('belgi_yech', 'bekor') and length(coalesce(_t2_aosr_ijro_matn_v1(m, 'sabab'), '')) not between 3 and 1000 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    if p_amal = 'tahrir' then
      -- Qo'lda qabul qilingan nuqta mazmuni jim o'zgarmaydi: avval belgi sabab bilan yechiladi.
      if n.belgi_fio is not null then return jsonb_build_object('ok', false, 'code', 'BELGI_BOR'); end if;
      begin
        update public.t2_aosr_ijro_nuqta x set tur = m->>'tur', nima = _t2_aosr_ijro_matn_v1(m, 'nima'), masul = _t2_aosr_ijro_matn_v1(m, 'masul'), dalil = _t2_aosr_ijro_matn_v1(m, 'dalil'),
          talab = _t2_aosr_ijro_matn_v1(m, 'talab'), davriylik = _t2_aosr_ijro_matn_v1(m, 'davriylik'), versiya = x.versiya + 1, yangilandi = now() where x.id = n.id returning versiya into v_versiya;
      exception when unique_violation then return jsonb_build_object('ok', false, 'code', 'NUQTA_BOR'); end;
    elsif p_amal = 'belgila' then
      if n.dalil is not null then return jsonb_build_object('ok', false, 'code', 'DALIL_KUTILADI', 'dalil', n.dalil); end if;
      if n.belgi_fio is not null then return jsonb_build_object('ok', false, 'code', 'BELGI_BOR'); end if;
      if length(coalesce(_t2_aosr_ijro_matn_v1(m, 'belgi_fio'), '')) not between 2 and 200 then return jsonb_build_object('ok', false, 'code', 'FIO_KERAK'); end if;
      if length(coalesce(m->>'belgi_izoh', '')) > 500 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
      begin v_sana := _t2_aosr_ijro_matn_v1(m, 'belgi_sana')::date; exception when others then v_sana := null; end;
      if v_sana is null or v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
      update public.t2_aosr_ijro_nuqta x set belgi_fio = _t2_aosr_ijro_matn_v1(m, 'belgi_fio'), belgi_sana = v_sana, belgi_izoh = _t2_aosr_ijro_matn_v1(m, 'belgi_izoh'), belgi_actor_id = p_actor_id,
        versiya = x.versiya + 1, yangilandi = now() where x.id = n.id returning versiya into v_versiya;
    elsif p_amal = 'belgi_yech' then
      if n.belgi_fio is null then return jsonb_build_object('ok', false, 'code', 'BELGI_YOQ'); end if;
      update public.t2_aosr_ijro_nuqta x set belgi_fio = null, belgi_sana = null, belgi_izoh = null, belgi_actor_id = null, versiya = x.versiya + 1, yangilandi = now() where x.id = n.id returning versiya into v_versiya;
    else
      update public.t2_aosr_ijro_nuqta x set holat = 'bekor', bekor_sabab = _t2_aosr_ijro_matn_v1(m, 'sabab'), versiya = x.versiya + 1, yangilandi = now() where x.id = n.id returning versiya into v_versiya;
    end if;
    v_n := jsonb_build_object('ok', true, 'id', n.id, 'versiya', v_versiya);
  end if;

  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_nuqta_yoz_v1', v_n || jsonb_build_object('_iz', v_iz));
  perform public.t2_audit_yoz(p_kompaniya_id, 'ijro_nuqta_' || p_amal, 'aosr', p_obyekt_id,
    format('nuqta_id=%s; soni=%s; belgi=%s; sabab=%s; actor_id=%s', coalesce(p_yozuv_id::text, '-'), coalesce(v_soni::text, '1'),
      coalesce(n.belgi_fio || ' ' || n.belgi_sana, _t2_aosr_ijro_matn_v1(m, 'belgi_fio'), '-'), coalesce(left(m->>'sabab', 200), '-'), p_actor_id), 'actor:' || p_actor_id, null);
  return v_n;
end $$;

-- ===================================================================== 5. O'qish
create or replace function public.t2_aosr_ijro_reja_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) or not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'pprlar', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'tur', p.tur, 'nom', p.nom, 'raqam', p.raqam, 'reviziya', p.reviziya, 'holat', p.holat, 'tasdiqladi_fio', p.tasdiqladi_fio,
        'tasdiq_sana', p.tasdiq_sana, 'amal_boshi', p.amal_boshi, 'amal_tugash', p.amal_tugash, 'oldingi_id', p.oldingi_id, 'almashtirgan_ppr_id', p.almashtirgan_ppr_id, 'document_id', p.document_id,
        'fayl', d.original_filename, 'izoh', p.izoh, 'versiya', p.versiya,
        -- ish_faol = false: eski smeta versiyasidagi bog' (tarix), joriy ishga hisoblanmaydi
        'ishlar', coalesce((select jsonb_agg(jsonb_build_object('qator_id', b.qator_id, 'ish_faol', q.versiya_holat = 'faol') order by b.qator_id)
                              from public.t2_aosr_ijro_ppr_ish b join public.t2_qator q on q.id = b.qator_id where b.ppr_id = p.id), '[]'::jsonb)) order by p.raqam, p.id desc)
      from public.t2_aosr_ijro_ppr p left join public.t2_document_registry d on d.id = p.document_id and d.kompaniya_id = p.kompaniya_id
     where p.obyekt_id = p_obyekt_id and p.kompaniya_id = p_kompaniya_id and p.holat <> 'bekor'), '[]'::jsonb),
    'nuqtalar', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'qator_id', n.qator_id, 'ish_kod', q.kod, 'ish_nom', q.nom, 'ish_faol', q.versiya_holat = 'faol', 'tur', n.tur, 'nima', n.nima,
        'masul', n.masul, 'dalil', n.dalil, 'talab', n.talab, 'davriylik', n.davriylik, 'manba', n.manba, 'versiya', n.versiya, 'belgi_fio', n.belgi_fio, 'belgi_sana', n.belgi_sana, 'belgi_izoh', n.belgi_izoh,
        'bajarilish', case when n.dalil is null then case when n.belgi_fio is null then 'ochiq' else 'bajarildi' end
                           else case y.holat when 'bor' then 'bajarildi' when 'kutilmoqda' then 'kutilmoqda' when 'muammo' then 'muammo' else 'ochiq' end end,
        'dalil_soni', case when n.dalil is null then null else coalesce(y.soni, 0) end, 'dalil_raqamlar', y.raqamlar) order by n.qator_id, n.id)
      from public.t2_aosr_ijro_nuqta n join public.t2_qator q on q.id = n.qator_id
      left join public._t2_aosr_ijro_dalil_v1(p_kompaniya_id, p_obyekt_id) y on y.qator_id = n.qator_id and y.dalil = n.dalil
     where n.obyekt_id = p_obyekt_id and n.kompaniya_id = p_kompaniya_id and n.holat = 'faol'), '[]'::jsonb));
end $$;

-- ===================================================================== 6. Obyekt ruxsatnomalari: ariza bosqichi
alter table public.t2_obyekt_ruxsat add column if not exists ariza_sana date;
comment on column public.t2_obyekt_ruxsat.ariza_sana is 'Ariza topshirilgan kun. NULL - kiritilmagan.';
alter table public.t2_obyekt_ruxsat drop constraint if exists t2_obyekt_ruxsat_tur_check;
alter table public.t2_obyekt_ruxsat add constraint t2_obyekt_ruxsat_tur_check check (tur in (
  'qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat', 'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh',
  'foydalanish_topshirish', 'yer_ajratish', 'shaharsozlik_hujjati', 'buzish_ruxsatnomasi', 'daraxt_kesish_ruxsati', 'yol_qazish_ruxsati', 'ekologiya_xulosa',
  'yong_xavfsizligi_xulosa', 'sanitariya_xulosa'));
alter table public.t2_obyekt_ruxsat drop constraint if exists t2_obyekt_ruxsat_holat_check;
alter table public.t2_obyekt_ruxsat add constraint t2_obyekt_ruxsat_holat_check check (holat in ('tayyorlanmoqda', 'ariza', 'amalda', 'rad', 'bekor'));

create or replace function public.t2_obyekt_ruxsat_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_ruxsat_id bigint, p_tur text, p_beruvchi_nom text, p_raqam text,
  p_sana date, p_muddat date, p_holat text, p_masul_id bigint, p_fayl_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_nom text := nullif(btrim(coalesce(p_beruvchi_nom, '')), ''); v_raqam text := nullif(btrim(coalesce(p_raqam, '')), '');
  v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_holat text := coalesce(nullif(p_holat, ''), 'amalda');
  r public.t2_obyekt_ruxsat; v_id bigint; v_yangi integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if not public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id, p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_RUXSATSIZ', 'error', 'Tahrir faqat direktor, PTO va admin uchun.');
  end if;
  if p_ruxsat_id is null and p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_tur is null or p_tur not in ('qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat',
                                    'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh',
                                    'foydalanish_topshirish', 'yer_ajratish', 'shaharsozlik_hujjati', 'buzish_ruxsatnomasi', 'daraxt_kesish_ruxsati',
                                    'yol_qazish_ruxsati', 'ekologiya_xulosa', 'yong_xavfsizligi_xulosa', 'sanitariya_xulosa') then
    return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if v_holat not in ('tayyorlanmoqda', 'ariza', 'amalda', 'rad', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if (v_nom is not null and length(v_nom) not between 2 and 160) or (v_raqam is not null and length(v_raqam) > 60) or length(coalesce(v_izoh, '')) > 500 then
    return jsonb_build_object('ok', false, 'code', 'MATN_NOTOGRI'); end if;
  if p_muddat is not null and p_sana is not null and p_muddat < p_sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if p_ruxsat_id is not null then
    select * into r from public.t2_obyekt_ruxsat where id = p_ruxsat_id and kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if p_obyekt_id is distinct from r.obyekt_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_OZGARMAYDI'); end if;
  elsif not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_masul_id is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_masul_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASUL_BEGONA'); end if;
  if p_fayl_id is not null and not exists (select 1 from public.t2_hm_fayl f where f.id = p_fayl_id and f.kompaniya_id = p_kompaniya_id and f.savatda is null) then
    return jsonb_build_object('ok', false, 'code', 'FAYL_BEGONA'); end if;

  if p_ruxsat_id is null then
    insert into public.t2_obyekt_ruxsat (kompaniya_id, obyekt_id, tur, beruvchi_nom, raqam, sana, muddat, holat, masul_id, fayl_id, izoh, yaratdi_id, operation_id)
      values (p_kompaniya_id, p_obyekt_id, p_tur, v_nom, v_raqam, p_sana, p_muddat, v_holat, p_masul_id, p_fayl_id, v_izoh, p_actor_id, p_operation_id)
      on conflict (kompaniya_id, operation_id) where operation_id is not null do nothing
      returning id into v_id;
    if v_id is null then
      select id into v_id from public.t2_obyekt_ruxsat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
      return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
    end if;
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yarat', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s tur=%s', v_id, p_tur), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  -- Yangilash: faqat o'zgargan qatorga tegiladi.
  update public.t2_obyekt_ruxsat set tur = p_tur, beruvchi_nom = v_nom, raqam = v_raqam, sana = p_sana, muddat = p_muddat, holat = v_holat,
         masul_id = p_masul_id, fayl_id = p_fayl_id, izoh = v_izoh, yangiladi_id = p_actor_id, yangilandi = now()
   where id = p_ruxsat_id and kompaniya_id = p_kompaniya_id
     and (tur, beruvchi_nom, raqam, sana, muddat, holat, masul_id, fayl_id, izoh)
         is distinct from (p_tur, v_nom, v_raqam, p_sana, p_muddat, v_holat, p_masul_id, p_fayl_id, v_izoh);
  get diagnostics v_yangi = row_count;
  if v_yangi > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yangila', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s tur=%s holat=%s', p_ruxsat_id, p_tur, v_holat), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'id', p_ruxsat_id, 'ozgarmadi', v_yangi = 0);
end $$;

-- v1 ustidagi yupqa o'ram: hamma qoida v1 da, bu yerda faqat ariza sanasi.
create or replace function public.t2_obyekt_ruxsat_saqla_v2(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_ruxsat_id bigint, p_tur text, p_beruvchi_nom text, p_raqam text,
  p_sana date, p_muddat date, p_holat text, p_masul_id bigint, p_fayl_id bigint, p_izoh text, p_operation_id uuid, p_ariza_sana date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; v_yangi integer;
begin
  if p_ariza_sana is not null and (p_ariza_sana > (now() at time zone 'Asia/Tashkent')::date or p_ariza_sana > p_sana) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
    return jsonb_build_object('ok', false, 'code', 'ARIZA_SANA_NOTOGRI', 'error', 'Ariza sanasi kelajakda yoki berilgan sanadan keyin bo''lmaydi.');
  end if;
  r := public.t2_obyekt_ruxsat_saqla_v1(p_actor_id, p_kompaniya_id, p_obyekt_id, p_ruxsat_id, p_tur, p_beruvchi_nom, p_raqam, p_sana, p_muddat, p_holat, p_masul_id, p_fayl_id, p_izoh, p_operation_id);
  if (r->>'ok')::boolean is not true or coalesce((r->>'takror')::boolean, false) then return r; end if;
  update public.t2_obyekt_ruxsat x set ariza_sana = p_ariza_sana, yangiladi_id = case when p_ruxsat_id is null then x.yangiladi_id else p_actor_id end, yangilandi = now()
   where x.id = (r->>'id')::bigint and x.kompaniya_id = p_kompaniya_id and x.ariza_sana is distinct from p_ariza_sana;
  get diagnostics v_yangi = row_count;
  if v_yangi > 0 and p_ruxsat_id is not null then
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yangila', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s ariza_sana=%s', p_ruxsat_id, coalesce(p_ariza_sana::text, '-')), 'actor:' || p_actor_id, null);
    r := r || jsonb_build_object('ozgarmadi', false);
  end if;
  return r;
end $$;

create or replace function public.t2_obyekt_ruxsat_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 200); v_q jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select coalesce(jsonb_agg(x.j order by (x.muddat is null), x.muddat, x.id desc), '[]'::jsonb) into v_q from (
    select r.id, r.muddat, jsonb_build_object(
      'id', r.id, 'obyekt_id', r.obyekt_id, 'obyekt_nom', o.nom, 'tur', r.tur, 'guruh', public._t2_obyekt_ruxsat_guruh_v1(r.tur),
      'beruvchi_nom', r.beruvchi_nom, 'raqam', r.raqam, 'ariza_sana', r.ariza_sana, 'sana', r.sana, 'muddat', r.muddat,
      'holat', r.holat, 'holat_hosila', public._t2_obyekt_ruxsat_holat_v1(r.holat, r.muddat),
      'kun_qoldi', case when r.holat = 'amalda' and r.muddat is not null then r.muddat - current_date end,
      'masul_id', r.masul_id, 'masul_nom', coalesce(f.ism, f.login), 'fayl_id', r.fayl_id, 'fayl_nom', hf.nom, 'izoh', r.izoh) as j
      from public.t2_obyekt_ruxsat r
      join public.t2_obyekt o on o.id = r.obyekt_id
      left join public.t2_foydalanuvchi f on f.id = r.masul_id
      left join public.t2_hm_fayl hf on hf.id = r.fayl_id
     where r.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or r.obyekt_id = p_obyekt_id)
       and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, r.obyekt_id)
     order by (r.muddat is null), r.muddat, r.id desc limit v_lim) x;
  return jsonb_build_object('ok', true, 'kengaytma', 1, 'qatorlar', v_q, 'tahrir', public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id, p_kompaniya_id));
end $$;

-- ===================================================================== 7. Ruxsatlar: faqat service_role
do $g$
declare f text;
begin
  foreach f in array array[
    '_t2_aosr_ijro_matn_v1(jsonb,text)', '_t2_aosr_ijro_takror_v1(uuid,text)', '_t2_aosr_ijro_ish_begona_v1(bigint,bigint[])', '_t2_aosr_ijro_dalil_v1(bigint,bigint)',
    't2_aosr_ijro_ppr_yoz_v1(bigint,bigint,bigint,text,bigint,bigint,bigint[],jsonb,uuid)',
    't2_aosr_ijro_nuqta_yoz_v1(bigint,bigint,bigint,text,bigint,jsonb,jsonb,uuid)',
    't2_aosr_ijro_reja_royxat_v1(bigint,bigint,bigint)',
    't2_obyekt_ruxsat_saqla_v1(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid)',
    't2_obyekt_ruxsat_saqla_v2(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid,date)',
    't2_obyekt_ruxsat_royxat_v1(bigint,bigint,bigint,integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;

comment on function public._t2_aosr_ijro_dalil_v1(bigint, bigint) is 'versiya: tarix - nazorat nuqtasi dalili (bor | kutilmoqda | muammo) mavjud yozuvlardan; smeta qatori faqat id bo''yicha.';
comment on function public.t2_aosr_ijro_ppr_yoz_v1(bigint, bigint, bigint, text, bigint, bigint, bigint[], jsonb, uuid) is 'PPR / texnologik karta: qoralama, reviziya, tasdiq, ishlarga bog''lash, bekor (document.write; operation_id; audit).';
comment on function public.t2_aosr_ijro_nuqta_yoz_v1(bigint, bigint, bigint, text, bigint, jsonb, jsonb, uuid) is 'Sifat rejasi nuqtasi: qo''shish, tahrir, qo''lda belgi (faqat dalilsiz), bekor (document.write; operation_id; audit).';
comment on function public.t2_aosr_ijro_reja_royxat_v1(bigint, bigint, bigint) is 'PPR reestri va sifat rejasi (o''qish, pul yo''q). stable: /api/sb orqali GET.';
comment on function public.t2_obyekt_ruxsat_saqla_v2(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid,date) is
  'versiya: texnik. t2_obyekt_ruxsat_saqla_v1 + ariza sanasi.';

commit;
