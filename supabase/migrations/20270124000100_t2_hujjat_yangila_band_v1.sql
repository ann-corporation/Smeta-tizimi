-- Hujjat navbati: vaqt tugaganda boshlanmagan ishlarni band qilmaslik, tanlovni hurmat qilish,
-- eskirgan ishning yakunini rad etish. Oldingi RPC lar avvalgi reliz uchun saqlanadi.
create index if not exists t2_hujjat_yangila_navbat_muddati_idx
  on public.t2_hujjat_yangila_navbat (keyingi_vaqt, id)
  where holat = 'kutmoqda' or (holat = 'xato' and oxirgi_xato = 'VAQT_BUDJETI');
create index if not exists t2_hujjat_yangila_navbat_band_idx
  on public.t2_hujjat_yangila_navbat (boshlandi, id)
  where holat = 'ishlanmoqda';

create or replace function public.t2_hujjat_yangila_ol_v3(
  p_kompaniya bigint default null, p_turlar text[] default null, p_tanlov jsonb default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  v_qator jsonb;
  v_band_soni integer;
  v_band_kompaniyalar bigint[];
  v_band_muddati timestamptz := now() - interval '15 minutes';
begin
  if p_tanlov is not null and
     (p_kompaniya is null or jsonb_typeof(p_tanlov) is distinct from 'array') then
    return jsonb_build_object('ok', false, 'code', 'TANLOV_NOTOGRI');
  end if;

  -- Qisqa tranzaksiya qulfi: parallel ishlovchilar bir xil bo'sh quvvatni hisoblamaydi.
  if not pg_try_advisory_xact_lock(hashtextextended('t2_hujjat_yangila_ol_v3', 0)) then
    return jsonb_build_object('ok', true, 'qator', null, 'band', true);
  end if;
  select coalesce(sum(k.soni), 0), coalesce(array_agg(k.kompaniya_id) filter (where k.soni >= 2), '{}')
    into v_band_soni, v_band_kompaniyalar
    from (select kompaniya_id, count(*) as soni from public.t2_hujjat_yangila_navbat
           where holat = 'ishlanmoqda' and boshlandi >= v_band_muddati group by kompaniya_id) k;
  if v_band_soni >= 8 or p_kompaniya = any(v_band_kompaniyalar) then
    return jsonb_build_object('ok', true, 'qator', null, 'band', true);
  end if;

  -- Har chaqiruvga cheklangan tiklash. Boshqa ishlovchi band qilgan satr kutilmaydi.
  with eskilar as (
    select n.id from public.t2_hujjat_yangila_navbat n
     where n.holat = 'ishlanmoqda' and (n.boshlandi is null or n.boshlandi < v_band_muddati)
       and (p_kompaniya is null or n.kompaniya_id = p_kompaniya)
       and (p_turlar is null or n.tur = any(p_turlar))
       and (p_tanlov is null or p_tanlov @> jsonb_build_array(jsonb_build_object('tur', n.tur, 'manba_id', n.manba_id)))
     order by n.boshlandi, n.id limit 32 for update skip locked
  )
  update public.t2_hujjat_yangila_navbat n
     set holat = case when n.urinish >= 6 and not n.qayta then 'xato' else 'kutmoqda' end,
         keyingi_vaqt = case when n.qayta then now()
                             else now() + make_interval(mins => least(power(2, least(n.urinish, 6))::int, 60)) end,
         urinish = case when n.qayta then 0 else n.urinish end,
         oxirgi_xato = 'FON_UZILDI',
         qayta = false, boshlandi = null
    from eskilar where eskilar.id = n.id;

  with tanlangan as (
    select n.id from public.t2_hujjat_yangila_navbat n
     where ((n.holat = 'kutmoqda' and n.keyingi_vaqt <= now())
         or (n.holat = 'xato' and n.oxirgi_xato = 'VAQT_BUDJETI'))
       and n.tur <> '_backfill'
       and (p_kompaniya is null or n.kompaniya_id = p_kompaniya)
       and n.kompaniya_id <> all(v_band_kompaniyalar)
       and (p_turlar is null or n.tur = any(p_turlar))
       and (p_tanlov is null or p_tanlov @> jsonb_build_array(jsonb_build_object('tur', n.tur, 'manba_id', n.manba_id)))
     order by n.keyingi_vaqt, n.id limit 1 for update skip locked
  ), band as (
    update public.t2_hujjat_yangila_navbat n
       set holat = 'ishlanmoqda', boshlandi = clock_timestamp(), qayta = false,
           -- Eski ishlovchi ishlanmagan hujjatlarga yozgan xato. Qayta tiklash bitta qator bilan cheklanadi.
           urinish = case when n.oxirgi_xato = 'VAQT_BUDJETI' then 1 else n.urinish + 1 end,
           oxirgi_xato = nullif(n.oxirgi_xato, 'VAQT_BUDJETI')
      from tanlangan where tanlangan.id = n.id
      returning n.id, n.tur, n.manba_id, n.kompaniya_id, n.obyekt_id, n.urinish, n.boshlandi
  )
  select to_jsonb(band) || jsonb_build_object('aktor_id', public._t2_hujjat_yangila_aktor_v1(band.kompaniya_id))
    into v_qator from band;
  return jsonb_build_object('ok', true, 'qator', v_qator, 'band', v_qator is null and v_band_soni > 0);
end $fn$;

create or replace function public.t2_hujjat_yangila_tugat_v2(
  p_id bigint, p_boshlandi timestamptz, p_natija text, p_xato text, p_versiya integer
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $fn$
declare v_qayta boolean;
begin
  if p_natija = 'ok' and (p_versiya is null or p_versiya < 1) then
    return jsonb_build_object('ok', false, 'code', 'FAYL_VERSIYASI_YOQ');
  end if;
  select n.qayta into v_qayta from public.t2_hujjat_yangila_navbat n
   where n.id = p_id and n.holat = 'ishlanmoqda' and n.boshlandi = p_boshlandi for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BAND_ESKIRGAN'); end if;

  -- Yangi tahrir avvalgi (xato bergan) hujjatning urinishlarini meros olmaydi.
  if v_qayta and p_natija = 'xato' then
    update public.t2_hujjat_yangila_navbat
       set holat = 'kutmoqda', qayta = false, urinish = 0, boshlandi = null,
           keyingi_vaqt = now() + interval '2 minutes', oxirgi_xato = left(p_xato, 300)
     where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  return public.t2_hujjat_yangila_tugat_v1(p_id, p_natija, p_xato, p_versiya);
end $fn$;

-- Eski F-2 hujjatlari navbatga kichik partiyalarda qo'shiladi.
create or replace function public.t2_hujjat_yangila_backfill_v2(p_oy integer default 3, p_limit integer default 24)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_tanlandi integer;
  v_qoshildi integer;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('t2_hujjat_yangila_backfill_v2', 0)) then
    return jsonb_build_object('ok', true, 'davomi_bor', true, 'qoshildi', 0);
  end if;
  if exists (select 1 from public.t2_hujjat_yangila_navbat where tur = '_backfill' and manba_id = 0) then
    return jsonb_build_object('ok', true, 'allaqachon', true, 'qoshildi', 0, 'davomi_bor', false);
  end if;

  with nomzod as materialized (
    select a.id, a.kompaniya_id, a.obyekt_id, a.oy from public.t2_akt a
     where a.tur = 'f2' and a.holat <> 'bekor' and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded')
       and a.oy >= (date_trunc('month', now()) - make_interval(months => greatest(coalesce(p_oy, 3), 1)))::date
       and not public._t2_f2_taxminiy_v1(a.raqam, a.izoh)
       and not exists (select 1 from public.t2_hujjat_yangila_navbat n where n.tur = 'f2' and n.manba_id = a.id)
     order by a.oy desc, a.id limit v_limit
  ), yozildi as (
    insert into public.t2_hujjat_yangila_navbat (kompaniya_id, tur, manba_id, obyekt_id, keyingi_vaqt)
    select n.kompaniya_id, 'f2', n.id, n.obyekt_id,
           now() + make_interval(secs => (row_number() over (order by n.oy desc, n.id) * 5)::integer)
      from nomzod n
    on conflict (tur, manba_id) do nothing returning 1
  )
  select (select count(*) from nomzod), (select count(*) from yozildi) into v_tanlandi, v_qoshildi;

  if v_tanlandi < v_limit then
    insert into public.t2_hujjat_yangila_navbat (kompaniya_id, tur, manba_id, holat)
    values (0, '_backfill', 0, 'tayyor') on conflict (tur, manba_id) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'qoshildi', v_qoshildi, 'davomi_bor', v_tanlandi = v_limit);
