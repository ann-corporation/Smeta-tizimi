-- Material izi, 2-bosqich (egasi 2026-12-13: «snabjenets, skladchi, bugalter, PTO, prorab hammasi ideal ishlasin; material
-- otvetstvennoe litso ideal ishlasin, spisaniya ham mukammal bo'lsin»; reja 2026-12-13 da tasdiqlangan).
-- Mavjud zayavka / buyurtma / prixod / BERDIM / M-29 funksiyalari O'ZGARTIRILMAYDI — ular ustiga uchta yetishmagan qism:
--
-- 1) MODDIY JAVOBGAR SHAXS (MJSh, «материально ответственное лицо»), obyekt bo'yicha:
--    * t2_sklad_mjsh — tayinlash: obyektda bitta 'faol' va bitta 'kutilmoqda' bo'lishi mumkin (qisman unique indekslar).
--    * t2_sklad_mjsh_akt — topshirish-qabul akti: tayinlashda obyekt qoldig'i (t2_sklad_qoldiq) SURATI olinadi; yangi MJSh
--      qabul qilmaguncha eski MJSh javobgar qoladi. Qabulda haqiqiy miqdor farqlari YOZILADI (qoldiq avtomatik
--      o'zgartirilmaydi — farq dalolatnoma uchun dalil; o'ylab topilgan tuzatish yo'q). Qabul qilingan akt o'zgarmaydi (trigger).
--    * t2_sklad_mjsh_kirim — obyektga kelgan har kirimni (prixod: BERDIM, buyurtma qabuli, to'g'ridan-to'g'ri) MJSh haqiqiy
--      miqdor bilan tasdiqlaydi; farq saqlanadi, ombor qoldig'i o'zgarmaydi.
-- 2) SPISANIYA ZANJIRI — t2_m29_tasdiq: prorab tuzadi (fakt.write) -> PTO norma tekshiruvi (f2.approve, tuzuvchidan BOSHQA
--    shaxs; norma oshgan yoki normasi noma'lum (NULL != 0) har material uchun sabab majburiy) -> MJSh imzosi (obyektning faol
--    MJSh, warehouse.receive): shu paytda mavjud t2_m29_bajar_v2 chaqiriladi (ombordan chiqim + smeta qatori izi) ->
--    bugalter qabuli (accounting.approve, tuzuvchidan boshqa). Qabul qilingan spisaniya o'zgarmaydi (trigger).
--    Bugalter rad etsa — ombor chiqimi AVTOMATIK qaytarilmaydi: mavjud t2_m29_bekor_v1 (fakt.write) bilan sabab bilan
--    bekor qilinadi (navbatda ko'rinadi). Har bosqich idempotent (o'z operation_id si).
-- 3) PARTIYA IZI — t2_sklad_partiya_izi_v1 (o'qish): chiqimdan kirimgacha va yetkazuvchigacha: obyekt kirimi ->
--    (BERDIM bo'lsa) markaziy ombor rasxodi (c11_juft_id) -> markaziy kirimlar (yetkazuvchi, buyurtma); to'g'ridan-to'g'ri
--    kirimda buyurtma / zayavka. Chiqim -> kirim taqsimi FIFO bo'yicha va shunday DEB belgilanadi (usul='fifo');
--    manba bitta bo'lsa aniq=true. Narxga tegilmaydi (narx — mavjud o'rtacha tannarx qoidasi).
--    Material nomi variantlari ostatka bilan BIR XIL guruhlanadi: mavjud t2_ombor_guruh_kaliti_v1 / t2_ombor_kalit_v1 va
--    tasdiqlangan t2_material_alias (20270101000000_t2_ombor_tayyor_v1). Ikkinchi nom lug'ati yozilmaydi.
-- Navbat: t2_sklad_navbatim_v1 — har rol o'z ishini ko'radi (PTO, MJSh, bugalter, tuzuvchiga qaytgan, qabul kutilayotgan akt,
-- tasdiqlanmagan kirimlar, MJSh balansi). Obyekt holati: t2_sklad_mjsh_holat_v1.
-- Rollar ro'yxati qattiq yozilmaydi — faqat capability (t2_permission_allowed_v2) va shaxs (MJSh = actor) tekshiriladi.

-- ===================================================================== 1. MJSh
create table if not exists public.t2_sklad_mjsh (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  foydalanuvchi_id bigint not null,
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'faol', 'topshirildi', 'bekor')),
  tayinladi bigint not null,
  tayinlandi timestamptz not null default now(),
  boshlandi timestamptz,
  tugadi timestamptz,
  izoh text check (izoh is null or length(izoh) <= 1000),
  operation_id uuid not null,
  constraint t2_sklad_mjsh_op_uq unique (kompaniya_id, operation_id)
);
create unique index if not exists t2_sklad_mjsh_faol_uq on public.t2_sklad_mjsh(obyekt_id) where holat = 'faol';
create unique index if not exists t2_sklad_mjsh_kutil_uq on public.t2_sklad_mjsh(obyekt_id) where holat = 'kutilmoqda';
create index if not exists t2_sklad_mjsh_shaxs_ix on public.t2_sklad_mjsh(kompaniya_id, foydalanuvchi_id) where holat in ('faol', 'kutilmoqda');

create table if not exists public.t2_sklad_mjsh_akt (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  beruvchi_mjsh_id bigint references public.t2_sklad_mjsh(id),
  qabul_mjsh_id bigint not null references public.t2_sklad_mjsh(id),
  qoldiq jsonb not null,
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'qabul_qilindi', 'bekor')),
  farqlar jsonb not null default '[]'::jsonb,
  farq_soni int not null default 0,
  izoh text check (izoh is null or length(izoh) <= 1000),
  yaratdi bigint not null,
  yaratildi timestamptz not null default now(),
  qabul_qildi bigint,
  qabul_vaqt timestamptz,
  qabul_operation_id uuid
);
create index if not exists t2_sklad_mjsh_akt_obyekt_ix on public.t2_sklad_mjsh_akt(obyekt_id, yaratildi desc);

create table if not exists public.t2_sklad_mjsh_kirim (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sklad_harakat_id bigint not null references public.t2_sklad_harakat(id),
  mjsh_id bigint not null references public.t2_sklad_mjsh(id),
  hujjat_miqdor numeric not null,
  haqiqiy numeric not null check (haqiqiy >= 0),
  farq numeric generated always as (haqiqiy - hujjat_miqdor) stored,
  izoh text check (izoh is null or length(izoh) <= 1000),
  kim bigint not null,
  vaqt timestamptz not null default now(),
  operation_id uuid not null,
  constraint t2_sklad_mjsh_kirim_harakat_uq unique (sklad_harakat_id),
  constraint t2_sklad_mjsh_kirim_op_uq unique (kompaniya_id, operation_id)
);
create index if not exists t2_sklad_mjsh_kirim_obyekt_ix on public.t2_sklad_mjsh_kirim(obyekt_id);

