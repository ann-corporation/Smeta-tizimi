-- ACCEPTANCE 20270303180000_t2_tashqi_tomon_huquq_v1 (faqat o'qiydi): xato bo'lsa EXCEPTION.
do $acc$
declare f text; x record;
begin
  foreach f in array array['public._t2_tomon_rolim_v1(bigint,bigint)',
    'public._t2_tomon_moliyachi_mi_v1(bigint,bigint)',
    'public._t2_tomon_ish_beruvchi_mi_v1(bigint,bigint)',
    'public._t2_tomon_akt_qarorsiz_mi_v1(bigint,bigint,text)',
    'public._t2_tomon_aloqa_obyekt_v1(bigint,bigint,bigint)',
    'public._t2_tomon_boshqa_aloqada_v1(bigint,bigint,bigint)',
    'public._t2_tomon_buyurtmachi_mi_v1(bigint,bigint)',
    'public._t2_vakolat_amalda_v1(bigint)',
    'public._t2_tomon_predpisaniya_mi_v1(bigint,bigint,bigint)',
    'public._t2_tomon_pulsiz_mi_v1(bigint,bigint)',
    'public._t2_tomon_tolov_azo_v1(bigint,bigint)',
    'public._t2_tomon_oz_f2_rad_v1(bigint,bigint)',
    'public._t2_yakka_texnadzor_mi_v1(bigint,bigint,text)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC: % yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACC: % anon/authenticated uchun ochiq', f; end if;
    if not (select p.prosecdef from pg_proc p where p.oid = to_regprocedure(f)) then raise exception 'ACC: % security definer emas', f; end if;
  end loop;
  for x in select * from (values
    ('public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_tolov_azo_v1$q$, null),
    ('public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_ish_beruvchi_mi_v1$q$, null),
    ('public.t2_zakazchik_tolov_bekor_v1(bigint,bigint,bigint)', $q$_t2_tomon_tolov_azo_v1$q$, null),
    ('public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, null),
    ('public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, null),
    ('public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_tomon_oz_f2_rad_v1$q$, null),
    ('public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, null),
    ('public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, null),
    ('public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)$q$, null),
    ('public._t2_bitim_vakillar_v1(bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public._t2_bitim_nomzod_idlar_v1(bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public.t2_nazorat_tayinlar_v1(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public.t2_tomon_tolov_royxat_v1(bigint,bigint,text,text,integer)', $q$/* tashqi_tomon_v1 */$q$, $q$_t2_tomon_pul_korinadi$q$),
    ('public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$ALOQA_FAOL_EMAS$q$, null),
    ('public.t2_tomon_ruxsat_bor(bigint,bigint,text,text,bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public._t2_nazorat_texnik_kerak(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public._t2_nazorat_taqdim_vakil_outbox()', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public._t2_obyekt_ishtirokchi(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null),
    ('public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$BUYURTMACHI_EMAS$q$, null),
    ('public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$_t2_tomon_buyurtmachi_mi_v1$q$, null),
    ('public.t2_nazorat_tayinlash_v1(bigint,bigint,bigint,bigint,uuid)', $q$t2_tomon_ruxsat_bor($q$, null),
    ('public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_tomon_akt_qarorsiz_mi_v1$q$, null),
    ('public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)$q$, null),
    ('public.t2_nazorat_tayinlar_v1(bigint,bigint)', $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id)$q$, null),
    ('public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$INSPEKSIYA_FAQAT_KORISH$q$, null),
    ('public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$public._t2_tomon_rolim_v1(v_oluvchi, a.id)$q$, null),
    ('public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$'fakt', 'lab_natija']$q$, null),
    ('public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null),
    ('public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_pulsiz_mi_v1$q$, null),
    ('public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null),
    ('public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null),
    ('public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$'pul_korinadi', public._t2_tomon_pul_korinadi$q$, null),
    ('public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null),
    ('public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$(p_kompaniya_id, p_beruvchi_kompaniya_id) and public._t2_tomon_pul_korinadi($q$, null),
    ('public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$if v_sub or not public._t2_tomon_pul_korinadi($q$, null),
    ('public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$MOLIYACHI_FAQAT_KORISH$q$, null),
    ('public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$, null),
    ('public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_tomon_predpisaniya_mi_v1$q$, null),
    ('public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$t.obyekt_id is distinct from p_obyekt_id$q$, null),
    ('public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_tomon_predpisaniya_mi_v1$q$, null),
    ('public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', $q$/* yakka_texnadzor_v1 */$q$, null)
  ) as v(imzo, belgi, orniga) loop
    if position(x.belgi in pg_get_functiondef(x.imzo::regprocedure)) = 0 and coalesce(position(x.orniga in pg_get_functiondef(x.imzo::regprocedure)), 0) = 0 then raise exception 'ACC: % yamalmagan (%)', x.imzo, x.belgi; end if;
  end loop;
end $acc$;
