-- 20270204000600_T2_TRANSPORT_TOLIQ_V1: material uchun BITTA transport usuli — to'liq qoida (egasi 04.12, A10).
--
-- Qoida: yo'l materiallari (ПГС, asfalt, shcheben ...) samosvalda t·km bilan tashiladi; alohida «perevozka» / «avtovozka» ISHLARI bor;
-- sukut bo'yicha material podvaldagi transport % oladi. «5% istisnosi»: material allaqachon t·km bilan YOKI perevozka/avtovozka
-- ishi bilan qoplangan bo'lsa, % ikkinchi marta HISOBLANMAYDI. Har material uchun aynan bitta usul (t2_qator.transport_usul):
--   foiz (NULL)      - podval transport-% bazasida;
--   tkm              - alohida t·km qatori (transport_manba_qator_id)          -> %-bazadan chiqariladi (#742);
--   narx_ichida      - yetkazish narxda                                        -> %-bazadan chiqariladi (#742);
--   ish   (YANGI)    - perevozka/avtovozka ishi (transport_ish_qator_id) qoplagan -> %-bazadan chiqariladi.
-- O'zgaradi: ustun transport_ish_qator_id + cheklovlar; himoya trigeri; _t2_summa_agg_v1 (tr_ex_* ga 'ish'); _t2_transport_chiqar_v1 (eski yo'l);
-- _t2_qator_transport_xato_v1 / t2_qator_transport_audit_v1 (ISH_QATOR_YOQ xato; FOIZ_VA_PEREVOZKA, PEREVOZKA_QATORI_FOIZ_BAZADA ogohlantirish);
-- t2_qator_transport_belgila_v1 (5 arg: p_ish_qator_id); t2_qator_transport_yoy_v1 (ish materialni qayta yoymaydi; perevozka qatori material emas).
-- Yangi: _t2_transport_tashish_v1 (perevozka namunasi), _t2_transport_nom_soz_v1, _t2_transport_nom_mos_v1 (faqat taklif/ogohlantirish).
-- PUL: ustun NULL bo'lgan hamma qatorda natija avvalgidek (OLD-vs-NEW: supabase/tests/transport-toliq-pglite.mjs). Faqat usul=ish qo'yilgan
-- materiallarning transport-% si olib tashlanadi (qo'lda belgilash, preview + tasdiq). Tasdiqlangan F2 hisobi ham transport_usul ga tayanadi (20270123000101)
-- — shuning uchun tasdiqlangan F2 li obyektda usulni o'zgartirishdan oldin summa farqini ko'ring. QO'LLANMAGAN.

-- ===== 1. Ustun va cheklovlar =====
alter table public.t2_qator add column if not exists transport_ish_qator_id bigint references public.t2_qator(id);

alter table public.t2_qator drop constraint if exists t2_qator_transport_usul_chk;
alter table public.t2_qator add constraint t2_qator_transport_usul_chk
  check (transport_usul is null or transport_usul in ('foiz', 'tkm', 'narx_ichida', 'ish'));
-- 'ish' <=> qoplovchi ish qatori ko'rsatilgan (ikkalasi birga yoki hech biri).
alter table public.t2_qator drop constraint if exists t2_qator_transport_ish_chk;
alter table public.t2_qator add constraint t2_qator_transport_ish_chk
  check (coalesce(transport_usul = 'ish', false) = (transport_ish_qator_id is not null));
create index if not exists t2_qator_transport_ish_ix
  on public.t2_qator (transport_ish_qator_id) where transport_ish_qator_id is not null;

comment on column public.t2_qator.transport_usul is
  'Material transport usuli: foiz (NULL = foiz, podval transport-% bazasida) | tkm (alohida t·km qatori) | narx_ichida (narxda) | ish (perevozka/avtovozka ishi qoplaydi; transport_ish_qator_id). tkm / narx_ichida / ish - %-bazadan chiqariladi.';
comment on column public.t2_qator.transport_ish_qator_id is
  'transport_usul = ish: materialni tashishni qoplovchi perevozka/avtovozka ish (bl) yoki resurs (rs) qatori (_t2_transport_tashish_v1 namunasiga mos). Haulage qatorining o''zi - o''ziga ishora qilishi mumkin.';

-- ===== 2. Perevozka / avtovozka ish namunasi (TS: lib/transport-yoy/tasnif.ts bilan bir xil; umumiy namuna fayli parite testida) =====
-- (a) shifr Е310/С310/Е311 (kirill/lotin); (b) t·km shifr («Т·КМ», «РАСЧЁТ Т·КМ»); (c) nom: перевозк / автовоз / perevozk / avtovozk
-- («Транспортные расходы ...» va «привозн...» podval qatorlari - EMAS: ular foiz usuli). Bo'lim (rz) hech qachon.
create or replace function public._t2_transport_tashish_v1(p_tur text, p_kod text, p_nom text) returns boolean
 language sql immutable parallel safe
 set search_path to 'public', 'pg_temp'
as $fn$
  select coalesce(p_tur, '') <> 'rz' and (
    coalesce(p_kod, '') ~* '^\s*[ЕEСC]\s*31[01](?![0-9])'
    or coalesce(p_kod, '') ~* '(^|\s)[ТT]·[КK][МM]\s*$'
    or (coalesce(p_nom, '') ~* 'перевоз|автовоз|perevozk|avtovozk' and coalesce(p_nom, '') !~* 'транспортные\s+расходы|привозн')
  );
$fn$;
revoke all on function public._t2_transport_tashish_v1(text, text, text) from public, anon, authenticated;
grant execute on function public._t2_transport_tashish_v1(text, text, text) to service_role;

-- Nom so'zlari (TS: nomSozlari): kichik harf, ё=е, harf/raqam bo'yicha bo'lish, uzunligi >= 3, ma'nosiz so'zlarsiz.
create or replace function public._t2_transport_nom_soz_v1(p_nom text) returns text[]
 language sql immutable parallel safe
 set search_path to 'public', 'pg_temp'
as $fn$
  select coalesce(array_agg(w order by o), '{}'::text[])
    from unnest(regexp_split_to_array(btrim(regexp_replace(replace(lower(coalesce(p_nom, '')), 'ё', 'е'), '[^a-zа-я0-9]+', ' ', 'g')), ' ')) with ordinality as t(w, o)
   where length(w) >= 3 and w !~ '^(для|при|тип|марка|класс)$';
$fn$;
revoke all on function public._t2_transport_nom_soz_v1(text) from public, anon, authenticated;
grant execute on function public._t2_transport_nom_soz_v1(text) to service_role;

-- Material nomining BIRINCHI mazmunli so'zi (dastlabki 3 harf) perevozka qatori nomidagi biror so'zga mos keladimi (TS: nomMos).
-- Perevozka/yuk/transport umumiy so'zlari hisobga olinmaydi. Faqat TAKLIF/ogohlantirish uchun (hech qachon hisobga ta'sir qilmaydi).
create or replace function public._t2_transport_nom_mos_v1(p_material text, p_ish text) returns boolean
 language sql immutable parallel safe
 set search_path to 'public', 'pg_temp'
as $fn$
  with k as (select (public._t2_transport_nom_soz_v1(p_material))[1] as w)
  select coalesce((select exists (select 1 from unnest(public._t2_transport_nom_soz_v1(p_ish)) x(v)
                                   where x.v !~ '^(перевоз|автовоз|автоперевоз|perevoz|avtovoz|транспорт|самосвал|автомоб|расстоян|груз)'
                                     and left(x.v, 3) = left(k.w, 3))
                     from k where k.w is not null), false);
$fn$;
revoke all on function public._t2_transport_nom_mos_v1(text, text) from public, anon, authenticated;
grant execute on function public._t2_transport_nom_mos_v1(text, text) to service_role;

-- ===== 3. Himoya trigeri (+ ish) =====
create or replace function public._t2_qator_transport_guard_v1() returns trigger
 language plpgsql
 set search_path to 'public', 'pg_temp'
as $fn$
declare
  m public.t2_qator;
  h public.t2_qator;
  v_mat_kat constant text[] := array['МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ'];
begin
  if new.transport_usul is not null and not (new.tur in ('rs', 'mat', 'ob') and new.kat = any (v_mat_kat)) then
    raise exception 'TRANSPORT_USUL_MATERIAL_EMAS: transport usuli faqat material qatoriga (tur rs/mat/ob, material kat) qo''yiladi (qator %)', new.id
      using errcode = '23514';
  end if;
  if new.transport_manba_qator_id is not null then
    if new.transport_manba_qator_id = new.id then
      raise exception 'TRANSPORT_O_ZI: t·km qatori o''ziga bog''lana olmaydi' using errcode = '23514';
    end if;
    if new.transport_usul is not null then
      raise exception 'TRANSPORT_QATOR_USUL: t·km qatorining o''zida transport usuli bo''lmaydi' using errcode = '23514';
    end if;
    select * into m from public.t2_qator where id = new.transport_manba_qator_id;
    if not found or m.obyekt_id <> new.obyekt_id then
      raise exception 'TRANSPORT_MATERIAL_BOSHQA_OBYEKT: material shu obyektda topilmadi (%)', new.transport_manba_qator_id using errcode = '23514';
    end if;
    if m.transport_manba_qator_id is not null or not (m.tur in ('rs', 'mat', 'ob') and m.kat = any (v_mat_kat)) then
      raise exception 'TRANSPORT_MATERIAL_EMAS: bog''langan qator material emas (%)', m.id using errcode = '23514';
    end if;
    if m.transport_usul is distinct from 'tkm' then
      raise exception 'TRANSPORT_USUL_TKM_EMAS: material % transport_usul = tkm bo''lishi shart (ikki marta transport xavfi)', m.id using errcode = '23514';
    end if;
  end if;
  -- (c) material tkm dan chiqsa - faol t·km qatori qolmasligi kerak (aks holda transport ham, %-baza ham olinadi).
  if tg_op = 'UPDATE' and old.transport_usul = 'tkm' and new.transport_usul is distinct from 'tkm'
     and exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = new.id and c.versiya_holat = 'faol') then
    raise exception 'TRANSPORT_TKM_QATOR_BOR: material % da faol t·km qatori bor - avval uni olib tashlang', new.id using errcode = '23514';
  end if;
  -- ish: perevozka/avtovozka ishi qoplaydi. Material bitta usulda: faol t·km qatori bilan birga bo'lmaydi; qoplovchi qator shu obyektning
  -- faol bl/rs qatori va perevozka namunasiga mos bo'lishi shart (haulage qatorining o'zi o'ziga ishora qilishi mumkin).
  if new.transport_ish_qator_id is not null then
    if new.transport_usul is distinct from 'ish' then
      raise exception 'TRANSPORT_ISH_USUL: transport_ish_qator_id faqat transport_usul = ish bilan (qator %)', new.id using errcode = '23514';
    end if;
    select * into h from public.t2_qator where id = new.transport_ish_qator_id;
    if not found or h.obyekt_id <> new.obyekt_id or h.versiya_holat <> 'faol' then
      raise exception 'TRANSPORT_ISH_YOQ: qoplovchi perevozka qatori shu obyektda faol emas (%)', new.transport_ish_qator_id using errcode = '23514';
    end if;
    if h.tur not in ('bl', 'rs') or h.transport_manba_qator_id is not null
       or not public._t2_transport_tashish_v1(h.tur, h.kod, h.nom) then
      raise exception 'TRANSPORT_ISH_EMAS: qator % perevozka/avtovozka ishi emas (shifr Е310/С310/Е311, Т·КМ yoki nomida перевозк/автовозк)', h.id using errcode = '23514';
    end if;
    if tg_op = 'UPDATE' and exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = new.id and c.versiya_holat = 'faol') then
      raise exception 'TRANSPORT_ISH_TKM_BOR: material % da faol t·km qatori bor - ish bilan birga transport ikki marta olinadi', new.id using errcode = '23514';
    end if;
  end if;
  return new;
