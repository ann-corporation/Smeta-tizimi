-- ROLLBACK: 20270212004920_t2_bux_avto_sync_v1. Triggerlar, ishchi, cron, xabar RPC lari va ustunlar olib tashlanadi; sverka funksiyalari avvalgi matnga qaytadi.
-- Navbat qatorlari (tur=bux_sync) o'chiriladi; yaratilgan provodka/F-3 obyekt_id lari O'ZGARTIRILMAYDI (ular ma'lumot).
begin;
do $c$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then if exists (select 1 from cron.job where jobname = 't2_bux_avto_sync_fon') then perform cron.unschedule('t2_bux_avto_sync_fon'); end if; end if; end $c$;
do $$ declare r record; v_op text; begin for r in select * from (values ('public.t2_forma3'), ('public.t2_tolov'), ('public.t2_akt')) v(tbl) loop if to_regclass(r.tbl) is null then continue; end if; foreach v_op in array array['insert','update','delete'] loop execute format('drop trigger if exists %I on %s', 't2_bux_sync_navbat_' || v_op, r.tbl); end loop; end loop; end $$;
drop function if exists public.t2_kesh_bux_sync_fon_ishchi_v1(integer, integer);
drop function if exists public._t2_bux_sync_tr_forma3();
drop function if exists public._t2_bux_sync_tr_tolov();
drop function if exists public._t2_bux_sync_tr_fakt();
drop function if exists public._t2_bux_sync_navbatga_v1(jsonb);
delete from public.t2_hisob_navbat where tur = 'bux_sync';
drop function if exists public.t2_tolov_sorov_xabar_navbat_v1(integer);
drop function if exists public.t2_tolov_sorov_xabar_natija_v1(bigint[], boolean);
drop index if exists public.t2_tolov_sorov_xabar_ix;
alter table public.t2_tolov_sorov drop column if exists xabar_vaqt, drop column if exists xabar_urinish, drop column if exists xabar_yuborildi;

-- sverka funksiyalari: avvalgi matn (obyekt_id = null)
create or replace function public.t2_sverka_yozuv_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_tur text,
  p_yozuv_id bigint, p_kutilgan_versiya integer, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb; v_id bigint; v_ver integer; v_holat text; v_sh public.t2_shartnoma%rowtype;
  v_sana date; v_summa numeric; v_boshi date; v_oxiri date; v_f3 text; v_m jsonb := coalesce(p_malumot, '{}'::jsonb);
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_tur not in ('ds', 'f3_sotuv') then return jsonb_build_object('ok', false, 'code', 'TUR_INVALID'); end if;
  if jsonb_typeof(v_m) <> 'object' then return jsonb_build_object('ok', false, 'code', 'MALUMOT_INVALID'); end if;
  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;

  if p_tur = 'ds' then
    v_holat := coalesce(nullif(v_m->>'holat', ''), 'faol');
    if v_holat not in ('faol', 'bekor') or (p_yozuv_id is null and v_holat = 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_INVALID'); end if;
    v_sana := nullif(v_m->>'sana', '')::date; v_summa := nullif(v_m->>'jami_nds_bilan', '')::numeric;
    if p_yozuv_id is null and (v_sana is null or v_summa is null or v_summa < 0 or nullif(btrim(coalesce(v_m->>'raqam', '')), '') is null) then
      return jsonb_build_object('ok', false, 'code', 'DS_MAYDON', 'xabar', 'DS: raqam, sana va jami summa (QQS bilan, ≥ 0) majburiy.');
    end if;
    if p_yozuv_id is null then
      insert into public.t2_shartnoma_ds(kompaniya_id, shartnoma_id, raqam, sana, jami_nds_bilan, izoh, kim)
      values (p_kompaniya_id, p_shartnoma_id, btrim(v_m->>'raqam'), v_sana, round(v_summa, 2), nullif(v_m->>'izoh', ''), 'actor:' || p_actor_id)
      returning id, versiya into v_id, v_ver;
    else
      select versiya into v_ver from public.t2_shartnoma_ds where id = p_yozuv_id and shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
      if not found then return jsonb_build_object('ok', false, 'code', 'YOZUV_NOT_FOUND'); end if;
      if p_kutilgan_versiya is null or v_ver <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_ver); end if;
      if v_summa is not null and v_summa < 0 then return jsonb_build_object('ok', false, 'code', 'DS_MAYDON'); end if;
      update public.t2_shartnoma_ds set
        raqam = coalesce(nullif(btrim(coalesce(v_m->>'raqam', '')), ''), raqam), sana = coalesce(v_sana, sana),
        jami_nds_bilan = coalesce(round(v_summa, 2), jami_nds_bilan), izoh = case when v_m ? 'izoh' then nullif(v_m->>'izoh', '') else izoh end,
        holat = v_holat, versiya = versiya + 1, yangilandi = now()
       where id = p_yozuv_id returning id, versiya into v_id, v_ver;
    end if;

  else -- f3_sotuv: mavjud t2_forma3 ga manba='sotuv'
    v_holat := coalesce(nullif(v_m->>'holat', ''), 'qoralama');
    if v_holat not in ('qoralama', 'tayyor', 'imzolangan', 'bekor') or (p_yozuv_id is null and v_holat = 'bekor') then
      return jsonb_build_object('ok', false, 'code', 'HOLAT_INVALID');
    end if;
    v_sana := nullif(v_m->>'sotuv_sana', '')::date; v_summa := nullif(v_m->>'sotuv_summa', '')::numeric;
    v_boshi := nullif(v_m->>'davr_boshi', '')::date; v_oxiri := nullif(v_m->>'davr_oxiri', '')::date;
    if p_yozuv_id is null then
      if v_sana is null or v_summa is null or v_summa = 0 then
        return jsonb_build_object('ok', false, 'code', 'F3_SOTUV_MAYDON', 'xabar', 'F3: sotuv sanasi va summasi (QQS bilan, 0 emas) majburiy.');
      end if;
      v_oxiri := coalesce(v_oxiri, v_sana); v_boshi := coalesce(v_boshi, v_oxiri);
      if v_boshi > v_oxiri then return jsonb_build_object('ok', false, 'code', 'DAVR_INVALID'); end if;
      insert into public.t2_forma3(kompaniya_id, loyiha_id, obyekt_id, shartnoma_id, raqam, davr_boshi, davr_oxiri, holat, izoh,
                                   operation_id, actor_id, manba, sotuv_summa, sotuv_sana, nds_foiz)
      values (p_kompaniya_id, v_sh.loyiha_id, null, p_shartnoma_id, nullif(btrim(coalesce(v_m->>'raqam', '')), ''), v_boshi, v_oxiri, v_holat,
              nullif(v_m->>'izoh', ''), p_operation_id, p_actor_id, 'sotuv', round(v_summa, 2), v_sana, coalesce(nullif(v_m->>'nds_foiz', '')::numeric, 12))
      on conflict do nothing
      returning id, versiya into v_id, v_ver;
      if v_id is null then return jsonb_build_object('ok', false, 'code', 'F3_TAKROR', 'xabar', 'Shu sana, raqam va summali F3 allaqachon bor.'); end if;
    else
      select manba, versiya into v_f3, v_ver from public.t2_forma3 where id = p_yozuv_id and shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
      if not found then return jsonb_build_object('ok', false, 'code', 'YOZUV_NOT_FOUND'); end if;
      if v_f3 <> 'sotuv' then return jsonb_build_object('ok', false, 'code', 'F3_F2_DAN', 'xabar', 'F2 asosidagi F3 bu yerda tahrirlanmaydi.'); end if;
      if p_kutilgan_versiya is null or v_ver <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_ver); end if;
      if v_summa is not null and v_summa = 0 then return jsonb_build_object('ok', false, 'code', 'F3_SOTUV_MAYDON'); end if;
      update public.t2_forma3 set
        sotuv_sana = coalesce(v_sana, sotuv_sana), sotuv_summa = coalesce(round(v_summa, 2), sotuv_summa),
        raqam = case when v_m ? 'raqam' then nullif(btrim(coalesce(v_m->>'raqam', '')), '') else raqam end,
        davr_boshi = coalesce(v_boshi, davr_boshi), davr_oxiri = coalesce(v_oxiri, davr_oxiri),
        nds_foiz = coalesce(nullif(v_m->>'nds_foiz', '')::numeric, nds_foiz),
        izoh = case when v_m ? 'izoh' then nullif(v_m->>'izoh', '') else izoh end,
        holat = v_holat, versiya = versiya + 1, yangilandi = now()
       where id = p_yozuv_id returning id, versiya into v_id, v_ver;
    end if;
  end if;

  perform public.t2_audit_yoz(p_kompaniya_id, 'sverka_yozuv_v1', 'nakopitelniy_svod', null,
    format('tur=%s shartnoma=%s yozuv=%s holat=%s', p_tur, p_shartnoma_id, v_id, v_holat), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'versiya', v_ver, 'tur', p_tur);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sverka_yozuv_v1', v_res);
  return v_res;
end $$;

create or replace function public.t2_sverka_import_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qatorlar jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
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
          values (p_kompaniya_id, v_sh.loyiha_id, null, v_sh.id, v_raqam, coalesce(nullif(v_e->>'davr_boshi', '')::date, v_sana), v_sana, v_holat,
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
end $$;

drop function if exists public._t2_sverka_obyekt_v1(bigint, bigint);
commit;
