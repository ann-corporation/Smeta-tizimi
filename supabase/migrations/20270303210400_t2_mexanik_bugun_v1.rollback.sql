-- Qaytarish: 20270303210400_t2_mexanik_bugun_v1. Uch mavjud funksiya oldingi matniga qaytadi (20261123000000 va 20270212004990).
-- DIQQAT: t2_tr_mashina_holat (ta'mir sababi va sanasi) o'chadi. Varaq va soatlar t2_tr_reys da qoladi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_transport_mexanik_v1(bigint, bigint);
drop function if exists public.t2_tr_varaq_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_tr_mashina_holat_v1(bigint, bigint, uuid, jsonb);
do $rb$ declare x record; d text; begin
  for x in select * from (values ('public.t2_tr_mashina_saqla_v1(bigint,bigint,uuid,jsonb)', 'mashina'), ('public.t2_tr_haydovchi_saqla_v1(bigint,bigint,uuid,jsonb)', 'haydovchi')) v(imzo, nima) loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    execute replace(d, format($s$
  p_data := public._t2_tr_pul_saqla_v1(p_kompaniya_id, p_actor_id, p_data, '%s');$s$, x.nima), '');
  end loop;
end $rb$;
drop function if exists public._t2_tr_pul_saqla_v1(bigint, bigint, jsonb, text);
alter table public.t2_tr_reys drop column if exists varaq;
drop table if exists public.t2_tr_mashina_holat;
drop index if exists public.t2_texnika_ijara_mashina_idx;

create or replace function public.t2_transport_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_dan date; v_gacha date; v_disp boolean; v_res jsonb; v_id bigint; v_hol text; v_lim int;
  v_kunlar int;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_disp := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.dispatch');
  if p_bolim = 'bugun' then
    if not (v_disp or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.trip') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read')) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  elsif not (v_disp or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'machinery.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  v_dan := coalesce(public._t2_tr_sana(coalesce(p_filtr, '{}'::jsonb), 'dan'), date_trunc('month', current_date)::date);
  v_gacha := coalesce(public._t2_tr_sana(coalesce(p_filtr, '{}'::jsonb), 'gacha'), current_date);
  p_filtr := coalesce(p_filtr, '{}'::jsonb);

  if p_bolim = 'park' then
    return jsonb_build_object('ok', true, 'bolim', 'park',
      'mashinalar', coalesce((select jsonb_agg(to_jsonb(m) order by m.nomi) from public.t2_tr_mashina m where m.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'haydovchilar', coalesce((select jsonb_agg(to_jsonb(h) order by h.ism) from public.t2_tr_haydovchi h where h.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'hujjatlar', coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('qolgan_kun', d.muddat - current_date,
          'signal', case when d.muddat < current_date then 'otgan' when d.muddat - current_date <= 30 then 'yaqin' else 'ok' end) order by d.muddat)
          from public.t2_tr_hujjat d where d.kompaniya_id = p_kompaniya_id and d.holat = 'faol'), '[]'::jsonb));
  elsif p_bolim = 'sozlama' then
    return jsonb_build_object('ok', true, 'bolim', 'sozlama',
      'tariflar', coalesce((select jsonb_agg(to_jsonb(t) order by t.nom) from public.t2_tr_tarif t where t.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'yoqilgi_narxlari', coalesce((select jsonb_agg(to_jsonb(n) order by n.yoqilgi_turi, n.sana desc) from (select * from public.t2_tr_yoqilgi_narx where kompaniya_id = p_kompaniya_id order by sana desc limit 200) n), '[]'::jsonb));
  elsif p_bolim = 'joylar' then
    return jsonb_build_object('ok', true, 'bolim', 'joylar',
      'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'lat', o.lat, 'lng', o.lng) order by o.nom) from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
  elsif p_bolim in ('reyslar', 'bugun', 'reys') then
    v_lim := least(greatest(coalesce(public._t2_tr_son(p_filtr, 'limit')::int, 300), 1), 500);
    v_id := public._t2_tr_son(p_filtr, 'id')::bigint; v_hol := public._t2_tr_matn(p_filtr, 'holat', 12);
    if p_bolim = 'bugun' then v_dan := coalesce(public._t2_tr_sana(p_filtr, 'sana'), current_date); v_gacha := v_dan; end if;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'reyslar', coalesce((
      select jsonb_agg(x order by x.sana desc, x.id desc) from (
        select r.id, r.raqam, r.holat, r.sana, r.versiya, r.mashina_id, m.nomi as mashina_nomi, m.davlat_raqami, r.haydovchi_id, h.ism as haydovchi_ism, r.buyurtmachi_turi, r.kontragent_id, r.mijoz_nom,
          r.talab_turi, r.talab_ref, r.tarif_id, r.reja_km, r.reja_daqiqa, r.marshrut_manba, r.km_boshi, r.km_oxiri, r.moto_boshi, r.moto_oxiri, r.fakt_km, r.bosh_km, r.ish_soat, r.boshlandi, r.tugadi,
          r.kutish_daqiqa, r.yoqilgi_sarfi_l, r.yoqilgi_quyildi_l, r.yoqilgi_narx_fakt, r.norma_koef, r.yol_haqi, r.boshqa_xarajat, r.boshqa_izoh, r.narx_qqs_siz, r.qqs_foiz, r.bekor_sabab, r.izoh,
          case when r.holat = 'yopildi' then r.tannarx when r.holat in ('yetkazildi', 'yolda', 'reja') then public._t2_tr_tannarx_v1(r.id) else null end as tannarx,
          coalesce((select jsonb_agg(to_jsonb(b) - 'reys_id' - 'kompaniya_id' order by b.tartib) from public.t2_tr_bekat b where b.reys_id = r.id), '[]'::jsonb) as bekatlar,
          coalesce((select jsonb_agg(to_jsonb(y) - 'reys_id' - 'kompaniya_id' order by y.id) from public.t2_tr_yuk y where y.reys_id = r.id), '[]'::jsonb) as yuklar,
          coalesce((select jsonb_agg(to_jsonb(q) - 'reys_id' - 'kompaniya_id' order by q.obyekt_id) from public.t2_tr_taqsim q where q.reys_id = r.id), '[]'::jsonb) as taqsimot
        from public.t2_tr_reys r join public.t2_tr_mashina m on m.id = r.mashina_id left join public.t2_tr_haydovchi h on h.id = r.haydovchi_id
        where r.kompaniya_id = p_kompaniya_id and (v_id is null or r.id = v_id) and r.sana between case when v_id is null then v_dan else date '1900-01-01' end and case when v_id is null then v_gacha else date '2999-12-31' end
          and (v_hol is null or r.holat = v_hol)
          and (public._t2_tr_son(p_filtr, 'mashina_id') is null or r.mashina_id = public._t2_tr_son(p_filtr, 'mashina_id')::bigint)
          and (public._t2_tr_son(p_filtr, 'haydovchi_id') is null or r.haydovchi_id = public._t2_tr_son(p_filtr, 'haydovchi_id')::bigint)
          and (p_bolim <> 'bugun' or v_disp or h.foydalanuvchi_id = p_actor_id)
        order by r.sana desc, r.id desc limit v_lim) x), '[]'::jsonb));
  elsif p_bolim = 'kpi' then
    v_kunlar := greatest(1, (v_gacha - v_dan) + 1);
    with t as (
      select r.*, m.nomi as mashina_nomi, h.ism as haydovchi_ism,
        case when r.holat = 'yopildi' then r.tannarx else public._t2_tr_tannarx_v1(r.id) end as tn,
        (select sum(ogirlik_t) from public.t2_tr_yuk y where y.reys_id = r.id) as yuk_t,
        (select nom from public.t2_tr_bekat b where b.reys_id = r.id order by tartib limit 1) as dan_nom,
        (select nom from public.t2_tr_bekat b where b.reys_id = r.id order by tartib desc limit 1) as gacha_nom
      from public.t2_tr_reys r join public.t2_tr_mashina m on m.id = r.mashina_id left join public.t2_tr_haydovchi h on h.id = r.haydovchi_id
      where r.kompaniya_id = p_kompaniya_id and r.sana between v_dan and v_gacha and r.holat in ('yetkazildi', 'yopildi')
    ), s as (
      select t.*, (tn ->> 'km')::numeric as km, (tn ->> 'jami')::numeric as jami, (tn ->> 'toliq')::boolean as toliq,
        (tn -> 'yoqilgi' ->> 'ogish_foiz')::numeric as ogish, (tn -> 'yoqilgi' ->> 'norma_l')::numeric as norma_l, (tn -> 'yoqilgi' ->> 'fakt_l')::numeric as fakt_l,
        case when yuk_t is not null and (tn ->> 'km') is not null then yuk_t * (tn ->> 'km')::numeric end as tonna_km
      from t
    ), agg as (
      select 'jami'::text as guruh, null::text as kalit, null::text as nom, count(*) as reys, sum(km) as km, sum(bosh_km) filter (where km is not null and bosh_km is not null) as bosh_km,
        sum(km) filter (where bosh_km is not null) as km_bosh_bilan, sum(jami) as xarajat, sum(narx_qqs_siz) as daromad_qqs_siz,
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null) as daromad_qqs_bilan,
        sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null) as foyda,
        sum(jami) filter (where narx_qqs_siz is not null) as xarajat_daromadli, sum(tonna_km) as tonna_km, sum(jami) filter (where tonna_km is not null) as xarajat_tonna_km,
        sum(fakt_l) filter (where fakt_l is not null and norma_l is not null) as fakt_l, sum(norma_l) filter (where fakt_l is not null and norma_l is not null) as norma_l,
        count(*) filter (where not coalesce(toliq, false)) as toliq_emas, count(*) filter (where narx_qqs_siz is null) as narxsiz, sum(yuk_t) as yuk_t
      from s
      union all
      select 'mashina', mashina_id::text, max(mashina_nomi), count(*), sum(km), sum(bosh_km) filter (where km is not null and bosh_km is not null), sum(km) filter (where bosh_km is not null), sum(jami), sum(narx_qqs_siz),
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null), sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null), sum(jami) filter (where narx_qqs_siz is not null),
        sum(tonna_km), sum(jami) filter (where tonna_km is not null), sum(fakt_l) filter (where fakt_l is not null and norma_l is not null), sum(norma_l) filter (where fakt_l is not null and norma_l is not null),
        count(*) filter (where not coalesce(toliq, false)), count(*) filter (where narx_qqs_siz is null), sum(yuk_t)
      from s group by mashina_id
      union all
      select 'haydovchi', haydovchi_id::text, max(haydovchi_ism), count(*), sum(km), sum(bosh_km) filter (where km is not null and bosh_km is not null), sum(km) filter (where bosh_km is not null), sum(jami), sum(narx_qqs_siz),
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null), sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null), sum(jami) filter (where narx_qqs_siz is not null),
        sum(tonna_km), sum(jami) filter (where tonna_km is not null), sum(fakt_l) filter (where fakt_l is not null and norma_l is not null), sum(norma_l) filter (where fakt_l is not null and norma_l is not null),
        count(*) filter (where not coalesce(toliq, false)), count(*) filter (where narx_qqs_siz is null), sum(yuk_t)
      from s where haydovchi_id is not null group by haydovchi_id
      union all
      select 'marshrut', coalesce(dan_nom, '?') || ' → ' || coalesce(gacha_nom, '?'), coalesce(dan_nom, '?') || ' → ' || coalesce(gacha_nom, '?'), count(*), sum(km), sum(bosh_km) filter (where km is not null and bosh_km is not null), sum(km) filter (where bosh_km is not null), sum(jami), sum(narx_qqs_siz),
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null), sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null), sum(jami) filter (where narx_qqs_siz is not null),
        sum(tonna_km), sum(jami) filter (where tonna_km is not null), sum(fakt_l) filter (where fakt_l is not null and norma_l is not null), sum(norma_l) filter (where fakt_l is not null and norma_l is not null),
        count(*) filter (where not coalesce(toliq, false)), count(*) filter (where narx_qqs_siz is null), sum(yuk_t)
      from s group by dan_nom, gacha_nom
    )
    select jsonb_build_object('ok', true, 'bolim', 'kpi', 'dan', v_dan, 'gacha', v_gacha, 'kunlar', v_kunlar,
      'qqs_izoh', 'Xarajat — ichki tannarx QQS siz; daromad QQS siz va QQS bilan alohida. Noma''lum — null (kiritilmagan).',
      'qatorlar', coalesce(jsonb_agg(jsonb_build_object('guruh', guruh, 'kalit', kalit, 'nom', nom, 'reys', reys, 'km', km, 'bosh_km', bosh_km, 'km_bosh_bilan', km_bosh_bilan,
        'xarajat', xarajat, 'daromad_qqs_siz', daromad_qqs_siz, 'daromad_qqs_bilan', round(daromad_qqs_bilan, 2), 'foyda', foyda, 'xarajat_daromadli', xarajat_daromadli,
        'tonna_km', tonna_km, 'xarajat_tonna_km', xarajat_tonna_km, 'fakt_l', fakt_l, 'norma_l', norma_l, 'yuk_t', yuk_t, 'toliq_emas', toliq_emas, 'narxsiz', narxsiz)), '[]'::jsonb))
    into v_res from agg;
    -- Mashina bandligi: reys bo'lgan kunlar / davr kunlari (faol mashinalar uchun).
    v_res := v_res || jsonb_build_object(
      'bandlik', coalesce((select jsonb_agg(jsonb_build_object('mashina_id', m.id, 'nom', m.nomi, 'band_kun', coalesce(k.kun, 0), 'foiz', round(coalesce(k.kun, 0)::numeric / v_kunlar * 100, 1)) order by m.nomi)
          from public.t2_tr_mashina m left join (select mashina_id, count(distinct sana) as kun from public.t2_tr_reys where kompaniya_id = p_kompaniya_id and sana between v_dan and v_gacha and holat in ('yolda', 'yetkazildi', 'yopildi') group by mashina_id) k on k.mashina_id = m.id
          where m.kompaniya_id = p_kompaniya_id and m.holat = 'faol'), '[]'::jsonb),
      'holatlar', coalesce((select jsonb_object_agg(holat, soni) from (select holat, count(*) as soni from public.t2_tr_reys where kompaniya_id = p_kompaniya_id and sana between v_dan and v_gacha group by holat) z), '{}'::jsonb),
      'hujjat_signal', jsonb_build_object(
        'otgan', (select count(*) from public.t2_tr_hujjat where kompaniya_id = p_kompaniya_id and holat = 'faol' and muddat < current_date),
        'yaqin', (select count(*) from public.t2_tr_hujjat where kompaniya_id = p_kompaniya_id and holat = 'faol' and muddat between current_date and current_date + 30)));
    return v_res;
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_INVALID');
end $$;

