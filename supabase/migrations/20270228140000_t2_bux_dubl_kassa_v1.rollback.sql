-- ORQAGA: 20270228140000_t2_bux_dubl_kassa_v1. Uch funksiya 20270223120000 va 20270204001800 ta'riflariga qaytadi; ma'lumotga tegilmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_bux_qolda_provodka_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sana date, p_dt_kod text, p_kt_kod text, p_summa numeric,
  p_kontragent_id bigint, p_shartnoma_id bigint, p_obyekt_id bigint, p_izoh text, p_operation_id uuid, p_tasdiq boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_id bigint; v_res jsonb; v_yopiq boolean; v_og jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if p_sana is null or p_summa is null or p_summa = 0 then return jsonb_build_object('ok', false, 'code', 'SANA_SUMMA'); end if;
  if p_dt_kod is null or p_kt_kod is null or p_dt_kod = p_kt_kod
     or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (p_dt_kod, p_kt_kod)) <> 2 then
    return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI');
  end if;
  if p_kontragent_id is not null and not exists (select 1 from public.t2_kontragent where id = p_kontragent_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'KONTRAGENT_YOQ'); end if;
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ'); end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  if (p_dt_kod in ('5010', '5110', '1010') or p_kt_kod in ('5010', '5110', '1010')) and length(btrim(coalesce(p_izoh, ''))) < 3 then
    return jsonb_build_object('ok', false, 'code', 'DALIL_KERAK', 'xabar', 'Kassa, bank va ombor yozuvida izohga hujjat raqami yoki sababini yozing.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_sync:' || p_kompaniya_id, 0));
  v_og := public._t2_bux_qolda_ogoh(p_kompaniya_id, p_sana, p_dt_kod, p_kt_kod, p_summa, p_shartnoma_id);
  if v_og is not null and p_tasdiq is not true then return v_og; end if;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, p_dt_kod, p_kt_kod, round(p_summa, 2), p_kontragent_id, p_shartnoma_id, p_obyekt_id, 'qolda', null, 'asosiy', 'qolda',
          nullif(left(btrim(coalesce(p_izoh, '')), 300), ''), p_actor_id)
  returning id into v_id;
  v_yopiq := exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', p_sana)::date);
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_qolda_provodka', 'buxgalteriya', p_obyekt_id,
    format('id=%s', v_id) || coalesce(' tasdiqlangan_ogohlantirish=' || (v_og ->> 'code'), ''), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'yopiq_davr_ogohlantirish', v_yopiq);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_qolda_provodka_v1', v_res);
  return v_res;
end $$;

create or replace function public.t2_bux_kassa_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_sana date, p_summa numeric, p_qarshi text, p_kontragent_id bigint, p_shartnoma_id bigint,
                                                      p_obyekt_id bigint, p_asos text, p_operation_id uuid, p_tasdiq boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_kassa text; v_yil integer; v_raqam integer; v_id bigint; v_dt text; v_kt text; v_qoldiq numeric; v_res jsonb; v_og jsonb;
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
  v_og := public._t2_bux_qolda_ogoh(p_kompaniya_id, p_sana, v_dt, v_kt, p_summa, p_shartnoma_id);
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

