-- 20270303205100 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['_t2_naryad_taqsim_yozadi_v1(bigint,bigint)', '_t2_naryad_puli_v1(bigint,text)', '_t2_naryad_ulush_eskirgan_v1(bigint,text,numeric)', 't2_maydon_naryad_taqsim_v1(bigint,bigint,uuid,bigint,integer,text,text,numeric,jsonb)', 't2_hr_taqsim_ol_v1(bigint,bigint,text)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
  end loop;
  if position('/*TQS*/' in pg_get_functiondef('public.t2_hr_men_v1(bigint,bigint,text)'::regprocedure)) = 0 then raise exception 'TQS yamog''i yo''q'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_maydon_naryad_taqsim'::regclass) or has_table_privilege('authenticated', 'public.t2_maydon_naryad_taqsim', 'select') then
    raise exception 't2_maydon_naryad_taqsim brauzerga ochiq'; end if;
end $$;
select 'naryad_taqsim_v1 OK' as holat;
