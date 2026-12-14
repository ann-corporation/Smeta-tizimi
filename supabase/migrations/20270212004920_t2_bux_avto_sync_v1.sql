-- T2-BUX-AVTO-SYNC-V1 (egasi: sverka F-3 obyektsiz qolmasin; provodka o'zi yozilsin; token to'lov so'rovi haqida superadmin xabardor bo'lsin).
-- Prodga qo'llanmaydi (egasi ruxsati: trigger + cron + ustun). Yangi pul formulasi YO'Q: provodkani mavjud t2_bux_avto_provodka_v1 (-> _t2_bux_sync delta) yozadi.
--
-- 1) Sverka F-3 obyektsiz yaratilardi (t2_sverka_import_v1 / t2_sverka_yozuv_v1: obyekt_id = null) -> obyekt P&L va akt-sverka tenglikda "noma'lum".
--    Endi: aniq obyekt shartnomaga bog'langan (t2_shartnoma_bog, holat='faol') bo'lsa — shu; bo'lmasa shartnomada AYNAN BITTA faol obyekt (t2_shartnoma_bog),
--    undan keyin _t2_bux_sh_obyekt (t2_shartnoma_qoshimcha_bog, bitta bo'lsa); aks holda NULL (noma'lum, 0 emas). Mavjud F-3 qatorlari: ops/bux-sverka-f3-obyekt-backfill-123.sql (alohida, egasi tasdiqlaydi).
-- 2) Provodka faqat qo'lda amaldan yozilardi. Endi F-3 / fakt (t2_akt tur='fakt') / to'lov yozuvlari t2_hisob_navbat ga BITTA (kompaniya, oy) elementini qo'yadi
--    (stale-while-revalidate: trigger hisoblamaydi, faqat navbat; o'zgarmasa qayta yozilmaydi), pg_cron ishchisi mavjud t2_bux_avto_provodka_v1 ni chaqiradi.
-- 3) Token xaridi: t2_tolov_sorov yaratilganda superadminlarga Telegram xabari (xabar navbati ustunlari + 2 RPC; yuborish — /api/telegram/monitor {tolov:true} va sb-yoz fon).
begin;

-- ===================== 1) SVERKA F-3 OBYEKTI =====================
create or replace function public._t2_sverka_obyekt_v1(p_shartnoma_id bigint, p_obyekt_id bigint default null) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_obyekt_id is not null and exists (select 1 from public.t2_shartnoma_bog b where b.shartnoma_id = p_shartnoma_id and b.obyekt_id = p_obyekt_id and b.holat = 'faol') then p_obyekt_id
    else coalesce(
      (select case when count(distinct b.obyekt_id) = 1 then min(b.obyekt_id) end from public.t2_shartnoma_bog b where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol'),
      public._t2_bux_sh_obyekt(p_shartnoma_id)) end
$$;
revoke all on function public._t2_sverka_obyekt_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_sverka_obyekt_v1(bigint, bigint) to service_role;

/* t2_sverka_yozuv_v1: faqat f3_sotuv yaratish/yangilashda obyekt_id; qolgan tana 20261106820000 dagidek. */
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
      values (p_kompaniya_id, v_sh.loyiha_id, public._t2_sverka_obyekt_v1(p_shartnoma_id, nullif(v_m->>'obyekt_id', '')::bigint), p_shartnoma_id, nullif(btrim(coalesce(v_m->>'raqam', '')), ''), v_boshi, v_oxiri, v_holat,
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
        obyekt_id = coalesce(obyekt_id, public._t2_sverka_obyekt_v1(p_shartnoma_id, nullif(v_m->>'obyekt_id', '')::bigint)),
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

/* t2_sverka_import_v1: faqat sotuv F3 yaratishda obyekt_id; qolgan tana 20270208001200 dagidek. */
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
end $$;

comment on function public.t2_sverka_import_v1(bigint, bigint, jsonb, uuid) is
  'Sverka importi (20270212004920: sotuv F3 obyekt_id = aniq bog''langan obyekt, yoki shartnomadagi yagona faol obyekt, yoki _t2_bux_sh_obyekt; aks holda NULL). versiya: tarix.';

-- ===================== 2) PROVODKA AVTO-SYNC NAVBATI =====================
-- Navbat elementi: tur='bux_sync', obyekt_id=0, kalit='k=<kompaniya>|d=<YYYY-MM>' (BITTA kompaniya x oy; takror yozuv yo'q). Trigger FAQAT shu yozuvni qo'yadi:
-- mavjud smeta-domen funksiyasi _t2_hisob_navbatga_v1 (ochiq element qayta yozilmaydi; 5 daqiqada bir marta yangilanadi). Hisob trigger ichida YO'Q.
-- p_juftlar: [{"k": kompaniya_id, "d": "YYYY-MM-DD"}, ...]; buxgalteriyasi boshlanmagan kompaniya navbat olmaydi.
create or replace function public._t2_bux_sync_navbatga_v1(p_juftlar jsonb) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare x record;
begin
  if p_juftlar is null then return; end if;
  for x in
    select distinct (e ->> 'k')::bigint as k, to_char(date_trunc('month', (e ->> 'd')::date), 'YYYY-MM') as oy
      from jsonb_array_elements(p_juftlar) e where e ->> 'k' is not null and e ->> 'd' is not null
  loop
    if exists (select 1 from public.t2_bux_hisob h where h.kompaniya_id = x.k) then
      perform public._t2_hisob_navbatga_v1('bux_sync', x.k, 0, format('k=%s|d=%s', x.k, x.oy), 0, jsonb_build_object('oy', x.oy), false);
    end if;
  end loop;
end $$;
create or replace function public._t2_bux_sync_tr_forma3() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', kompaniya_id, 'd', coalesce(sotuv_sana, davr_oxiri, current_date))) from old_t));
  elsif tg_op = 'INSERT' then
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', kompaniya_id, 'd', coalesce(sotuv_sana, davr_oxiri, current_date))) from new_t));
  else
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', s.kompaniya_id, 'd', coalesce(s.sotuv_sana, s.davr_oxiri, current_date)))
      from (select kompaniya_id, sotuv_sana, davr_oxiri from new_t union all select kompaniya_id, sotuv_sana, davr_oxiri from old_t) s));
  end if;
  return null;
