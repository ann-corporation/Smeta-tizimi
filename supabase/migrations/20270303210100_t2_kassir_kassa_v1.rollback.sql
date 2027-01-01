-- ORQAGA: 20270303210100_t2_kassir_kassa_v1. Kassa kitobi 20261216230000, kassa orderi 20270228140000 dagi aynan ta'rifiga qaytadi; ro'yxat RPC olib tashlanadi.
-- Orderlar, provodkalar va jurnalga tegilmaydi. Kassir roli (20270303210000) qoladi, lekin kassaga kira olmaydi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_bux_kassa_royxat_v1(bigint, bigint);

create or replace function public.t2_bux_kassa_kitob_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dan date := coalesce(p_dan, date_trunc('month', current_date)::date); v_gacha date := coalesce(p_gacha, current_date); v_kassa text; v_och numeric; v_kunlar jsonb; v_orderlar jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'kassa.hisob' and m.dt_kod is not null), '5010') into v_kassa;
  select coalesce(sum(case when p.dt_kod = v_kassa then p.summa when p.kt_kod = v_kassa then -p.summa else 0 end), 0) into v_och from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana < v_dan;
  select coalesce(jsonb_agg(jsonb_build_object('sana', d.sana, 'kirim', d.kirim, 'chiqim', d.chiqim, 'qoldiq', v_och + d.yurish) order by d.sana), '[]'::jsonb) into v_kunlar from (
    select g.sana, g.kirim, g.chiqim, sum(g.kirim - g.chiqim) over (order by g.sana) as yurish from (
      select p.sana, coalesce(sum(p.summa) filter (where p.dt_kod = v_kassa), 0) as kirim, coalesce(sum(p.summa) filter (where p.kt_kod = v_kassa), 0) as chiqim
        from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana >= v_dan and p.sana <= v_gacha and (p.dt_kod = v_kassa or p.kt_kod = v_kassa) group by p.sana) g) d;
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'tur', o.tur, 'yil', o.yil, 'raqam', o.raqam, 'sana', o.sana, 'summa', o.summa, 'qarshi_hisob', o.qarshi_hisob, 'asos', o.asos,
                                               'kontragent', k.nom, 'holat', o.holat) order by o.sana, o.id), '[]'::jsonb) into v_orderlar
    from public.t2_bux_kassa_order o left join public.t2_kontragent k on k.id = o.kontragent_id and k.kompaniya_id = p_kompaniya_id
   where o.kompaniya_id = p_kompaniya_id and o.sana >= v_dan and o.sana <= v_gacha;
  return jsonb_build_object('ok', true, 'kassa_hisob', v_kassa, 'dan', v_dan, 'gacha', v_gacha, 'ochilish', v_och, 'kunlar', v_kunlar, 'orderlar', v_orderlar,
    'yopilish', v_och + coalesce((select sum((e ->> 'kirim')::numeric - (e ->> 'chiqim')::numeric) from jsonb_array_elements(v_kunlar) e), 0));
end $$;

