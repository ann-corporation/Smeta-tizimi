-- 20270212012500 - ISH TASHKILI (WP-23): ochiq savollar bitta ro'yxatda, qarorlar jurnali, topilma holati, bugungi holat, kim nima ustida.
-- Maqsad (egasi talablari R-10, O-01, O-02, O-03, O-05):
--   O-01  t2_topshiriq ga 3 ta ustun (savol, kutayotgan_foydalanuvchi_id, natija_fayl) + bitta ro'yxat RPC. Yangi topshiriq mexanizmi YO'Q:
--         savol = oddiy topshiriq (kim = ijrochi, muddat = muddat, kutayotgan kishi, natija fayli).
--   O-02  t2_qaror - qarorlar jurnali (faqat qo'shiladi), obyektga va ixtiyoriy qatorga bog'langan: kim, qachon, asos.
--   O-03  t2_topilma - topildi -> tekshirildi (boshqa kishi, dalil bilan) -> tasdiqlandi (egasi). Tekshirilmagan raqam belgili.
--   R-10  t2_holat_surat - «bugungi holat»: har kalit uchun bitta oxirgi qiymat (daraja, manba, vaqt, versiya). Hamma sessiya bir xil o'qiydi.
--   O-05  t2_ish_joyi_hozir - kim nima ustida ishlayapti (qisqa muddatli belgi); ikkinchi sessiya ogohlantiriladi (bloklanmaydi).
-- QOIDALAR: pul HISOBLANMAYDI (raqam tashqaridan keladi, bu yerda faqat saqlanadi va matn ko'rinishida qaytariladi); NULL = noma'lum, 0 emas.
-- Hamma funksiya service_role, security definer, qat'iy search_path, a'zolik va ruxsat tekshiriladi, yozuvlar operation_id bilan idempotent.
-- Frontend bu migratsiyasiz ham ishlaydi: mavjud ekranlar yangi ustun/funksiyaga tayanmaydi.

-- ───────────── 1. O-01: topshiriqqa savol belgisi ─────────────
alter table public.t2_topshiriq add column if not exists savol boolean not null default false;
alter table public.t2_topshiriq add column if not exists kutayotgan_foydalanuvchi_id bigint references public.t2_foydalanuvchi(id);
alter table public.t2_topshiriq add column if not exists natija_fayl text check (natija_fayl is null or length(natija_fayl) <= 500);
create index if not exists t2_topshiriq_savol_idx on public.t2_topshiriq (kompaniya_id, obyekt_id, id desc) where savol;

-- Belgilash: faqat shu uchta maydon. Versiya mos kelishi shart; qiymat o'zgarmasa versiya oshmaydi (idempotent).
create or replace function public.t2_topshiriq_belgi_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_topshiriq_id bigint, p_kutilgan_versiya integer,
  p_savol boolean, p_kutayotgan_foydalanuvchi_id bigint, p_natija_fayl text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_topshiriq; v_fayl text := nullif(btrim(p_natija_fayl), ''); v_yangi integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  if v_fayl is not null and length(v_fayl) > 500 then return jsonb_build_object('ok', false, 'code', 'FAYL_UZUN'); end if;
  select * into t from public.t2_topshiriq where id = p_topshiriq_id
     and (kompaniya_id = p_kompaniya_id or ijrochi_kompaniya_id = p_kompaniya_id) for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p_kutilgan_versiya is null or t.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', t.versiya);
  end if;
  if p_kutayotgan_foydalanuvchi_id is not null and not exists (
    select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_kutayotgan_foydalanuvchi_id and z.holat = 'faol'
       and z.kompaniya_id in (t.kompaniya_id, t.ijrochi_kompaniya_id)) then
    return jsonb_build_object('ok', false, 'code', 'KUTAYOTGAN_AZO_EMAS');
  end if;
  if t.savol is not distinct from coalesce(p_savol, false)
     and t.kutayotgan_foydalanuvchi_id is not distinct from p_kutayotgan_foydalanuvchi_id
     and t.natija_fayl is not distinct from v_fayl then
    return jsonb_build_object('ok', true, 'takror', true, 'id', t.id, 'versiya', t.versiya);
  end if;
  update public.t2_topshiriq set savol = coalesce(p_savol, false), kutayotgan_foydalanuvchi_id = p_kutayotgan_foydalanuvchi_id,
         natija_fayl = v_fayl, versiya = versiya + 1, yangilandi = now()
   where id = t.id and versiya = p_kutilgan_versiya returning versiya into v_yangi;
  if v_yangi is null then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI'); end if;
  return jsonb_build_object('ok', true, 'id', t.id, 'versiya', v_yangi);
end $$;

-- Ochiq savollar: BITTA ro'yxat (savol belgisi yoki kimdir javob kutayotgan, hali yopilmagan topshiriqlar).
create or replace function public.t2_ochiq_savollar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200); v_q jsonb;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'sarlavha', q.sarlavha, 'matn', q.matn, 'holat', q.holat, 'muddat', q.muddat, 'obyekt_id', q.obyekt_id,
      'beruvchi_kompaniya_id', q.kompaniya_id, 'ijrochi_kompaniya_id', q.ijrochi_kompaniya_id,
      'ijrochi_foydalanuvchi_id', q.ijrochi_foydalanuvchi_id, 'kutayotgan_foydalanuvchi_id', q.kutayotgan_foydalanuvchi_id,
      'natija_fayl', q.natija_fayl, 'savol', q.savol, 'versiya', q.versiya, 'yaratildi', q.yaratildi, 'yangilandi', q.yangilandi)
      order by q.muddat nulls last, q.id), '[]'::jsonb)
    into v_q
  from (
    select t.* from public.t2_topshiriq t
     where (t.kompaniya_id = p_kompaniya_id or t.ijrochi_kompaniya_id = p_kompaniya_id)
       and (t.savol or t.kutayotgan_foydalanuvchi_id is not null)
       and t.holat not in ('tasdiqlandi', 'bekor', 'rad')
       and (p_obyekt_id is null or t.obyekt_id = p_obyekt_id)
       and (coalesce(v_rol, '') not in ('usta', 'brigadir', 'haydovchi')
            or t.ijrochi_foydalanuvchi_id = p_actor_id or t.kutayotgan_foydalanuvchi_id = p_actor_id)
     order by t.muddat nulls last, t.id limit v_lim) q;
  return jsonb_build_object('ok', true, 'qatorlar', v_q);