end $$;

create or replace function public._t2_bux_sync_tr_tolov() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', kompaniya_id, 'd', coalesce(sana, current_date))) from old_t));
  elsif tg_op = 'INSERT' then
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', kompaniya_id, 'd', coalesce(sana, current_date))) from new_t));
  else
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', s.kompaniya_id, 'd', coalesce(s.sana, current_date)))
      from (select kompaniya_id, sana from new_t union all select kompaniya_id, sana from old_t) s));
  end if;
  return null;
end $$;

-- Fakt: t2_akt da tur='fakt' (F2 va boshqa aktlar bu yerda navbat qo'ymaydi).
create or replace function public._t2_bux_sync_tr_fakt() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', kompaniya_id, 'd', coalesce(oy, current_date))) from old_t where tur = 'fakt'));
  elsif tg_op = 'INSERT' then
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', kompaniya_id, 'd', coalesce(oy, current_date))) from new_t where tur = 'fakt'));
  else
    perform public._t2_bux_sync_navbatga_v1((select jsonb_agg(distinct jsonb_build_object('k', s.kompaniya_id, 'd', coalesce(s.oy, current_date)))
      from (select kompaniya_id, oy from new_t where tur = 'fakt' union all select kompaniya_id, oy from old_t where tur = 'fakt') s));
  end if;
  return null;
end $$;
revoke all on function public._t2_bux_sync_navbatga_v1(jsonb), public._t2_bux_sync_tr_forma3(), public._t2_bux_sync_tr_tolov(), public._t2_bux_sync_tr_fakt() from public, anon, authenticated;

do $$
declare r record; v_op text; v_ref text;
begin
  for r in select * from (values ('public.t2_forma3', '_t2_bux_sync_tr_forma3'), ('public.t2_tolov', '_t2_bux_sync_tr_tolov'), ('public.t2_akt', '_t2_bux_sync_tr_fakt')) v(tbl, fn)
  loop
    if to_regclass(r.tbl) is null then raise exception 'bux sync navbat: jadval yo''q %', r.tbl; end if;
    foreach v_op in array array['INSERT','UPDATE','DELETE'] loop
      v_ref := case v_op when 'INSERT' then 'NEW TABLE AS new_t' when 'DELETE' then 'OLD TABLE AS old_t' else 'OLD TABLE AS old_t NEW TABLE AS new_t' end;
      execute format('drop trigger if exists %I on %s', 't2_bux_sync_navbat_' || lower(v_op), r.tbl);
      execute format('create trigger %I after %s on %s referencing %s for each statement execute function public.%I()',
                     't2_bux_sync_navbat_' || lower(v_op), v_op, r.tbl, v_ref, r.fn);
    end loop;
  end loop;
end $$;

-- ISHCHI: navbatdagi kompaniyalar uchun MAVJUD t2_bux_avto_provodka_v1 (delta; idempotent). Aktor: oxirgi avto-provodka aktori, bo'lmasa bugalter/boss/admin.
-- Nomi t2_kesh_* (navbat jadvalining egasi - smeta domeni, t2_kesh_bux_pnl_fon_ishchi_v1 bilan bir xil naqsh). Bir kompaniya uchun bir nechta oy elementi - bitta sync.
-- Yozuv yo'qolmasin: elementlar sync'DAN OLDIN yopiladi (shu tranzaksiyada); sync paytida kelgan yangi yozuvning trigeri yopuvchi tranzaksiya commit bo'lguncha kutadi
-- va elementni qayta ochadi. Xato bo'lsa element qayta ochiladi (oxirgi_xato), 10 daqiqadan keyin qayta uriniladi.
create or replace function public.t2_kesh_bux_sync_fon_ishchi_v1(p_byudjet_ms integer default 20000, p_limit integer default 5)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_t0 timestamptz := clock_timestamp(); v_ish jsonb := '[]'::jsonb; c record; a record; v_r jsonb; v_boshi timestamptz; v_ok boolean; v_xato text; v_n integer := 0;
begin
  -- bo'sh navbat: bitta indeksli EXISTS va darhol chiqish - boshqa hech narsa qilinmaydi
  if not exists (select 1 from public.t2_hisob_navbat n where n.tur = 'bux_sync' and n.so_ralgan is not null) then return jsonb_build_object('ok', true, 'kompaniyalar', 0, 'ish', '[]'::jsonb); end if;
  if not pg_try_advisory_xact_lock(hashtextextended('t2_bux_sync_fon_ishchi', 0)) then return jsonb_build_object('ok', true, 'otkazildi', 'band'); end if;
  for c in
    select n.kompaniya_id from public.t2_hisob_navbat n
     where n.tur = 'bux_sync' and n.so_ralgan is not null
       and (n.oxirgi_xato is null or n.oxirgi_urinish is null or n.oxirgi_urinish < now() - interval '10 minutes')
     group by n.kompaniya_id order by min(n.so_ralgan) limit greatest(coalesce(p_limit, 5), 1)
  loop
    exit when extract(epoch from clock_timestamp() - v_t0) * 1000 > p_byudjet_ms;
    v_boshi := clock_timestamp(); v_ok := false; v_xato := 'AKTOR_YOQ'; v_n := v_n + 1;
    update public.t2_hisob_navbat set so_ralgan = null, oxirgi_urinish = now() where tur = 'bux_sync' and kompaniya_id = c.kompaniya_id and so_ralgan is not null;
    for a in
      select q.s, q.id from (
        select 0 as s, (select p.aktor_id from public.t2_bux_provodka p where p.kompaniya_id = c.kompaniya_id and p.tur = 'avto' and p.aktor_id is not null order by p.id desc limit 1) as id
        union all
        select 1, z.foydalanuvchi_id from (
          select az.foydalanuvchi_id from public.t2_azolik az join public.t2_foydalanuvchi u on u.id = az.foydalanuvchi_id and u.holat = 'faol'
           where az.kompaniya_id = c.kompaniya_id and az.holat = 'faol' and az.rol in ('bugalter', 'boss', 'admin')
           order by (az.rol = 'bugalter') desc, (az.rol = 'boss') desc, az.id limit 3) z
      ) q where q.id is not null order by q.s
    loop
      begin
        v_r := public.t2_bux_avto_provodka_v1(a.id, c.kompaniya_id, false, gen_random_uuid());
        if v_r ->> 'ok' = 'true' or v_r ->> 'code' = 'BOSHLANMAGAN' then v_ok := true; v_xato := null; exit; end if;
        v_xato := left(coalesce(v_r ->> 'code', 'XATO'), 200);
      exception when others then
        v_xato := left(sqlerrm, 200);
      end;
    end loop;
    if v_ok then
      update public.t2_hisob_navbat set oxirgi_hisob = now(), oxirgi_xato = null, oxirgi_ms = (extract(epoch from clock_timestamp() - v_boshi) * 1000)::integer
       where tur = 'bux_sync' and kompaniya_id = c.kompaniya_id and oxirgi_urinish = now();
    else
      update public.t2_hisob_navbat set so_ralgan = now(), oxirgi_xato = v_xato where tur = 'bux_sync' and kompaniya_id = c.kompaniya_id and so_ralgan is null and oxirgi_urinish = now();
    end if;
    v_ish := v_ish || jsonb_build_array(jsonb_build_object('kompaniya_id', c.kompaniya_id, 'ok', v_ok, 'xato', v_xato));
  end loop;
  return jsonb_build_object('ok', true, 'kompaniyalar', v_n, 'ish', v_ish);
end $$;
revoke all on function public.t2_kesh_bux_sync_fon_ishchi_v1(integer, integer) from public, anon, authenticated;
grant execute on function public.t2_kesh_bux_sync_fon_ishchi_v1(integer, integer) to service_role;

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2_bux_avto_sync_fon') then perform cron.unschedule('t2_bux_avto_sync_fon'); end if;
    perform cron.schedule('t2_bux_avto_sync_fon', '*/5 * * * *', $$set local statement_timeout = '60s'; select public.t2_kesh_bux_sync_fon_ishchi_v1()$$);
  end if;
end $c$;
-- ===================== 3) TOKEN TO'LOV SO'ROVI -> SUPERADMIN XABARI =====================
alter table public.t2_tolov_sorov add column if not exists xabar_vaqt timestamptz;
alter table public.t2_tolov_sorov add column if not exists xabar_urinish smallint not null default 0;
alter table public.t2_tolov_sorov add column if not exists xabar_yuborildi timestamptz;
create index if not exists t2_tolov_sorov_xabar_ix on public.t2_tolov_sorov (id) where xabar_yuborildi is null and holat = 'kutilmoqda';