end $fn$;

-- Tayyor F-2 yo'li: reestr/hisobni ochmaydi. Akt va Disk ruxsatlari o'z RPC larida tekshiriladi.
create or replace function public.t2_hujjat_tayyor_ol_v2(p_actor bigint, p_kompaniya bigint, p_obyekt bigint, p_akt_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  v_fayl jsonb;
  v_yukla jsonb;
  v_akt record;
begin
  select a.id, a.raqam, a.oy, o.nom as obyekt into v_akt
    from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id and o.kompaniya_id = a.kompaniya_id
    where a.id = p_akt_id and a.tur = 'f2' and a.kompaniya_id = p_kompaniya and a.obyekt_id = p_obyekt
      and a.holat <> 'bekor' and coalesce(a.raqam, '') !~* '(taxminiy|prorab)';
  if not found then return jsonb_build_object('ok', true, 'topildi', false); end if;

  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya, p_actor);
  perform public.t2_require_permission_v2(p_kompaniya, p_actor, 'f2.read');
  v_fayl := public.t2_hujjat_tayyor_ol_v1(p_actor, p_kompaniya, p_akt_id);
  if v_fayl->>'ok' is distinct from 'true' then return v_fayl; end if;
  if v_fayl->>'fayl_id' is null or v_fayl->>'versiya' is null or v_fayl->>'eskirgan' = 'true'
     or v_fayl->>'navbat_holat' in ('kutmoqda', 'ishlanmoqda', 'xato', 'otkazildi', 'tekshirilmadi') then
    return jsonb_build_object('ok', true, 'topildi', false);
  end if;

  v_yukla := public.t2_hm_yuklab_v1(p_actor, (v_fayl->>'fayl_id')::bigint, (v_fayl->>'versiya')::integer);
  if v_yukla->>'ok' is distinct from 'true' then return v_yukla; end if;
  return v_yukla || jsonb_build_object('topildi', true, 'akt', to_jsonb(v_akt), 'versiya', v_fayl->'versiya', 'yangilandi', v_fayl->'yangilandi');
end $fn$;

revoke all on function public.t2_hujjat_yangila_ol_v3(bigint, text[], jsonb) from public, anon, authenticated;
revoke all on function public.t2_hujjat_yangila_tugat_v2(bigint, timestamptz, text, text, integer) from public, anon, authenticated;
revoke all on function public.t2_hujjat_yangila_backfill_v2(integer, integer) from public, anon, authenticated;
revoke all on function public.t2_hujjat_tayyor_ol_v2(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_hujjat_yangila_ol_v3(bigint, text[], jsonb) to service_role;
grant execute on function public.t2_hujjat_yangila_tugat_v2(bigint, timestamptz, text, text, integer) to service_role;
grant execute on function public.t2_hujjat_yangila_backfill_v2(integer, integer) to service_role;
grant execute on function public.t2_hujjat_tayyor_ol_v2(bigint, bigint, bigint, bigint) to service_role;
