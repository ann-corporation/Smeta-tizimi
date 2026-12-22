-- 20270212010500_t2_tolov_ogoh_yollar_v1
--
-- MUAMMO: #1101 (20270212010400) to'lov qoldiqdan oshsa / dublikat bo'lsa ogohlantirishni faqat t2_tolov_yoz va t2_zakazchik_tolov_yoz_v1 ga qo'shdi.
-- Hali jim qolgan 4 yo'l: t2_tomon_tolov_qaror_v1 (tasdiq), t2_sverka_import_v1 (1C partiya), t2_bux_bank_qabul_v1 (bank qatorini qabul), t2_sotuv_tolov_yoz_v1 (uy sotish).
--
-- QAROR (#1101 bilan bir xil): RAD ETILMAYDI, to'lov AYNAN avvalgidek saqlanadi; javobga ixtiyoriy 'ogohlantirish' qo'shiladi (kalit yo'q = jim).
-- Mavjud yordamchilar ishlatiladi: _t2_tolov_ogoh_v1 (saqlangan t2_tolov qatori) va _t2_tolov_ogoh_qur_v1 (umumiy quruvchi). Yangi pul formulasi YO'Q.
-- Har bir tana prod dagi haqiqiy tana (md5 pastda) bilan BAYTMA-BAYT bir xil, faqat ogohlantirish qo'shimchalari bilan (qo'shimchalar '20270212010500' izohi bilan).
--
-- QOIDALAR:
--  * takror operation_id: ogohlantirishsiz qaytadi (tasdiq/qabul/sotuv - javob jurnalga ogohlantirishsiz yoziladi yoki erta qaytadi).
--  * ogohlantirishni hisoblash xatosi to'lovni YIQITMAYDI (ichki begin/exception, null).
--  * jami NOMA'LUM (NULL) = "solishtirib bo'lmadi", hech qachon 0 emas.
--
-- YO'LLAR:
--  1) t2_tomon_tolov_qaror_v1: 'tasdiq' da hosil bo'lgan t2_tolov uchun _t2_tolov_ogoh_v1 (shartnoma summasi - oldingi to'lovlar). 'rad' da yo'q.
--     DIQQAT: yangi t2_tolov qatorida operation_id NULL (asl tana shunday); _t2_tolov_ogoh_v1 dublikatni faqat operation_id si BOR boshqa qatorlar
--     bilan solishtiradi - ikkita operation_id siz bir xil to'lov o'zaro dublikat sanalmaydi. Yordamchi ataylab o'zgartirilmadi.
--  2) t2_sverka_import_v1: har YANGI to'lov/avans qatori uchun _t2_tolov_ogoh_v1 (qator saqlangandan keyin, partiya ichidagi tartib bilan: oldingi qatorlar
--     "oldingi" ga kiradi, shuning uchun faqat summani oshirgan qator belgilanadi). Javobga bitta yig'ma: {soni, qatorlar: dastlabki 5 {i,id,ogohlantirish},
--     solishtirib_bolmadi: N}. Qator ichidagi natija o'zgarmaydi. 'sotuv' (F3) qatorlari va takror qatorlar tegilmaydi. Narx: har yangi qator uchun 1 ta
--     yordamchi chaqiruv (partiya <= 200).
--  3) t2_bux_bank_qabul_v1: shartnomaga qabul qilingan YANGI t2_tolov uchun. Oylik (ish haqi) tarmog'i to'lov emas - tegilmaydi. Mavjud to'lov topilsa jim.
--  4) t2_sotuv_tolov_yoz_v1: jami = t2_sotuv_bitim.summa (bitimning o'z shartnoma summasi; grafik jami shunga tenglashtiriladi - t2_sotuv_grafik_saqla_v1);
--     NULL bo'lsa (masalan bron bosqichi) "solishtirib bo'lmadi". Oldingi = shu bitimning faol to'lovlari, qaytarim ayiriladi (t2_sotuv_bitim_v1 dagi qoida).
--     Dublikat: shu bitimda bir xil tur/summa/sana. Qaytarim uchun ogohlantirish yo'q. Valyuta: to'lov valyutasi saqlanmaydi, bitim valyutasida deb olinadi.
--
-- Qo'llashdan oldin 4 funksiya tanasi (md5) va 2 yordamchi tekshiriladi; mos kelmasa to'xtaydi. Jadval/indeks/ustun yo'q. Huquqlar o'zgarmaydi.

begin;

do $pre$
declare v_h text;
begin
  if to_regprocedure('public._t2_tolov_ogoh_v1(bigint)') is null or to_regprocedure('public._t2_tolov_ogoh_qur_v1(text,numeric,numeric,numeric,bigint,text)') is null then
    raise exception 'TOLOV_YOLLAR: avval 20270212010400 qo''llanishi kerak (yordamchilar yo''q)';
  end if;
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h from pg_proc p where p.oid = to_regprocedure('public.t2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)');
  if v_h is distinct from '67f56d96654918129571ac3137293625' then
    raise exception 'TOLOV_YOLLAR: t2_tomon_tolov_qaror_v1 kutilgan (prod) ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h from pg_proc p where p.oid = to_regprocedure('public.t2_sverka_import_v1(bigint,bigint,jsonb,uuid)');
  if v_h is distinct from '82f42cf43cc6cf5357f8ed6d43d80021' then
    raise exception 'TOLOV_YOLLAR: t2_sverka_import_v1 kutilgan (prod) ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h from pg_proc p where p.oid = to_regprocedure('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid)');
  if v_h is distinct from '2cbd8cf3ea1ec5708c23a616d22a5384' then
    raise exception 'TOLOV_YOLLAR: t2_bux_bank_qabul_v1 kutilgan (prod) ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h from pg_proc p where p.oid = to_regprocedure('public.t2_sotuv_tolov_yoz_v1(bigint,bigint,bigint,date,numeric,text,text,text,text,uuid)');
  if v_h is distinct from 'af941531f3cd9dec558a792aa886e7e8' then
    raise exception 'TOLOV_YOLLAR: t2_sotuv_tolov_yoz_v1 kutilgan (prod) ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