-- Xabar navbati (service_role): kutilayotgan, hali xabar berilmagan so'rovlar (so'nggi 7 kun, ko'pi bilan 3 urinish; 15 daqiqa band qilinadi) + superadminlar.
create or replace function public.t2_tolov_sorov_xabar_navbat_v1(p_limit integer default 10) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_s jsonb; v_a jsonb;
begin
  with t as (
    select s.id from public.t2_tolov_sorov s
     where s.holat = 'kutilmoqda' and s.xabar_yuborildi is null and s.xabar_urinish < 3 and s.yaratildi > now() - interval '7 days'
       and (s.xabar_vaqt is null or s.xabar_vaqt < now() - interval '15 minutes')
     order by s.id limit least(greatest(coalesce(p_limit, 10), 1), 50) for update skip locked
  ), u as (
    update public.t2_tolov_sorov s set xabar_vaqt = now(), xabar_urinish = s.xabar_urinish + 1 from t where s.id = t.id returning s.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'summa_som', u.summa_som, 'token', u.token, 'usul', u.usul, 'paket', u.paket_kod,
           'kompaniya_id', u.kompaniya_id, 'kompaniya', k.nom) order by u.id), '[]'::jsonb)
    into v_s from u left join public.t2_kompaniya k on k.id = u.kompaniya_id;
  select coalesce(jsonb_agg(distinct az.foydalanuvchi_id), '[]'::jsonb) into v_a
    from public.t2_azolik az join public.t2_foydalanuvchi f on f.id = az.foydalanuvchi_id and f.holat = 'faol'
   where az.rol = 'superadmin' and az.holat = 'faol';
  return jsonb_build_object('ok', true, 'sorovlar', v_s, 'superadminlar', v_a);