end $$;

-- ───────────── 2. O-02: qarorlar jurnali ─────────────
create table if not exists public.t2_qaror (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  qator_id bigint,                                   -- FK yo'q (muhr jadvali bilan bir xil sabab): qator o'chsa qaror tarix bo'lib qoladi
  mavzu text not null check (length(btrim(mavzu)) between 1 and 200),
  qaror text not null check (length(btrim(qaror)) between 1 and 2000),
  kim text not null check (length(btrim(kim)) between 1 and 200),       -- qarorni qabul qilgan odam (masalan «egasi»)
  qaror_sanasi date not null,
  asos text not null check (length(btrim(asos)) between 1 and 1000),    -- nimaga tayanib
  almashtirdi_id bigint references public.t2_qaror(id),                 -- shu qarorni bekor qilib o'rniga kelgan
  operation_id uuid not null,
  yozdi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  unique (kompaniya_id, operation_id)
);
create unique index if not exists t2_qaror_almashtirdi_uq on public.t2_qaror (almashtirdi_id) where almashtirdi_id is not null;
create index if not exists t2_qaror_obyekt_idx on public.t2_qaror (kompaniya_id, obyekt_id, id desc);
create index if not exists t2_qaror_qator_idx on public.t2_qaror (kompaniya_id, obyekt_id, qator_id, id desc) where qator_id is not null;
alter table public.t2_qaror enable row level security;
revoke all on table public.t2_qaror from anon, authenticated;