end $pre$;

CREATE OR REPLACE FUNCTION public.t2_tomon_tolov_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_qaror text, p_izoh text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t public.t2_tomon_tolov; v_tid bigint; v_g jsonb; v_o jsonb;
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
    -- 20270212010500: tasdiq t2_tolov yozadi; qoldiqdan oshsa / dublikat bo'lsa FAQAT ogohlantirish (to'lov o'zgarmaydi, xato to'lovni buzmaydi)
    begin v_o := public._t2_tolov_ogoh_v1(v_tid); exception when others then v_o := null; end;
  end if;
  update public.t2_tomon_tolov set holat = case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, tolov_id = v_tid,
         qaror_actor_id = p_actor_id, qaror_vaqti = now(), qaror_izoh = nullif(btrim(coalesce(p_izoh, '')), '') where id = t.id;
  return jsonb_build_object('ok', true, 'id', t.id, 'holat', case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, 'tolov_id', v_tid)
    || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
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
  v_o jsonb; v_on integer := 0; v_ob integer := 0; v_oq jsonb := '[]'::jsonb;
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
      -- 20270212010500: yangi yozilgan to'lov/avans qatori uchun ogohlantirish (qator saqlanishi o'zgarmaydi; xato qatorni buzmaydi). Yig'ma: son + dastlabki 5 qator.
      if v_holat = 'yangi' and v_tur <> 'sotuv' and v_id is not null then
        begin v_o := public._t2_tolov_ogoh_v1(v_id); exception when others then v_o := null; end;
        if v_o is not null then
          if v_o ? 'oshiq' or v_o ? 'dublikat' then
            v_on := v_on + 1;
            if jsonb_array_length(v_oq) < 5 then v_oq := v_oq || jsonb_build_array(jsonb_build_object('i', v_i, 'id', v_id, 'ogohlantirish', v_o)); end if;
          elsif v_o ? 'solishtirib_bolmadi' then v_ob := v_ob + 1; end if;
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
  -- Ogohlantirish javobga qo'shiladi, lekin buyruq jurnaliga YOZILMAYDI: takror operation_id ogohlantirishsiz qaytadi.
  if v_on > 0 or v_ob > 0 then
    return v_res || jsonb_build_object('ogohlantirish', jsonb_build_object('soni', v_on, 'qatorlar', v_oq)
      || case when v_ob > 0 then jsonb_build_object('solishtirib_bolmadi', v_ob) else '{}'::jsonb end);
  end if;
  return v_res;
end $function$;

CREATE OR REPLACE FUNCTION public.t2_bux_bank_qabul_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qator_id bigint, p_shartnoma_id bigint, p_oylik_id bigint, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_prev jsonb; b public.t2_bux_bank_qator%rowtype; s public.t2_shartnoma%rowtype; y public.t2_hr_oylik%rowtype; v_tid bigint; v_tur text; v_dt text; v_kt text; v_pid bigint; v_res jsonb; v_o jsonb;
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
      -- 20270212010500: faqat YANGI yozilgan to'lov uchun ogohlantirish (mavjud to'lov topilsa - jim)
      begin v_o := public._t2_tolov_ogoh_v1(v_tid); exception when others then v_o := null; end;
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
  return v_res
    || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
end $function$;

CREATE OR REPLACE FUNCTION public.t2_sotuv_tolov_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bitim_id bigint, p_sana date, p_summa numeric, p_tur text, p_usul text, p_hujjat text, p_izoh text, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v jsonb; b record; v_id bigint; r jsonb; v_o jsonb; v_old numeric; v_dub bigint;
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
  -- 20270212010500: jami = bitimning o'z shartnoma summasi (t2_sotuv_bitim.summa; NULL = noma'lum, taqqoslanmaydi); oldingi = shu bitimning faol to'lovlari
  -- (qaytarim ayiriladi - t2_sotuv_bitim_v1 dagi qoida). Qaytarim uchun ogohlantirish yo'q. Xato to'lovni buzmaydi.
  begin
    if coalesce(p_tur, 'tolov') <> 'qaytarim' then
      select x.id into v_dub from public.t2_sotuv_tolov x
       where x.bitim_id = p_bitim_id and x.holat = 'faol' and x.id <> v_id and x.tur = coalesce(p_tur, 'tolov')
         and x.summa = round(p_summa, 2) and x.sana = p_sana order by x.id limit 1;
      select coalesce(sum(case when x.tur = 'qaytarim' then -x.summa else x.summa end), 0) into v_old
        from public.t2_sotuv_tolov x where x.bitim_id = p_bitim_id and x.holat = 'faol' and x.id <> v_id;
      v_o := public._t2_tolov_ogoh_qur_v1('sotuv', b.summa, v_old, round(p_summa, 2), v_dub, case when b.summa is null then 'SOTUV_SUMMA_YOQ' end);
    end if;
  exception when others then v_o := null;
  end;
  r := jsonb_build_object('ok', true, 'id', v_id);
  r := public._t2_sotuv_op_yoz(p_operation_id, p_kompaniya_id, 'tolov_yoz', r);
  -- Ogohlantirish operatsiya jurnaliga YOZILMAYDI: takror operation_id ogohlantirishsiz qaytadi.
  return r
    || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
exception when check_violation then return jsonb_build_object('ok', false, 'code', 'QATOR_NOTOGRI', 'xato', sqlerrm);
end $function$;

commit;