create or replace function public.t2_bux_kassa_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_sana date, p_summa numeric, p_qarshi text, p_kontragent_id bigint, p_shartnoma_id bigint,
                                                      p_obyekt_id bigint, p_asos text, p_operation_id uuid, p_tasdiq boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_kassa text; v_yil integer; v_raqam integer; v_id bigint; v_dt text; v_kt text; v_qoldiq numeric; v_res jsonb; v_og jsonb; v_pul jsonb; v_dub jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if p_tur is null or p_tur not in ('kirim', 'chiqim') or p_sana is null or p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'KASSA_MAYDON'); end if;
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'kassa.hisob' and m.dt_kod is not null), '5010') into v_kassa;
  if p_qarshi is null or p_qarshi = v_kassa or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (v_kassa, p_qarshi)) <> 2 then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
  if (p_kontragent_id is not null and not exists (select 1 from public.t2_kontragent k where k.id = p_kontragent_id and k.kompaniya_id = p_kompaniya_id))
     or (p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id))
     or (p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)) then return jsonb_build_object('ok', false, 'code', 'ANALITIKA_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_kassa:' || p_kompaniya_id, 0));
  v_dt := case when p_tur = 'kirim' then v_kassa else p_qarshi end; v_kt := case when p_tur = 'kirim' then p_qarshi else v_kassa end;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_pul:' || p_kompaniya_id, 0));
  v_pul := public._t2_bux_pul_tekshir(p_kompaniya_id, v_dt, v_kt, p_sana, round(p_summa, 2));
  if v_pul ->> 'code' = 'KASSA_MANFIY' then return v_pul; end if;
  v_og := public._t2_bux_qolda_ogoh(p_kompaniya_id, p_sana, v_dt, v_kt, p_summa, p_shartnoma_id);
  -- ikkinchi bir xil order: shu sana, tur, summa, qarshi hisob, kontragent (bekor qilinganlari hisobga olinmaydi)
  if v_og is null then
    select jsonb_agg(jsonb_build_object('manba_tur', 'kassa', 'manba_id', x.id, 'hujjat', x.hujjat)) into v_dub from (
      select o.id, format('№%s/%s · %s · %s', o.raqam, o.yil, to_char(o.sana, 'DD.MM.YYYY'), o.summa) || coalesce(' · ' || o.asos, '') as hujjat
        from public.t2_bux_kassa_order o
       where o.kompaniya_id = p_kompaniya_id and o.sana = p_sana and o.tur = p_tur and o.summa = round(p_summa, 2) and o.qarshi_hisob = p_qarshi
         and o.kontragent_id is not distinct from p_kontragent_id and o.holat is distinct from 'bekor'
       order by o.id desc limit 5) x;
    if v_dub is not null then
      v_og := jsonb_build_object('ok', false, 'code', 'DUBLIKAT_OGOH', 'tasdiq_kerak', true, 'hujjatlar', v_dub,
        'xabar', 'Aynan shunday kassa orderi allaqachon bor. Ikkinchisi kerak bo''lsa, tasdiqlang.');
    end if;
  end if;
  if v_pul is not null then
    v_og := case when v_og is null then v_pul else v_og || jsonb_build_object('bank_manfiy', v_pul) end;
  end if;
  if v_og is not null and p_tasdiq is not true then return v_og; end if;
  v_yil := extract(year from p_sana)::integer;
  select coalesce(max(o.raqam), 0) + 1 into v_raqam from public.t2_bux_kassa_order o where o.kompaniya_id = p_kompaniya_id and o.yil = v_yil and o.tur = p_tur;
  insert into public.t2_bux_kassa_order(kompaniya_id, yil, tur, raqam, sana, summa, qarshi_hisob, kontragent_id, shartnoma_id, obyekt_id, asos, aktor_id)
  values (p_kompaniya_id, v_yil, p_tur, v_raqam, p_sana, round(p_summa, 2), p_qarshi, p_kontragent_id, p_shartnoma_id, p_obyekt_id, nullif(left(btrim(coalesce(p_asos, '')), 300), ''), p_actor_id) returning id into v_id;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, v_dt, v_kt, round(p_summa, 2), p_kontragent_id, p_shartnoma_id, p_obyekt_id, 'kassa', v_id, 'asosiy', 'qolda', nullif(left(btrim(coalesce(p_asos, '')), 300), ''), p_actor_id);
  select coalesce(sum(case when p.dt_kod = v_kassa then p.summa when p.kt_kod = v_kassa then -p.summa else 0 end), 0) into v_qoldiq
    from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana <= p_sana;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_kassa_yoz', 'buxgalteriya', p_obyekt_id,
    format('order=%s %s №%s/%s', v_id, p_tur, v_raqam, v_yil) || coalesce(' tasdiqlangan_ogohlantirish=' || (v_og ->> 'code'), ''), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'yil', v_yil, 'raqam', v_raqam, 'tur', p_tur, 'manfiy_qoldiq', v_qoldiq < 0, 'qoldiq', v_qoldiq);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_kassa_yoz_v1', v_res);
  return v_res;
end $$;

revoke all on function public.t2_bux_kassa_kitob_v1(bigint, bigint, date, date) from public, anon, authenticated;
grant execute on function public.t2_bux_kassa_kitob_v1(bigint, bigint, date, date) to service_role;
revoke all on function public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean) to service_role;

commit;
