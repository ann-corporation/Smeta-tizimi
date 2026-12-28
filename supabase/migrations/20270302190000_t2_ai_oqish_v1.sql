-- 20270302190000 - BEPUL AI savollari uchun yetishmayotgan O'QISH yo'llari. Faqat funksiyalar (hech narsa yozmaydi), additiv.
-- Har biri: actor va kompaniya ruxsati tekshiriladi, natija chegaralangan, pul/narx/ustama maydoni YO'Q.
--   t2_prorab_bugun_v1     - bugun: naryad bo'yicha reja va kiritilgan fakt (fakt.read + obyekt doirasi).
--   t2_aosr_yetishmaydi_v1 - shu oy fakti yozilgan, АОСР bog'lanmagan yashirin ishlar, obyekt bo'yicha (document.read + doira).
--   t2_bux_yozilmagan_v1   - buxgalteriyada provodkasi yo'q hujjatlar soni (accounting.read; qoida _t2_bux_kerak_avto bilan bir xil).
--   t2_yb_bosh_v1          - tashuvchining hozir bo'sh mashina va haydovchilari.
begin;

create or replace function public.t2_prorab_bugun_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_sana date := (now() at time zone 'Asia/Tashkent')::date; v jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  with ob as (
    select o.id, o.nom from public.t2_obyekt o
     where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)),
  reja as (
    select n.obyekt_id, count(*)::int as ish from public.t2_naryad n
      join public.t2_naryad_qator q on q.naryad_id = n.id
     where n.kompaniya_id = p_kompaniya_id and n.holat <> 'bekor' and n.davr_dan <= v_sana and coalesce(n.davr_gacha, n.davr_dan) >= v_sana
       and n.obyekt_id in (select id from ob)
     group by n.obyekt_id),
  fakt as (
    select k.obyekt_id, count(distinct aq.qator_id)::int as ish from public.t2_akt k
      join public.t2_akt_qator aq on aq.akt_id = k.id
     where k.kompaniya_id = p_kompaniya_id and k.tur = 'fakt' and k.holat is distinct from 'bekor' and (k.sana)::date = v_sana
       and k.obyekt_id in (select id from ob)
     group by k.obyekt_id),
  yoq as (select r.obyekt_id, ob.nom, r.ish from reja r join ob on ob.id = r.obyekt_id where not exists (select 1 from fakt f where f.obyekt_id = r.obyekt_id))
  select jsonb_build_object('ok', true, 'sana', v_sana,
    'rejali_obyekt', (select count(*) from reja), 'rejali_ish', (select coalesce(sum(ish), 0) from reja),
    'kiritgan_obyekt', (select count(*) from fakt), 'kiritilgan_ish', (select coalesce(sum(ish), 0) from fakt),
    'kiritmagan_obyekt', (select count(*) from yoq),
    'kiritmaganlar', (select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', z.obyekt_id, 'obyekt_nom', z.nom, 'rejali_ish', z.ish) order by z.ish desc, z.obyekt_id), '[]'::jsonb)
                        from (select * from yoq order by ish desc, obyekt_id limit 10) z))
    into v;
  return v;
end $$;

create or replace function public.t2_aosr_yetishmaydi_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_oy date := date_trunc('month', now() at time zone 'Asia/Tashkent')::date; v jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  with ob as (
    select o.id, o.nom from public.t2_obyekt o
     where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)),
  f as (
    select k.obyekt_id, aq.qator_id from public.t2_akt k
      join public.t2_akt_qator aq on aq.akt_id = k.id
     where k.kompaniya_id = p_kompaniya_id and k.tur = 'fakt' and k.holat is distinct from 'bekor'
       and (k.sana)::date >= v_oy and (k.sana)::date < (v_oy + interval '1 month')::date and k.obyekt_id in (select id from ob)
     group by k.obyekt_id, aq.qator_id
    having sum(aq.hajm) > 0),
  -- versiya: tarix (fakt yozilgan qator id bo'yicha; t2_qator faqat turi va nomi uchun)
  h as (
    select f.obyekt_id from f
      join public.t2_qator q on q.id = f.qator_id and q.tur = 'bl'
     where public.t2_yashirin_mi(q.nom)
       and not exists (select 1 from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor' where b.qator_id = f.qator_id)),
  s as (select obyekt_id, count(*)::int as soni from h group by obyekt_id)
  select jsonb_build_object('ok', true, 'oy', to_char(v_oy, 'YYYY-MM'),
    'jami', (select coalesce(sum(soni), 0) from s), 'obyekt_soni', (select count(*) from s),
    'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', z.obyekt_id, 'obyekt_nom', ob.nom, 'soni', z.soni) order by z.soni desc, z.obyekt_id), '[]'::jsonb)
                    from (select * from s order by soni desc, obyekt_id limit 10) z join ob on ob.id = z.obyekt_id))
    into v;
  return v;
