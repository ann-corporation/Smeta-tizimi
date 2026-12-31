-- ROLLBACK 20270303180000_t2_tashqi_tomon_huquq_v1: yamoqlar aniq teskari almashtiriladi, yordamchi funksiyalar o'chiriladi. Ma'lumotga tegmaydi.
begin;
set local lock_timeout = '3s';

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', $q$/* yakka_texnadzor_v1 */$q$, 1, $q$  v_inn := coalesce(v_inn, a.qabul_inn, case when v_rejim = 'mavjud' and public._t2_yakka_texnadzor_mi_v1(p_actor_id, p_mavjud_kompaniya_id, a.qabul_rol) /* yakka_texnadzor_v1 */
    then (select nullif(btrim(coalesce(k.inn, '')), '') from public.t2_kompaniya k where k.id = p_mavjud_kompaniya_id) end);
  if v_inn is null and v_rejim = 'mavjud' and public._t2_yakka_texnadzor_mi_v1(p_actor_id, p_mavjud_kompaniya_id, a.qabul_rol) then
    null;  -- shaxsiy ish joyida STIR bo'lmasligi mumkin: aloqa STIRsiz ulanadi (kod bilan qabul qilishdagidek)
  elsif v_inn is null or v_inn !~ '^[0-9]{9}$' then$q$,
      $q$  v_inn := coalesce(v_inn, a.qabul_inn);
  if v_inn is null or v_inn !~ '^[0-9]{9}$' then$q$),
    (2, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_tomon_moliyachi_mi_v1$q$, 1, $q$  if p_turi in ('predpisaniya', 'remark') and public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, a.id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Bank va investor predpisaniya yoki remark yozmaydi');
  end if;
  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (3, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_tomon_moliyachi_mi_v1$q$, 1, $q$    if public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, a.id) then
      return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Bank va investor obyektda tekshiruv yozmaydi');
    end if;
    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (4, 'public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$, 1, $q$    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$,
      $q$    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and exists$q$),
    (5, 'public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$MOLIYACHI_FAQAT_KORISH$q$, 1, $q$    if public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id) and not (v_amallar <@ array['korish', 'tafsilot']) then
      return jsonb_build_object('ok', false, 'code', 'MOLIYACHI_FAQAT_KORISH', 'error', 'Bank, investor va sug''urtaga faqat ko''rish ochiladi');
    end if;
    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt :=$q$,
      $q$    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt :=$q$),
    (6, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, 1, $q$case when not v_sub and not public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, p_beruvchi_kompaniya_id)
             and public.t2_tomon_ruxsat_bor(p_kompaniya_id, p_beruvchi_kompaniya_id, case k when 'paket_smeta' then 'shartnoma_xulosa' else 'fakt' end, 'korish', p_obyekt_id)
             and jsonb_typeof(v->k) = 'object' then$q$,
      $q$case when not v_sub and jsonb_typeof(v->k) = 'object' then$q$),
    (7, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, 1, $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;$q$,
      $q$  if v_eg is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;$q$),
    (8, 'public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, 1, $q$if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id
     and not public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then v_u :=$q$,
      $q$if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then v_u :=$q$),
    (9, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_pulsiz_mi_v1$q$, 1, $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_egasi) then$q$,
      $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then$q$),
    (10, 'public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, 1, $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_egasi) then$q$,
      $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then$q$),
    (11, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$'fakt', 'lab_natija']$q$, 1, $q$unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt', 'lab_natija']) x$q$,
      $q$unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt']) x$q$),
    (12, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$public._t2_tomon_rolim_v1(v_oluvchi, a.id)$q$, 1, $q$values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, case when public._t2_tomon_rolim_v1(v_oluvchi, a.id) = 'inspeksiya' then array['korish'] else array['korish', 'texnik_qaror'] end, p_actor_id)$q$,
      $q$values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, array['korish', 'texnik_qaror'], p_actor_id)$q$),
    (13, 'public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$INSPEKSIYA_FAQAT_KORISH$q$, 1, $q$  if public._t2_tomon_rolim_v1(v_vakil, a.id) = 'inspeksiya' and p_amallar && array['texnik_qaror', 'qaror'] then
    return jsonb_build_object('ok', false, 'code', 'INSPEKSIYA_FAQAT_KORISH', 'error', 'Davlat nazoratiga faqat ko''rish beriladi: akt bo''yicha qaror vakolati berilmaydi');
  end if;
  select kompaniya_id into v_ega from public.t2_obyekt where id = p_obyekt_id;$q$,
      $q$  select kompaniya_id into v_ega from public.t2_obyekt where id = p_obyekt_id;$q$),
    (14, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_tomon_akt_qarorsiz_mi_v1$q$, 1, $q$v_mening := v_qaror and ((v_tomon = 'qabul' and not (q.resurs in ('f2', 'aosr') and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, q.aloqa_id))) or ($q$,
      $q$v_mening := v_qaror and (v_tomon = 'qabul' or ($q$),
    (15, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, 1, $q$and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror']
                   and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya')$q$,
      $q$and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror'])$q$),
    (16, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, 1, $q$  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.resurs in ('f2', 'aosr') and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, q.aloqa_id) then
    return jsonb_build_object('ok', false, 'code', 'TOMON_QAROR_EMAS', 'error', 'Davlat nazorati, bank va investor texnik qaror chiqarmaydi');
  end if;
  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then$q$,
      $q$  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then$q$),
    (17, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, 1, $q$where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)
                   and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya') then$q$,
      $q$where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)) then$q$),
    (18, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, 1, $q$    if p_qaror is distinct from 'korilmoqda' and q.resurs in ('f2', 'aosr')
       and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, a.id) then
      return jsonb_build_object('ok', false, 'code', 'TOMON_QAROR_EMAS', 'error', 'Davlat nazorati, bank va investor aktni qabul qilmaydi yoki rad etmaydi: bu buyurtmachi va texnik nazorat qarori');
    end if;
    if v_rol in ('texnadzor', 'inspeksiya') then v_tur := 'mustaqil';$q$,
      $q$    if v_rol in ('texnadzor', 'inspeksiya') then v_tur := 'mustaqil';$q$),
    (19, 'public.t2_zakazchik_tolov_bekor_v1(bigint,bigint,bigint)', $q$_t2_tomon_tolov_azo_v1$q$, 1, $q$perform public._t2_tomon_tolov_azo_v1(p_actor_id, p_kompaniya_id);$q$,
      $q$perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');$q$),
    (20, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$not in ('texnadzor', 'inspeksiya'$q$, 1, $q$where a.holat = 'faol' and not public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, a.id)
     and coalesce(public._t2_tomon_rolim_v1(p_kompaniya_id, a.id), '') not in ('texnadzor', 'inspeksiya', 'mualliflik_nazorati', 'laboratoriya', 'loyihachi', 'ekspertiza')
     and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id)$q$,
      $q$where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id)$q$),
    (21, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_tolov_azo_v1$q$, 1, $q$perform public._t2_tomon_tolov_azo_v1(p_actor_id, p_kompaniya_id);$q$,
      $q$perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');$q$)
  ) as v(tartib, imzo, belgi, soni, eski, yangi) order by tartib loop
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
drop function if exists public._t2_tomon_tolov_azo_v1(bigint,bigint);
drop function if exists public._t2_tomon_pulsiz_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_akt_qarorsiz_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_moliyachi_mi_v1(bigint,bigint);
drop function if exists public._t2_tomon_rolim_v1(bigint,bigint);

notify pgrst, 'reload schema';
commit;
