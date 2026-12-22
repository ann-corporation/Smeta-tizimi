-- Rollback 20270212010500_t2_tolov_ogoh_yollar_v1: 4 funksiya prod tanasiga aynan qaytadi (ogohlantirish qo'shimchalari olib tashlanadi).
-- Ma'lumot o'zgarmaydi (hech narsa yozilmagan). Yordamchilar (20270212010400) tegilmaydi.
begin;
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

CREATE OR REPLACE FUNCTION public.t2_sverka_import_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qatorlar jsonb, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_prev jsonb; v_res jsonb; v_e jsonb; v_i integer := 0; v_natija jsonb := '[]'::jsonb; v_tur text; v_sh public.t2_shartnoma%rowtype;
  v_sana date; v_summa numeric; v_raqam text; v_op uuid; v_id bigint; v_obyekt bigint; v_r jsonb; v_holat text; v_qosh jsonb;
  v_yangi integer := 0; v_takror integer := 0; v_xato integer := 0; v_kim text := 'actor:' || p_actor_id; v_akt bigint[]; v_reestr bigint[];
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 or jsonb_array_length(p_qatorlar) > 200 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_INVALID', 'xabar', 'Partiyada 1–200 qator bo''lishi kerak.');
  end if;
  perform public.t2_manba_belgila('import');

  for v_e in select * from jsonb_array_elements(p_qatorlar) loop
    v_i := v_i + 1; v_id := null; v_qosh := '{}'::jsonb;
    begin
      v_tur := v_e->>'tur';
      v_sana := nullif(v_e->>'sana', '')::date;
      v_summa := round(nullif(v_e->>'summa', '')::numeric, 2);
      v_raqam := nullif(btrim(coalesce(v_e->>'raqam', '')), '');
      v_op := nullif(v_e->>'operation_id', '')::uuid;
      v_obyekt := nullif(v_e->>'obyekt_id', '')::bigint;
      if v_tur not in ('tolov', 'avans', 'qaytarim', 'sotuv') then raise exception 'TUR_INVALID'; end if;
      if v_sana is null or v_summa is null or v_summa <= 0 or v_op is null then raise exception 'QATOR_MAYDON'; end if;
      select * into v_sh from public.t2_shartnoma where id = nullif(v_e->>'shartnoma_id', '')::bigint and kompaniya_id = p_kompaniya_id and holat <> 'bekor';
      if not found then raise exception 'SHARTNOMA_NOT_FOUND'; end if;

      if v_tur = 'sotuv' then
        select id into v_id from public.t2_forma3 where operation_id = v_op;
        if v_id is null then
          select id into v_id from public.t2_forma3 where shartnoma_id = v_sh.id and manba = 'sotuv' and holat <> 'bekor'
             and sotuv_sana = v_sana and coalesce(raqam, '') = coalesce(v_raqam, '') and sotuv_summa = v_summa limit 1;
        end if;
        if v_id is not null then
          v_holat := 'takror';
        else
          v_holat := coalesce(nullif(v_e->>'f3_holat', ''), 'tayyor');
          if v_holat not in ('qoralama', 'tayyor', 'imzolangan') then v_holat := 'tayyor'; end if;
          insert into public.t2_forma3(kompaniya_id, loyiha_id, obyekt_id, shartnoma_id, raqam, davr_boshi, davr_oxiri, holat, izoh,
                                       operation_id, actor_id, manba, sotuv_summa, sotuv_sana, nds_foiz)
          values (p_kompaniya_id, v_sh.loyiha_id, public._t2_sverka_obyekt_v1(v_sh.id, v_obyekt), v_sh.id, v_raqam, coalesce(nullif(v_e->>'davr_boshi', '')::date, v_sana), v_sana, v_holat,
                  nullif(left(coalesce(v_e->>'izoh', ''), 500), ''), v_op, p_actor_id, 'sotuv', v_summa, v_sana, coalesce(nullif(v_e->>'nds_foiz', '')::numeric, 12))
          returning id into v_id;
          v_holat := 'yangi';
        end if;
        -- F2 to'plami: faqat F3 da hali bog' yo'q bo'lsa (operator qo'lda tuzgan to'plam ustidan yozilmaydi)
        if (jsonb_typeof(v_e->'f2_akt_ids') = 'array' or jsonb_typeof(v_e->'f2_reestr_ids') = 'array')
           and not exists (select 1 from public.t2_forma3_akt where forma3_id = v_id)
           and not exists (select 1 from public.t2_f2_reestr_jami where forma3_id = v_id) then
          v_akt := null; v_reestr := null;
          if jsonb_typeof(v_e->'f2_akt_ids') = 'array' then select array_agg((x)::bigint) into v_akt from jsonb_array_elements_text(v_e->'f2_akt_ids') x; end if;
          if jsonb_typeof(v_e->'f2_reestr_ids') = 'array' then select array_agg((x)::bigint) into v_reestr from jsonb_array_elements_text(v_e->'f2_reestr_ids') x; end if;
          if v_akt is not null or v_reestr is not null then
            v_qosh := jsonb_build_object('f2_bog', public._t2_forma3_f2_bog(p_kompaniya_id, v_id, v_akt, v_reestr));
          end if;
        end if;
        -- 20270208001200: YANGI Продажа F3 + aniq F2 to'plami berilmagan → shartnoma+davr bo'yicha tasdiqlangan F2 aktlarga avto-bog'lash
        -- (mavjud _t2_forma3_f2_bog orqali; boshqa faol sotuv F3 dagi akt tegilmaydi). Aniq to'plam (hatto bo'sh massiv) — operator niyati, avto yo'q.
        if v_holat = 'yangi' and not (coalesce(jsonb_typeof(v_e->'f2_akt_ids'), '') = 'array' or coalesce(jsonb_typeof(v_e->'f2_reestr_ids'), '') = 'array') then
          v_qosh := v_qosh || jsonb_build_object('f2_avto_bog', public._t2_forma3_akt_avto_bog_v1(p_kompaniya_id, v_id));
        end if;
      else
        if v_obyekt is not null and not exists (select 1 from public.t2_shartnoma_bog b where b.shartnoma_id = v_sh.id and b.obyekt_id = v_obyekt and b.holat = 'faol') then
          raise exception 'OBYEKT_SHARTNOMADA_YOQ';
        end if;
        select id into v_id from public.t2_tolov where operation_id = v_op;
        if v_id is null and v_raqam is not null then
          select id into v_id from public.t2_tolov where shartnoma_id = v_sh.id and holat <> 'bekor' and sana = v_sana
             and hujjat_raqam = v_raqam and summa = v_summa and tur = v_tur limit 1;
        end if;
        if v_id is not null then
          v_holat := 'takror';
        else
          insert into public.t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh, operation_id, kim, hujjat_raqam, manba)
          values (p_kompaniya_id, v_sh.id, v_obyekt, v_sana, v_summa, v_tur, nullif(left(coalesce(v_e->>'izoh', ''), 500), ''), v_op, v_kim, v_raqam, 'sverka_1c')
          returning id into v_id;
          v_holat := 'yangi';
          if jsonb_typeof(v_e->'taqsimot') = 'array' and jsonb_array_length(v_e->'taqsimot') > 0 then
            v_qosh := jsonb_build_object('taqsimot', public._t2_tolov_taqsimot_yoz(p_kompaniya_id, v_id, v_e->'taqsimot', v_kim));
          end if;
        end if;
      end if;
      if v_holat = 'yangi' then v_yangi := v_yangi + 1; else v_takror := v_takror + 1; end if;
      v_natija := v_natija || jsonb_build_array(jsonb_build_object('i', v_i, 'tur', v_tur, 'holat', v_holat, 'id', v_id) || v_qosh);
    exception when others then
      v_xato := v_xato + 1;
      v_natija := v_natija || jsonb_build_array(jsonb_build_object('i', v_i, 'tur', v_tur, 'holat', 'xato', 'code', left(sqlerrm, 200)));
    end;
  end loop;

  perform public.t2_audit_yoz(p_kompaniya_id, 'sverka_import_v1', 'nakopitelniy_svod', null,
    format('qator=%s yangi=%s takror=%s xato=%s', v_i, v_yangi, v_takror, v_xato), v_kim, null);
  v_res := jsonb_build_object('ok', true, 'yangi', v_yangi, 'takror', v_takror, 'xato', v_xato, 'natija', v_natija);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sverka_import_v1', v_res);
  return v_res;
end $function$;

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

commit;