end $fn$;

drop trigger if exists t2_qator_transport_guard_ins_trg on public.t2_qator;
create trigger t2_qator_transport_guard_ins_trg
  before insert on public.t2_qator
  for each row when (new.transport_manba_qator_id is not null or new.transport_usul is not null or new.transport_ish_qator_id is not null)
  execute function public._t2_qator_transport_guard_v1();
drop trigger if exists t2_qator_transport_guard_upd_trg on public.t2_qator;
create trigger t2_qator_transport_guard_upd_trg
  before update of transport_usul, transport_ish_qator_id, transport_manba_qator_id, obyekt_id, tur, kat on public.t2_qator
  for each row when (new.transport_manba_qator_id is not null or new.transport_usul is not null or new.transport_ish_qator_id is not null
                     or old.transport_manba_qator_id is not null or old.transport_usul is not null or old.transport_ish_qator_id is not null)
  execute function public._t2_qator_transport_guard_v1();

-- ===== 4. Podval bazasi: _t2_transport_chiqar_v1 (eski ustama yo'li) =====
create or replace function public._t2_transport_chiqar_v1(p_obyekt_id bigint)
 returns jsonb
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $fn$
  with recursive yr as (
    select y.qator_id as id from public.t2_svod_yaxlit y where y.obyekt_id = p_obyekt_id and y.faol
    union
    select q.id from public.t2_qator q join yr on q.ota_id = yr.id
  )
  select jsonb_build_object(
    'tr_ex_mat', coalesce(sum(q.summa) filter (where q.kat in ('МАТ', 'М/К', 'БЕЗСКЛАД')), 0),
    'tr_ex_kab', coalesce(sum(q.summa) filter (where q.kat = 'КАБ'), 0),
    'tr_ex_ob',  coalesce(sum(q.summa) filter (where q.kat = 'ОБ'), 0))
    from public.t2_qator q
   where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
     and q.transport_usul in ('tkm', 'narx_ichida', 'ish') and q.tur in ('rs', 'mat', 'ob')
     and public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)
     and not exists (select 1 from public.t2_qator c where c.ota_id = q.id)
     and not exists (select 1 from yr where yr.id = q.id);
