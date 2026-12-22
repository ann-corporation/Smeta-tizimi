CREATE OR REPLACE FUNCTION public.t2_sotuv_tolov_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bitim_id bigint, p_sana date, p_summa numeric, p_tur text, p_usul text, p_hujjat text, p_izoh text, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v jsonb; b record; v_id bigint; r jsonb;
begin
  v := public._t2_sotuv_op(p_operation_id, p_kompaniya_id); if v is not null then return v; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'sales.payment');
  select * into b from public.t2_sotuv_bitim where id = p_bitim_id and kompaniya_id = p_kompaniya_id for update;
  if b.id is null then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA_NOTOGRI'); end if;
  if p_sana is null or p_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if coalesce(p_tur, 'tolov') = 'tolov' and b.bosqich not in ('shartnoma', 'tolov', 'topshirildi') then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_KERAK'); end if;
  insert into public.t2_sotuv_tolov (kompaniya_id, bitim_id, sana, summa, tur, usul, hujjat_raqam, izoh, actor_id, operation_id)
  values (p_kompaniya_id, p_bitim_id, p_sana, round(p_summa, 2), coalesce(p_tur, 'tolov'), coalesce(p_usul, 'bank'), p_hujjat, p_izoh, p_actor_id, p_operation_id)
  returning id into v_id;
  if b.bosqich = 'shartnoma' and coalesce(p_tur, 'tolov') = 'tolov' then
    update public.t2_sotuv_bitim set bosqich = 'tolov', versiya = versiya + 1, yangilandi = now() where id = p_bitim_id;
  end if;
  perform public._t2_sotuv_audit(p_kompaniya_id, 'tolov', v_id, 'yaratildi', null,
    jsonb_build_object('bitim_id', p_bitim_id, 'summa', p_summa, 'sana', p_sana, 'tur', p_tur, 'usul', p_usul), p_actor_id, p_operation_id);
  r := jsonb_build_object('ok', true, 'id', v_id);
  return public._t2_sotuv_op_yoz(p_operation_id, p_kompaniya_id, 'tolov_yoz', r);
exception when check_violation then return jsonb_build_object('ok', false, 'code', 'QATOR_NOTOGRI', 'xato', sqlerrm);
end $function$;