create or replace function public.t2_qaror_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_qator_id bigint,
  p_mavzu text, p_qaror text, p_kim text, p_qaror_sanasi date, p_asos text, p_almashtiradi_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.t2_qaror; v_eski public.t2_qaror; v_id bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into v_old from public.t2_qaror where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'id', v_old.id); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ');
  end if;
  if coalesce(length(btrim(p_mavzu)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'MAVZU_KERAK'); end if;
  if coalesce(length(btrim(p_qaror)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'QAROR_KERAK'); end if;
  if coalesce(length(btrim(p_kim)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'KIM_KERAK'); end if;
  if coalesce(length(btrim(p_asos)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'ASOS_KERAK'); end if;
  if p_qaror_sanasi is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  if p_almashtiradi_id is not null then
    select * into v_eski from public.t2_qaror where id = p_almashtiradi_id and kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'ESKI_QAROR_YOQ'); end if;
    if exists (select 1 from public.t2_qaror x where x.almashtirdi_id = v_eski.id) then
      return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_ALMASHGAN');
    end if;
  end if;
  insert into public.t2_qaror (kompaniya_id, obyekt_id, qator_id, mavzu, qaror, kim, qaror_sanasi, asos, almashtirdi_id, operation_id, yozdi_actor_id)
  values (p_kompaniya_id, p_obyekt_id, p_qator_id, btrim(p_mavzu), btrim(p_qaror), btrim(p_kim), p_qaror_sanasi, btrim(p_asos), p_almashtiradi_id, p_operation_id, p_actor_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Ro'yxat: qator yonida ko'rinishi uchun (p_qator_id) yoki butun obyekt; sukut bo'yicha faqat amaldagi (almashtirilmagan) qarorlar.
create or replace function public.t2_qaror_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_id bigint, p_faqat_amalda boolean, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 500); v_q jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'obyekt_id', q.obyekt_id, 'qator_id', q.qator_id, 'mavzu', q.mavzu, 'qaror', q.qaror, 'kim', q.kim,
      'qaror_sanasi', q.qaror_sanasi, 'asos', q.asos, 'almashtirdi_id', q.almashtirdi_id, 'amalda', q.amalda, 'yaratildi', q.yaratildi)
      order by q.id desc), '[]'::jsonb)
    into v_q
  from (
    select d.*, not exists (select 1 from public.t2_qaror x where x.almashtirdi_id = d.id) as amalda
      from public.t2_qaror d
     where d.kompaniya_id = p_kompaniya_id and d.obyekt_id = p_obyekt_id
       and (p_qator_id is null or d.qator_id = p_qator_id)
       and (not coalesce(p_faqat_amalda, true) or not exists (select 1 from public.t2_qaror x where x.almashtirdi_id = d.id))
     order by d.id desc limit v_lim) q;
  return jsonb_build_object('ok', true, 'qatorlar', v_q);
end $$;

-- ───────────── 3. O-03: topilma holati ─────────────
create table if not exists public.t2_topilma (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  qator_id bigint,
  mavzu text not null check (length(btrim(mavzu)) between 1 and 200),
  matn text check (matn is null or length(matn) <= 4000),
  qiymat numeric,                                     -- tashqaridan keladi, bu yerda hisoblanmaydi; NULL = noma'lum
  daraja text check (daraja is null or daraja in ('ustamasiz', 'ustamali', 'qqs_bilan')),
  manba text not null check (length(btrim(manba)) between 1 and 300),
  topdi_kim text not null check (length(btrim(topdi_kim)) between 1 and 200),   -- agent/sessiya nomi
  topdi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  holat text not null default 'topildi' check (holat in ('topildi', 'tekshirildi', 'tasdiqlandi', 'rad')),
  versiya integer not null default 1 check (versiya > 0),
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, operation_id),
  check (qiymat is null or daraja is not null)         -- darajasiz raqam yo'q (R-06)
);
create index if not exists t2_topilma_obyekt_idx on public.t2_topilma (kompaniya_id, obyekt_id, id desc);
alter table public.t2_topilma enable row level security;
revoke all on table public.t2_topilma from anon, authenticated;

create table if not exists public.t2_topilma_otish (
  id bigint generated always as identity primary key,
  topilma_id bigint not null references public.t2_topilma(id),
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  eski_holat text,
  yangi_holat text not null,
  kim text,                                           -- tekshirgan/tasdiqlagan odam yoki tizim nomi
  dalil text check (dalil is null or length(dalil) <= 2000),
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  unique (kompaniya_id, operation_id)
);
create index if not exists t2_topilma_otish_t_idx on public.t2_topilma_otish (topilma_id, id);
alter table public.t2_topilma_otish enable row level security;
revoke all on table public.t2_topilma_otish from anon, authenticated;