$fn$;
revoke all on function public._t2_transport_chiqar_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_transport_chiqar_v1(bigint) to service_role;

-- ===== 5. Audit (bitta manba: ichki xato funksiyasi) =====
create or replace function public._t2_qator_transport_xato_v1(p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public', 'pg_temp'
as $fn$
declare v_xul jsonb; v_mat jsonb; v_xato jsonb; v_ogoh jsonb;
begin
  with m as (
    select q.id, q.kod, q.nom, q.kat, coalesce(q.transport_usul, 'foiz') as usul, q.transport_ish_qator_id as ish_id,
           public._t2_transport_tashish_v1(q.tur, q.kod, q.nom) as o_z_tashish
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
       and q.tur in ('rs', 'mat', 'ob') and q.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ')
       and q.transport_manba_qator_id is null
  ),
  tr as (
    select q.id, q.transport_manba_qator_id as m_id, q.kat, q.nom, q.summa, q.transport_zichlik, q.transport_km
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.transport_manba_qator_id is not null
  ),
  hx as (
    select q.id, q.nom
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur in ('bl', 'rs') and q.transport_manba_qator_id is null
       and public._t2_transport_tashish_v1(q.tur, q.kod, q.nom)
  ),
  mt as (
    select m.*, coalesce((select jsonb_agg(t.id order by t.id) from tr t where t.m_id = m.id), '[]'::jsonb) as tr_idlar,
           (select count(*) from tr t where t.m_id = m.id) as tr_soni
      from m
  ),
  f as (
    select 'TKM_TRANSPORT_YOQ'::text as kod, mt.id as qator_id, 'tkm materialning t·km transport qatori yo''q'::text as xabar
      from mt where mt.usul = 'tkm' and mt.tr_soni = 0
    union all
    select 'TRANSPORT_MATERIAL_YOQ', t.id, 't·km qatori faol material qatoriga bog''lanmagan (material topilmadi yoki material emas)'
      from tr t where not exists (select 1 from m where m.id = t.m_id)
    union all
    select 'TKM_VA_FOIZ', t.id, 'material ' || m.id || ' t·km bilan tashilgan, lekin usuli ' || m.usul || ' - ikki marta transport xavfi'
      from tr t join m on m.id = t.m_id where m.usul <> 'tkm'
    union all
    select 'IKKITA_TRANSPORT', mt.id, 'bitta materialga ' || mt.tr_soni || ' ta faol t·km qatori'
      from mt where mt.tr_soni > 1
    union all
    select 'TRANSPORT_KAT', t.id, 't·km qatori kategoriyasi МАШ emas'
      from tr t where t.kat is distinct from 'МАШ'
    union all
    select 'ISH_QATOR_YOQ', mt.id, 'material perevozka/avtovozka ishi bilan qoplangan (usul ish), lekin qoplovchi qator ' || coalesce(mt.ish_id::text, '?') || ' faol perevozka qatori emas'
      from mt where mt.usul = 'ish' and not exists (select 1 from hx where hx.id = mt.ish_id)
  ),
  w as (
    -- Ogohlantirish (bloklamaydi): nom o'xshashligi taxmini, F-2 tasdiqlashni to'xtatmaydi. Tuzatish: transport_belgila usul = ish.
    select 'FOIZ_VA_PEREVOZKA'::text as kod, mt.id as qator_id,
           'material ' || mt.id || ' podval transport-% bazasida, lekin perevozka/avtovozka qatori ' || (select min(hx.id) from hx where hx.id <> mt.id and public._t2_transport_nom_mos_v1(mt.nom, hx.nom))
             || ' uni qoplashi mumkin - ikki marta transport xavfi (transport_belgila usul=ish, ish_qator_id)' as xabar
      from mt
     where mt.usul = 'foiz' and not mt.o_z_tashish
       and exists (select 1 from hx where hx.id <> mt.id and public._t2_transport_nom_mos_v1(mt.nom, hx.nom))
    union all
    select 'PEREVOZKA_QATORI_FOIZ_BAZADA', mt.id, 'perevozka/avtovozka qatorining o''zi podval transport-% bazasida - transport % qaytadan olinadi (transport_belgila usul=ish, ish_qator_id = o''zi)'
      from mt where mt.usul = 'foiz' and mt.o_z_tashish
  )
  select
    jsonb_build_object('material_soni', (select count(*) from m),
                       'foiz', (select count(*) from m where usul = 'foiz'),
                       'tkm', (select count(*) from m where usul = 'tkm'),
                       'narx_ichida', (select count(*) from m where usul = 'narx_ichida'),
                       'ish', (select count(*) from m where usul = 'ish'),
                       'tkm_qator_soni', (select count(*) from tr),
                       'xato_soni', (select count(*) from f),
                       'ogoh_soni', (select count(*) from w)),
    coalesce((select jsonb_agg(jsonb_build_object('qator_id', mt.id, 'kod', mt.kod, 'nom', mt.nom, 'kat', mt.kat, 'usul', mt.usul,
                'foiz_bazada', mt.usul = 'foiz', 'tkm_qatorlar', mt.tr_idlar, 'ish_qator_id', mt.ish_id) order by mt.id)
                from mt where mt.usul <> 'foiz' or mt.tr_soni > 0), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('kod', f.kod, 'qator_id', f.qator_id, 'xabar', f.xabar) order by f.kod, f.qator_id) from f), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('kod', w.kod, 'qator_id', w.qator_id, 'xabar', w.xabar) order by w.kod, w.qator_id) from w), '[]'::jsonb)
    into v_xul, v_mat, v_xato, v_ogoh;
  return jsonb_build_object('xulosa', v_xul, 'materiallar', v_mat, 'xatolar', v_xato, 'ogohlantirishlar', v_ogoh);
