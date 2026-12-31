-- ROLLBACK 20270303181000_t2_vakil_obyekt_yoli_v1: yamoqlar aniq teskari almashtiriladi, yordamchi funksiyalar o'chiriladi. Ma'lumotga tegmaydi.
begin;
set local lock_timeout = '3s';

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_tomon_hujjat_ol_v1(bigint,bigint)', $q$_t2_vakil_hujjat_egasi_v1$q$, null, 1, $q$  if v_egasi is null then v_egasi := public._t2_vakil_hujjat_egasi_v1(p_actor_id, p_document_id); end if;
  if v_egasi is null then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN'); end if;$q$,
      $q$  if v_egasi is null then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN'); end if;$q$),
    (2, 'public._t2_nazorat_vakil_korish(bigint,bigint,bigint,text)', $q$_t2_tomon_ruxsat_togri$q$, null, 1, $q$and p_resurs = any (v.resurslar) and public._t2_vakolat_amalda_v1(v.id)
                    and exists (select 1 from public.t2_obyekt o where o.id = v.obyekt_id
                                 and (o.kompaniya_id = p_qabul_komp or public._t2_tomon_ruxsat_togri(p_qabul_komp, o.kompaniya_id, p_resurs, 'korish', o.id))))$q$,
      $q$and p_resurs = any (v.resurslar))$q$),
    (3, 'public.t2_tomon_hujjat_ol_v1(bigint,bigint)', $q$_t2_murojaat_tomoni_v1$q$, null, 1, $q$     where h.document_id = p_document_id and public._t2_murojaat_aloqa_faol_v1(m)
       and exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and public._t2_murojaat_tomoni_v1(z.kompaniya_id, m))$q$,
      $q$      join public.t2_tomon_aloqa a on a.id = m.aloqa_id and a.holat = 'faol'
     where h.document_id = p_document_id
       and exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and z.kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id))$q$),
    (4, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$_t2_murojaat_nomidan_v1$q$, null, 3, $q$p_kompaniya_id in (m.beruvchi_kompaniya_id, public._t2_murojaat_nomidan_v1(m))$q$,
      $q$m.beruvchi_kompaniya_id = p_kompaniya_id$q$),
    (5, 'public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$((p_kompaniya_id in (m.beruvchi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)) and m.ijrochi_kompaniya_id = v_eg)$q$,
      $q$((m.beruvchi_kompaniya_id = p_kompaniya_id and m.ijrochi_kompaniya_id = v_eg)$q$),
    (6, 'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$then p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) else true end$q$, null, 1, $q$m.holat in ('ochiq', 'bajarildi')
     and case when m.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) then p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) else true end$q$,
      $q$m.holat in ('ochiq', 'bajarildi') and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id)$q$),
    (7, 'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, true)) end$q$, null, 1, $q$case when m.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
              then (p_yonalish is distinct from 'mendan' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish is distinct from 'menga' and m.beruvchi_kompaniya_id = p_kompaniya_id)
              else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, true)) end$q$,
      $q$((p_yonalish is null and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id))
            or (p_yonalish = 'menga' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish = 'mendan' and m.beruvchi_kompaniya_id = p_kompaniya_id))$q$),
    (8, 'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$_t2_murojaat_vakil_idlar_v1$q$, null, 2, $q$on a.id = m.aloqa_id and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, a.taklif_kompaniya_id, a.qabul_kompaniya_id)
       and case when m.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) then a.holat = 'faol' else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, null, true)) end$q$,
      $q$on a.id = m.aloqa_id and a.holat = 'faol'$q$),
    (9, 'public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$_t2_murojaat_vakil_idlar_v1$q$, null, 1, $q$((p_yonalish is distinct from 'mendan' and m.ijrochi_kompaniya_id = p_kompaniya_id)
         or (p_yonalish is distinct from 'menga' and m.beruvchi_kompaniya_id = p_kompaniya_id and exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
         or m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, false)))$q$,
      $q$((p_yonalish = 'menga' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish = 'mendan' and m.beruvchi_kompaniya_id = p_kompaniya_id)
         or (coalesce(p_yonalish, '') not in ('menga','mendan') and (m.ijrochi_kompaniya_id = p_kompaniya_id or m.beruvchi_kompaniya_id = p_kompaniya_id)))$q$),
    (10, 'public.t2_tomon_murojaat_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$'men_beruvchiman', m.beruvchi_kompaniya_id = p_kompaniya_id or coalesce(public._t2_murojaat_nomidan_v1(m) = p_kompaniya_id, false),$q$,
      $q$'men_beruvchiman', m.beruvchi_kompaniya_id = p_kompaniya_id,$q$),
    (11, 'public.t2_tomon_murojaat_bekor_v1(bigint,bigint,bigint,text)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$p_kompaniya_id not in (m.beruvchi_kompaniya_id, coalesce(public._t2_murojaat_nomidan_v1(m), m.beruvchi_kompaniya_id)) or not public._t2_murojaat_tomoni_v1(p_kompaniya_id, m)$q$,
      $q$m.beruvchi_kompaniya_id <> p_kompaniya_id$q$),
    (12, 'public.t2_tomon_murojaat_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$p_kompaniya_id not in (m.beruvchi_kompaniya_id, coalesce(public._t2_murojaat_nomidan_v1(m), m.beruvchi_kompaniya_id))$q$,
      $q$m.beruvchi_kompaniya_id <> p_kompaniya_id$q$),
    (13, 'public._t2_tomon_murojaat_olish(bigint,bigint,boolean)', $q$_t2_murojaat_aloqa_faol_v1$q$, null, 1, $q$not public._t2_murojaat_aloqa_faol_v1(m)$q$,
      $q$not exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and a.holat = 'faol')$q$),
    (14, 'public._t2_tomon_murojaat_olish(bigint,bigint,boolean)', $q$_t2_murojaat_tomoni_v1$q$, null, 1, $q$from public.t2_tomon_murojaat x where x.id = p_id and public._t2_murojaat_tomoni_v1(p_kompaniya_id, x);$q$,
      $q$from public.t2_tomon_murojaat where id = p_id and (beruvchi_kompaniya_id = p_kompaniya_id or ijrochi_kompaniya_id = p_kompaniya_id);$q$),
    (15, 'public._t2_tomon_hodisa_outbox()', $q$_t2_tomon_hodisa_oluvchi_v1$q$, null, 1, $q$public._t2_tomon_hodisa_oluvchi_v1(new.murojaat_id, new.kompaniya_id, v_qarshi)$q$,
      $q$case when v_qarshi is null then '{}'::bigint[] else array[v_qarshi] end$q$),
    (16, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_vakil_obyektlar_v1$q$, null, 1, $q$  return v_out || public._t2_vakil_obyektlar_v1(p_kompaniya_id, p_obyekt_id, v_out);
end$q$,
      $q$  return v_out;
end$q$),
    (17, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'f2'$q$, null, 1, $q$(x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'f2'$q$,
      $q$x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and x.resurs = 'f2'$q$),
    (18, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'aosr'$q$, null, 1, $q$(x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'aosr'$q$,
      $q$x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and x.resurs = 'aosr'$q$),
    (19, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.holat$q$, null, 1, $q$(x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.holat in ('yuborilgan','ko_rilmoqda') and x.obyekt_id is not null$q$,
      $q$x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and x.holat in ('yuborilgan','ko_rilmoqda') and x.obyekt_id is not null$q$),
    (20, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$(select t.holat from public.t2_tomon_taqdim t where t.id = q.id)$q$, null, 1, $q$'taqdim_holat', (select t.holat from public.t2_tomon_taqdim t where t.id = q.id))$q$,
      $q$'taqdim_holat', 'tuzatish')$q$),
    (21, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$t2_nazorat_qaror_v1$q$, null, 1, $q$    -- Vakil taqdimni o'zi qaytarmaydi: texnik qarori 'tuzatish', yakuniy qaytarish buyurtmachida.
    -- Davlat nazorati qaror chiqarmaydi: faqat remark/predpisaniya yozadi, taqdim holati o'zgarmaydi.
    if public._t2_aosr_remark_rejim_v1(p_kompaniya_id, q) = 'remark' then r := jsonb_build_object('ok', true);
    elsif q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then r := public.t2_tomon_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha));
    else r := public.t2_nazorat_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha)); end if;$q$,
      $q$    r := public.t2_tomon_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha));$q$),
    (22, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$FAQAT_KORISH$q$, null, 1, $q$  if public._t2_aosr_remark_rejim_v1(p_kompaniya_id, q) is null then
    return jsonb_build_object('ok', false, 'code', 'FAQAT_KORISH', 'error', 'Sizga bu akt faqat ko''rish uchun ochilgan: remark yozish uchun buyurtmachi texnik qaror vakolatini bersin');
  end if;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda', 'tuzatish') then$q$,
      $q$  if q.holat not in ('yuborilgan', 'ko_rilmoqda', 'tuzatish') then$q$),
    (23, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$or q.manba_jadval <> 't2_aosr' or not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q) then$q$,
      $q$or q.manba_jadval <> 't2_aosr' or q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id then$q$),
    (24, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$vakil_qarori$q$, null, 1, $q$t.nom, t.obyekt_id, case when t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or t.holat not in ('yuborilgan', 'ko_rilmoqda') then t.holat
             else coalesce((select case e.qaror when 'qabul' then 'qabul' when 'rad' then 'rad' else 'tuzatish' end /* vakil_qarori */ from public.t2_nazorat_qaror e where e.taqdim_id = t.id and e.kompaniya_id = p_kompaniya_id order by e.id desc limit 1), t.holat) end as holat, t.taqdim_vaqti,$q$,
      $q$t.nom, t.obyekt_id, t.holat, t.taqdim_vaqti,$q$),
    (25, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$t2.qabul_qiluvchi_kompaniya_id = t.qabul_qiluvchi_kompaniya_id$q$, null, 1, $q$t2.qabul_qiluvchi_kompaniya_id = t.qabul_qiluvchi_kompaniya_id$q$,
      $q$t2.qabul_qiluvchi_kompaniya_id = p_kompaniya_id$q$),
    (26, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$_t2_vakil_taqdimlar_v1$q$, null, 1, $q$t.manba_jadval = 't2_aosr' and (t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or t.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, false))::bigint[]))$q$,
      $q$t.manba_jadval = 't2_aosr' and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id$q$),
    (27, 'public.t2_aosr_dalil_v1(bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$t.manba_id = a.id and public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t))$q$,
      $q$t.manba_id = a.id and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)$q$),
    (28, 'public.t2_f2_aosr_qamrov_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$,
      $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$),
    (29, 'public.t2_nazorat_f2_tekshiruv_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$,
      $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$),
    (30, 'public.t2_nazorat_aosr_korik_v1(bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$,
      $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$),
    (31, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$  -- Buyurtmachi tayinlagan texnadzor: predpisaniya/remark buyurtmachiga emas, obyekt egasi bo'lgan pudratchiga ketadi.
  v_ij := coalesce(case when p_turi in ('predpisaniya', 'remark') then public._t2_vakil_egasi_v1(p_kompaniya_id, a.id, p_obyekt_id) end, public._t2_tomon_qarshi(a, p_kompaniya_id));$q$,
      $q$  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (32, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$    v_ij := coalesce(public._t2_vakil_egasi_v1(p_kompaniya_id, a.id, p_obyekt_id), public._t2_tomon_qarshi(a, p_kompaniya_id));$q$,
      $q$    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (33, 'public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 3, $q$public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t) and t.holat <> 'qaytarilgan'$q$,
      $q$t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'$q$),
    (34, 'public.t2_zakazchik_hajm_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t) and t.holat <> 'qaytarilgan'$q$,
      $q$t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'$q$),
    (35, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) or public._t2_vakil_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id) is not null then$q$,
      $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) then$q$),
    (36, 'public._t2_zakazchik_egasi_v1(bigint,bigint,bigint)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)
  union all
  select z.eg from (select public._t2_vakil_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id) as eg) z where z.eg is not null$q$,
      $q$     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    continue when to_regprocedure(x.imzo) is null;  -- keyingi migratsiya rollbacki bilan allaqachon o'chgan
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) = 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'VAKIL-YOL rollback: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

drop function if exists public._t2_vakil_hujjat_egasi_v1(bigint,bigint);
drop function if exists public._t2_aosr_remark_rejim_v1(bigint,public.t2_tomon_taqdim);
drop function if exists public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint);
drop function if exists public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean);
drop function if exists public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text);
drop function if exists public._t2_murojaat_aloqa_faol_v1(public.t2_tomon_murojaat);
drop function if exists public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat);
drop function if exists public._t2_murojaat_nomidan_v1(public.t2_tomon_murojaat);
drop function if exists public._t2_vakil_obyektlar_v1(bigint,bigint,jsonb);
drop function if exists public._t2_vakil_taqdimlar_v1(bigint,boolean);
drop function if exists public._t2_tomon_qabul_tomoni_v1(bigint,public.t2_tomon_taqdim);
drop function if exists public._t2_vakil_egasi_v1(bigint,bigint,bigint);

notify pgrst, 'reload schema';
commit;
