-- 20270216100000_t2_pto3_v1 rollback. Ma'lumot o'zgarmagan — faqat obyektlar qaytariladi.
begin;
drop trigger if exists t2_akt_qator_yaxlit_baseline on public.t2_akt_qator;
drop function if exists public._t2_akt_qator_yaxlit_baseline_tr();
drop trigger if exists t2_forma3_raqam_takror on public.t2_forma3;
drop function if exists public._t2_forma3_raqam_takror_tr();
drop function if exists public.t2_obyekt_f2_paket_v1(bigint, bigint);
do $mig$
declare v text;
begin
  v := pg_get_functiondef('public.t2_agent_fakt_v1(bigint,bigint,text[],bigint)'::regprocedure);
  execute replace(v, 'from t2_aosr ax where public._t2_aosr_qoralama_sabab_v1(ax) is null and kompaniya_id = p_kompaniya_id',
                     'from t2_aosr where kompaniya_id = p_kompaniya_id');
end $mig$;
commit;
