-- 20270212011200 T2 KALENDAR REJA v1 — kalendar reja (календарный план): bog'liqliklar, ish kalendari va baza (baseline) serverda.
-- Holat: QO'LLANMAGAN (egasi qo'llaydi). Qo'llanmaguncha UI shu ma'lumotni FAQAT brauzerda saqlaydi va buni aytadi
-- (shlyuz /api/grafik funksiya yo'qligini FUNKSIYA_YOQ deb qaytaradi).
--
-- Nima saqlanadi / nima saqlanmaydi:
--  * Ishlarning o'zi SAQLANMAYDI — har safar faol smetadan tuziladi (frontend/src/lib/kalendar-reja/reja.ts).
--  * Davomiylik, brigada, smena, boshlanish — mavjud t2_grafik_sozlama (20261215500000) da, avto grafik bilan umumiy. Bu migratsiya unga tegmaydi.
--  * Yangi jadval t2_grafik_kalendar: obyekt boshiga BITTA qator, `reja` jsonb = { v:1, kalendar:{hafta,bayramlar}, boglanishlar:[{oldingi,keyingi,tur,lag}], baza, tuzildi }.
--    Hajm: 500 ish × bog'liqlik ~ 40 KB; chegara 400 KB.
--  * O'qish funksiyasi qo'shimcha ravishda razdel bo'yicha bajarilish ulushini beradi (pul emas — vazn):
--      fakt = Σ summa × min(fakt_hajm / smeta_hajm, 1) ÷ Σ summa,  akt = xuddi shu, tasdiqlangan F2 hajmi (f2_hajm) bilan.
--    Manba — mavjud _t2_fakt_olchov_v1 (yagona fakt o'lchovi). Smeta hajmi yoki summasi yo'q qatorlar vaznga kirmaydi; razdelda bunday qator qolmasa — null.
--  * Faqat service_role; actor va kompaniya a'zoligi t2_actor_kompaniya_azo_tekshir bilan; yozish rollari — mavjud grafik sozlamasi bilan bir xil.
--  * Yozish idempotent (operation_id), optimistik versiya (kutilgan_versiya), o'zgarmagan reja qayta yozilmaydi (IS DISTINCT FROM).
-- Qaytarish: .rollback.sql. Qabul: .acceptance.sql. Test: supabase/tests/kalendar-reja-pglite.mjs.
begin;
set local lock_timeout = '3s';

create table if not exists public.t2_grafik_kalendar (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  reja jsonb not null check (jsonb_typeof(reja) = 'object'),
  versiya integer not null default 1,
  operation_id uuid,
  kim bigint,
  yangilandi timestamptz not null default now(),
  constraint t2_grafik_kalendar_uq unique (obyekt_id)
);
create index if not exists t2_grafik_kalendar_komp_idx on public.t2_grafik_kalendar (kompaniya_id);
alter table public.t2_grafik_kalendar enable row level security;
revoke all on table public.t2_grafik_kalendar from public, anon, authenticated;

-- Reja tuzilishini tekshiradi (frontend qoralamaTekshir bilan bir xil qoidalar). Xato bo'lsa — kod, to'g'ri bo'lsa — null.
create or replace function public._t2_grafik_kalendar_tekshir_v1(p jsonb) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare e jsonb; k jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return 'REJA_NOTOGRI'; end if;
  if length(p::text) > 400000 then return 'REJA_KATTA'; end if;
  if coalesce(p ->> 'v', '') <> '1' then return 'REJA_VERSIYA'; end if;
  if coalesce(p ->> 'tuzildi', '') !~ '^\d{4}-\d{2}-\d{2}$' then return 'REJA_NOTOGRI'; end if;
  k := p -> 'kalendar';
  if k is null or jsonb_typeof(k) <> 'object' or coalesce(k ->> 'hafta', '') not in ('5', '6') then return 'KALENDAR_NOTOGRI'; end if;
  if jsonb_typeof(k -> 'bayramlar') is distinct from 'array' or jsonb_array_length(k -> 'bayramlar') > 400 then return 'KALENDAR_NOTOGRI'; end if;
  for e in select value from jsonb_array_elements(k -> 'bayramlar') loop
    if jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then return 'KALENDAR_NOTOGRI'; end if;
  end loop;
  if jsonb_typeof(p -> 'boglanishlar') is distinct from 'array' or jsonb_array_length(p -> 'boglanishlar') > 5000 then return 'BOG_NOTOGRI'; end if;
  for e in select value from jsonb_array_elements(p -> 'boglanishlar') loop
    if jsonb_typeof(e) <> 'object'
       or coalesce(e ->> 'oldingi', '') !~ '^[1-9][0-9]{0,17}$' or coalesce(e ->> 'keyingi', '') !~ '^[1-9][0-9]{0,17}$'
       or (e ->> 'oldingi') = (e ->> 'keyingi')
       or coalesce(e ->> 'tur', '') not in ('FS', 'SS', 'FF')
       or coalesce(e ->> 'lag', '') !~ '^-?[0-9]{1,4}$' or abs((e ->> 'lag')::integer) > 3650 then
      return 'BOG_NOTOGRI';
    end if;
  end loop;
  if p ? 'baza' and jsonb_typeof(p -> 'baza') not in ('null', 'object') then return 'BAZA_NOTOGRI'; end if;
  return null;
end $$;

-- Razdel bo'yicha bajarilish ulushi (vazn; pul emas). versiya: faqat faol smeta.
create or replace function public._t2_grafik_kalendar_ulush_v1(p_obyekt_id bigint) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  with recursive
  rz as (select q.id from public.t2_qator q where q.obyekt_id = p_obyekt_id and q.tur = 'rz' and q.versiya_holat = 'faol'),
  ch as (select distinct c.ota_id from public.t2_qator c where c.obyekt_id = p_obyekt_id and c.ota_id is not null and c.versiya_holat = 'faol'),
  sub(rz_id, qid) as (
    select rz.id, rz.id from rz
    union all
    select s.rz_id, c.id from sub s
      join public.t2_qator c on c.ota_id = s.qid and c.obyekt_id = p_obyekt_id and c.tur <> 'rz' and c.versiya_holat = 'faol'),
  leaf as (
    select s.rz_id, q.id, q.summa from sub s join public.t2_qator q on q.id = s.qid
      left join ch on ch.ota_id = q.id
     where q.tur <> 'rz' and ch.ota_id is null and public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)),
  h as (
    select l.rz_id, l.summa,
           least(greatest(coalesce(f.fakt_hajm, 0) / f.smeta_hajm, 0), 1) as fu,
           least(greatest(coalesce(f.f2_hajm, 0) / f.smeta_hajm, 0), 1) as au
      from leaf l join public._t2_fakt_olchov_v1(array[p_obyekt_id]) f on f.qator_id = l.id
     where l.summa > 0 and f.smeta_hajm > 0)
  select coalesce(jsonb_agg(jsonb_build_object('razdel_id', x.rz_id, 'fakt', x.fakt, 'akt', x.akt) order by x.rz_id), '[]'::jsonb)
    from (select h.rz_id, round(sum(h.summa * h.fu) / sum(h.summa), 6) as fakt, round(sum(h.summa * h.au) / sum(h.summa), 6) as akt
            from h group by h.rz_id) x
$$;

create or replace function public.t2_grafik_kalendar_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_grafik_kalendar;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_obyekt_id is null or p_obyekt_id <= 0
     or not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    raise exception 'obyekt bu kompaniyaniki emas' using errcode = '22023';
  end if;
  select * into r from public.t2_grafik_kalendar g where g.obyekt_id = p_obyekt_id;
  return jsonb_build_object('ok', true, 'reja', r.reja, 'versiya', r.versiya, 'yangilandi', r.yangilandi,
    'ulush', public._t2_grafik_kalendar_ulush_v1(p_obyekt_id));
end $$;

create or replace function public.t2_grafik_kalendar_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_reja jsonb, p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_xato text; r public.t2_grafik_kalendar; v_begona integer;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if coalesce(v_rol, '') not in ('superadmin', 'boss', 'admin', 'pto', 'prorab') then
    raise exception 'GRAFIK_RUXSAT_YOQ' using errcode = '42501';
  end if;
  if p_obyekt_id is null or not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    raise exception 'obyekt bu kompaniyaniki emas' using errcode = '22023';
  end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_xato := public._t2_grafik_kalendar_tekshir_v1(p_reja);
  if v_xato is not null then return jsonb_build_object('ok', false, 'code', v_xato); end if;

  -- versiya: texnik — bog'liqlikdagi id lar shu obyektning razdellari ekanini tekshiradi (smeta qiymati o'qilmaydi).
  select count(*) into v_begona
    from (select (e ->> 'oldingi')::bigint as id from jsonb_array_elements(p_reja -> 'boglanishlar') e
          union select (e ->> 'keyingi')::bigint from jsonb_array_elements(p_reja -> 'boglanishlar') e) x
   where not exists (select 1 from public.t2_qator q where q.id = x.id and q.obyekt_id = p_obyekt_id and q.tur = 'rz');
  if v_begona > 0 then return jsonb_build_object('ok', false, 'code', 'BOG_BEGONA', 'soni', v_begona); end if;

  select * into r from public.t2_grafik_kalendar g where g.obyekt_id = p_obyekt_id for update;
  if found and r.operation_id = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'versiya', r.versiya); end if;
  if found and p_kutilgan_versiya is distinct from r.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', r.versiya); end if;
  if found and r.reja is not distinct from p_reja then return jsonb_build_object('ok', true, 'ozgarmadi', true, 'versiya', r.versiya); end if;

  if not found then
    insert into public.t2_grafik_kalendar (kompaniya_id, obyekt_id, reja, operation_id, kim)
    values (p_kompaniya_id, p_obyekt_id, p_reja, p_operation_id, p_actor_id)
    returning * into r;
  else
    update public.t2_grafik_kalendar
       set reja = p_reja, versiya = versiya + 1, operation_id = p_operation_id, kim = p_actor_id, yangilandi = now()
     where obyekt_id = p_obyekt_id
    returning * into r;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'grafik_kalendar_saqla', 'grafik', p_obyekt_id,
    format('bog=%s baza=%s op=%s', jsonb_array_length(p_reja -> 'boglanishlar'), (p_reja -> 'baza') is not null and jsonb_typeof(p_reja -> 'baza') = 'object', p_operation_id),
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'versiya', r.versiya);
end $$;

revoke all on function public._t2_grafik_kalendar_tekshir_v1(jsonb) from public, anon, authenticated;
revoke all on function public._t2_grafik_kalendar_ulush_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_grafik_kalendar_ol_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_grafik_kalendar_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) from public, anon, authenticated;
grant execute on function public.t2_grafik_kalendar_ol_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_grafik_kalendar_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) to service_role;

comment on function public.t2_grafik_kalendar_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) is
  'Kalendar reja (bog''liqlik, kalendar, baza) saqlash. versiya: texnik - razdel id larini tekshiradi, smeta qiymati o''qilmaydi. Idempotent: operation_id.';
comment on function public._t2_grafik_kalendar_ulush_v1(bigint) is 'Razdel bajarilish ulushi (vazn): _t2_fakt_olchov_v1 hajmlari, faqat faol smeta.';

commit;
