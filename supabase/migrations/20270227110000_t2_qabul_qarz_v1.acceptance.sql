-- ACCEPTANCE 20270227110000_t2_qabul_qarz_v1 (faqat o'qiydi).
do $acc$
declare f text;
begin
  foreach f in array array['public._t2_qabul_xulosa_v1(bigint,bigint[],jsonb,jsonb,numeric,numeric)', 'public._t2_qabul_belgi_v1(bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC: % yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'ACC: % anon/authenticated uchun ochiq', f;
    end if;
    if not (select p.prosecdef and p.provolatile = 's' from pg_proc p where p.oid = to_regprocedure(f)) then
      raise exception 'ACC: % security definer + stable emas', f;
    end if;
  end loop;
  if position('_t2_qabul_xulosa_v1' in (select prosrc from pg_proc where oid = 'public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure)) = 0 then
    raise exception 'ACC: panelda qabul kaliti yo''q';
  end if;
  if position('_t2_qabul_belgi_v1' in (select prosrc from pg_proc where oid = 'public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure)) = 0 then
    raise exception 'ACC: kesh versiyasida taqdim belgisi yo''q';
  end if;
end $acc$;
