CREATE OR REPLACE FUNCTION public.t2_tomon_tolov_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_qaror text, p_izoh text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t public.t2_tomon_tolov; v_tid bigint; v_g jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_qaror not in ('tasdiq', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR', 'error', 'Qaror: tasdiq yoki rad'); end if;
  select * into t from public.t2_tomon_tolov where id = p_id and oluvchi_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'To‘lov xabari topilmadi'); end if;
  if t.holat <> 'xabar' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu xabar bo‘yicha qaror allaqachon chiqarilgan'); end if;
  if p_qaror = 'rad' and length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Rad etish sababini yozing'); end if;
  if p_qaror = 'tasdiq' then
    v_g := public._t2_stir_tekshir_v1(p_kompaniya_id, 'katta_tolov', t.summa);
    if v_g is not null then return v_g; end if;
    if t.shartnoma_id is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ', 'error', 'Obyektga asosiy shartnoma bog‘lanmagan - to‘lovni qarzga yozib bo‘lmaydi'); end if;
    insert into public.t2_tolov (kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh, holat, hujjat_raqam, manba, kim)
    values (t.oluvchi_kompaniya_id, t.shartnoma_id, t.obyekt_id, t.sana, t.summa, 'tolov', coalesce(t.izoh, 'Buyurtmachi xabari bo‘yicha'), 'faol', t.hujjat_raqam, 'zakazchik_xabar', 'tomon_tolov:' || t.id)
    returning id into v_tid;
  end if;
  update public.t2_tomon_tolov set holat = case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, tolov_id = v_tid,
         qaror_actor_id = p_actor_id, qaror_vaqti = now(), qaror_izoh = nullif(btrim(coalesce(p_izoh, '')), '') where id = t.id;
  return jsonb_build_object('ok', true, 'id', t.id, 'holat', case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, 'tolov_id', v_tid);
end $function$;
