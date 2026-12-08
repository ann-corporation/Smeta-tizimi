-- Orqaga qaytarish: SHARTNOMA-OSHISH-SKLAD-20261208. Trigger va yangi funksiyalar olib tashlanadi; preview va transport auditi oldingi
-- (20270203000300 / 20270204000600) ta'riflariga qaytariladi. t2_audit_log dagi f2_shartnoma_limit_* yozuvlari AUDIT sifatida qoladi.
begin;
drop trigger if exists t2_akt_zz_shartnoma_limit_trg on public.t2_akt;
drop function if exists public._t2_akt_shartnoma_limit_guard_v1();
drop function if exists public.t2_f2_shartnoma_limit_ruxsat_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public._t2_f2_shartnoma_limit_v1(bigint, bigint, jsonb);
create or replace function public.t2_f2_qoralama_preview_v1(p_obyekt_id bigint, p_akt_id bigint, p_actor_id bigint, p_qatorlar jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set statement_timeout to '10s'
as $$
declare v_komp bigint; v_p jsonb; v_soni int; v_bor int; v_dub int; v_q jsonb;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'f2.read');
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'QATORLAR_MASSIV_EMAS'); end if;
  v_soni := jsonb_array_length(p_qatorlar);
  if v_soni > 20000 then return jsonb_build_object('ok', false, 'code', 'QATOR_KOP'); end if;
  if p_akt_id is not null and not exists (select 1 from public.t2_akt a where a.id = p_akt_id and a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'qoralama') then
    return jsonb_build_object('ok', false, 'code', 'AKT_QORALAMA_EMAS');
  end if;
  select count(*), count(distinct o.qator_id), count(*) filter (where o.qator_id is null or o.qty is null) into v_bor, v_dub, v_soni
    from public._t2_f2_qoralama_qator_v1(p_qatorlar) o;
  if v_soni > 0 then return jsonb_build_object('ok', false, 'code', 'QATOR_MIQDOR_YOQ'); end if;
  if v_dub <> v_bor then return jsonb_build_object('ok', false, 'code', 'QATOR_TAKROR'); end if;
  select count(*) into v_soni from public._t2_f2_qoralama_qator_v1(p_qatorlar) o
   join public.t2_qator q on q.id = o.qator_id and q.obyekt_id = p_obyekt_id;
  if v_soni <> v_bor then return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ'); end if;
  select x.paket into v_p from public._t2_summa_paket_v1(array[p_obyekt_id], case when p_akt_id is null then 'qoralama_yangi' else 'aktlar' end,
         case when p_akt_id is null then null else array[p_akt_id] end, null, null, p_qatorlar) x limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('qator_id', o.qator_id, 'hajm', o.qty, 'narx', o.narx, 'summa', coalesce(o.amt, o.summa)) order by o.ord), '[]'::jsonb)
    into v_q from public._t2_f2_qoralama_qator_v1(p_qatorlar) o;
  return jsonb_build_object('ok', true, 'saqlanmagan', true, 'obyekt_id', p_obyekt_id, 'akt_id', p_akt_id, 'qator_soni', v_bor, 'paket', v_p, 'qatorlar', v_q);
end;
$$;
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
commit;