-- ===================================================================== 2. Spisaniya zanjiri
create table if not exists public.t2_m29_tasdiq (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  davr text not null check (davr ~ '^\d{4}-\d{2}$'),
  qatorlar jsonb not null,
  norma_ortiq jsonb not null default '[]'::jsonb,
  holat text not null default 'pto_kutmoqda'
    check (holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda', 'qabul_qilindi', 'rad_etildi', 'bugalter_rad')),
  tuzdi bigint not null,
  tuzildi timestamptz not null default now(),
  operation_id uuid not null,
  pto_kim bigint, pto_vaqt timestamptz, pto_sabablar jsonb, pto_izoh text, pto_operation_id uuid,
  mjsh_id bigint references public.t2_sklad_mjsh(id), mjsh_kim bigint, mjsh_vaqt timestamptz, mjsh_operation_id uuid,
  m29_hujjat_id bigint references public.t2_m29_hujjat(id),
  bugalter_kim bigint, bugalter_vaqt timestamptz, bugalter_izoh text, bugalter_operation_id uuid,
  rad_bosqich text check (rad_bosqich is null or rad_bosqich in ('pto', 'mjsh', 'bugalter')),
  rad_kim bigint, rad_vaqt timestamptz, rad_sabab text check (rad_sabab is null or length(rad_sabab) <= 1000),
  constraint t2_m29_tasdiq_op_uq unique (kompaniya_id, operation_id)
);
-- Bitta obyekt + davr uchun bitta ochiq spisaniya (v1 ham davrga bitta bajarilgan hujjat qo'yadi).
create unique index if not exists t2_m29_tasdiq_ochiq_uq on public.t2_m29_tasdiq(obyekt_id, davr)
  where holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda');
create index if not exists t2_m29_tasdiq_holat_ix on public.t2_m29_tasdiq(kompaniya_id, holat);
create index if not exists t2_m29_tasdiq_hujjat_ix on public.t2_m29_tasdiq(m29_hujjat_id);

alter table public.t2_sklad_mjsh enable row level security;
alter table public.t2_sklad_mjsh_akt enable row level security;
alter table public.t2_sklad_mjsh_kirim enable row level security;
alter table public.t2_m29_tasdiq enable row level security;
revoke all on public.t2_sklad_mjsh, public.t2_sklad_mjsh_akt, public.t2_sklad_mjsh_kirim, public.t2_m29_tasdiq from public, anon, authenticated;

-- Tasdiqlangan ma'lumot o'zgarmaydi: qabul qilingan akt va qabul qilingan spisaniya — UPDATE/DELETE rad.
create or replace function public.t2_sklad_mjsh_qotir() returns trigger language plpgsql set search_path to 'public', 'pg_temp'
as $function$
begin
  if old.holat = 'qabul_qilindi' then
    raise exception 'TASDIQLANGAN_OZGARMAYDI: % #%', tg_table_name, old.id using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $function$;
drop trigger if exists t2_sklad_mjsh_akt_qotir on public.t2_sklad_mjsh_akt;
create trigger t2_sklad_mjsh_akt_qotir before update or delete on public.t2_sklad_mjsh_akt
  for each row execute function public.t2_sklad_mjsh_qotir();
drop trigger if exists t2_m29_tasdiq_qotir on public.t2_m29_tasdiq;
create trigger t2_m29_tasdiq_qotir before update or delete on public.t2_m29_tasdiq
  for each row execute function public.t2_sklad_mjsh_qotir();

comment on table public.t2_sklad_mjsh is 'Moddiy javobgar shaxs (MJSh) obyekt bo''yicha: bitta faol, bitta kutilayotgan. Faqat t2_sklad_mjsh_* funksiyalari yozadi.';
comment on table public.t2_sklad_mjsh_akt is 'MJSh topshirish-qabul akti: qoldiq surati + qabuldagi haqiqiy farqlar. Qabul qilingan akt o''zgarmaydi.';
comment on table public.t2_sklad_mjsh_kirim is 'MJSh kirimni haqiqiy miqdor bilan tasdiqlashi; farq dalil sifatida, ombor qoldig''i o''zgarmaydi.';
comment on table public.t2_m29_tasdiq is 'Spisaniya (M-29) tasdiq zanjiri: prorab -> PTO norma -> MJSh imzo (t2_m29_bajar_v2) -> bugalter. Qabul qilingani o''zgarmaydi.';

-- Faol MJSh (obyekt) — ichki yordamchi.
create or replace function public._t2_sklad_mjsh_faol(p_obyekt_id bigint) returns public.t2_sklad_mjsh
language sql stable set search_path to 'public', 'pg_temp'
as $function$ select * from public.t2_sklad_mjsh where obyekt_id = p_obyekt_id and holat = 'faol' $function$;

-- Tayinlash (bugalter/rahbariyat: accounting.approve). Qoldiq surati bilan akt yaratiladi; yangi MJSh qabul qilmaguncha
-- eski MJSh javobgar. Avvalgi kutilayotgan tayinlash bo'lsa — u 'bekor' bo'ladi (bitta kutilayotgan qoladi).
create or replace function public.t2_sklad_mjsh_tayinla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint,
  p_foydalanuvchi_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_mavjud public.t2_sklad_mjsh; v_faol public.t2_sklad_mjsh; v_yangi bigint; v_akt bigint; v_eski_kutil bigint;
  v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_qoldiq jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'accounting.approve');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_foydalanuvchi_id is null then return jsonb_build_object('ok', false, 'code', 'MJSH_KERAK'); end if;
  if length(coalesce(v_izoh, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;

  perform pg_advisory_xact_lock(hashtextextended('sklad_mjsh:' || p_obyekt_id, 0));
  select * into v_mavjud from public.t2_sklad_mjsh where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if v_mavjud.obyekt_id <> p_obyekt_id or v_mavjud.foydalanuvchi_id <> p_foydalanuvchi_id then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'mjsh_id', v_mavjud.id,
      'akt_id', (select id from public.t2_sklad_mjsh_akt where qabul_mjsh_id = v_mavjud.id order by id desc limit 1));
  end if;
  -- Yangi MJSh shu kompaniyaning faol a'zosi bo'lishi shart (mavjud tekshiruv; a'zo bo'lmasa xato ko'taradi).
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_foydalanuvchi_id);

  v_faol := public._t2_sklad_mjsh_faol(p_obyekt_id);
  if v_faol.id is not null and v_faol.foydalanuvchi_id = p_foydalanuvchi_id then
    return jsonb_build_object('ok', false, 'code', 'MJSH_ALLAQACHON', 'mjsh_id', v_faol.id); end if;

  update public.t2_sklad_mjsh set holat = 'bekor', tugadi = now()
   where obyekt_id = p_obyekt_id and holat = 'kutilmoqda' returning id into v_eski_kutil;
  if v_eski_kutil is not null then
    update public.t2_sklad_mjsh_akt set holat = 'bekor' where qabul_mjsh_id = v_eski_kutil and holat = 'kutilmoqda';
  end if;

  insert into public.t2_sklad_mjsh (kompaniya_id, obyekt_id, foydalanuvchi_id, tayinladi, izoh, operation_id)
    values (p_kompaniya_id, p_obyekt_id, p_foydalanuvchi_id, p_actor_id, v_izoh, p_operation_id) returning id into v_yangi;

  select coalesce(jsonb_agg(jsonb_build_object('nomi', q.nomi, 'birligi', q.birligi, 'qoldiq', q.qoldiq) order by q.nomi, q.birligi), '[]'::jsonb)
    into v_qoldiq from public.t2_sklad_qoldiq q where q.obyekt_id = p_obyekt_id and q.qoldiq <> 0;
  insert into public.t2_sklad_mjsh_akt (kompaniya_id, obyekt_id, beruvchi_mjsh_id, qabul_mjsh_id, qoldiq, yaratdi, izoh)
    values (p_kompaniya_id, p_obyekt_id, v_faol.id, v_yangi, v_qoldiq, p_actor_id, v_izoh) returning id into v_akt;

  perform public.t2_audit_yoz(p_kompaniya_id, 'sklad_mjsh_tayinla', 'sklad', p_obyekt_id,
    format('mjsh_id=%s; akt_id=%s; foydalanuvchi_id=%s; oldingi_mjsh=%s; bekor_kutilgan=%s; material=%s; actor_id=%s',
      v_yangi, v_akt, p_foydalanuvchi_id, v_faol.id, v_eski_kutil, jsonb_array_length(v_qoldiq), p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'mjsh_id', v_yangi, 'akt_id', v_akt, 'material_soni', jsonb_array_length(v_qoldiq),
    'oldingi_mjsh_id', v_faol.id);
end $function$;

-- Qabul: faqat aktda ko'rsatilgan yangi MJSh. p_farqlar: [{ nomi, birligi, haqiqiy }] — suratdagidan farq qilgan materiallar.
-- Ko'rsatilmagan material — suratdagi bilan teng deb QABUL qilinadi (MJSh imzosi shuni bildiradi).
create or replace function public.t2_sklad_mjsh_qabul_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint,
  p_farqlar jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare a public.t2_sklad_mjsh_akt; m public.t2_sklad_mjsh; v_farq jsonb; v_xato jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  select * into a from public.t2_sklad_mjsh_akt where id = p_akt_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'AKT_TOPILMADI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('sklad_mjsh:' || a.obyekt_id, 0));
  select * into a from public.t2_sklad_mjsh_akt where id = p_akt_id;
  select * into m from public.t2_sklad_mjsh where id = a.qabul_mjsh_id;
  if m.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'MJSH_EMAS'); end if;
  if a.holat = 'qabul_qilindi' then
    if a.qabul_operation_id = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'akt_id', a.id); end if;
    return jsonb_build_object('ok', false, 'code', 'AKT_QABUL_QILINGAN'); end if;
  if a.holat <> 'kutilmoqda' or m.holat <> 'kutilmoqda' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
  if p_farqlar is not null and jsonb_typeof(p_farqlar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'FARQLAR_NOTOGRI'); end if;

  begin
    with f as (
      select btrim(x->>'nomi') nomi, nullif(btrim(coalesce(x->>'birligi', '')), '') birligi, (x->>'haqiqiy')::numeric haqiqiy,
             nullif(btrim(coalesce(x->>'izoh', '')), '') izoh
        from jsonb_array_elements(coalesce(p_farqlar, '[]'::jsonb)) x
    ), s as (
      select x->>'nomi' nomi, x->>'birligi' birligi, (x->>'qoldiq')::numeric qoldiq from jsonb_array_elements(a.qoldiq) x
    )
    select
      (select jsonb_agg(jsonb_build_object('code', case when f.haqiqiy is null or f.haqiqiy < 0 then 'HAQIQIY_NOTOGRI' else 'TAKROR' end,
              'nomi', f.nomi))
         from f where f.haqiqiy is null or f.haqiqiy < 0
           or (select count(*) from f f2 where f2.nomi = f.nomi and f2.birligi is not distinct from f.birligi) > 1),
      coalesce((select jsonb_agg(jsonb_build_object('nomi', f.nomi, 'birligi', f.birligi, 'hujjat', s.qoldiq, 'haqiqiy', f.haqiqiy,
              'farq', f.haqiqiy - coalesce(s.qoldiq, 0), 'suratda_yoq', s.nomi is null, 'izoh', left(f.izoh, 300)) order by f.nomi)
         from f left join s on s.nomi = f.nomi and s.birligi is not distinct from f.birligi
        where f.haqiqiy is distinct from s.qoldiq), '[]'::jsonb)
      into v_xato, v_farq;
  exception when invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('ok', false, 'code', 'FARQLAR_NOTOGRI');
  end;
  if v_xato is not null then return jsonb_build_object('ok', false, 'code', 'FARQLAR_NOTOGRI', 'xatolar', v_xato); end if;

  update public.t2_sklad_mjsh set holat = 'topshirildi', tugadi = now() where id = a.beruvchi_mjsh_id and holat = 'faol';
  update public.t2_sklad_mjsh set holat = 'faol', boshlandi = now() where id = m.id;
  update public.t2_sklad_mjsh_akt set holat = 'qabul_qilindi', farqlar = v_farq, farq_soni = jsonb_array_length(v_farq),
         qabul_qildi = p_actor_id, qabul_vaqt = now(), qabul_operation_id = p_operation_id where id = a.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'sklad_mjsh_qabul', 'sklad', a.obyekt_id,
    format('akt_id=%s; mjsh_id=%s; farq=%s; actor_id=%s', a.id, m.id, jsonb_array_length(v_farq), p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'akt_id', a.id, 'mjsh_id', m.id, 'farq_soni', jsonb_array_length(v_farq), 'farqlar', v_farq);
end $function$;

-- Kirimni tasdiqlash: obyektning faol MJSh kelgan prixodni haqiqiy miqdor bilan tasdiqlaydi.
create or replace function public.t2_sklad_mjsh_kirim_tasdiq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_harakat_id bigint,
  p_haqiqiy numeric, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare h public.t2_sklad_harakat; m public.t2_sklad_mjsh; v public.t2_sklad_mjsh_kirim; v_id bigint;
  v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  if p_haqiqiy is null or p_haqiqiy < 0 then return jsonb_build_object('ok', false, 'code', 'HAQIQIY_NOTOGRI'); end if;
  select * into v from public.t2_sklad_mjsh_kirim where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if v.sklad_harakat_id <> p_sklad_harakat_id or v.haqiqiy <> p_haqiqiy then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'id', v.id, 'farq', v.farq);
  end if;
  select * into h from public.t2_sklad_harakat where id = p_sklad_harakat_id and kompaniya_id = p_kompaniya_id;
  if not found or h.obyekt_id is null or h.operatsiya <> 'prixod' or coalesce(h.holat, 'faol') <> 'faol' then
    return jsonb_build_object('ok', false, 'code', 'KIRIM_TOPILMADI'); end if;
  m := public._t2_sklad_mjsh_faol(h.obyekt_id);
  if m.id is null then return jsonb_build_object('ok', false, 'code', 'MJSH_YOQ'); end if;
  if m.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'MJSH_EMAS'); end if;
  if exists (select 1 from public.t2_sklad_mjsh_kirim where sklad_harakat_id = h.id) then
    return jsonb_build_object('ok', false, 'code', 'KIRIM_TASDIQLANGAN'); end if;
  insert into public.t2_sklad_mjsh_kirim (kompaniya_id, obyekt_id, sklad_harakat_id, mjsh_id, hujjat_miqdor, haqiqiy, izoh, kim, operation_id)
    values (p_kompaniya_id, h.obyekt_id, h.id, m.id, h.obyomi, p_haqiqiy, left(v_izoh, 1000), p_actor_id, p_operation_id)
    returning * into v;
  perform public.t2_audit_yoz(p_kompaniya_id, 'sklad_mjsh_kirim_tasdiq', 'sklad', h.obyekt_id,
    format('harakat_id=%s; hujjat=%s; haqiqiy=%s; farq=%s; mjsh_id=%s; actor_id=%s', h.id, h.obyomi, p_haqiqiy, v.farq, m.id, p_actor_id),
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v.id, 'farq', v.farq);
end $function$;