end $fn$;
revoke all on function public._t2_qator_transport_xato_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_qator_transport_xato_v1(bigint) to service_role;

create or replace function public.t2_qator_transport_audit_v1(p_actor_id bigint, p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $fn$
declare v_komp bigint; v jsonb;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  v := public._t2_qator_transport_xato_v1(p_obyekt_id);
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'xulosa', v->'xulosa', 'materiallar', v->'materiallar', 'xatolar', v->'xatolar',
                            'ogohlantirishlar', v->'ogohlantirishlar');
end $fn$;
revoke all on function public.t2_qator_transport_audit_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_qator_transport_audit_v1(bigint, bigint) to service_role;

-- ===== 6. Belgilash RPC: 5 argument (p_ish_qator_id). Eski 4-argumentli funksiya olib tashlanadi (ikki ma'noli chaqiruv bo'lmasin). =====
drop function if exists public.t2_qator_transport_belgila_v1(bigint, bigint, bigint[], text);
create or replace function public.t2_qator_transport_belgila_v1(p_actor_id bigint, p_obyekt_id bigint, p_qator_idlar bigint[], p_usul text, p_ish_qator_id bigint default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_komp bigint; v_yaroqsiz bigint[]; v_tkm_bor bigint[]; v_tkm_yoq bigint[]; v_n integer; v_yangi_usul text; v_yangi_ish bigint;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi'); end if;
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'smeta.write');
  if p_usul is null or p_usul not in ('foiz', 'tkm', 'narx_ichida', 'ish') then
    return jsonb_build_object('ok', false, 'code', 'USUL_NOTOGRI', 'error', 'usul: foiz | tkm | narx_ichida | ish');
  end if;
  if p_usul = 'ish' and p_ish_qator_id is null then
    return jsonb_build_object('ok', false, 'code', 'ISH_QATOR_KERAK', 'error', 'usul=ish uchun qoplovchi perevozka/avtovozka qatori (ish_qator_id) kerak');
  end if;
  if p_usul <> 'ish' and p_ish_qator_id is not null then
    return jsonb_build_object('ok', false, 'code', 'ISH_QATOR_ORTIQCHA', 'error', 'ish_qator_id faqat usul=ish bilan');
  end if;
  if p_qator_idlar is null or coalesce(array_length(p_qator_idlar, 1), 0) = 0 or array_length(p_qator_idlar, 1) > 5000 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_IDLAR', 'error', 'qator_idlar: 1..5000 ta');
  end if;

  select coalesce(array_agg(x.id order by x.id), '{}') into v_yaroqsiz
    from unnest(p_qator_idlar) as x(id)
   where not exists (select 1 from public.t2_qator q
                      where q.id = x.id and q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
                        and q.tur in ('rs', 'mat', 'ob') and q.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ')
                        and q.transport_manba_qator_id is null);
  if coalesce(array_length(v_yaroqsiz, 1), 0) > 0 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_YARAMAYDI', 'error', 'Faol material qatori emas (yoki boshqa obyekt / t·km qatori)', 'qator_idlar', to_jsonb(v_yaroqsiz[1:50]));
  end if;

  if p_usul = 'ish' and not exists (select 1 from public.t2_qator h
                                     where h.id = p_ish_qator_id and h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol'
                                       and h.tur in ('bl', 'rs') and h.transport_manba_qator_id is null
                                       and public._t2_transport_tashish_v1(h.tur, h.kod, h.nom)) then
    return jsonb_build_object('ok', false, 'code', 'ISH_QATOR_YARAMAYDI', 'error', 'ish_qator_id faol perevozka/avtovozka qatori emas (shifr Е310/С310/Е311, Т·КМ yoki nomida перевозк/автовозк)', 'qator_idlar', to_jsonb(array[p_ish_qator_id]));
  end if;

  if p_usul <> 'tkm' then
    select coalesce(array_agg(distinct c.transport_manba_qator_id order by c.transport_manba_qator_id), '{}') into v_tkm_bor
      from public.t2_qator c where c.transport_manba_qator_id = any (p_qator_idlar) and c.versiya_holat = 'faol';
    if coalesce(array_length(v_tkm_bor, 1), 0) > 0 then
      return jsonb_build_object('ok', false, 'code', 'TKM_QATOR_BOR', 'error', 'Faol t·km qatori bor material - avval t·km qatorini olib tashlang', 'qator_idlar', to_jsonb(v_tkm_bor[1:50]));
    end if;
  end if;

  v_yangi_usul := case when p_usul = 'foiz' then null else p_usul end;
  v_yangi_ish := case when p_usul = 'ish' then p_ish_qator_id else null end;
  update public.t2_qator q set transport_usul = v_yangi_usul, transport_ish_qator_id = v_yangi_ish
   where q.id = any (p_qator_idlar) and q.obyekt_id = p_obyekt_id
     and (q.transport_usul is distinct from v_yangi_usul or q.transport_ish_qator_id is distinct from v_yangi_ish);
  get diagnostics v_n = row_count;

  if p_usul = 'tkm' then
    select coalesce(array_agg(x.id order by x.id), '{}') into v_tkm_yoq
      from unnest(p_qator_idlar) as x(id)
     where not exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = x.id and c.versiya_holat = 'faol');
  end if;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'usul', p_usul, 'ish_qator_id', p_ish_qator_id, 'qator_soni', array_length(p_qator_idlar, 1), 'ozgardi', v_n,
    'tkm_qatori_yoq_soni', coalesce(array_length(v_tkm_yoq, 1), 0), 'tkm_qatori_yoq', to_jsonb(coalesce(v_tkm_yoq[1:50], '{}')));
