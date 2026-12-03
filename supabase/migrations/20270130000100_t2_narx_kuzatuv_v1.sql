-- NARX-DINAMIKA-F1 (docs/architecture/NARX_DINAMIKASI.md §3, §8 F1): resurs narxi VAQT QATORI — yadro.
-- Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori; DB 491/500 MB — avval F0 saqlash rejasi, §7/§9 Q8).
-- Faqat ADDITIV: yangi 2 jadval + 4 funksiya. Mavjud smeta/F2/protokol/ombor jadvallariga TEGILMAYDI.
-- t2_narx_sana (bo'sh) kengaytirilmadi: unda hudud/manba/ishonch/QQS yo'q (doc §6, Q7 tavsiyasi — yangi jadval).
--
-- Jadvallar:
--   t2_narx_kuzatuv — siyrak, append-only narx kuzatuvi (kod|nom + birlik + hudud + sana). Narx QQS SIZ, birlikka.
--                     Narx noma'lum bo'lsa qator YOZILMAYDI (NULL != 0); narx > 0 (0 ham «noma'lum» deb rad etiladi).
--   t2_narx_davr    — HOSILA (manba emas): kalit+birlik+hudud+oy -> n/min/o'rtacha/max/oxirgi. Yozish RPC si yangilaydi.
-- Funksiyalar (service_role, gateway orqali; tenant = p_kompaniya_id + aktor a'zoligi):
--   t2_narx_kuzatuv_yoz_v1   — idempotent yozish (operation_id), davrni yangilaydi
--   t2_narx_kuzatuv_bekor_v1 — holat='bekor' (o'chirish YO'Q), optimistik versiya, davrni yangilaydi
--   t2_narx_joriy_v1         — «joriy narx» (MUZLATILGAN imzo, F2-F4 shunga tayanadi)
--   _t2_narx_indeks_koef_v1  — F3 uchun TUTASHUV (seam): F1 da doim NULL; F3 `create or replace` qiladi (parametr NOMLARI o'zgarmasin)
--   _t2_narx_davr_yangila_v1 — ichki: bitta davr paketini kuzatuvdan qayta hisoblaydi
--
-- Ustuvorlik (t2_narx_joriy_v1, birinchi topilgan; NULL hech qachon 0 ga aylanmaydi, smeta narxi jimgina qo'yilmaydi):
--   1 protokol  : t2_price_basis_resolve_v1(qator, sana) — faqat p_qator_id berilsa va qator shu kompaniyaniki
--   2 xarid     : kuzatuv manba_tur in (prixod, faktura), sana <= so'rov sanasi, amal_tugash >= so'rov sanasi,
--                 p_xarid_kun berilgan bo'lsa shu kundan eskirmagan (NULL = chegara «noma'lum», eskirgan_kun qaytariladi)
--   3 kp/katalog: kuzatuv manba_tur in (kp, katalog_nashr, protokol, qol), eng yangi sana <= so'rov sanasi
--   4 indeks    : baza_narx * koef (koef = _t2_narx_indeks_koef_v1, F1 da NULL) — ishonch 'taxminiy'
--   5 NULL      : narx=null, yorliq='nomalum'
-- Hudud: p_hudud berilsa — shu hudud yoki hudud NOMA'LUM (NULL) qatorlar, aniq moslik birinchi; boshqa hudud chetlatiladi.
--        p_hudud NULL — hudud filtri yo'q (egasi qarori Q6 gacha), natijada hudud_mos='sorovsiz'.
-- Kelajak sanali kuzatuv (sana > so'rov sanasi) HECH QACHON ishlatilmaydi.
--
-- SAQLASH BAHOSI (bayt; heap 24B sarlavha + ustunlar + 4B line pointer; btree ~70% to'lish):
--   t2_narx_kuzatuv: qator ~205 B; indekslar: pk ~32 B + operation_id unique ~40 B + kalit indeksi ~60 B => ~340 B/qator.
--   t2_narx_davr   : qator ~130 B + pk ~64 B => ~195 B/qator (kuzatuvli oylar soni <= kuzatuv soni).
--   QO'LLASH PAYTIDA (backfill YO'Q): bo'sh jadvallar + indekslar + funksiyalar < 0,2 MB.
--   O'sish: tipik 6 000 kuzatuv + ~4 500 davr ~ 2,9 MB; doc §7 eng yomon 29 000 kuzatuv + 29 000 davr ~ 15 MB
--   (9,9 + 5,5) — bu 9 MB zaxiradan KATTA: shu sabab qo'llashdan oldin F0 saqlash qarori (tarif yoki arxiv) SHART.
--   Katalog nashrlari (213 691 qator) R2 da qoladi; Supabase ga faqat ishlatilgan qator snapshoti yoziladi.
-- Keyingi migratsiya vaqt tamg'alari band: F2 20270130000200, F3 20270130000300, F4 20270130000400.
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi; ijrochi tranzaksiyada qo'llaydi).

create table if not exists public.t2_narx_kuzatuv (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  operation_id uuid not null unique,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  resurs_kod_key text,
  nom_key text not null default '',
  birlik_key text not null default '',
  kat text,
  hudud text,
  sana date not null,
  amal_tugash date,
  narx numeric not null,
  nds_holati text not null default 'nomalum',
  narx_xom numeric,
  manba_tur text not null,
  manba_id bigint,
  manba_snapshot jsonb,
  ishonch text not null default 'kuzatilgan',
  holat text not null default 'faol',
  versiya integer not null default 1,
  constraint t2_narx_kuzatuv_kalit_ck check (resurs_kod_key is not null or nom_key <> ''),
  constraint t2_narx_kuzatuv_narx_ck check (narx > 0 and narx <= 1000000000000),
  constraint t2_narx_kuzatuv_xom_ck check (narx_xom is null or (narx_xom >= narx and narx_xom <= 1000000000000)),
  constraint t2_narx_kuzatuv_nds_ck check (nds_holati in ('nds_siz', 'nds_bilan', 'nomalum')),
  constraint t2_narx_kuzatuv_nds_xom_ck check (nds_holati <> 'nds_bilan' or narx_xom is not null),
  constraint t2_narx_kuzatuv_manba_ck check (manba_tur in ('prixod', 'faktura', 'kp', 'katalog_nashr', 'protokol', 'qol')),
  constraint t2_narx_kuzatuv_manba_id_ck check (manba_tur not in ('prixod', 'faktura', 'kp') or manba_id is not null),
  constraint t2_narx_kuzatuv_snapshot_ck check (manba_tur <> 'katalog_nashr' or manba_snapshot is not null),
  constraint t2_narx_kuzatuv_ishonch_ck check (ishonch in ('tasdiqlangan', 'kuzatilgan', 'taxminiy')),
  -- «tasdiqlangan» = hujjat + inson; QQS holati noma'lum yoki hujjatsiz kuzatuv tasdiqlangan bo'la olmaydi.
  constraint t2_narx_kuzatuv_tasdiq_ck check (ishonch <> 'tasdiqlangan' or (nds_holati <> 'nomalum' and (manba_id is not null or manba_snapshot is not null))),
  constraint t2_narx_kuzatuv_holat_ck check (holat in ('faol', 'bekor')),
  constraint t2_narx_kuzatuv_amal_ck check (amal_tugash is null or amal_tugash >= sana)
);
-- Resolver yo'li: kod bo'yicha; nom bo'yicha faqat kodsiz kuzatuvlar. Faqat faol qatorlar (bekor indekslanmaydi).
create index if not exists t2_narx_kuzatuv_kod_idx
  on public.t2_narx_kuzatuv (kompaniya_id, resurs_kod_key, birlik_key, sana desc) where holat = 'faol' and resurs_kod_key is not null;
create index if not exists t2_narx_kuzatuv_nom_idx
  on public.t2_narx_kuzatuv (kompaniya_id, nom_key, birlik_key, sana desc) where holat = 'faol' and resurs_kod_key is null;

create table if not exists public.t2_narx_davr (
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  kalit text not null,                 -- 'k:'||kod_key yoki 'n:'||nom_key (kodsiz kuzatuvlar)
  birlik_key text not null default '',
  hudud text not null default '',      -- '' = hudud noma'lum
  oy date not null,                    -- oyning 1-sanasi
  n integer not null check (n > 0),
  min_narx numeric not null,
  ortacha_narx numeric not null,       -- oddiy o'rtacha (hajm manbasi hali aniq emas — §3.2); yaxlitlanmaydi
  max_narx numeric not null,
  oxirgi_sana date not null,
  oxirgi_narx numeric not null,
  primary key (kompaniya_id, kalit, birlik_key, hudud, oy)
);

alter table public.t2_narx_kuzatuv enable row level security;
alter table public.t2_narx_davr enable row level security;
revoke all on public.t2_narx_kuzatuv, public.t2_narx_davr from public, anon, authenticated;
-- Yozish FAQAT nomli RPC (security definer) orqali; gateway faqat o'qiydi.
grant select on public.t2_narx_kuzatuv, public.t2_narx_davr to service_role;

-- ── F3 tutashuvi: indeks koeffitsienti. F1 da indeks jadvali YO'Q => doim NULL (taxminiy narx berilmaydi). ──
create or replace function public._t2_narx_indeks_koef_v1(
  p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date)
returns numeric language sql stable security definer set search_path to ''
as $$ select null::numeric $$;

-- ── Ichki: bitta (kalit, birlik, hudud, oy) davr paketini faol kuzatuvlardan qayta hisoblash ──
create or replace function public._t2_narx_davr_yangila_v1(
  p_kompaniya_id bigint, p_kod_key text, p_nom_key text, p_birlik_key text, p_hudud text, p_sana date)
returns void language plpgsql security definer set search_path to ''
as $function$
declare v_oy date := date_trunc('month', p_sana)::date; v_kalit text; v_h text := coalesce(p_hudud, '');
begin
  v_kalit := case when p_kod_key is not null then 'k:' || p_kod_key else 'n:' || p_nom_key end;
  delete from public.t2_narx_davr
   where kompaniya_id = p_kompaniya_id and kalit = v_kalit and birlik_key = p_birlik_key and hudud = v_h and oy = v_oy;
  insert into public.t2_narx_davr (kompaniya_id, kalit, birlik_key, hudud, oy, n, min_narx, ortacha_narx, max_narx, oxirgi_sana, oxirgi_narx)
  select p_kompaniya_id, v_kalit, p_birlik_key, v_h, v_oy, count(*), min(k.narx), avg(k.narx), max(k.narx), max(k.sana),
         (array_agg(k.narx order by k.sana desc, k.id desc))[1]
    from public.t2_narx_kuzatuv k
   where k.kompaniya_id = p_kompaniya_id and k.holat = 'faol' and k.birlik_key = p_birlik_key
     and coalesce(k.hudud, '') = v_h and k.sana >= v_oy and k.sana < (v_oy + interval '1 month')::date
     and ((p_kod_key is not null and k.resurs_kod_key = p_kod_key) or (p_kod_key is null and k.resurs_kod_key is null and k.nom_key = p_nom_key))
  having count(*) > 0;
end $function$;

-- ── Yozish: idempotent (operation_id), tenant + aktor a'zoligi, NULL != 0 ──
create or replace function public.t2_narx_kuzatuv_yoz_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid,
  p_kod text, p_nom text, p_birlik text, p_kat text, p_hudud text, p_sana date, p_narx numeric,
  p_nds_holati text default 'nomalum', p_narx_xom numeric default null,
  p_manba_tur text default null, p_manba_id bigint default null, p_manba_snapshot jsonb default null,
  p_ishonch text default 'kuzatilgan', p_amal_tugash date default null)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_kod text := nullif(public.t2_resurs_nom_kalit(p_kod), ''); v_nom text := public.t2_resurs_nom_kalit(p_nom);
  v_bir text := coalesce(public.t2_resurs_birlik_kalit(p_birlik), ''); v_hud text := nullif(btrim(p_hudud), '');
  v_id bigint; v_old record;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select id, kompaniya_id into v_old from public.t2_narx_kuzatuv where operation_id = p_operation_id;
  if found then
    if v_old.kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'id', v_old.id, 'takror', true);
  end if;
  if p_narx is null then return jsonb_build_object('ok', false, 'code', 'NARX_NOMALUM'); end if;
  if p_narx <= 0 or p_narx > 1000000000000 then return jsonb_build_object('ok', false, 'code', 'NARX_NOTOGRI'); end if;
  if v_kod is null and v_nom = '' then return jsonb_build_object('ok', false, 'code', 'KALIT_REQUIRED'); end if;
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_REQUIRED'); end if;
  if coalesce(p_nds_holati, 'nomalum') not in ('nds_siz', 'nds_bilan', 'nomalum')
     or p_manba_tur is null or p_manba_tur not in ('prixod', 'faktura', 'kp', 'katalog_nashr', 'protokol', 'qol')
     or coalesce(p_ishonch, 'kuzatilgan') not in ('tasdiqlangan', 'kuzatilgan', 'taxminiy') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if p_nds_holati = 'nds_bilan' and (p_narx_xom is null or p_narx_xom < p_narx) then
    return jsonb_build_object('ok', false, 'code', 'NARX_XOM_REQUIRED');   -- QQS siz narxni chaqiruvchi (yadro) beradi; bu yerda QQS hisoblanmaydi
  end if;
  begin
    insert into public.t2_narx_kuzatuv (kompaniya_id, operation_id, actor_id, resurs_kod_key, nom_key, birlik_key, kat, hudud, sana,
        amal_tugash, narx, nds_holati, narx_xom, manba_tur, manba_id, manba_snapshot, ishonch)
    values (p_kompaniya_id, p_operation_id, p_actor_id, v_kod, v_nom, v_bir, nullif(btrim(p_kat), ''), v_hud, p_sana,
        p_amal_tugash, p_narx, coalesce(p_nds_holati, 'nomalum'), p_narx_xom, p_manba_tur, p_manba_id, p_manba_snapshot,
        coalesce(p_ishonch, 'kuzatilgan'))
    on conflict (operation_id) do nothing returning id into v_id;
  exception when check_violation then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end;
  if v_id is null then   -- parallel takror
    select id into v_id from public.t2_narx_kuzatuv where operation_id = p_operation_id and kompaniya_id = p_kompaniya_id;
    if v_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
  end if;
  perform public._t2_narx_davr_yangila_v1(p_kompaniya_id, v_kod, v_nom, v_bir, v_hud, p_sana);
  perform public.t2_audit_yoz(p_kompaniya_id, 'narx_kuzatuv_yozildi', 'narx_kuzatuv', v_id,
    pg_catalog.format('manba_tur=%s; sana=%s; ishonch=%s', p_manba_tur, p_sana, coalesce(p_ishonch, 'kuzatilgan')),
    'actor:' || p_actor_id::text, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'takror', false);
end $function$;

create or replace function public.t2_narx_kuzatuv_bekor_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_id bigint, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v public.t2_narx_kuzatuv%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v from public.t2_narx_kuzatuv where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if v.holat = 'bekor' then return jsonb_build_object('ok', true, 'id', p_id, 'takror', true); end if;
  if p_kutilgan_versiya is null or p_kutilgan_versiya <> v.versiya then
    return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'bordagi_versiya', v.versiya);
  end if;
  update public.t2_narx_kuzatuv set holat = 'bekor', versiya = versiya + 1 where id = p_id;
  perform public._t2_narx_davr_yangila_v1(p_kompaniya_id, v.resurs_kod_key, v.nom_key, v.birlik_key, v.hudud, v.sana);
  perform public.t2_audit_yoz(p_kompaniya_id, 'narx_kuzatuv_bekor', 'narx_kuzatuv', p_id, null, 'actor:' || p_actor_id::text, null);
  return jsonb_build_object('ok', true, 'id', p_id, 'takror', false);
end $function$;

-- ── «Joriy narx» — MUZLATILGAN imzo (F2–F4 shunga tayanadi). Faqat o'qiydi. ──
create or replace function public.t2_narx_joriy_v1(
  p_kompaniya_id bigint, p_kod text, p_nom text, p_birlik text,
  p_hudud text default null, p_sana date default current_date,
  p_qator_id bigint default null, p_kat text default null,
  p_baza_narx numeric default null, p_baza_sana date default null, p_xarid_kun integer default null)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare
  v_kod text := nullif(public.t2_resurs_nom_kalit(p_kod), ''); v_nom text := public.t2_resurs_nom_kalit(p_nom);
  v_bir text := coalesce(public.t2_resurs_birlik_kalit(p_birlik), ''); v_hud text := nullif(btrim(p_hudud), '');
  v_q record; v_pb jsonb; v_line record; v_k record; v_koef numeric; v_baza numeric; v_kat text;
begin
  if p_kompaniya_id is null or p_kompaniya_id <= 0 then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_REQUIRED'); end if;
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_REQUIRED'); end if;
  if p_xarid_kun is not null and p_xarid_kun < 0 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if v_kod is null and v_nom = '' then return jsonb_build_object('ok', false, 'code', 'KALIT_REQUIRED'); end if;

  select null::bigint as kompaniya_id, null::numeric as narx, null::text as kat into v_q;
  if p_qator_id is not null then
    select q.kompaniya_id, q.narx, q.kat into v_q from public.t2_qator q where q.id = p_qator_id;
    if not found or v_q.kompaniya_id <> p_kompaniya_id then
      return jsonb_build_object('ok', false, 'code', 'QATOR_NOT_IN_COMPANY');   -- tenant chegarasi
    end if;
    -- 1) tasdiqlangan narx protokoli (valid_from/valid_to oynasi t2_price_basis_resolve_v1 ichida)
    v_pb := public.t2_price_basis_resolve_v1(p_qator_id, p_sana);
    if (v_pb->>'approved_price') is not null then
      select pbl.valid_from, pbl.valid_to into v_line from public.t2_price_basis_line pbl where pbl.id = (v_pb->>'basis_line_id')::bigint;
      return jsonb_build_object('ok', true, 'narx', (v_pb->>'approved_price')::numeric, 'manba', 'protokol', 'daraja', 1,
        'manba_tur', 'protokol', 'manba_id', (v_pb->>'basis_line_id')::bigint, 'sana', v_line.valid_from, 'amal_gacha', v_line.valid_to,
        'ishonch', 'tasdiqlangan', 'yorliq', 'tasdiqlangan', 'taxminiy', false, 'nds_holati', 'nds_siz',
        'hudud', null, 'hudud_mos', 'sorovsiz', 'eskirgan_kun', null, 'kuzatuv_id', null);
    end if;
  end if;

  -- 2) haqiqiy xarid (prixod/faktura), keyin 3) KP/katalog/protokol-kuzatuv/qo'lda: bitta so'rov, daraja bo'yicha
  select k.id, k.narx, k.manba_tur, k.manba_id, k.sana, k.amal_tugash, k.ishonch, k.nds_holati, k.hudud,
         case when k.manba_tur in ('prixod', 'faktura') then 2 else 3 end as daraja
    into v_k
    from public.t2_narx_kuzatuv k
   where k.kompaniya_id = p_kompaniya_id and k.holat = 'faol' and k.birlik_key = v_bir
     and ((v_kod is not null and k.resurs_kod_key = v_kod) or (k.resurs_kod_key is null and v_nom <> '' and k.nom_key = v_nom))
     and k.sana <= p_sana and (k.amal_tugash is null or k.amal_tugash >= p_sana)
     and (v_hud is null or k.hudud is null or k.hudud = v_hud)
     and (k.manba_tur not in ('prixod', 'faktura') or p_xarid_kun is null or k.sana >= p_sana - p_xarid_kun)
   order by (case when k.manba_tur in ('prixod', 'faktura') then 2 else 3 end),
            (k.hudud is not distinct from v_hud) desc, k.sana desc, k.id desc
   limit 1;
  if found then
    return jsonb_build_object('ok', true, 'narx', v_k.narx,
      'manba', case when v_k.daraja = 2 then 'xarid' else 'kp_katalog' end, 'daraja', v_k.daraja,
      'manba_tur', v_k.manba_tur, 'manba_id', v_k.manba_id, 'sana', v_k.sana, 'amal_gacha', v_k.amal_tugash,
      'ishonch', v_k.ishonch, 'yorliq', v_k.ishonch, 'taxminiy', v_k.ishonch = 'taxminiy', 'nds_holati', v_k.nds_holati,
      'hudud', v_k.hudud,
      'hudud_mos', case when v_hud is null then 'sorovsiz' when v_k.hudud is null then 'nomalum' else 'aniq' end,
      'eskirgan_kun', p_sana - v_k.sana, 'kuzatuv_id', v_k.id);
  end if;

  -- 4) indeks bahosi (faqat F3 koeffitsient bersa va baza narx + baza sana ma'lum bo'lsa) — doim «taxminiy»
  v_baza := coalesce(p_baza_narx, v_q.narx);
  v_kat := coalesce(nullif(btrim(p_kat), ''), v_q.kat);
  if v_baza is not null and v_baza > 0 and p_baza_sana is not null then
    v_koef := public._t2_narx_indeks_koef_v1(p_kompaniya_id, v_kat, v_hud, p_sana, p_baza_sana);
    if v_koef is not null and v_koef > 0 then
      return jsonb_build_object('ok', true, 'narx', v_baza * v_koef, 'manba', 'indeks', 'daraja', 4,
        'manba_tur', 'indeks', 'manba_id', null, 'sana', p_baza_sana, 'amal_gacha', null,
        'ishonch', 'taxminiy', 'yorliq', 'taxminiy', 'taxminiy', true, 'nds_holati', 'nomalum',
        'hudud', v_hud, 'hudud_mos', case when v_hud is null then 'sorovsiz' else 'aniq' end, 'eskirgan_kun', null, 'kuzatuv_id', null);
    end if;
  end if;

  -- 5) noma'lum: NULL (0 emas), smeta narxi o'rniga qo'yilmaydi
  return jsonb_build_object('ok', true, 'narx', null, 'manba', null, 'daraja', null, 'manba_tur', null, 'manba_id', null,
    'sana', null, 'amal_gacha', null, 'ishonch', null, 'yorliq', 'nomalum', 'taxminiy', false, 'nds_holati', null,
    'hudud', null, 'hudud_mos', null, 'eskirgan_kun', null, 'kuzatuv_id', null);
