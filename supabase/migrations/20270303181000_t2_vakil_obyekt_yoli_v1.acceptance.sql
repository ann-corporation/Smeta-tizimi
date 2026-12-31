-- ACCEPTANCE 20270303181000_t2_vakil_obyekt_yoli_v1 (faqat o'qiydi): xato bo'lsa EXCEPTION.
do $acc$
declare f text; x record;
begin
  foreach f in array array['public._t2_vakil_egasi_v1(bigint,bigint,bigint)',
    'public._t2_tomon_qabul_tomoni_v1(bigint,public.t2_tomon_taqdim)',
    'public._t2_vakil_taqdimlar_v1(bigint,boolean)',
    'public._t2_vakil_obyektlar_v1(bigint,bigint,jsonb)',
    'public._t2_murojaat_nomidan_v1(public.t2_tomon_murojaat)',
    'public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat)',
    'public._t2_murojaat_aloqa_faol_v1(public.t2_tomon_murojaat)',
    'public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text)',
    'public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean)',
    'public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint)',
    'public._t2_aosr_remark_rejim_v1(bigint,public.t2_tomon_taqdim)',
    'public._t2_vakil_hujjat_egasi_v1(bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC: % yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACC: % anon/authenticated uchun ochiq', f; end if;
    if not (select p.prosecdef from pg_proc p where p.oid = to_regprocedure(f)) then raise exception 'ACC: % security definer emas', f; end if;
  end loop;
  for x in select * from (values
    ('public._t2_zakazchik_egasi_v1(bigint,bigint,bigint)', $q$_t2_vakil_egasi_v1$q$, null),
    ('public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_vakil_egasi_v1$q$, null),
    ('public.t2_zakazchik_hajm_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_vakil_egasi_v1$q$, null),
    ('public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_vakil_egasi_v1$q$, null),
    ('public.t2_nazorat_aosr_korik_v1(bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_nazorat_f2_tekshiruv_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_f2_aosr_qamrov_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_aosr_dalil_v1(bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$_t2_vakil_taqdimlar_v1$q$, null),
    ('public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$t2.qabul_qiluvchi_kompaniya_id = t.qabul_qiluvchi_kompaniya_id$q$, null),
    ('public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$vakil_qarori$q$, null),
    ('public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$_t2_tomon_qabul_tomoni_v1$q$, null),
    ('public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$FAQAT_KORISH$q$, null),
    ('public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$t2_nazorat_qaror_v1$q$, null),
    ('public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$(select t.holat from public.t2_tomon_taqdim t where t.id = q.id)$q$, null),
    ('public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.holat$q$, null),
    ('public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'aosr'$q$, null),
    ('public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'f2'$q$, null),
    ('public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_vakil_obyektlar_v1$q$, null),
    ('public._t2_tomon_hodisa_outbox()', $q$_t2_tomon_hodisa_oluvchi_v1$q$, null),
    ('public._t2_tomon_murojaat_olish(bigint,bigint,boolean)', $q$_t2_murojaat_tomoni_v1$q$, null),
    ('public._t2_tomon_murojaat_olish(bigint,bigint,boolean)', $q$_t2_murojaat_aloqa_faol_v1$q$, null),
    ('public.t2_tomon_murojaat_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_murojaat_nomidan_v1$q$, null),
    ('public.t2_tomon_murojaat_bekor_v1(bigint,bigint,bigint,text)', $q$_t2_murojaat_nomidan_v1$q$, null),
    ('public.t2_tomon_murojaat_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_murojaat_nomidan_v1$q$, null),
    ('public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$_t2_murojaat_vakil_idlar_v1$q$, null),
    ('public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$_t2_murojaat_vakil_idlar_v1$q$, null),
    ('public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, true)) end$q$, null),
    ('public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$then p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) else true end$q$, null),
    ('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_murojaat_nomidan_v1$q$, null),
    ('public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$_t2_murojaat_nomidan_v1$q$, null),
    ('public.t2_tomon_hujjat_ol_v1(bigint,bigint)', $q$_t2_murojaat_tomoni_v1$q$, null),
    ('public._t2_nazorat_vakil_korish(bigint,bigint,bigint,text)', $q$_t2_tomon_ruxsat_togri$q$, null),
    ('public.t2_tomon_hujjat_ol_v1(bigint,bigint)', $q$_t2_vakil_hujjat_egasi_v1$q$, null)
  ) as v(imzo, belgi, orniga) loop
    if position(x.belgi in pg_get_functiondef(x.imzo::regprocedure)) = 0 and coalesce(position(x.orniga in pg_get_functiondef(x.imzo::regprocedure)), 0) = 0 then raise exception 'ACC: % yamalmagan (%)', x.imzo, x.belgi; end if;
  end loop;
end $acc$;