-- ===================================================================== 2. Spisaniya funksiyalari
-- Tuzish (prorab: fakt.write). p_qatorlar — t2_m29_bajar_v2 bilan bir xil shakl + har material uchun ixtiyoriy 'norma'
-- (davr normasi; NULL — noma'lum). Norma oshgan yoki noma'lum materiallar norma_ortiq ga yoziladi — PTO ulardan sabab so'raydi.
create or replace function public.t2_m29_tasdiq_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_davr text,
  p_qatorlar jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v public.t2_m29_tasdiq; v_id bigint; v_ortiq jsonb; v_xato jsonb; v_hujjat bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_davr is null or p_davr !~ '^\d{4}-\d{2}$' then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if jsonb_typeof(p_qatorlar) is distinct from 'array' or jsonb_array_length(p_qatorlar) = 0 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;

  select * into v from public.t2_m29_tasdiq where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if v.obyekt_id <> p_obyekt_id or v.davr <> p_davr then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'tasdiq_id', v.id, 'holat', v.holat);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('m29:' || p_obyekt_id || ':' || p_davr, 0));
  select id into v_hujjat from public.t2_m29_hujjat where obyekt_id = p_obyekt_id and davr = p_davr and holat = 'bajarildi';
  if found then return jsonb_build_object('ok', false, 'code', 'DAVR_BAJARILGAN', 'hujjat_id', v_hujjat); end if;
  if exists (select 1 from public.t2_m29_tasdiq where obyekt_id = p_obyekt_id and davr = p_davr
              and holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda')) then
    return jsonb_build_object('ok', false, 'code', 'TASDIQ_OCHIQ'); end if;

  begin
    with m as (
      select btrim(x->>'nomi') nomi, nullif(btrim(coalesce(x->>'birligi', '')), '') birligi, (x->>'miqdor')::numeric miqdor,
             nullif(x->>'norma', '')::numeric norma, x->'qatorlar' qatorlar
        from jsonb_array_elements(p_qatorlar) x
    ), b as (
      select m.nomi, (q->>'qator_id')::bigint qator_id
        from m cross join lateral jsonb_array_elements(case when jsonb_typeof(m.qatorlar) = 'array' then m.qatorlar else '[]'::jsonb end) q
    )
    select
      (select jsonb_agg(e) from (
         select jsonb_build_object('code', 'MATERIAL_NOTOGRI', 'nomi', m.nomi) e from m
          where coalesce(m.nomi, '') = '' or m.miqdor is null or m.miqdor <= 0 or (m.norma is not null and m.norma < 0)
         union all
         -- versiya: tarix — qator id bo'yicha; obyektniki va resurs qatori bo'lishi kifoya (to'liq tekshiruv — t2_m29_bajar_v2 da).
         select jsonb_build_object('code', 'QATOR_BEGONA', 'nomi', b.nomi, 'qator_id', b.qator_id)
           from b left join public.t2_qator t on t.id = b.qator_id
          where t.id is null or t.obyekt_id is distinct from p_obyekt_id or coalesce(t.tur, '') in ('rz', 'bl')
       ) z),
      coalesce((select jsonb_agg(jsonb_build_object('nomi', m.nomi, 'birligi', m.birligi, 'miqdor', m.miqdor, 'norma', m.norma,
                 'sabab', case when m.norma is null then 'norma_nomalum' else 'norma_oshgan' end) order by m.nomi)
         from m where m.norma is null or m.miqdor > m.norma + 0.000001), '[]'::jsonb)
      into v_xato, v_ortiq;
  exception when invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI');
  end;
  if v_xato is not null then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI', 'xatolar', v_xato); end if;

  insert into public.t2_m29_tasdiq (kompaniya_id, obyekt_id, davr, qatorlar, norma_ortiq, tuzdi, operation_id)
    values (p_kompaniya_id, p_obyekt_id, p_davr, p_qatorlar, v_ortiq, p_actor_id, p_operation_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'm29_tasdiq_yarat', 'sklad', p_obyekt_id,
    format('tasdiq_id=%s; davr=%s; material=%s; norma_ortiq=%s; actor_id=%s', v_id, p_davr, jsonb_array_length(p_qatorlar),
      jsonb_array_length(v_ortiq), p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'tasdiq_id', v_id, 'holat', 'pto_kutmoqda', 'norma_ortiq', v_ortiq);
end $function$;

comment on function public.t2_m29_tasdiq_yarat_v1(bigint, bigint, bigint, text, jsonb, uuid) is
  $c$Spisaniya qoralamasi (prorab). versiya: tarix — smeta qatori id bo'yicha tekshiriladi (F-2 tarixidagi almashtirilgan qator ham bo'lishi mumkin); to'liq bog'lanish tekshiruvi MJSh imzosida t2_m29_bajar_v2 da.$c$;

-- PTO: p_qaror 'tasdiq' | 'rad'. Tasdiqda norma_ortiq dagi HAR material uchun sabab: [{ nomi, birligi, sabab }].
create or replace function public.t2_m29_tasdiq_pto_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tasdiq_id bigint, p_qaror text,
  p_sabablar jsonb, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare t public.t2_m29_tasdiq; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_yetmaydi jsonb; v_sabab jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.approve');
  if p_qaror is null or p_qaror not in ('tasdiq', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  select * into t from public.t2_m29_tasdiq where id = p_tasdiq_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TASDIQ_TOPILMADI'); end if;
  if t.pto_operation_id = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'holat', t.holat); end if;
  if t.holat <> 'pto_kutmoqda' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', t.holat); end if;
  if t.tuzdi = p_actor_id then return jsonb_build_object('ok', false, 'code', 'OZI_TEKSHIRMAYDI'); end if;

  if p_qaror = 'rad' then
    if v_izoh is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    update public.t2_m29_tasdiq set holat = 'rad_etildi', rad_bosqich = 'pto', rad_kim = p_actor_id, rad_vaqt = now(),
           rad_sabab = left(v_izoh, 1000), pto_kim = p_actor_id, pto_vaqt = now(), pto_operation_id = p_operation_id where id = t.id;
  else
    if p_sabablar is not null and jsonb_typeof(p_sabablar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'SABABLAR_NOTOGRI'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('nomi', o->>'nomi', 'birligi', o->>'birligi', 'norma', o->'norma', 'miqdor', o->'miqdor',
             'sabab', left(btrim(s->>'sabab'), 500))), '[]'::jsonb),
           jsonb_agg(jsonb_build_object('nomi', o->>'nomi', 'birligi', o->>'birligi')) filter (where nullif(btrim(coalesce(s->>'sabab', '')), '') is null)
      into v_sabab, v_yetmaydi
      from jsonb_array_elements(t.norma_ortiq) o
      left join lateral (select s from jsonb_array_elements(coalesce(p_sabablar, '[]'::jsonb)) s
                          where btrim(s->>'nomi') = o->>'nomi' and nullif(btrim(coalesce(s->>'birligi', '')), '') is not distinct from o->>'birligi'
                          limit 1) ss on true;
    if v_yetmaydi is not null then return jsonb_build_object('ok', false, 'code', 'NORMA_SABAB_KERAK', 'materiallar', v_yetmaydi); end if;
    update public.t2_m29_tasdiq set holat = 'mjsh_kutmoqda', pto_kim = p_actor_id, pto_vaqt = now(), pto_sabablar = v_sabab,
           pto_izoh = left(v_izoh, 1000), pto_operation_id = p_operation_id where id = t.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'm29_tasdiq_pto', 'sklad', t.obyekt_id,
    format('tasdiq_id=%s; qaror=%s; actor_id=%s', t.id, p_qaror, p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'tasdiq_id', t.id, 'holat', case when p_qaror = 'rad' then 'rad_etildi' else 'mjsh_kutmoqda' end);
end $function$;

-- MJSh imzosi: faqat obyektning faol MJSh. Tasdiqda mavjud t2_m29_bajar_v2 chaqiriladi — chiqim tuzuvchi (prorab) nomidan
-- yoziladi (u fakt.write egasi va qoralama muallifi); MJSh imzosi shu yozuvda (mjsh_kim) va auditda saqlanadi.
create or replace function public.t2_m29_tasdiq_mjsh_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tasdiq_id bigint, p_qaror text,
  p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare t public.t2_m29_tasdiq; m public.t2_sklad_mjsh; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v2 jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  if p_qaror is null or p_qaror not in ('tasdiq', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  select * into t from public.t2_m29_tasdiq where id = p_tasdiq_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TASDIQ_TOPILMADI'); end if;
  if t.mjsh_operation_id = p_operation_id then
    return jsonb_build_object('ok', true, 'takror', true, 'holat', t.holat, 'm29_hujjat_id', t.m29_hujjat_id); end if;
  if t.holat <> 'mjsh_kutmoqda' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', t.holat); end if;
  m := public._t2_sklad_mjsh_faol(t.obyekt_id);
  if m.id is null then return jsonb_build_object('ok', false, 'code', 'MJSH_YOQ'); end if;
  if m.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'MJSH_EMAS'); end if;

  if p_qaror = 'rad' then
    if v_izoh is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    update public.t2_m29_tasdiq set holat = 'rad_etildi', rad_bosqich = 'mjsh', rad_kim = p_actor_id, rad_vaqt = now(),
           rad_sabab = left(v_izoh, 1000), mjsh_id = m.id, mjsh_kim = p_actor_id, mjsh_vaqt = now(), mjsh_operation_id = p_operation_id
     where id = t.id;
  else
    v2 := public.t2_m29_bajar_v2(t.tuzdi, p_kompaniya_id, t.obyekt_id, t.davr, t.qatorlar,
      md5('m29_tasdiq:' || t.id)::uuid, false, false);
    if coalesce((v2->>'ok')::boolean, false) is not true then
      return jsonb_build_object('ok', false, 'code', 'CHIQIM_YOZILMADI', 'sabab', v2); end if;
    update public.t2_m29_tasdiq set holat = 'bugalter_kutmoqda', mjsh_id = m.id, mjsh_kim = p_actor_id, mjsh_vaqt = now(),
           mjsh_operation_id = p_operation_id, m29_hujjat_id = (v2->>'hujjat_id')::bigint where id = t.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'm29_tasdiq_mjsh', 'sklad', t.obyekt_id,
    format('tasdiq_id=%s; qaror=%s; mjsh_id=%s; hujjat_id=%s; actor_id=%s', t.id, p_qaror, m.id, v2->>'hujjat_id', p_actor_id),
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'tasdiq_id', t.id, 'holat', case when p_qaror = 'rad' then 'rad_etildi' else 'bugalter_kutmoqda' end,
    'm29_hujjat_id', (v2->>'hujjat_id')::bigint, 'bog_soni', v2->'bog_soni', 'taqsimlanmagan_soni', v2->'taqsimlanmagan_soni');