create or replace function public.t2_topilma_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_qator_id bigint,
  p_mavzu text, p_matn text, p_qiymat numeric, p_daraja text, p_manba text, p_kim text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.t2_topilma; v_row public.t2_topilma;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into v_old from public.t2_topilma where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'id', v_old.id, 'versiya', v_old.versiya); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if coalesce(length(btrim(p_mavzu)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'MAVZU_KERAK'); end if;
  if coalesce(length(btrim(p_manba)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'MANBA_KERAK'); end if;
  if coalesce(length(btrim(p_kim)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'KIM_KERAK'); end if;
  if p_daraja is not null and p_daraja not in ('ustamasiz', 'ustamali', 'qqs_bilan') then return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI'); end if;
  if p_qiymat is not null and p_daraja is null then return jsonb_build_object('ok', false, 'code', 'DARAJA_KERAK'); end if;
  insert into public.t2_topilma (kompaniya_id, obyekt_id, qator_id, mavzu, matn, qiymat, daraja, manba, topdi_kim, topdi_actor_id, operation_id)
  values (p_kompaniya_id, p_obyekt_id, p_qator_id, btrim(p_mavzu), nullif(btrim(p_matn), ''), p_qiymat, p_daraja, btrim(p_manba), btrim(p_kim), p_actor_id, p_operation_id)
  returning * into v_row;
  insert into public.t2_topilma_otish (topilma_id, kompaniya_id, eski_holat, yangi_holat, kim, actor_id, operation_id)
  values (v_row.id, p_kompaniya_id, null, 'topildi', btrim(p_kim), p_actor_id, p_operation_id);
  return jsonb_build_object('ok', true, 'id', v_row.id, 'versiya', v_row.versiya);
end $$;

-- O'tish: topildi -> tekshirildi (BOSHQA kishi, dalil bilan) -> tasdiqlandi (egasi nomi bilan); rad: topildi/tekshirildi dan, sabab bilan.
-- Operation_id jurnal jadvalida (t2_topilma_otish) saqlanadi: operation_id ikkinchi yozuvda (yoz) ham shu jadvalga tushgani uchun
-- o'tish uchun ALOHIDA yangi operation_id kerak.
create or replace function public.t2_topilma_otish_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_topilma_id bigint, p_kutilgan_versiya integer,
  p_holat text, p_kim text, p_dalil text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_topilma; v_old public.t2_topilma_otish; v_yangi integer; v_ok boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into v_old from public.t2_topilma_otish where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    return jsonb_build_object('ok', true, 'takror', true, 'id', v_old.topilma_id, 'versiya', (select versiya from public.t2_topilma where id = v_old.topilma_id));
  end if;
  if p_holat is null or p_holat not in ('tekshirildi', 'tasdiqlandi', 'rad') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  select * into t from public.t2_topilma where id = p_topilma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p_kutilgan_versiya is null or t.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', t.versiya);
  end if;
  v_ok := coalesce(case
    when t.holat = 'topildi'     and p_holat in ('tekshirildi', 'rad') then true
    when t.holat = 'tekshirildi' and p_holat in ('tasdiqlandi', 'rad') then true
    else false end, false);
  if not v_ok then return jsonb_build_object('ok', false, 'code', 'OTISH_MUMKIN_EMAS', 'holat', t.holat); end if;
  if coalesce(length(btrim(p_kim)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'KIM_KERAK'); end if;
  if p_holat in ('tekshirildi', 'rad') and coalesce(length(btrim(p_dalil)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'DALIL_KERAK'); end if;
  if p_holat = 'tekshirildi' and t.topdi_actor_id = p_actor_id then return jsonb_build_object('ok', false, 'code', 'MUSTAQIL_EMAS'); end if;
  update public.t2_topilma set holat = p_holat, versiya = versiya + 1, yangilandi = now()
   where id = t.id and versiya = p_kutilgan_versiya returning versiya into v_yangi;
  if v_yangi is null then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI'); end if;
  insert into public.t2_topilma_otish (topilma_id, kompaniya_id, eski_holat, yangi_holat, kim, dalil, actor_id, operation_id)
  values (t.id, p_kompaniya_id, t.holat, p_holat, btrim(p_kim), left(nullif(btrim(p_dalil), ''), 2000), p_actor_id, p_operation_id);
  return jsonb_build_object('ok', true, 'id', t.id, 'versiya', v_yangi, 'holat', p_holat);
end $$;

create or replace function public.t2_topilma_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_holat text, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 500); v_q jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'obyekt_id', q.obyekt_id, 'qator_id', q.qator_id, 'mavzu', q.mavzu, 'matn', q.matn,
      'qiymat', q.qiymat::text, 'daraja', q.daraja, 'manba', q.manba, 'topdi_kim', q.topdi_kim, 'holat', q.holat,
      'tekshirilmagan', q.holat = 'topildi', 'versiya', q.versiya, 'yaratildi', q.yaratildi, 'yangilandi', q.yangilandi)
      order by q.id desc), '[]'::jsonb)
    into v_q
  from (select t.* from public.t2_topilma t
         where t.kompaniya_id = p_kompaniya_id and t.obyekt_id = p_obyekt_id and (p_holat is null or t.holat = p_holat)
         order by t.id desc limit v_lim) q;
  return jsonb_build_object('ok', true, 'qatorlar', v_q);
end $$;

-- ───────────── 4. R-10: bugungi holat (bitta o'quvchi) ─────────────
create table if not exists public.t2_holat_surat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  kalit text not null check (kalit ~ '^[a-z0-9_.:-]{1,60}$'),
  versiya integer not null check (versiya > 0),
  qiymat numeric,                                     -- tashqaridan keladi; NULL = noma'lum (0 emas)
  daraja text check (daraja is null or daraja in ('ustamasiz', 'ustamali', 'qqs_bilan')),
  manba text not null check (length(btrim(manba)) between 1 and 300),
  topilma_id bigint references public.t2_topilma(id),  -- tekshiruv holati shu topilmadan o'qiladi
  operation_id uuid not null,
  yozdi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  unique (kompaniya_id, operation_id),
  unique (kompaniya_id, obyekt_id, kalit, versiya),
  check (qiymat is null or daraja is not null)
);
alter table public.t2_holat_surat enable row level security;
revoke all on table public.t2_holat_surat from anon, authenticated;

create or replace function public.t2_holat_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_kalit text,
  p_qiymat numeric, p_daraja text, p_manba text, p_topilma_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.t2_holat_surat; v_son public.t2_holat_surat; v_ver integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into v_old from public.t2_holat_surat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'versiya', v_old.versiya); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_kalit is null or p_kalit !~ '^[a-z0-9_.:-]{1,60}$' then return jsonb_build_object('ok', false, 'code', 'KALIT_NOTOGRI'); end if;
  if coalesce(length(btrim(p_manba)), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'MANBA_KERAK'); end if;
  if p_daraja is not null and p_daraja not in ('ustamasiz', 'ustamali', 'qqs_bilan') then return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI'); end if;
  if p_qiymat is not null and p_daraja is null then return jsonb_build_object('ok', false, 'code', 'DARAJA_KERAK'); end if;
  if p_topilma_id is not null and not exists (
    select 1 from public.t2_topilma t where t.id = p_topilma_id and t.kompaniya_id = p_kompaniya_id and t.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMA_YOQ');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('holat_surat:' || p_kompaniya_id::text || ':' || p_obyekt_id::text || ':' || p_kalit, 0));
  select * into v_son from public.t2_holat_surat
   where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and kalit = p_kalit order by versiya desc limit 1;
  if found and v_son.qiymat is not distinct from p_qiymat and v_son.daraja is not distinct from p_daraja
     and v_son.manba = btrim(p_manba) and v_son.topilma_id is not distinct from p_topilma_id then
    return jsonb_build_object('ok', true, 'o_zgarmadi', true, 'versiya', v_son.versiya);   -- ikki sessiya bir xil raqamni yozsa: bitta versiya
  end if;
  v_ver := coalesce(v_son.versiya, 0) + 1;
  insert into public.t2_holat_surat (kompaniya_id, obyekt_id, kalit, versiya, qiymat, daraja, manba, topilma_id, operation_id, yozdi_actor_id)
  values (p_kompaniya_id, p_obyekt_id, p_kalit, v_ver, p_qiymat, p_daraja, btrim(p_manba), p_topilma_id, p_operation_id, p_actor_id);
  return jsonb_build_object('ok', true, 'versiya', v_ver);
end $$;

-- O'qish: har kalit uchun OXIRGI versiya. Qiymat matn (float xatosiz). Tekshiruv darajasi bog'langan topilmadan.
create or replace function public.t2_holat_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_kalit text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  select coalesce(jsonb_agg(jsonb_build_object(
      'kalit', q.kalit, 'versiya', q.versiya, 'qiymat', q.qiymat::text, 'daraja', q.daraja, 'manba', q.manba,
      'hisoblangan', q.yaratildi, 'topilma_id', q.topilma_id,
      'tekshiruv', case q.t_holat when 'tasdiqlandi' then 'egasi_tasdiqlagan' when 'tekshirildi' then 'mustaqil_tekshirilgan' else 'tekshirilmagan' end)
      order by q.kalit), '[]'::jsonb)
    into v_q
  from (
    select distinct on (s.kalit) s.*, t.holat as t_holat
      from public.t2_holat_surat s left join public.t2_topilma t on t.id = s.topilma_id
     where s.kompaniya_id = p_kompaniya_id and s.obyekt_id = p_obyekt_id and (p_kalit is null or s.kalit = p_kalit)
     order by s.kalit, s.versiya desc) q;
  return jsonb_build_object('ok', true, 'qatorlar', v_q);
end $$;

-- ───────────── 5. O-05: kim nima ustida ishlayapti ─────────────
create table if not exists public.t2_ish_joyi_hozir (
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  resurs text not null check (resurs ~ '^[a-z0-9_.:-]{1,80}$'),        -- 'obyekt', 'f2:123', 'qator:456' ...
  sessiya text not null check (length(sessiya) between 1 and 64),
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  nom text check (nom is null or length(nom) <= 100),
  boshlandi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  tugaydi timestamptz not null,
  primary key (kompaniya_id, obyekt_id, resurs, sessiya)
);
create index if not exists t2_ish_joyi_hozir_tugaydi_idx on public.t2_ish_joyi_hozir (tugaydi);
alter table public.t2_ish_joyi_hozir enable row level security;
revoke all on table public.t2_ish_joyi_hozir from anon, authenticated;

-- Belgilash (yurak urishi): o'z qatorini yangilaydi, ayni resursdagi BOSHQA sessiyalarni qaytaradi (ogohlantirish). Bloklamaydi.
create or replace function public.t2_ish_joyi_belgila_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_resurs text, p_sessiya text, p_nom text, p_ttl_soniya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ttl integer := least(greatest(coalesce(p_ttl_soniya, 300), 60), 1800); v_b jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_resurs is null or p_resurs !~ '^[a-z0-9_.:-]{1,80}$' then return jsonb_build_object('ok', false, 'code', 'RESURS_NOTOGRI'); end if;
  if p_sessiya is null or length(p_sessiya) not between 1 and 64 then return jsonb_build_object('ok', false, 'code', 'SESSIYA_KERAK'); end if;
  delete from public.t2_ish_joyi_hozir where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and tugaydi < now();
  insert into public.t2_ish_joyi_hozir (kompaniya_id, obyekt_id, resurs, sessiya, actor_id, nom, tugaydi)
  values (p_kompaniya_id, p_obyekt_id, p_resurs, p_sessiya, p_actor_id, left(nullif(btrim(p_nom), ''), 100), now() + make_interval(secs => v_ttl))
  on conflict (kompaniya_id, obyekt_id, resurs, sessiya)
  do update set actor_id = excluded.actor_id, nom = excluded.nom, yangilandi = now(), tugaydi = excluded.tugaydi;
  select coalesce(jsonb_agg(jsonb_build_object('actor_id', h.actor_id, 'sessiya', h.sessiya, 'nom', h.nom, 'boshlandi', h.boshlandi, 'yangilandi', h.yangilandi)
                   order by h.boshlandi), '[]'::jsonb)
    into v_b
    from public.t2_ish_joyi_hozir h
   where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.resurs = p_resurs
     and h.sessiya <> p_sessiya and h.tugaydi >= now();
  return jsonb_build_object('ok', true, 'boshqalar', v_b, 'ogohlantirish', jsonb_array_length(v_b) > 0);
end $$;

create or replace function public.t2_ish_joyi_chiq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_resurs text, p_sessiya text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  delete from public.t2_ish_joyi_hozir
   where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and resurs = p_resurs and sessiya = p_sessiya and actor_id = p_actor_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.t2_ish_joyi_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select coalesce(jsonb_agg(jsonb_build_object('resurs', h.resurs, 'actor_id', h.actor_id, 'sessiya', h.sessiya, 'nom', h.nom,
                   'boshlandi', h.boshlandi, 'yangilandi', h.yangilandi) order by h.resurs, h.boshlandi), '[]'::jsonb)
    into v_q
    from public.t2_ish_joyi_hozir h
   where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.tugaydi >= now();
  return jsonb_build_object('ok', true, 'qatorlar', v_q);
end $$;

-- ───────────── 6. Ruxsatlar: faqat service_role ─────────────
revoke all on function public.t2_topshiriq_belgi_v1(bigint, bigint, uuid, bigint, integer, boolean, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_ochiq_savollar_v1(bigint, bigint, bigint, integer) from public, anon, authenticated;
revoke all on function public.t2_qaror_yoz_v1(bigint, bigint, uuid, bigint, bigint, text, text, text, date, text, bigint) from public, anon, authenticated;
revoke all on function public.t2_qaror_royxat_v1(bigint, bigint, bigint, bigint, boolean, integer) from public, anon, authenticated;
revoke all on function public.t2_topilma_yoz_v1(bigint, bigint, uuid, bigint, bigint, text, text, numeric, text, text, text) from public, anon, authenticated;
revoke all on function public.t2_topilma_otish_v1(bigint, bigint, uuid, bigint, integer, text, text, text) from public, anon, authenticated;
revoke all on function public.t2_topilma_royxat_v1(bigint, bigint, bigint, text, integer) from public, anon, authenticated;
revoke all on function public.t2_holat_yoz_v1(bigint, bigint, uuid, bigint, text, numeric, text, text, bigint) from public, anon, authenticated;
revoke all on function public.t2_holat_ol_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_ish_joyi_belgila_v1(bigint, bigint, bigint, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.t2_ish_joyi_chiq_v1(bigint, bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public.t2_ish_joyi_royxat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_topshiriq_belgi_v1(bigint, bigint, uuid, bigint, integer, boolean, bigint, text) to service_role;
grant execute on function public.t2_ochiq_savollar_v1(bigint, bigint, bigint, integer) to service_role;
grant execute on function public.t2_qaror_yoz_v1(bigint, bigint, uuid, bigint, bigint, text, text, text, date, text, bigint) to service_role;
grant execute on function public.t2_qaror_royxat_v1(bigint, bigint, bigint, bigint, boolean, integer) to service_role;
grant execute on function public.t2_topilma_yoz_v1(bigint, bigint, uuid, bigint, bigint, text, text, numeric, text, text, text) to service_role;
grant execute on function public.t2_topilma_otish_v1(bigint, bigint, uuid, bigint, integer, text, text, text) to service_role;
grant execute on function public.t2_topilma_royxat_v1(bigint, bigint, bigint, text, integer) to service_role;
grant execute on function public.t2_holat_yoz_v1(bigint, bigint, uuid, bigint, text, numeric, text, text, bigint) to service_role;
grant execute on function public.t2_holat_ol_v1(bigint, bigint, bigint, text) to service_role;
grant execute on function public.t2_ish_joyi_belgila_v1(bigint, bigint, bigint, text, text, text, integer) to service_role;
grant execute on function public.t2_ish_joyi_chiq_v1(bigint, bigint, bigint, text, text) to service_role;
grant execute on function public.t2_ish_joyi_royxat_v1(bigint, bigint, bigint) to service_role;
