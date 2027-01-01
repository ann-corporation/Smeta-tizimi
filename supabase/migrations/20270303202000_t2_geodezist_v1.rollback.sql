-- Rollback 20270303202000: ruxsat qatorlari avvalgi holiga (faqat document.write / document.read), yangi funksiyalar o'chadi. Ma'lumot o'zgarmaydi:
-- geodezist yozgan sxema va aktlar qoladi, prorab va PTO ularni ko'raveradi.
begin;
do $do$
declare f record; d text;
  c_yoz constant text := $s$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$;
  c_yoz_yangi constant text := $s$  v_err := public._t2_aosr_ijro_yozish_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_document_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err, 'error',
    case v_err when 'OBYEKT_DOIRA' then 'Bu obyektga biriktirilmagansiz' else 'Fayl sizniki emas yoki shu obyektga yuklanmagan' end); end if;$s$;
  c_oqi constant text := $s$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');$s$;
  c_oqi_yangi constant text := $s$  if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read'), false)
     and public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id) = 'geodezist'
     and not public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;$s$;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_aosr_ijro_sxema_yoz_v1', 't2_aosr_ijro_geodez_yoz_v1') loop
    d := replace(pg_get_functiondef(f.oid), c_yoz_yangi, c_yoz);
    if position('_t2_aosr_ijro_yozish_rad_v1' in d) > 0 then raise exception 'ROLLBACK_KUTILMAGAN_TANA'; end if;
    execute d;
  end loop;
  d := replace(pg_get_functiondef('public.t2_aosr_ijro_royxat_v1(bigint,bigint,bigint)'::regprocedure), c_oqi_yangi, c_oqi);
  d := replace(d, $s$'meniki', s.actor_id = p_actor_id, $s$, ''); d := replace(d, $s$'meniki', g.actor_id = p_actor_id, $s$, '');
  if position('_t2_aosr_ijro_geodezist_obyekt_v1' in d) > 0 then raise exception 'ROLLBACK_KUTILMAGAN_TANA'; end if;
  execute d;
end $do$;

-- 20270212014200 dagi tana so'zma-so'z.
create or replace function public.t2_aosr_ijro_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_yozuv_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_natija jsonb; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_obyekt bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if p_tur is null or p_tur not in ('sxema', 'geodez') then return jsonb_build_object('ok', false, 'code', 'TUR', 'error', 'Tur: sxema | geodez'); end if;
  if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Sabab yozing'); end if;
  if p_tur = 'sxema' then
    update public.t2_aosr_ijro_sxema set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and holat = 'faol' returning obyekt_id into v_obyekt;
  else
    update public.t2_aosr_ijro_geodez set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and holat = 'faol' returning obyekt_id into v_obyekt;
  end if;
  if v_obyekt is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Faol yozuv topilmadi'); end if;
  v_natija := jsonb_build_object('ok', true, 'tur', p_tur, 'id', p_yozuv_id, 'holat', 'bekor');
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_bekor_v1', v_natija);
  perform public.t2_audit_yoz(p_kompaniya_id, 'ijro_hujjat_bekor', 'aosr', v_obyekt, format('tur=%s; id=%s; sabab=%s; actor_id=%s', p_tur, p_yozuv_id, left(v_sabab, 200), p_actor_id), 'actor:' || p_actor_id, null);
  return v_natija;
end $$;

drop function if exists public.t2_aosr_ijro_geodezist_v1(bigint, bigint, bigint);
drop function if exists public.t2_aosr_ijro_geodezist_reja_v1(bigint, bigint, bigint);
drop function if exists public._t2_aosr_ijro_yozish_rad_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_aosr_ijro_geodezist_obyekt_v1(bigint, bigint, bigint);
drop function if exists public._t2_aosr_ijro_huquq_v1(bigint, bigint);
commit;