end $function$;

revoke all on function public._t2_narx_indeks_koef_v1(bigint, text, text, date, date) from public, anon, authenticated;
revoke all on function public._t2_narx_davr_yangila_v1(bigint, text, text, text, text, date) from public, anon, authenticated;
revoke all on function public.t2_narx_kuzatuv_yoz_v1(bigint, bigint, uuid, text, text, text, text, text, date, numeric, text, numeric, text, bigint, jsonb, text, date) from public, anon, authenticated;
revoke all on function public.t2_narx_kuzatuv_bekor_v1(bigint, bigint, bigint, integer) from public, anon, authenticated;
revoke all on function public.t2_narx_joriy_v1(bigint, text, text, text, text, date, bigint, text, numeric, date, integer) from public, anon, authenticated;
grant execute on function public.t2_narx_kuzatuv_yoz_v1(bigint, bigint, uuid, text, text, text, text, text, date, numeric, text, numeric, text, bigint, jsonb, text, date) to service_role;
grant execute on function public.t2_narx_kuzatuv_bekor_v1(bigint, bigint, bigint, integer) to service_role;
grant execute on function public.t2_narx_joriy_v1(bigint, text, text, text, text, date, bigint, text, numeric, date, integer) to service_role;

comment on function public.t2_narx_joriy_v1(bigint, text, text, text, text, date, bigint, text, numeric, date, integer) is
  'Joriy resurs narxi (protokol > xarid > KP/katalog > indeks taxminiy > NULL). t2_qator faqat p_qator_id bo''yicha tenant tekshiruvi va baza narx/kat uchun o''qiladi (smeta jami emas). versiya: texnik';