end $function$;

-- Bugalter: qabul (o'zgarmas bo'ladi) yoki rad (ombor chiqimi qaytarilmaydi — t2_m29_bekor_v1 bilan bekor qilinadi).
create or replace function public.t2_m29_tasdiq_bugalter_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tasdiq_id bigint, p_qaror text,
  p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare t public.t2_m29_tasdiq; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'accounting.approve');
  if p_qaror is null or p_qaror not in ('qabul', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  select * into t from public.t2_m29_tasdiq where id = p_tasdiq_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TASDIQ_TOPILMADI'); end if;
  if t.bugalter_operation_id = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'holat', t.holat); end if;
  if t.holat <> 'bugalter_kutmoqda' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', t.holat); end if;
  if t.tuzdi = p_actor_id then return jsonb_build_object('ok', false, 'code', 'OZI_TEKSHIRMAYDI'); end if;
  if p_qaror = 'rad' and v_izoh is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;

  update public.t2_m29_tasdiq set
         holat = case when p_qaror = 'qabul' then 'qabul_qilindi' else 'bugalter_rad' end,
         bugalter_kim = p_actor_id, bugalter_vaqt = now(), bugalter_izoh = left(v_izoh, 1000), bugalter_operation_id = p_operation_id,
         rad_bosqich = case when p_qaror = 'rad' then 'bugalter' end,
         rad_kim = case when p_qaror = 'rad' then p_actor_id end,
         rad_vaqt = case when p_qaror = 'rad' then now() end,
         rad_sabab = case when p_qaror = 'rad' then left(v_izoh, 1000) end
   where id = t.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'm29_tasdiq_bugalter', 'sklad', t.obyekt_id,
    format('tasdiq_id=%s; qaror=%s; hujjat_id=%s; actor_id=%s', t.id, p_qaror, t.m29_hujjat_id, p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'tasdiq_id', t.id, 'holat', case when p_qaror = 'qabul' then 'qabul_qilindi' else 'bugalter_rad' end,
    'm29_hujjat_id', t.m29_hujjat_id, 'bekor_kerak', p_qaror = 'rad');