create or replace function public.t2_bux_ish_haqi_hujjat_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_kadr_id bigint, p_oy date, p_sana date, p_summa numeric,
                                                                 p_hisob text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_kalit text; v_dt text; v_kt text; y public.t2_hr_oylik%rowtype; v_sum numeric; v_qol numeric; v_id bigint; v_pid bigint; v_res jsonb; v_oid bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'payroll.write');
  if p_tur is null or p_tur not in ('tolov', 'avans', 'zachet', 'ushlanma') or p_sana is null or p_oy is null or p_oy <> date_trunc('month', p_oy)::date
     or p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'HUJJAT_MAYDON'); end if;
  -- pul kiritishni yaxlitlamaymiz: 2 xonadan ortiq kasr rad etiladi (100.005 jimgina 100.01 bo'lmaydi)
  if p_summa <> trunc(p_summa, 2) then return jsonb_build_object('ok', false, 'code', 'SUMMA_XONA'); end if;
  v_sum := p_summa;
  if p_kadr_id is null or not exists (select 1 from public.t2_kadr_mustaqil k where k.id = p_kadr_id and k.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_ish_haqi:' || p_kompaniya_id, 0));
  v_kalit := 'ish_haqi.' || case p_tur when 'tolov' then 'tolash' else p_tur end;
  perform public._t2_bux_qoida_kafolat(p_kompaniya_id, v_kalit);
  select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = v_kalit;
  -- to'lov/avans: pul hisobini (kassa 50xx / bank 51xx) tanlash mumkin; qolganlarida hisob qoidadan
  if p_tur in ('tolov', 'avans') and p_hisob is not null then
    if p_hisob !~ '^5[01][0-9]{2}$' then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI', 'xabar', 'Pul hisobi kassa (50xx) yoki bank (51xx) bo''lishi kerak.'); end if;
    v_kt := p_hisob;
  end if;
  if v_dt is null or v_kt is null then return jsonb_build_object('ok', false, 'code', 'QOIDA_OCHIRILGAN', 'xabar', v_kalit || ' qoidasida hisob kiritilmagan (T - buxgalter kiritadi).'); end if;
  if v_dt = v_kt or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (v_dt, v_kt)) <> 2 then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
  if coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true)
     and exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', p_sana)::date) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ');
  end if;
  if p_tur <> 'avans' then
    select * into y from public.t2_hr_oylik where kompaniya_id = p_kompaniya_id and kadr_id = p_kadr_id and oy = p_oy and holat = 'tasdiqlangan';
    if not found then return jsonb_build_object('ok', false, 'code', 'OYLIK_TASDIQLANMAGAN'); end if;
    if y.sof is null then return jsonb_build_object('ok', false, 'code', 'SOF_NOMALUM', 'xabar', 'Sof ish haqi noma''lum (NDFL/INPS stavkasi kiritilmagan) - 0 deb olinmaydi.'); end if;
    v_oid := y.id;
    v_qol := public._t2_bux_ish_haqi_qoldiq(p_kompaniya_id, y.id);
    if v_sum > v_qol then return jsonb_build_object('ok', false, 'code', 'ORTIQCHA_SUMMA', 'qoldiq', v_qol); end if;
    if p_tur = 'zachet' and v_sum > public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, p_kadr_id) then
      return jsonb_build_object('ok', false, 'code', 'AVANS_YETMAYDI', 'avans_qoldiq', public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, p_kadr_id));
    end if;
  else
    select y2.id into v_oid from public.t2_hr_oylik y2 where y2.kompaniya_id = p_kompaniya_id and y2.kadr_id = p_kadr_id and y2.oy = p_oy;
  end if;
  insert into public.t2_bux_ish_haqi_hujjat(kompaniya_id, kadr_id, oy, oylik_id, tur, sana, summa, dt_kod, kt_kod, izoh, aktor_id)
  values (p_kompaniya_id, p_kadr_id, p_oy, v_oid, p_tur, p_sana, v_sum, v_dt, v_kt, nullif(left(btrim(coalesce(p_izoh, '')), 300), ''), p_actor_id) returning id into v_id;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, v_dt, v_kt, v_sum, 'ish_haqi_hujjat', v_id, 'asosiy', 'qolda', 'Ish haqi: ' || p_tur, p_actor_id) returning id into v_pid;
  update public.t2_bux_ish_haqi_hujjat set provodka_id = v_pid where id = v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_ish_haqi_hujjat_yoz', 'buxgalteriya', null, format('hujjat=%s %s kadr=%s oy=%s', v_id, p_tur, p_kadr_id, p_oy), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'tur', p_tur, 'provodka_id', v_pid, 'oylik_id', v_oid,
                              'qoldiq', case when p_tur = 'avans' or v_oid is null then null else public._t2_bux_ish_haqi_qoldiq(p_kompaniya_id, v_oid) end,
                              'avans_qoldiq', public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, p_kadr_id));
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_ish_haqi_hujjat_yoz_v1', v_res);
  return v_res;
end $$;

drop function if exists public._t2_bux_pul_tekshir(bigint, text, text, date, numeric);
drop function if exists public._t2_bux_pul_mavjud(bigint, text, date);

revoke all on function public.t2_bux_qolda_provodka_v1(bigint, bigint, date, text, text, numeric, bigint, bigint, bigint, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.t2_bux_qolda_provodka_v1(bigint, bigint, date, text, text, numeric, bigint, bigint, bigint, text, uuid, boolean) to service_role;
revoke all on function public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean) to service_role;
revoke all on function public.t2_bux_ish_haqi_hujjat_yoz_v1(bigint, bigint, text, bigint, date, date, numeric, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_bux_ish_haqi_hujjat_yoz_v1(bigint, bigint, text, bigint, date, date, numeric, text, text, uuid) to service_role;

commit;
