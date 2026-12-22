CREATE OR REPLACE FUNCTION public.t2_bux_bank_qabul_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qator_id bigint, p_shartnoma_id bigint, p_oylik_id bigint, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_prev jsonb; b public.t2_bux_bank_qator%rowtype; s public.t2_shartnoma%rowtype; y public.t2_hr_oylik%rowtype; v_tid bigint; v_tur text; v_dt text; v_kt text; v_pid bigint; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if (p_shartnoma_id is null) = (p_oylik_id is null) then return jsonb_build_object('ok', false, 'code', 'BITTA_NISHON_KERAK'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_sync:' || p_kompaniya_id, 0));
  select * into b from public.t2_bux_bank_qator where id = p_qator_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ'); end if;
  if b.holat = 'qabul' then return jsonb_build_object('ok', true, 'takror', true, 'tolov_id', b.tolov_id, 'oylik_id', b.oylik_id); end if;
  if b.holat <> 'kutmoqda' then return jsonb_build_object('ok', false, 'code', 'HOLAT_YARAMAYDI'); end if;
  if p_shartnoma_id is not null then
    select * into s from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor';
    if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ'); end if;
    if not public._t2_bux_bank_mos(p_kompaniya_id, s.asosiy, b.yonalish) then return jsonb_build_object('ok', false, 'code', 'YONALISH_MOS_EMAS', 'xabar', 'Qator yo''nalishi shartnoma turiga mos emas.'); end if;
    v_tur := 'tolov';
    select t.id into v_tid from public.t2_tolov t where t.operation_id = md5(p_kompaniya_id::text || ':' || b.kalit)::uuid;
    if v_tid is null then
      insert into public.t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, izoh, operation_id, kim, hujjat_raqam, manba)
      values (p_kompaniya_id, s.id, b.sana, b.summa, v_tur, nullif(left(coalesce(b.izoh, ''), 500), ''), md5(p_kompaniya_id::text || ':' || b.kalit)::uuid, 'actor:' || p_actor_id, b.hujjat_raqam, 'bank_import')
      returning id into v_tid;
    end if;
    update public.t2_bux_bank_qator set holat = 'qabul', tolov_id = v_tid where id = b.id;
    -- to'lov provodkasi shu zahoti (bir marta; sinxron idempotent)
    perform public._t2_bux_sync(p_kompaniya_id, p_actor_id, public._t2_bux_turlar(), public._t2_bux_kerak_v3(p_kompaniya_id), false);
  else
    if b.yonalish <> 'chiqim' then return jsonb_build_object('ok', false, 'code', 'YONALISH_MOS_EMAS'); end if;
    select * into y from public.t2_hr_oylik where id = p_oylik_id and kompaniya_id = p_kompaniya_id and holat = 'tasdiqlangan';
    if not found or y.sof is null or abs(y.sof - b.summa) >= 0.005 then return jsonb_build_object('ok', false, 'code', 'OYLIK_MOS_EMAS'); end if;
    if exists (select 1 from public.t2_bux_bank_qator x where x.oylik_id = y.id and x.holat = 'qabul') then return jsonb_build_object('ok', false, 'code', 'OYLIK_TOLANGAN'); end if;
    if exists (select 1 from public.t2_bux_ish_haqi_hujjat hh where hh.kompaniya_id = p_kompaniya_id and hh.oylik_id = y.id and hh.holat = 'faol' and hh.tur in ('tolov', 'zachet', 'ushlanma')) then return jsonb_build_object('ok', false, 'code', 'OYLIK_HUJJATDA_TOLANGAN'); end if; /* BUX_ISH_HAQI_V1 */
    perform public._t2_bux_qoida_kafolat(p_kompaniya_id, 'ish_haqi.tolash');
    select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ish_haqi.tolash' and m.dt_kod is not null and m.kt_kod is not null;
    if v_dt is null then return jsonb_build_object('ok', false, 'code', 'QOIDA_OCHIRILGAN', 'xabar', 'ish_haqi.tolash qoidasi yo''q yoki o''chirilgan.'); end if;
    insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, manba_tur, manba_id, qism, tur, izoh, aktor_id)
    values (p_kompaniya_id, b.sana, v_dt, v_kt, b.summa, 'bank_ish_haqi', b.id, 'asosiy', 'qolda', 'Ish haqi to''lovi (bank ko''chirmasi)', p_actor_id) returning id into v_pid;
    update public.t2_bux_bank_qator set holat = 'qabul', oylik_id = y.id, provodka_id = v_pid where id = b.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_bank_qabul', 'buxgalteriya', null, format('qator=%s shartnoma=%s oylik=%s', p_qator_id, p_shartnoma_id, p_oylik_id), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'tolov_id', v_tid, 'oylik_id', p_oylik_id, 'provodka_id', v_pid);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_bank_qabul_v1', v_res);
  return v_res;
end $function$;