end $function$;

-- ===================================================================== O'qish
-- Obyekt holati: MJSh, kutilayotgan akt, aktlar, spisaniyalar, tasdiqlanmagan kirimlar, joriy qoldiq.
create or replace function public.t2_sklad_mjsh_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')
          or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'mjsh', (select jsonb_build_object('id', m.id, 'foydalanuvchi_id', m.foydalanuvchi_id, 'ism', u.ism, 'boshlandi', m.boshlandi,
               'men', m.foydalanuvchi_id = p_actor_id)
               from public.t2_sklad_mjsh m left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
              where m.obyekt_id = p_obyekt_id and m.holat = 'faol'),
    'kutilmoqda', (select jsonb_build_object('id', m.id, 'foydalanuvchi_id', m.foydalanuvchi_id, 'ism', u.ism, 'tayinlandi', m.tayinlandi,
               'men', m.foydalanuvchi_id = p_actor_id,
               'akt_id', (select a.id from public.t2_sklad_mjsh_akt a where a.qabul_mjsh_id = m.id and a.holat = 'kutilmoqda'))
               from public.t2_sklad_mjsh m left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
              where m.obyekt_id = p_obyekt_id and m.holat = 'kutilmoqda'),
    'aktlar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
               select jsonb_build_object('id', a.id, 'holat', a.holat, 'yaratildi', a.yaratildi, 'qabul_vaqt', a.qabul_vaqt,
                 'qabul_ism', u.ism, 'material_soni', jsonb_array_length(a.qoldiq), 'farq_soni', a.farq_soni, 'farqlar', a.farqlar,
                 'qoldiq', case when a.holat = 'kutilmoqda' then a.qoldiq end) x
                 from public.t2_sklad_mjsh_akt a join public.t2_sklad_mjsh m on m.id = a.qabul_mjsh_id
                 left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
                where a.obyekt_id = p_obyekt_id order by a.id desc limit 20) z), '[]'::jsonb),
    'spisaniyalar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
               select jsonb_build_object('id', t.id, 'davr', t.davr, 'holat', t.holat, 'tuzildi', t.tuzildi,
                 'material_soni', jsonb_array_length(t.qatorlar), 'norma_ortiq', t.norma_ortiq, 'pto_sabablar', t.pto_sabablar,
                 'm29_hujjat_id', t.m29_hujjat_id, 'rad_bosqich', t.rad_bosqich, 'rad_sabab', t.rad_sabab,
                 'tuzdi', t.tuzdi, 'men_tuzdim', t.tuzdi = p_actor_id,
                 'qatorlar', case when t.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda') then t.qatorlar end) x
                 from public.t2_m29_tasdiq t where t.obyekt_id = p_obyekt_id order by t.id desc limit 24) z), '[]'::jsonb),
    'tasdiqlanmagan_kirim', (select count(*) from public.t2_sklad_harakat h
               where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
                 and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)),
    'kirimlar', coalesce((select jsonb_agg(jsonb_build_object('sklad_harakat_id', z.id, 'sana', z.sana, 'nomi', z.nomi, 'birligi', z.birligi,
               'miqdor', z.obyomi, 'manba', z.manba) order by z.sana desc, z.id desc) from (
               select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.manba from public.t2_sklad_harakat h
                where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
                  and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)
                order by h.sana desc, h.id desc limit 100) z), '[]'::jsonb),
    'qoldiq', coalesce((select jsonb_agg(jsonb_build_object('nomi', q.nomi, 'birligi', q.birligi, 'qoldiq', q.qoldiq) order by q.nomi)
               from public.t2_sklad_qoldiq q where q.obyekt_id = p_obyekt_id and q.qoldiq <> 0), '[]'::jsonb))
    into v;
  return v;