create or replace function public._t2_texnika_ijara_rol_ok(p_rol text, p_amal text) returns boolean
language sql immutable as $$
  select case p_amal
    when 'boshqarish' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto')
    when 'imzo' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'prorab', 'master')
    when 'yozish' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'prorab', 'master', 'brigadir', 'usta', 'haydovchi', 'operator')
    when 'korish' then p_rol is not null
    else false end
$$;

create or replace function public.t2_texnika_ijara_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijara_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i public.t2_texnika_ijara; v jsonb; v_kun jsonb; v_akt jsonb;
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_ijara_id is null then
    select coalesce(jsonb_agg(z.r order by z.id desc), '[]'::jsonb) into v from (
      select x.id, jsonb_build_object(
        'id', x.id, 'obyekt_id', x.obyekt_id, 'obyekt_nom', o.nom, 'mashina_nom', x.mashina_nom, 'davlat_raqami', x.davlat_raqami,
        'tarif_birlik', x.tarif_birlik, 'narx', x.narx, 'smena_soat', x.smena_soat, 'qqs_foiz', x.qqs_foiz, 'boshlanish', x.boshlanish, 'tugash', x.tugash,
        'holat', x.holat, 'ijarachi_nom', kr.nom, 'egasi_nom', ke.nom,
        'tomon', case when x.kompaniya_id = p_kompaniya_id then 'ijarachi' else 'egasi' end,
        'kun_soni', (select count(*) from public.t2_texnika_ijara_kun k where k.ijara_id = x.id),
        'imzosiz_soni', (select count(*) from public.t2_texnika_ijara_kun k where k.ijara_id = x.id and k.imzolandi is null)) as r
        from public.t2_texnika_ijara x
        join public.t2_obyekt o on o.id = x.obyekt_id
        join public.t2_kompaniya kr on kr.id = x.kompaniya_id
        join public.t2_kompaniya ke on ke.id = x.egasi_kompaniya_id
       where (x.kompaniya_id = p_kompaniya_id or x.egasi_kompaniya_id = p_kompaniya_id) and x.holat <> 'bekor'
       order by x.id desc limit 200) z;
    return jsonb_build_object('ok', true, 'ijaralar', v);
  end if;
  select * into i from public.t2_texnika_ijara where id = p_ijara_id and (kompaniya_id = p_kompaniya_id or egasi_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ijara topilmadi'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'sana', k.sana, 'soat', k.soat, 'izoh', k.izoh, 'yozgan_actor', k.yozgan_actor,
      'imzolandi', k.imzolandi, 'imzolagan_actor', k.imzolagan_actor) order by k.sana desc), '[]'::jsonb) into v_kun
    from (select * from public.t2_texnika_ijara_kun where ijara_id = i.id order by sana desc limit 93) k;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'oy', a.oy, 'soat_jami', a.soat_jami, 'kunlar', a.kunlar, 'miqdor', a.miqdor,
      'tarif_birlik', a.tarif_birlik, 'narx', a.narx, 'summa_qqs_siz', a.summa, 'qqs_foiz', a.qqs_foiz, 'holat', a.holat, 'qaror_izoh', a.qaror_izoh) order by a.oy desc), '[]'::jsonb) into v_akt
    from public.t2_texnika_ijara_akt a where a.ijara_id = i.id;
  return jsonb_build_object('ok', true, 'ijara', jsonb_build_object('id', i.id, 'obyekt_id', i.obyekt_id, 'mashina_nom', i.mashina_nom, 'tarif_birlik', i.tarif_birlik,
      'narx', i.narx, 'smena_soat', i.smena_soat, 'qqs_foiz', i.qqs_foiz, 'boshlanish', i.boshlanish, 'tugash', i.tugash, 'holat', i.holat,
      'tomon', case when i.kompaniya_id = p_kompaniya_id then 'ijarachi' else 'egasi' end),
    'kunlar', v_kun, 'aktlar', v_akt);
end $$;

commit;
