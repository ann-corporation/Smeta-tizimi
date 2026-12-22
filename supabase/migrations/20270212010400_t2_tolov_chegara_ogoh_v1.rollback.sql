-- Rollback 20270212010400_t2_tolov_chegara_ogoh_v1: t2_zakazchik_tolov_yoz_v1 eski tanasi aynan (20270212001100) va t2_tolov_yoz prod tanasi aynan; yangi yordamchilar olib tashlanadi.
-- Ma'lumot o'zgarmaydi (hech narsa yozilmagan).
begin;
create or replace function public.t2_zakazchik_tolov_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_forma3_id bigint, p_summa numeric, p_sana date,
  p_hujjat_raqam text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obyekt; v_a public.t2_tomon_aloqa; v_old public.t2_tomon_tolov; v_sh bigint; v_f3sh bigint; f public.t2_forma3; v_id bigint; v_g jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_tolov where tolovchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  if p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA', 'error', 'Summa noldan katta bo‘lishi kerak'); end if;
  v_g := public._t2_stir_tekshir_v1(p_kompaniya_id, 'katta_tolov', p_summa);
  if v_g is not null then return v_g; end if;
  if p_sana is null or p_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'To‘lov sanasi noto‘g‘ri'); end if;
  select * into o from public.t2_obyekt where id = p_obyekt_id and holat = 'faol';
  if not found or o.kompaniya_id = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi'); end if;
  select * into v_a from public.t2_tomon_aloqa a
   where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id) or (a.qabul_kompaniya_id = p_kompaniya_id and a.taklif_kompaniya_id = o.kompaniya_id))
   order by a.id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Pudratchi bilan faol aloqa yo‘q'); end if;
  if not public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'tolov_holati', 'korish', o.id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Pudratchi bu obyekt uchun to‘lov holatini sizga ochmagan');
  end if;
  if p_forma3_id is not null then
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = o.kompaniya_id and holat <> 'bekor' and (obyekt_id = o.id or obyekt_id is null);
    if not found then return jsonb_build_object('ok', false, 'code', 'F3_YOQ', 'error', 'Forma-3 topilmadi'); end if;
    v_f3sh := f.shartnoma_id;
  end if;
  select b.shartnoma_id into v_sh from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id and s.holat = 'faol'
   where b.obyekt_id = o.id and b.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1;
  insert into public.t2_tomon_tolov (aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, forma3_id, summa, sana, hujjat_raqam, izoh, actor_id, operation_id)
  values (v_a.id, p_kompaniya_id, o.kompaniya_id, o.id, coalesce(v_sh, v_f3sh), p_forma3_id, round(p_summa, 2), p_sana,
          nullif(btrim(coalesce(p_hujjat_raqam, '')), ''), nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id, p_operation_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'xabar');
end $$;
CREATE OR REPLACE FUNCTION public.t2_tolov_yoz(p_shartnoma_id bigint, p_summa numeric, p_tur text DEFAULT 'tolov'::text, p_sana date DEFAULT NULL::date, p_obyekt_id bigint DEFAULT NULL::bigint, p_izoh text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_kompaniya_id bigint DEFAULT NULL::bigint, p_manba text DEFAULT 'frontend'::text, p_kim text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_komp bigint; v_id bigint; v_bor bigint;
begin
  if p_operation_id is not null then
    select id into v_bor from t2_tolov where operation_id = p_operation_id;
    if found then
      return jsonb_build_object('ok', true, 'takror', true, 'tolov_id', v_bor);
    end if;
  end if;

  if p_summa is null or p_summa = 0 then
    return jsonb_build_object('ok', false, 'sabab', 'summa', 'xabar', 'Summa 0 yoki bo''sh bo''lishi mumkin emas');
  end if;
  if p_tur not in ('avans','tolov','qaytarim') then
    return jsonb_build_object('ok', false, 'sabab', 'tur', 'xabar', 'tur: avans|tolov|qaytarim');
  end if;
  if not exists (select 1 from t2_shartnoma where id = p_shartnoma_id) then
    return jsonb_build_object('ok', false, 'sabab', 'shartnoma', 'xabar', 'Shartnoma topilmadi');
  end if;

  v_komp := p_kompaniya_id;
  if v_komp is null then select id into v_komp from t2_kompaniya order by id limit 1; end if;

  perform t2_manba_belgila(case when p_manba in
    ('frontend','sheets','baza','import','markirovka','narxlash','rollup','ai','kopruk')
    then p_manba else 'frontend' end);

  insert into t2_tolov (kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh,
                        operation_id, kim)
  values (v_komp, p_shartnoma_id, p_obyekt_id, coalesce(p_sana, current_date),
          p_summa, p_tur, p_izoh, p_operation_id, p_kim)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'takror', false, 'tolov_id', v_id);
end $function$;;

drop function if exists public.t2_tolov_ogoh_v1(bigint, bigint, bigint);
drop function if exists public._t2_tomon_tolov_ogoh_v1(bigint);
drop function if exists public._t2_tolov_ogoh_v1(bigint);
drop function if exists public._t2_shartnoma_jami_qqs_v1(bigint);
drop function if exists public._t2_tolov_ogoh_qur_v1(text, numeric, numeric, numeric, bigint, text);
drop function if exists public._t2_pul_matn_v1(numeric);
commit;