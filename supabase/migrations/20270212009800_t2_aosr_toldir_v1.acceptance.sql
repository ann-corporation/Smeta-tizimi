-- Qabul 20270212009800 (faqat o'qish; hech narsa yozilmaydi): funksiyalar bor va faqat service_role ga ochiq.
do $$
declare v_h oid; v_a oid;
begin
  v_h := to_regprocedure('public._t2_aosr_toldir_v1(bigint,bigint,bigint[])');
  v_a := to_regprocedure('public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)');
  if v_h is null or v_a is null then raise exception 'AOSR_TOLDIR: funksiya yo''q'; end if;
  if has_function_privilege('anon', v_h, 'execute') or has_function_privilege('authenticated', v_h, 'execute')
     or has_function_privilege('anon', v_a, 'execute') or has_function_privilege('authenticated', v_a, 'execute') then
    raise exception 'AOSR_TOLDIR: anon/authenticated ochiq';
  end if;
  if not has_function_privilege('service_role', v_h, 'execute') or not has_function_privilege('service_role', v_a, 'execute') then
    raise exception 'AOSR_TOLDIR: service_role yopiq';
  end if;
end $$;
