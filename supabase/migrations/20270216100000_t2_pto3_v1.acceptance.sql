-- 20270216100000_t2_pto3_v1 qabul: faqat katalog tekshiruvi, hech narsa yozmaydi.
do $$
begin
  assert to_regprocedure('public.t2_obyekt_f2_paket_v1(bigint,bigint)') is not null, 'obyekt F2 paketi yo''q';
  assert exists (select 1 from pg_trigger where tgname = 't2_forma3_raqam_takror' and tgrelid = 'public.t2_forma3'::regclass and not tgisinternal), 'F-3 raqam qorovuli yo''q';
  assert exists (select 1 from pg_trigger where tgname = 't2_akt_qator_yaxlit_baseline' and tgrelid = 'public.t2_akt_qator'::regclass and not tgisinternal), 'yaxlit baseline qorovuli yo''q';
  assert position('_t2_aosr_qoralama_sabab_v1' in pg_get_functiondef('public.t2_agent_fakt_v1(bigint,bigint,text[],bigint)'::regprocedure)) > 0, 'yordamchi qoralamani sanayapti';
  assert not has_function_privilege('anon', 'public.t2_obyekt_f2_paket_v1(bigint,bigint)', 'execute'), 'anon ruxsati ochiq';
end $$;