end $function$;

comment on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) is
  'Obyekt MJSh holati: faol/kutilayotgan MJSh, aktlar, spisaniyalar, tasdiqlanmagan kirimlar, qoldiq. stable: /api/sb GET.';

-- Mening navbatim: actor capability si va MJSh ekanligi bo'yicha kutayotgan ishlar.
create or replace function public.t2_sklad_navbatim_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_pto boolean; v_bug boolean; v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_pto := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.approve');
  v_bug := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'accounting.approve');
  with men_mjsh as (
    select m.id, m.obyekt_id from public.t2_sklad_mjsh m where m.kompaniya_id = p_kompaniya_id and m.foydalanuvchi_id = p_actor_id and m.holat = 'faol'
  ), sp as (
    select t.*, o.nom obyekt_nom from public.t2_m29_tasdiq t join public.t2_obyekt o on o.id = t.obyekt_id where t.kompaniya_id = p_kompaniya_id
  )
  select jsonb_build_object('ok', true, 'pto', v_pto, 'bugalter', v_bug,
    'pto_kutmoqda', case when v_pto then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'obyekt_id', obyekt_id, 'obyekt_nom', obyekt_nom,
        'davr', davr, 'norma_ortiq_soni', jsonb_array_length(norma_ortiq), 'tuzildi', tuzildi) order by tuzildi)
        from (select * from sp where holat = 'pto_kutmoqda' and tuzdi <> p_actor_id order by tuzildi limit 50) z), '[]'::jsonb) else '[]'::jsonb end,
    'mjsh_kutmoqda', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'obyekt_id', obyekt_id, 'obyekt_nom', obyekt_nom, 'davr', davr,
        'material_soni', jsonb_array_length(qatorlar), 'pto_vaqt', pto_vaqt) order by pto_vaqt)
        from (select * from sp where holat = 'mjsh_kutmoqda' and obyekt_id in (select obyekt_id from men_mjsh) order by pto_vaqt limit 50) z), '[]'::jsonb),
    'bugalter_kutmoqda', case when v_bug then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'obyekt_id', obyekt_id, 'obyekt_nom', obyekt_nom,
        'davr', davr, 'm29_hujjat_id', m29_hujjat_id, 'mjsh_vaqt', mjsh_vaqt) order by mjsh_vaqt)
        from (select * from sp where holat = 'bugalter_kutmoqda' and tuzdi <> p_actor_id order by mjsh_vaqt limit 50) z), '[]'::jsonb) else '[]'::jsonb end,
    'qaytgan', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'obyekt_id', obyekt_id, 'obyekt_nom', obyekt_nom, 'davr', davr,
        'holat', holat, 'rad_bosqich', rad_bosqich, 'rad_sabab', rad_sabab, 'm29_hujjat_id', m29_hujjat_id) order by rad_vaqt desc)
        from (select * from sp where tuzdi = p_actor_id and holat in ('rad_etildi', 'bugalter_rad') and rad_vaqt > now() - interval '30 days'
              order by rad_vaqt desc limit 50) z), '[]'::jsonb),
    'aktlar', coalesce((select jsonb_agg(jsonb_build_object('akt_id', a.id, 'obyekt_id', a.obyekt_id, 'obyekt_nom', o.nom,
        'material_soni', jsonb_array_length(a.qoldiq), 'yaratildi', a.yaratildi) order by a.id)
        from public.t2_sklad_mjsh_akt a join public.t2_sklad_mjsh m on m.id = a.qabul_mjsh_id join public.t2_obyekt o on o.id = a.obyekt_id
       where a.kompaniya_id = p_kompaniya_id and a.holat = 'kutilmoqda' and m.foydalanuvchi_id = p_actor_id), '[]'::jsonb),
    'kirimlar', coalesce((select jsonb_agg(jsonb_build_object('sklad_harakat_id', h.id, 'obyekt_id', h.obyekt_id, 'obyekt_nom', o.nom,
        'sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.obyomi, 'manba', h.manba) order by h.sana, h.id)
        from (select h.* from public.t2_sklad_harakat h
               where h.kompaniya_id = p_kompaniya_id and h.obyekt_id in (select obyekt_id from men_mjsh) and h.operatsiya = 'prixod'
                 and coalesce(h.holat, 'faol') = 'faol' and h.sana > current_date - 60
                 and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)
               order by h.sana, h.id limit 50) h join public.t2_obyekt o on o.id = h.obyekt_id), '[]'::jsonb),
    'balans', coalesce((select jsonb_agg(jsonb_build_object('obyekt_id', mm.obyekt_id, 'obyekt_nom', o.nom,
        'material_soni', (select count(*) from public.t2_sklad_qoldiq q where q.obyekt_id = mm.obyekt_id and q.qoldiq <> 0),
        'manfiy_soni', (select count(*) from public.t2_sklad_qoldiq q where q.obyekt_id = mm.obyekt_id and q.qoldiq < 0)) order by o.nom)
        from men_mjsh mm join public.t2_obyekt o on o.id = mm.obyekt_id), '[]'::jsonb))
    into v;
  return v;
