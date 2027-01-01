-- ACCEPTANCE 20270303183000_t2_aosr_korik_chaqiruv_v1 (faqat o'qiydi): xato bo'lsa EXCEPTION.
do $acc$
declare f text; x record;
begin
  foreach f in array array['public._t2_chaqiruv_vakilimi_v1(bigint,public.t2_tomon_murojaat)',
    'public._t2_chaqiruv_roli_v1(bigint,bigint,bigint)',
    'public._t2_chaqiruv_vakillari_v1(public.t2_tomon_murojaat)',
    'public._t2_chaqiruv_menga_v1(bigint)',
    'public.t2_tomon_korik_chaqir_v1(bigint,bigint,bigint,bigint[],date,text,text,uuid)',
    'public.t2_tomon_korik_chaqiruvlar_v1(bigint,bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC: % yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACC: % anon/authenticated uchun ochiq', f; end if;
    if not (select p.prosecdef from pg_proc p where p.oid = to_regprocedure(f)) then raise exception 'ACC: % security definer emas', f; end if;
  end loop;
  for x in select * from (values
    ('public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$KORIK_SANA_KERAK$q$, null),
    ('public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat)', $q$_t2_chaqiruv_vakilimi_v1$q$, null),
    ('public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text)', $q$_t2_chaqiruv_vakilimi_v1$q$, null),
    ('public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint)', $q$_t2_chaqiruv_vakillari_v1$q$, null),
    ('public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean)', $q$x.turi = 'korik_chaqiruv'$q$, null),
    ('public._t2_aosr_tasdiq_qorovul()', $q$m.turi <> 'korik_chaqiruv'$q$, null),
    ('public._t2_aosr_tasdiq_qorovul()', $q$Akt qabul qilindi$q$, null),
    ('public.t2_aosr_qayta_yubor_v1(bigint,bigint,bigint,text,uuid)', $q$m.turi <> 'korik_chaqiruv'$q$, null),
    ('public.t2_aosr_remarklar_v1(bigint,bigint,bigint)', $q$m.turi <> 'korik_chaqiruv'$q$, null),
    ('public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m)$q$, null),
    ('public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m) then$q$, null),
    ('public.t2_tomon_murojaat_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_chaqiruv_vakilimi_v1$q$, null),
    ('public.t2_tomon_murojaat_javob_v1(bigint,bigint,bigint,text,bigint[])', $q$_t2_chaqiruv_vakilimi_v1$q$, null),
    ('public.t2_nazorat_uy_v1(bigint,bigint)', $q$_t2_chaqiruv_menga_v1$q$, null)
  ) as v(imzo, belgi, orniga) loop
    if position(x.belgi in pg_get_functiondef(x.imzo::regprocedure)) = 0 and coalesce(position(x.orniga in pg_get_functiondef(x.imzo::regprocedure)), 0) = 0 then raise exception 'ACC: % yamalmagan (%)', x.imzo, x.belgi; end if;
  end loop;
  if not exists (select 1 from public.t2_tomon_murojaat_turi where kalit = 'korik_chaqiruv' and faol) then raise exception 'ACC: korik_chaqiruv turi yo''q'; end if;
end $acc$;
