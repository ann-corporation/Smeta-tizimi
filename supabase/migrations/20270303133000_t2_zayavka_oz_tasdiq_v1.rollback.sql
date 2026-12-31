-- Rollback 20270303133000: to'rt funksiya eski matniga qaytadi, ichki tekshiruv olinadi. Yozilgan «o'zi tasdiqladi» belgilari qoladi.
begin;
do $oz$
declare r record; d text;
begin
  for r in select * from (values
    ('t2_procurement_request_transition', $a$  -- 20270303133000: o'z so'rovi
  IF p_new_status = 'approved' AND v_allowed AND public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, v_request.requested_by, p_actor) IS NOT NULL THEN
    IF public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, v_request.requested_by, p_actor) ? 'nomalum' THEN
      RAISE EXCEPTION 'ZAYAVKA_KIM_NOMALUM' USING ERRCODE = 'P0001';
    END IF;
    IF jsonb_array_length(public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, v_request.requested_by, p_actor)->'boshqalar') > 0 THEN
      RAISE EXCEPTION 'OZ_SOROVI' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.t2_erp_taminot SET note = right(concat_ws(E'\n', NULLIF(btrim(note), ''), 'O''zi tasdiqladi: kompaniyada boshqa tasdiqlovchi yo''q'), 1000) WHERE id = v_request.id;
    PERFORM public.t2_audit_yoz(p_kompaniya_id, 'zayavka_ozi_tasdiqladi', 'taminot', v_request.obyekt_id, format('zayavka=%s; boshqa tasdiqlovchi yo''q', v_request.id), btrim(p_actor), null);
  END IF;
  IF NOT v_allowed THEN$a$, $a$  IF NOT v_allowed THEN$a$),
    ('t2_zayavka_tasdiq_v1', $a$  -- 20270303133000: o'z so'rovi
  if p_qaror = 'tasdiq' then
    r := public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, z.requested_by, 'actor:' || p_actor_id);
    if r ? 'nomalum' then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_KIM_NOMALUM'); end if;
    if jsonb_array_length(coalesce(r->'boshqalar', '[]'::jsonb)) > 0 then return jsonb_build_object('ok', false, 'code', 'OZ_SOROVI', 'tasdiqlovchilar', r->'boshqalar'); end if;
  end if;
  r := public.t2_procurement_request_transition($a$, $a$  r := public.t2_procurement_request_transition($a$),
    ('t2_zayavka_navbatim_v1', $a$'kim', z.requested_by, 'sana', z.created_at, 'oz_sorovi', public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, z.requested_by, v_kim)->'boshqalar') r$a$, $a$'kim', z.requested_by, 'sana', z.created_at) r$a$),
    ('t2_erp_amal', $a$      COALESCE('actor:' || public._t2_zayavka_kishi_v1(p_kim), p_kim), -- 20270303133000: so'rovchi — yuborgan odamning o'zi, payload'dan olinmaydi$a$, $a$      COALESCE(NULLIF(p_payload->>'requested_by', ''), p_kim),$a$)
  ) as t(fn, hozir, eski) loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    if position(r.hozir in d) > 0 then execute replace(d, r.hozir, r.eski); end if;
  end loop;
end $oz$;
drop function if exists public._t2_zayavka_oz_tasdiq_v1(bigint, text, text);
drop function if exists public._t2_zayavka_kishi_v1(text);
notify pgrst, 'reload schema';
commit;