end $fn$;
revoke all on function public.t2_qator_transport_belgila_v1(bigint, bigint, bigint[], text, bigint) from public, anon, authenticated;
grant execute on function public.t2_qator_transport_belgila_v1(bigint, bigint, bigint[], text, bigint) to service_role;

-- ===== 7. Podval jami: _t2_summa_agg_v1 (tr_ex_* ga 'ish') =====
CREATE OR REPLACE FUNCTION public._t2_summa_agg_v1(p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[], p_dan date, p_gacha date, p_podval text, p_blok text)
 RETURNS TABLE(obyekt_id bigint, agg jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with recursive
  bolim0 as (
    select y.id, y.obyekt_id, y.qator_id, y.turi, y.kontragent_nom, y.svod_summa, y.qqs_stavka
      from public.t2_svod_yaxlit y where y.faol and y.obyekt_id = any(p_obyekt_ids)
       and (p_olchov not in ('smeta', 'smeta_joriy') or exists (select 1 from public.t2_qator qq where qq.id = y.qator_id and qq.versiya_holat = 'faol'
              and (p_olchov = 'smeta_joriy' or public.t2_qator_asl_v1(qq.change_type, qq.qoshimcha, qq.zamena))))
  ),
  yr as (
    select b.id as bolim_id, b.qator_id as id from bolim0 b
    union all
    select yr.bolim_id, q.id from public.t2_qator q join yr on q.ota_id = yr.id
  ),
  yb as (select distinct on (yr.id) yr.id, yr.bolim_id from yr order by yr.id, yr.bolim_id),
  ota as (select distinct q.ota_id as id from public.t2_qator q where q.obyekt_id = any(p_obyekt_ids) and q.ota_id is not null),
  miqdor as (
    -- Smeta (asl) — CONST: qo'shimcha/zamena qatorlari kirmaydi (egasi 2026-11-06).
    select q.id as qator_id, q.summa as s, q.hajm as h, (q.summa is null and coalesce(q.hajm, 0) <> 0) as nom, null::numeric as osh
      from public.t2_qator q
     where p_olchov = 'smeta' and q.obyekt_id = any(p_obyekt_ids) and q.versiya_holat = 'faol'
       and public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)
    union all
    -- Smeta + o'zgarishlar (hosila): asl − almashtirilgan − bajarilmadi + qo'shimcha + zamena.
    select l.qator_id, l.joriy_summa, l.joriy_hajm, (l.joriy_summa is null and coalesce(l.joriy_hajm, 0) <> 0), null::numeric
      from public._t2_smeta_qatlam_qator_v1(p_obyekt_ids) l
     where p_olchov = 'smeta_joriy'
    union all
    select h.qator_id, h.fakt_summa, h.fakt_hajm, (h.fakt_summa is null and coalesce(h.fakt_hajm, 0) <> 0),
           case when coalesce(h.f2_hajm, 0) > coalesce(h.smeta_hajm, 0) and h.smeta_narx is not null
                then (h.f2_hajm - coalesce(h.smeta_hajm, 0)) * h.smeta_narx end
      from public.t2_qator_holat h
     where p_olchov = 'fakt' and h.obyekt_id = any(p_obyekt_ids)
    union all
    select aq.qator_id, coalesce(aq.certified_amount, aq.summa), coalesce(aq.certified_quantity, aq.hajm, 0),
           (coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0), null::numeric
      from public.t2_akt a
      join public.t2_akt_qator aq on aq.akt_id = a.id
     where p_olchov in ('f2', 'f2_qoralama', 'aktlar')
       and a.obyekt_id = any(p_obyekt_ids)
       and case p_olchov
             when 'f2' then a.tur = 'f2' and a.holat = 'tasdiqlangan'
             when 'f2_qoralama' then a.tur = 'f2' and a.holat = 'qoralama'
             else a.id = any(coalesce(p_akt_ids, '{}'::bigint[])) end
       and case coalesce(p_podval, 'hammasi')
             when 'siz' then not exists (select 1 from public.t2_akt_podval ap where ap.akt_id = a.id and ap.blok = coalesce(aq.raw_snapshot->>'stornoOf', ''))
             when 'bor' then exists (select 1 from public.t2_akt_podval ap where ap.akt_id = a.id and ap.blok = coalesce(aq.raw_snapshot->>'stornoOf', '')
                                        and (p_blok is null or ap.blok = p_blok))
             else true end
       and (p_dan is null or a.oy >= p_dan)
       and (p_gacha is null or a.oy <= p_gacha)
  ),
  qm as (
    select m.qator_id, sum(m.s) as s, sum(m.h) as h, bool_or(m.nom) as nom_bor, sum(m.osh) as osh
      from miqdor m group by m.qator_id
  ),
  r as (
    select q.obyekt_id, q.id, q.tur, q.kat,
                      -- 20270123000101 (egasi: bitta dvigatel): transport usuli HAMMA o'lchovda — sayt yadrosi (f2AktBaho) bilan bir xil;
           -- t·km / narx ichida / ish (perevozka-avtovozka qoplagan) transportli material podval transport % bazasiga kirmaydi (ikki marta transport yo'q).
           q.transport_usul as tr_usul,
           coalesce(q.birlik, '') as birlik, qm.s, qm.h, qm.osh,
           (qm.nom_bor and q.tur not in ('rz', 'bl') and coalesce(q.nom, '') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ') as narxsiz,
           case when u.ustama_bor then null else b.id end as bolim_id,
           case when u.ustama_bor then null else b.turi end as turi,
           case when u.ustama_bor then null else b.kontragent_nom end as kontragent_nom
      from qm
      join public.t2_qator q on q.id = qm.qator_id and q.obyekt_id = any(p_obyekt_ids)
      left join ota on ota.id = q.id
      left join yb on yb.id = q.id
      left join bolim0 b on b.id = yb.bolim_id
      -- F2 o'lchovlarida svod bo'limi ichidagi pudratchi mehnati (ЧЕЛ/МАШ) yaxlit emas (TS: f2YaxlitdanChiqadi)
      cross join lateral (select (p_olchov in ('f2', 'f2_qoralama', 'aktlar') and b.turi = 'svod' and q.kat in ('ЧЕЛ', 'МАШ')) as ustama_bor) u
     where ota.id is null
  ),
  bs as (select r.bolim_id, sum(r.s) as s from r where r.bolim_id is not null group by r.bolim_id),
  svq as (
    select b.obyekt_id,
           sum(case when p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null then round(b.svod_summa / (1 + b.qqs_stavka / 100), 2)
                    else coalesce(bs.s, 0) end) as qqssiz,
           -- Svod summasi (QQS BILAN, yakuniy) bor bo'limlar: yadro 'qqsdan_keyin' — НДС dan keyin aynan.
           sum(b.svod_summa) filter (where p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null) as summa_qqs_bilan,
           sum(round(b.svod_summa / (1 + b.qqs_stavka / 100), 2)) filter (where p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null) as summa_qqssiz,
           count(*) filter (where p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null) as summa_soni
      from bolim0 b left join bs on bs.bolim_id = b.id
     where b.turi = 'svod'
     group by b.obyekt_id
  ),
  sub as (
    select x.obyekt_id, jsonb_agg(jsonb_build_object('kontragent', x.k, 'summa', x.summa) order by x.summa desc) as royxat
      from (select r.obyekt_id, coalesce(r.kontragent_nom, '—') as k, round(sum(r.s), 2) as summa
              from r where r.turi = 'subpudrat' group by 1, 2) x
     group by x.obyekt_id
  ),
  ag as (
    select r.obyekt_id,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'ЧЕЛ'), 0) as chel,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'МАШ'), 0) as mash,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat in ('МАТ','М/К','КАБ','БЕЗСКЛАД')), 0) as mat,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'ОБ'), 0) as ob,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'М/К'), 0) as mk,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'КАБ'), 0) as kab,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'БЕЗСКЛАД'), 0) as bez,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.tr_usul in ('tkm', 'narx_ichida', 'ish') and r.kat in ('МАТ','М/К','БЕЗСКЛАД')), 0) as tr_ex_mat,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.tr_usul in ('tkm', 'narx_ichida', 'ish') and r.kat = 'КАБ'), 0) as tr_ex_kab,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.tr_usul in ('tkm', 'narx_ichida', 'ish') and r.kat = 'ОБ'), 0) as tr_ex_ob,
      coalesce(sum(r.s) filter (where r.bolim_id is null and (r.kat is null or r.kat not in ('ЧЕЛ','МАШ','МАТ','М/К','КАБ','БЕЗСКЛАД','ОБ'))), 0) as nomalum,
      coalesce(sum(r.s) filter (where r.turi = 'svod'), 0) as svod,
      coalesce(sum(r.s) filter (where r.turi = 'subpudrat'), 0) as subpudrat,
      coalesce(sum(r.s) filter (where r.turi = 'ustamasiz'), 0) as ustamasiz,
      coalesce(sum(r.h) filter (where r.bolim_id is null and r.kat = 'ЧЕЛ' and r.birlik ~ '^(ЧЕЛ|чел|Чел)'), 0) as chel_soat,
      coalesce(sum(r.h) filter (where r.bolim_id is null and r.kat = 'МАШ' and r.birlik ~ '^(МАШ|маш|Маш)'), 0) as mash_soat,
      coalesce(sum(r.h) filter (where r.bolim_id is null and r.kat = 'МАШ' and r.birlik ~ '^(ЧЕЛ|чел|Чел)'), 0) as mashinist_soat,
      count(*) filter (where r.narxsiz) as narxsiz_soni,
      count(*) filter (where r.s is not null and r.s <> 0) as qator_soni,
      sum(r.osh) filter (where r.osh > 0) as osh,
      count(*) filter (where r.osh > 0) as osh_soni
    from r group by r.obyekt_id
  )
  select o.id,
    jsonb_build_object('chel', coalesce(ag.chel, 0), 'mash', coalesce(ag.mash, 0), 'mat', coalesce(ag.mat, 0), 'ob', coalesce(ag.ob, 0),
      'mk', coalesce(ag.mk, 0), 'kab', coalesce(ag.kab, 0), 'bez', coalesce(ag.bez, 0),
      'tr_ex_mat', coalesce(ag.tr_ex_mat, 0), 'tr_ex_kab', coalesce(ag.tr_ex_kab, 0), 'tr_ex_ob', coalesce(ag.tr_ex_ob, 0), 'nomalum', coalesce(ag.nomalum, 0),
      'svod', coalesce(ag.svod, 0), 'svod_qqssiz', coalesce(svq.qqssiz, 0), 'subpudrat', coalesce(ag.subpudrat, 0), 'ustamasiz', coalesce(ag.ustamasiz, 0),
      'svod_qqs_bilan', coalesce(svq.summa_qqs_bilan, 0), 'svod_summa_qqssiz', coalesce(svq.summa_qqssiz, 0), 'svod_summa_soni', coalesce(svq.summa_soni, 0),
      'chel_soat', coalesce(ag.chel_soat, 0), 'mash_soat', coalesce(ag.mash_soat, 0), 'mashinist_soat', coalesce(ag.mashinist_soat, 0),
      'narxsiz_soni', coalesce(ag.narxsiz_soni, 0), 'qator_soni', coalesce(ag.qator_soni, 0),
      'subpudratchilar', coalesce(sub.royxat, '[]'::jsonb))
    || case when p_olchov = 'fakt' then jsonb_build_object('smetadan_oshgan', coalesce(ag.osh, 0), 'smetadan_oshgan_soni', coalesce(ag.osh_soni, 0))
            else '{}'::jsonb end
  from unnest(p_obyekt_ids) as o(id)
  left join ag on ag.obyekt_id = o.id
  left join svq on svq.obyekt_id = o.id
  left join sub on sub.obyekt_id = o.id;