end $$;

create or replace function public.t2_tolov_sorov_xabar_natija_v1(p_idlar bigint[], p_yuborildi boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  if p_idlar is null or cardinality(p_idlar) = 0 or cardinality(p_idlar) > 100 then return jsonb_build_object('ok', false, 'code', 'ROYXAT'); end if;
  if coalesce(p_yuborildi, false) then
    update public.t2_tolov_sorov set xabar_yuborildi = now() where id = any (p_idlar) and xabar_yuborildi is null;
  else
    update public.t2_tolov_sorov set xabar_vaqt = null where id = any (p_idlar) and xabar_yuborildi is null;   -- keyingi navbatda qayta (urinish hisobi saqlanadi, <= 3)
  end if;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'yangilandi', v_n);
end $$;
revoke all on function public.t2_tolov_sorov_xabar_navbat_v1(integer), public.t2_tolov_sorov_xabar_natija_v1(bigint[], boolean) from public, anon, authenticated;
grant execute on function public.t2_tolov_sorov_xabar_navbat_v1(integer), public.t2_tolov_sorov_xabar_natija_v1(bigint[], boolean) to service_role;

comment on function public.t2_kesh_bux_sync_fon_ishchi_v1(integer, integer) is 'pg_cron ishchisi: t2_hisob_navbat (tur=bux_sync) dagi kompaniyalar uchun mavjud t2_bux_avto_provodka_v1 (delta, idempotent).';
comment on function public.t2_tolov_sorov_xabar_navbat_v1(integer) is 'Token to''lov so''rovi xabari navbati (service_role): Pages Functions superadminlarga Telegram yuboradi, natijani t2_tolov_sorov_xabar_natija_v1 ga yozadi.';

commit;