end $$;

create or replace function public.t2_bux_yozilmagan_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_f3 int; v_tolov int; v_qarz int;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if not exists (select 1 from public.t2_bux_hisob where kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', true, 'boshlangan', false, 'forma3', null, 'tolov', null, 'qarz', null, 'jami', null, 'toliq', true);
  end if;
  select count(*) into v_f3 from (
    select 1 from public.t2_forma3 f
     where f.kompaniya_id = p_kompaniya_id and f.holat in ('tayyor', 'imzolangan') and f.sotuv_summa is not null and f.sotuv_summa <> 0
       and not exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'forma3' and p.manba_id = f.id)
     limit 1000) z;
  select count(*) into v_tolov from (
    select 1 from public.t2_tolov t
     where t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.summa is not null and t.summa <> 0 and t.shartnoma_id is not null
       and not exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'tolov' and p.manba_id = t.id)
     limit 1000) z;
  select count(*) into v_qarz from (
    select 1 from public.t2_qarz_asos a
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.summa is not null and a.summa <> 0
       and (a.tur in ('yetkazib_berish', 'bajarilgan_ish', 'boshlangich_qoldiq') or (a.tur = 'tolov' and a.tolov_id is null))
       and not exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.manba_id = a.id
                        and p.manba_tur in ('ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich'))
     limit 1000) z;
  return jsonb_build_object('ok', true, 'boshlangan', true, 'forma3', v_f3, 'tolov', v_tolov, 'qarz', v_qarz,
    'jami', v_f3 + v_tolov + v_qarz, 'toliq', v_f3 < 1000 and v_tolov < 1000 and v_qarz < 1000);
end $$;

create or replace function public.t2_yb_bosh_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v jsonb;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  with band as (select b.mashina_id, b.haydovchi_id from public.t2_yb_bron b where b.tashuvchi_id = tsh.id and b.holat in ('bron', 'yolda')),
  m as (select x.id, x.davlat_raqami from public.t2_yb_mashina x where x.tashuvchi_id = tsh.id and x.holat = 'faol'),
  h as (select x.foydalanuvchi_id, coalesce(x.dam, false) as dam from public.t2_yb_haydovchi x where x.tashuvchi_id = tsh.id and x.holat = 'faol'),
  bm as (select m.id, m.davlat_raqami from m where not exists (select 1 from band where band.mashina_id = m.id))
  select jsonb_build_object('ok', true, 'tashuvchi_id', tsh.id,
    'jami_mashina', (select count(*) from m), 'bosh_mashina', (select count(*) from bm),
    'raqamlar', (select coalesce(jsonb_agg(z.davlat_raqami order by z.id), '[]'::jsonb) from (select * from bm order by id limit 5) z),
    'jami_haydovchi', (select count(*) from h),
    'bosh_haydovchi', (select count(*) from h where not h.dam and not exists (select 1 from band where band.haydovchi_id = h.foydalanuvchi_id)),
    'dam_haydovchi', (select count(*) from h where h.dam))
    into v;
  return v;
end $$;

do $g$ declare f text; begin
  foreach f in array array['t2_prorab_bugun_v1(bigint,bigint)', 't2_aosr_yetishmaydi_v1(bigint,bigint)', 't2_bux_yozilmagan_v1(bigint,bigint)', 't2_yb_bosh_v1(bigint,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;

comment on function public.t2_aosr_yetishmaydi_v1(bigint, bigint) is 'АОСР bog''lanmagan yashirin ishlar (shu oy fakti). versiya: tarix.';

commit;
