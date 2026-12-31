-- ROLLBACK 20270303180000_t2_tashqi_tomon_huquq_v1: yamoqlar aniq teskari almashtiriladi, yordamchi funksiyalar o'chiriladi. Ma'lumotga tegmaydi.
begin;
set local lock_timeout = '3s';

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', $q$/* yakka_texnadzor_v1 */$q$, null, 1, $q$  v_inn := coalesce(v_inn, a.qabul_inn, case when v_rejim = 'mavjud' and public._t2_yakka_texnadzor_mi_v1(p_actor_id, p_mavjud_kompaniya_id, a.qabul_rol) /* yakka_texnadzor_v1 */
    then (select nullif(btrim(coalesce(k.inn, '')), '') from public.t2_kompaniya k where k.id = p_mavjud_kompaniya_id) end);
  if v_inn is null and v_rejim = 'mavjud' and public._t2_yakka_texnadzor_mi_v1(p_actor_id, p_mavjud_kompaniya_id, a.qabul_rol) then
    null;  -- shaxsiy ish joyida STIR bo'lmasligi mumkin: aloqa STIRsiz ulanadi (kod bilan qabul qilishdagidek)
  elsif v_inn is null or v_inn !~ '^[0-9]{9}$' then$q$,
      $q$  v_inn := coalesce(v_inn, a.qabul_inn);
  if v_inn is null or v_inn !~ '^[0-9]{9}$' then$q$),
    (2, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_tomon_predpisaniya_mi_v1$q$, null, 1, $q$  if p_turi in ('predpisaniya', 'remark') and public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, a.id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Bank va investor predpisaniya yoki remark yozmaydi');
  end if;
  if p_turi = 'predpisaniya' and not public._t2_tomon_predpisaniya_mi_v1(p_kompaniya_id, a.id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Predpisaniyani buyurtmachi yoki nazorat tomoni yozadi. Savol yoki boshqa murojaat yozishingiz mumkin');
  end if;
  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (3, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$t.obyekt_id is distinct from p_obyekt_id$q$, null, 1, $q$  -- Qoralama faqat o'z obyekti va o'z aloqasida davom etadi (boshqa obyekt nomi bilan predpisaniya ketmasin).
  if t.obyekt_id is distinct from p_obyekt_id or (ob.kompaniya_id <> p_kompaniya_id and t.aloqa_id is distinct from p_aloqa_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Tekshiruv bu obyektga tegishli emas');
  end if;
  if t.holat = 'yakunlandi' then$q$,
      $q$  if t.holat = 'yakunlandi' then$q$),
    (4, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_tomon_predpisaniya_mi_v1$q$, null, 1, $q$    if not public._t2_tomon_predpisaniya_mi_v1(p_kompaniya_id, a.id, p_obyekt_id) then
      return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Tekshiruvni buyurtmachi yoki nazorat tomoni yozadi');
    end if;
    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (5, 'public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$, null, 1, $q$    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$,
      $q$    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and exists$q$),
    (6, 'public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$MOLIYACHI_FAQAT_KORISH$q$, null, 1, $q$    if public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id) and not (v_amallar <@ array['korish', 'tafsilot']) then
      return jsonb_build_object('ok', false, 'code', 'MOLIYACHI_FAQAT_KORISH', 'error', 'Bank, investor va sug''urtaga faqat ko''rish ochiladi');
    end if;
    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt :=$q$,
      $q$    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt :=$q$),
    (7, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$if v_sub or not public._t2_tomon_pul_korinadi($q$, null, 1, $q$  if v_sub or not public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) or not public.t2_tomon_ruxsat_bor($q$,
      $q$  if v_sub or not public.t2_tomon_ruxsat_bor($q$),
    (8, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$(p_kompaniya_id, p_beruvchi_kompaniya_id) and public._t2_tomon_pul_korinadi($q$, null, 1, $q$not public._t2_tomon_mijoz_mi(p_kompaniya_id, p_beruvchi_kompaniya_id) and public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then return v; end if;$q$,
      $q$not public._t2_tomon_mijoz_mi(p_kompaniya_id, p_beruvchi_kompaniya_id) then return v; end if;$q$),
    (9, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$case when not v_sub and not public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, p_beruvchi_kompaniya_id)
             and public.t2_tomon_ruxsat_bor(p_kompaniya_id, p_beruvchi_kompaniya_id, case k when 'paket_smeta' then 'shartnoma_xulosa' else 'fakt' end, 'korish', p_obyekt_id)
             and public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)
             and jsonb_typeof(v->k) = 'object' then$q$,
      $q$case when not v_sub and jsonb_typeof(v->k) = 'object' then$q$),
    (10, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$'pul_korinadi', public._t2_tomon_pul_korinadi$q$, null, 1, $q$  -- A'zoning o'zida pul huquqi bo'lmasa: hujjat raqami va sanasi qoladi, summa NULL (0 emas).
  if not public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then
    select jsonb_agg(e || jsonb_build_object('qqs_bilan', null) order by n) into v_akt from jsonb_array_elements(v_akt) with ordinality z(e, n);
    select jsonb_agg(e || jsonb_build_object('summa', null) order by n) into v_tl from jsonb_array_elements(v_tl) with ordinality z(e, n);
    select jsonb_agg(e || jsonb_build_object('summa', null) order by n) into v_f3 from jsonb_array_elements(v_f3) with ordinality z(e, n);
    v_akt := case when cardinality(v_f2) > 0 then coalesce(v_akt, '[]'::jsonb) end;
    v_tl := case when cardinality(v_tol) > 0 then coalesce(v_tl, '[]'::jsonb) end; v_f3 := case when cardinality(v_tol) > 0 then coalesce(v_f3, '[]'::jsonb) end;
  end if;
  return jsonb_build_object('pul_korinadi', public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) || jsonb_build_object('ok', true, 'aktlar', v_akt,$q$,
      $q$  return jsonb_build_object('ok', true, 'aktlar', v_akt,$q$),
    (11, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;$q$,
      $q$  if v_eg is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;$q$),
    (12, 'public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id
     and not public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then v_u :=$q$,
      $q$if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then v_u :=$q$),
    (13, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_egasi) then$q$,
      $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then$q$),
    (14, 'public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_egasi) then$q$,
      $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then$q$),
    (15, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$'fakt', 'lab_natija']$q$, null, 1, $q$unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt', 'lab_natija']) x$q$,
      $q$unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt']) x$q$),
    (16, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$public._t2_tomon_rolim_v1(v_oluvchi, a.id)$q$, null, 1, $q$values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, case when public._t2_tomon_rolim_v1(v_oluvchi, a.id) = 'inspeksiya' then array['korish'] else array['korish', 'texnik_qaror'] end, p_actor_id)$q$,
      $q$values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, array['korish', 'texnik_qaror'], p_actor_id)$q$),
    (17, 'public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$INSPEKSIYA_FAQAT_KORISH$q$, null, 1, $q$  if public._t2_tomon_rolim_v1(v_vakil, a.id) = 'inspeksiya' and p_amallar && array['texnik_qaror', 'qaror'] then
    return jsonb_build_object('ok', false, 'code', 'INSPEKSIYA_FAQAT_KORISH', 'error', 'Davlat nazoratiga faqat ko''rish beriladi: akt bo''yicha qaror vakolati berilmaydi');
  end if;
  select kompaniya_id into v_ega from public.t2_obyekt where id = p_obyekt_id;$q$,
      $q$  select kompaniya_id into v_ega from public.t2_obyekt where id = p_obyekt_id;$q$),
    (18, 'public.t2_nazorat_tayinlar_v1(bigint,bigint)', $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id)$q$, null, 1, $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id))$q$,
      $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol')$q$),
    (19, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)$q$, null, 1, $q$             and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id) and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya')));$q$,
      $q$             and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar))));$q$),
    (20, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_tomon_akt_qarorsiz_mi_v1$q$, null, 1, $q$v_mening := v_qaror and ((v_tomon = 'qabul' and not (q.resurs in ('f2', 'aosr') and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, q.aloqa_id, q.resurs))) or ($q$,
      $q$v_mening := v_qaror and (v_tomon = 'qabul' or ($q$),
    (21, 'public.t2_nazorat_tayinlash_v1(bigint,bigint,bigint,bigint,uuid)', $q$t2_tomon_ruxsat_bor($q$, null, 1, $q$not public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_ega, 'obyekt_holat', 'korish', p_obyekt_id)$q$,
      $q$not public._t2_tomon_ruxsat_togri(p_kompaniya_id, v_ega, 'obyekt_holat', 'korish', p_obyekt_id)$q$),
    (22, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$_t2_tomon_buyurtmachi_mi_v1$q$, null, 1, $q$if v_res is not null and v_ega <> v_oluvchi and public._t2_tomon_buyurtmachi_mi_v1(p_beruvchi, v_ob) then$q$,
      $q$if v_res is not null and v_ega <> v_oluvchi then$q$),
    (23, 'public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$BUYURTMACHI_EMAS$q$, null, 1, $q$  if v_ega is null or v_ega = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOTOGRI'); end if;
  if not public._t2_tomon_buyurtmachi_mi_v1(p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'BUYURTMACHI_EMAS', 'error', 'Nazoratchini faqat obyektning buyurtmachisi tayinlaydi');
  end if;
  if v_vakil = v_ega then
    return jsonb_build_object('ok', false, 'code', 'VAKIL_OBYEKT_EGASI', 'error', 'Obyektni qurayotgan kompaniya o''z ishiga nazoratchi bo''la olmaydi');
  end if;$q$,
      $q$  if v_ega is null or v_ega = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOTOGRI'); end if;$q$),
    (24, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$           and public._t2_vakolat_amalda_v1(v.id)
         order by (v.vakil_kompaniya_id = p_kompaniya_id) desc, v.id limit 1;$q$,
      $q$         order by (v.vakil_kompaniya_id = p_kompaniya_id) desc, v.id limit 1;$q$),
    (25, 'public._t2_obyekt_ishtirokchi(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$and v.vakil_kompaniya_id = p_kompaniya_id and v.obyekt_id = o.id and public._t2_vakolat_amalda_v1(v.id))$q$,
      $q$and v.vakil_kompaniya_id = p_kompaniya_id and v.obyekt_id = o.id)$q$),
    (26, 'public._t2_nazorat_taqdim_vakil_outbox()', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$and new.resurs = any (v.resurslar) and public._t2_vakolat_amalda_v1(v.id);$q$,
      $q$and new.resurs = any (v.resurslar);$q$),
    (27, 'public._t2_nazorat_texnik_kerak(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$and 'texnik_qaror' = any (v.amallar) and not ('qaror' = any (v.amallar)) and public._t2_vakolat_amalda_v1(v.id))$q$,
      $q$and 'texnik_qaror' = any (v.amallar) and not ('qaror' = any (v.amallar)))$q$),
    (28, 'public.t2_tomon_ruxsat_bor(bigint,bigint,text,text,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$case when p_amal = 'qaror' then 'korish' else p_amal end, p_obyekt_id)
              and public._t2_vakolat_amalda_v1(v.id))$q$,
      $q$case when p_amal = 'qaror' then 'korish' else p_amal end, p_obyekt_id))$q$),
    (29, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$ALOQA_FAOL_EMAS$q$, null, 1, $q$  if not exists (select 1 from public.t2_tomon_aloqa where id = q.aloqa_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_FAOL_EMAS', 'error', 'Aloqa faol emas');
  end if;
  insert into public.t2_nazorat_qaror ($q$,
      $q$  insert into public.t2_nazorat_qaror ($q$),
    (30, 'public.t2_tomon_tolov_royxat_v1(bigint,bigint,text,text,integer)', $q$/* tashqi_tomon_v1 */$q$, $q$_t2_tomon_pul_korinadi$q$, 1, $q$'summa', /* tashqi_tomon_v1 */ case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then t.summa end,$q$,
      $q$'summa', t.summa,$q$),
    (31, 'public.t2_nazorat_tayinlar_v1(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$where x.vakil_kompaniya_id = p_kompaniya_id and x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id))$q$,
      $q$where x.vakil_kompaniya_id = p_kompaniya_id and x.holat = 'faol')$q$),
    (32, 'public._t2_bitim_nomzod_idlar_v1(bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$   where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol' and public._t2_vakolat_amalda_v1(v.id)$q$,
      $q$   where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol'$q$),
    (33, 'public._t2_bitim_vakillar_v1(bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$     and v.obyekt_id = any (public._t2_bitim_obyektlar_v1(b.id)) and public._t2_vakolat_amalda_v1(v.id)$q$,
      $q$     and v.obyekt_id = any (public._t2_bitim_obyektlar_v1(b.id))$q$),
    (34, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)$q$, null, 1, $q$and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)
                      and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya') then$q$,
      $q$and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar)) then$q$),
    (35, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, null, 1, $q$and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror']
                   and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya' and public._t2_vakolat_amalda_v1(v.id))$q$,
      $q$and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror'])$q$),
    (36, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, null, 1, $q$  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.resurs in ('f2', 'aosr') and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, q.aloqa_id, q.resurs) then
    return jsonb_build_object('ok', false, 'code', 'TOMON_QAROR_EMAS', 'error', 'Bu tomon akt bo''yicha qaror chiqarmaydi: texnik qarorni buyurtmachi tayinlagan nazorat yozadi');
  end if;
  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then$q$,
      $q$  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then$q$),
    (37, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_tomon_oz_f2_rad_v1$q$, null, 1, $q$  if q.resurs = 'f2' and v_yangi = 'qabul' and exists (select 1 from public.t2_azolik z where z.kompaniya_id = q.taqdim_etuvchi_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol') then
    return public._t2_tomon_oz_f2_rad_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id);
  end if;
  -- texnik bosqich: buyurtmachining yakuniy qabuli oldidan$q$,
      $q$  -- texnik bosqich: buyurtmachining yakuniy qabuli oldidan$q$),
    (38, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, null, 1, $q$where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)
                   and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya' and public._t2_vakolat_amalda_v1(v.id)) then$q$,
      $q$where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)) then$q$),
    (39, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, null, 1, $q$    if p_qaror is distinct from 'korilmoqda' and q.resurs in ('f2', 'aosr')
       and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, a.id, q.resurs) then
      return jsonb_build_object('ok', false, 'code', 'TOMON_QAROR_EMAS', 'error', 'Bu tomon aktni qabul qilmaydi yoki rad etmaydi: qarorni buyurtmachi va texnik nazorat chiqaradi');
    end if;
    if v_rol in ('texnadzor', 'inspeksiya') then v_tur := 'mustaqil';$q$,
      $q$    if v_rol in ('texnadzor', 'inspeksiya') then v_tur := 'mustaqil';$q$),
    (40, 'public.t2_zakazchik_tolov_bekor_v1(bigint,bigint,bigint)', $q$_t2_tomon_tolov_azo_v1$q$, null, 1, $q$perform public._t2_tomon_tolov_azo_v1(p_actor_id, p_kompaniya_id);$q$,
      $q$perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');$q$),
    (41, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_ish_beruvchi_mi_v1$q$, null, 1, $q$where a.holat = 'faol' and public._t2_tomon_ish_beruvchi_mi_v1(p_kompaniya_id, a.id) and not public._t2_tomon_boshqa_aloqada_v1(a.id, p_kompaniya_id, o.id)
     and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id)$q$,
      $q$where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id)$q$),
    (42, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_tolov_azo_v1$q$, null, 1, $q$perform public._t2_tomon_tolov_azo_v1(p_actor_id, p_kompaniya_id);$q$,
      $q$perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    continue when to_regprocedure(x.imzo) is null;  -- keyingi migratsiya rollbacki bilan allaqachon o'chgan
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) = 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'TASHQI-TOMON rollback: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

drop function if exists public._t2_yakka_texnadzor_mi_v1(bigint,bigint,text);
drop function if exists public._t2_tomon_oz_f2_rad_v1(bigint,bigint);
drop function if exists public._t2_tomon_tolov_azo_v1(bigint,bigint);
drop function if exists public._t2_tomon_pulsiz_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_predpisaniya_mi_v1(bigint,bigint,bigint);
drop function if exists public._t2_vakolat_amalda_v1(bigint);
drop function if exists public._t2_tomon_buyurtmachi_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_boshqa_aloqada_v1(bigint,bigint,bigint);
drop function if exists public._t2_tomon_aloqa_obyekt_v1(bigint,bigint,bigint);
drop function if exists public._t2_tomon_akt_qarorsiz_mi_v1(bigint,bigint,text);
drop function if exists public._t2_tomon_ish_beruvchi_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_moliyachi_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_rolim_v1(bigint,bigint);

notify pgrst, 'reload schema';
commit;