$function$;

-- ===== 8. Yoyish: ish materiallar «allaqachon», perevozka/avtovozka qatorlari material emas =====
CREATE OR REPLACE FUNCTION public.t2_qator_transport_yoy_v1(p_actor_id bigint, p_obyekt_id bigint, p_rz_id bigint, p_tkm_narx numeric, p_qatorlar jsonb, p_majburiy boolean DEFAULT false, p_yoz boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_komp bigint; g jsonb; v_guruhlar jsonb := '[]'::jsonb; v_reja jsonb := '[]'::jsonb; v_bloklangan boolean := false;
  v_kodlar text[]; v_pat text; v_z numeric; v_km numeric; v_miq numeric; v_hisob numeric; v_nom text;
  v_ids bigint[]; v_yangi int; v_bor int; v_sum_m numeric; v_sum_t numeric; v_fm numeric; v_ft numeric; v_holat text; v_sabab text;
  m public.t2_qator; v_id bigint; v_h numeric; v_s numeric; v_yaratildi int := 0; v_tol constant numeric := 0.005;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi'); end if;
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'smeta.write');
  if not exists (select 1 from public.t2_qator q where q.id = p_rz_id and q.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RZ_YOQ', 'error', 'rz_id shu obyektda topilmadi');
  end if;
  if p_tkm_narx is null or p_tkm_narx < 0 then return jsonb_build_object('ok', false, 'code', 'NARX_YOQ', 'error', 'tkm_narx (so''m / t·km) kerak'); end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) not between 1 and 500 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR', 'error', 'qatorlar: 1..500 ta element');
  end if;

  for g in select e.value from jsonb_array_elements(p_qatorlar) e loop
    v_nom := coalesce(g->>'material', '?');
    v_z := nullif(g->>'zichlik', '')::numeric; v_km := nullif(g->>'km', '')::numeric;
    v_miq := nullif(g->>'miqdor', '')::numeric; v_hisob := nullif(g->>'hisob_tkm', '')::numeric;
    v_kodlar := coalesce(array(select upper(btrim(x)) from jsonb_array_elements_text(coalesce(g->'kodlar', '[]'::jsonb)) x), '{}');
    v_pat := nullif(btrim(coalesce(g->>'nom_pattern', '')), '');
    v_ids := '{}'; v_yangi := 0; v_bor := 0; v_sum_m := 0; v_sum_t := 0; v_fm := null; v_ft := null; v_sabab := null;
    if v_z is null or v_z <= 0 or v_km is null or v_km < 0 then
      v_holat := 'xato'; v_sabab := 'zichlik (>0) va km (>=0) kerak';
    elsif cardinality(v_kodlar) = 0 and v_pat is null then
      v_holat := 'xato'; v_sabab := 'kodlar yoki nom_pattern kerak';
    else
      with recursive sub as (
        select q.id from public.t2_qator q where q.id = p_rz_id
        union all
        select c.id from public.t2_qator c join sub on c.ota_id = sub.id where c.obyekt_id = p_obyekt_id
      ), mos as (
        select q.id, q.hajm,
               (exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = q.id and c.versiya_holat = 'faol') or coalesce(q.transport_usul = 'ish', false)) as bor
          from public.t2_qator q join sub on sub.id = q.id
         where q.versiya_holat = 'faol' and q.tur in ('rs', 'mat') and q.kat in ('МАТ', 'М/К', 'БЕЗСКЛАД') and q.transport_manba_qator_id is null and not public._t2_transport_tashish_v1(q.tur, q.kod, q.nom)
           and ((cardinality(v_kodlar) > 0 and (upper(btrim(q.kod)) = any (v_kodlar) or regexp_replace(upper(btrim(q.kod)), '^[A-ZА-Я]+[-. ]*', '') = any (v_kodlar)))
                or (v_pat is not null and q.nom ilike v_pat))
      )
      select coalesce(array_agg(mos.id order by mos.id) filter (where not mos.bor and mos.hajm is not null), '{}'),
             count(*) filter (where not mos.bor and mos.hajm is not null), count(*) filter (where mos.bor),
             coalesce(sum(mos.hajm) filter (where not mos.bor and mos.hajm is not null), 0)
        into v_ids, v_yangi, v_bor, v_sum_m from mos;
      v_sum_t := v_sum_m * v_z * v_km;
      if v_miq is not null and v_miq <> 0 then v_fm := (v_sum_m - v_miq) / v_miq; end if;
      if v_hisob is not null and v_hisob <> 0 then v_ft := (v_sum_t - v_hisob) / v_hisob; end if;
      if v_yangi = 0 and v_bor = 0 then v_holat := 'topilmadi'; v_sabab := 'material qatori topilmadi (kod / nom)';
      elsif v_yangi = 0 then v_holat := 'allaqachon';
      elsif v_bor > 0 then v_holat := 'qisman'; v_sabab := 'bir qismi allaqachon tkm - qolganlari yoyiladi';
      elsif abs(coalesce(v_fm, 0)) > v_tol or abs(coalesce(v_ft, 0)) > v_tol then v_holat := 'chetlanish'; v_sabab := 'miqdor yoki t·km hisobdan 0.5% dan ortiq farq qiladi';
      else v_holat := 'tayyor'; end if;
    end if;
    if v_holat in ('xato', 'topilmadi', 'qisman', 'chetlanish') then v_bloklangan := true; end if;
    v_guruhlar := v_guruhlar || jsonb_build_array(jsonb_build_object(
      'material', v_nom, 'holat', v_holat, 'sabab', v_sabab, 'topilgan_soni', v_yangi, 'allaqachon_soni', v_bor,
      'miqdor_hisob', v_miq, 'miqdor_tizim', v_sum_m, 'farq_miqdor_foiz', trunc(v_fm * 100, 4),
      'tkm_hisob', v_hisob, 'tkm_tizim', v_sum_t, 'farq_tkm_foiz', trunc(v_ft * 100, 4),
      'farq_som', case when v_hisob is null then null else trunc((v_sum_t - v_hisob) * p_tkm_narx, 2) end));
    if v_holat in ('tayyor', 'chetlanish', 'qisman') then
      v_reja := v_reja || jsonb_build_array(jsonb_build_object('ids', to_jsonb(v_ids), 'z', v_z, 'km', v_km));
    end if;
  end loop;

  if p_yoz and v_bloklangan and not coalesce(p_majburiy, false) then
    return jsonb_build_object('ok', false, 'code', 'TASDIQ_KERAK', 'error', 'Guruhlarda farq/topilmadi bor - ko''rib chiqing, kerak bo''lsa majburiy:true',
      'bloklangan', true, 'yozildi', false, 'guruhlar', v_guruhlar);
  end if;

  if p_yoz then
    for g in select e.value from jsonb_array_elements(v_reja) e loop
      v_z := (g->>'z')::numeric; v_km := (g->>'km')::numeric;
      for v_id in select (x.value)::bigint from jsonb_array_elements_text(g->'ids') x loop
        select * into m from public.t2_qator q where q.id = v_id;
        continue when m.id is null or m.hajm is null;
        update public.t2_qator set transport_usul = 'tkm' where id = m.id;
        v_h := m.hajm * v_z * v_km; v_s := v_h * p_tkm_narx;
        insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, kat, hajm, norma, narx, summa, tartib, daraja,
                                     transport_manba_qator_id, transport_zichlik, transport_km)
          values (m.obyekt_id, m.kompaniya_id, m.ota_id, 'rs', 'Т·КМ', 'ТРАНСПОРТ: ' || m.nom, 'Т·КМ', 'МАШ', v_h,
                  case when m.norma is null then null else m.norma * v_z * v_km end, p_tkm_narx, v_s, m.tartib, m.daraja, m.id, v_z, v_km);
        update public.t2_qator p set summa = p.summa + v_s where p.id = m.ota_id and p.tur = 'bl' and p.summa is not null;
        v_yaratildi := v_yaratildi + 1;
      end loop;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'yozildi', p_yoz and (not v_bloklangan or coalesce(p_majburiy, false)),
    'bloklangan', v_bloklangan, 'yaratildi', v_yaratildi, 'guruhlar', v_guruhlar);
end $function$;

revoke all on function public.t2_qator_transport_yoy_v1(bigint, bigint, bigint, numeric, jsonb, boolean, boolean) from public, anon, authenticated;
grant execute on function public.t2_qator_transport_yoy_v1(bigint, bigint, bigint, numeric, jsonb, boolean, boolean) to service_role;