end $function$;

comment on function public.t2_sklad_navbatim_v1(bigint, bigint) is
  'Material navbati: PTO / MJSh / bugalter kutayotgan spisaniyalar, tuzuvchiga qaytganlar, qabul kutilayotgan aktlar, tasdiqlanmagan kirimlar, MJSh balansi. stable: /api/sb GET.';

-- Partiya izi. p_nomi NULL — materiallar ro'yxati (qisqa); berilsa — shu material bo'yicha to'liq iz (500 qatorgacha).
create or replace function public.t2_sklad_partiya_izi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_nomi text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb; v_nomi text := nullif(btrim(coalesce(p_nomi, '')), ''); v_kalit text; v_variantlar text[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')
          or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;

  -- Nom variantlari ostatka bilan BIR XIL guruhlanadi: mavjud t2_ombor_guruh_kaliti_v1 (tasdiqlangan t2_material_alias, aks holda
  -- t2_ombor_kalit_v1). Kalit har bir NOYOB nom uchun bir marta hisoblanadi (har qator uchun emas).
  if v_nomi is null then
    select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'materiallar', coalesce(jsonb_agg(jsonb_build_object(
             'nomi', nomi, 'birligi', birligi, 'kirim', kirim, 'chiqim', chiqim, 'kirim_soni', kn, 'chiqim_soni', cn,
             'variantlar', variantlar) order by nomi, birligi), '[]'::jsonb))
      into v
      from (select (array_agg(n.nomi order by n.soni desc, n.nomi))[1] nomi, n.birligi,
                   sum(n.kirim) kirim, sum(n.chiqim) chiqim, sum(n.kn) kn, sum(n.cn) cn,
                   case when count(*) > 1 then jsonb_agg(n.nomi order by n.nomi) end variantlar
              from (select h.nomi, h.birligi, count(*) soni,
                           sum(h.obyomi) filter (where h.operatsiya = 'prixod') kirim, sum(h.obyomi) filter (where h.operatsiya = 'rasxod') chiqim,
                           count(*) filter (where h.operatsiya = 'prixod') kn, count(*) filter (where h.operatsiya = 'rasxod') cn
                      from public.t2_sklad_harakat h
                     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and coalesce(h.holat, 'faol') = 'faol'
                     group by 1, 2) n
             group by public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, n.nomi), n.birligi
             order by 1, 2 limit 2000) z;
    return v;
  end if;

  v_kalit := public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, v_nomi);
  select coalesce(array_agg(distinct d.nomi), array[v_nomi]) into v_variantlar
    from (select distinct h.nomi from public.t2_sklad_harakat h
           where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and coalesce(h.holat, 'faol') = 'faol') d
   where public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, d.nomi) = v_kalit;
  -- Markaziy omborda boshqa yozilish bo'lishi mumkin: shu kalitga tasdiqlangan aliaslar ham qo'shiladi (kichik jadval).
  v_variantlar := v_variantlar || coalesce((select array_agg(distinct a.alias_nom) from public.t2_material_alias a
     where a.holat = 'faol' and (a.kompaniya_id is null or a.kompaniya_id = p_kompaniya_id)
       and public.t2_ombor_kalit_v1(a.kanonik_nom_key) = v_kalit), array[]::text[]);

  with har as (
    select h.* from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.nomi = any(v_variantlar) and coalesce(h.holat, 'faol') = 'faol'
       and h.operatsiya in ('prixod', 'rasxod')
     order by h.sana, h.id limit 1000
  ), kir as (
    select h.*, coalesce(sum(h.obyomi) over (partition by h.birligi order by h.sana, h.id rows between unbounded preceding and 1 preceding), 0) k_dan
      from har h where h.operatsiya = 'prixod'
  ), chq as (
    select h.*, coalesce(sum(h.obyomi) over (partition by h.birligi order by h.sana, h.id rows between unbounded preceding and 1 preceding), 0) c_dan
      from har h where h.operatsiya = 'rasxod'
  ), taqsim as (
    -- FIFO: chiqimning [c_dan, c_dan+obyomi) oralig'i kirimlarning [k_dan, k_dan+obyomi) oraliqlari bilan kesishmasi.
    select c.id chiqim_id, k.id kirim_id,
           least(k.k_dan + k.obyomi, c.c_dan + c.obyomi) - greatest(k.k_dan, c.c_dan) miqdor,
           coalesce(k.postavshik, case when k.manba = 'c11_berdim_obyekt_v1' then 'markaziy' end, k.manba) manba_kalit
      from chq c join kir k on k.birligi is not distinct from c.birligi
       and k.k_dan < c.c_dan + c.obyomi and c.c_dan < k.k_dan + k.obyomi
  ), markaz as (
    -- BERDIM: obyekt kirimining juft markaziy rasxodi va o'sha markaziy ombordagi shu material kirimlari (sanagacha, 5 ta oxirgi).
    select k.id kirim_id, mr.c11_sklad_id sklad_id,
           (select coalesce(jsonb_agg(jsonb_build_object('harakat_id', mk.id, 'sana', mk.sana, 'miqdor', mk.obyomi, 'postavshik', mk.postavshik,
                     'kontragent_id', mk.c11_kontragent_id, 'buyurtma_id', mk.buyurtma_id) order by mk.sana desc, mk.id desc), '[]'::jsonb)
              from (select * from public.t2_sklad_harakat mk
                     where mk.kompaniya_id = p_kompaniya_id and mk.c11_sklad_id = mr.c11_sklad_id and mk.operatsiya = 'prixod'
                       and mk.nomi = any(v_variantlar) and mk.birligi is not distinct from k.birligi and coalesce(mk.holat, 'faol') = 'faol' and mk.sana <= k.sana
                     order by mk.sana desc, mk.id desc limit 5) mk) markaz_kirimlar
      from kir k join public.t2_sklad_harakat mr on mr.c11_juft_id = k.id and mr.kompaniya_id = p_kompaniya_id and mr.operatsiya = 'rasxod'
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'nomi', v_nomi, 'variantlar', to_jsonb(v_variantlar), 'kesildi', (select count(*) from har) >= 1000,
    'kirimlar', coalesce((select jsonb_agg(jsonb_build_object('harakat_id', k.id, 'sana', k.sana, 'nomi', k.nomi, 'birligi', k.birligi, 'miqdor', k.obyomi,
        'manba', k.manba, 'postavshik', k.postavshik, 'buyurtma_id', k.buyurtma_id, 'buyurtma_qator_id', k.buyurtma_qator_id,
        'zayavka_id', bq.zayavka_id, 'markaziy_sklad_id', mz.sklad_id, 'markaz_kirimlar', mz.markaz_kirimlar,
        'qabul', case when mk.id is not null then jsonb_build_object('haqiqiy', mk.haqiqiy, 'farq', mk.farq, 'ism', u.ism, 'vaqt', mk.vaqt) end,
        'qolgan', k.obyomi - coalesce((select sum(t.miqdor) from taqsim t where t.kirim_id = k.id), 0)) order by k.sana, k.id)
        from kir k
        left join public.t2_buyurtma_qator bq on bq.id = k.buyurtma_qator_id
        left join markaz mz on mz.kirim_id = k.id
        left join public.t2_sklad_mjsh_kirim mk on mk.sklad_harakat_id = k.id
        left join public.t2_foydalanuvchi u on u.id = mk.kim), '[]'::jsonb),
    'chiqimlar', coalesce((select jsonb_agg(jsonb_build_object('harakat_id', c.id, 'sana', c.sana, 'nomi', c.nomi, 'birligi', c.birligi, 'miqdor', c.obyomi,
        'manba', c.manba, 'm29_hujjat_id', c.m29_hujjat_id,
        'spisaniya', (select jsonb_build_object('tasdiq_id', t.id, 'holat', t.holat, 'tuzdi', t.tuzdi, 'pto_kim', t.pto_kim,
                        'mjsh_kim', t.mjsh_kim, 'bugalter_kim', t.bugalter_kim)
                        from public.t2_m29_tasdiq t where c.m29_hujjat_id is not null and t.m29_hujjat_id = c.m29_hujjat_id order by t.id desc limit 1),
        -- versiya: tarix — bog'langan smeta qatori id bo'yicha (eski versiya qatori ham tarix sifatida ko'rsatiladi).
        'smeta', coalesce((select jsonb_agg(jsonb_build_object('qator_id', cq.qator_id, 'kod', tq.kod, 'nom', tq.nom, 'ish_qator_id', cq.ish_qator_id,
                        'ish_kod', iq.kod, 'ish_nom', iq.nom, 'miqdor', cq.miqdor, 'usul', cq.usul) order by cq.qator_id)
                        from public.t2_m29_chiqim_qator cq join public.t2_qator tq on tq.id = cq.qator_id
                        left join public.t2_qator iq on iq.id = cq.ish_qator_id where cq.sklad_harakat_id = c.id), '[]'::jsonb),
        'partiyalar', coalesce((select jsonb_agg(jsonb_build_object('kirim_id', t.kirim_id, 'miqdor', t.miqdor) order by t.kirim_id)
                        from taqsim t where t.chiqim_id = c.id), '[]'::jsonb),
        'aniq', (select count(distinct t.manba_kalit) <= 1 from taqsim t where t.chiqim_id = c.id),
        'kirimsiz', c.obyomi - coalesce((select sum(t.miqdor) from taqsim t where t.chiqim_id = c.id), 0)) order by c.sana, c.id)
        from chq c), '[]'::jsonb),
    'usul', 'fifo')
    into v;
  return v;
end $function$;

comment on function public.t2_sklad_partiya_izi_v1(bigint, bigint, bigint, text) is
  $c$Partiya izi: nom variantlari ostatka bilan bir xil (t2_ombor_guruh_kaliti_v1); chiqim -> kirim (FIFO, usul='fifo', manba bitta bo'lsa aniq=true) -> markaziy ombor / buyurtma / zayavka / yetkazuvchi; MJSh qabuli; smeta qatori va spisaniya imzolari. versiya: tarix — t2_m29_chiqim_qator orqali bog'langan qatorlar id bo'yicha. stable: /api/sb GET.$c$;

-- ===================================================================== Ruxsatlar
revoke all on function public._t2_sklad_mjsh_faol(bigint) from public, anon, authenticated;
revoke all on function public.t2_sklad_mjsh_qotir() from public, anon, authenticated;
revoke all on function public.t2_sklad_mjsh_tayinla_v1(bigint, bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_sklad_mjsh_qabul_v1(bigint, bigint, bigint, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.t2_sklad_mjsh_kirim_tasdiq_v1(bigint, bigint, bigint, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_m29_tasdiq_yarat_v1(bigint, bigint, bigint, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.t2_m29_tasdiq_pto_v1(bigint, bigint, bigint, text, jsonb, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_m29_tasdiq_mjsh_v1(bigint, bigint, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_m29_tasdiq_bugalter_v1(bigint, bigint, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_sklad_navbatim_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_sklad_partiya_izi_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.t2_sklad_mjsh_tayinla_v1(bigint, bigint, bigint, bigint, text, uuid) to service_role;
grant execute on function public.t2_sklad_mjsh_qabul_v1(bigint, bigint, bigint, jsonb, uuid) to service_role;
grant execute on function public.t2_sklad_mjsh_kirim_tasdiq_v1(bigint, bigint, bigint, numeric, text, uuid) to service_role;
grant execute on function public.t2_m29_tasdiq_yarat_v1(bigint, bigint, bigint, text, jsonb, uuid) to service_role;
grant execute on function public.t2_m29_tasdiq_pto_v1(bigint, bigint, bigint, text, jsonb, text, uuid) to service_role;
grant execute on function public.t2_m29_tasdiq_mjsh_v1(bigint, bigint, bigint, text, text, uuid) to service_role;
grant execute on function public.t2_m29_tasdiq_bugalter_v1(bigint, bigint, bigint, text, text, uuid) to service_role;
grant execute on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_sklad_navbatim_v1(bigint, bigint) to service_role;
grant execute on function public.t2_sklad_partiya_izi_v1(bigint, bigint, bigint, text) to service_role;
