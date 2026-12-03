-- ACCEPTANCE 20270204000400 (migratsiyadan keyin; faqat o'qish).
do $$
declare v jsonb;
begin
  v := public.t2_arxiv_tozalash_snap_tasdiqli_v1(30, 1, false);
  if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 1 then raise exception 'ACC1: nomzod massivi'; end if;
  if has_function_privilege('anon', 'public.t2_arxiv_tozalash_snap_sovut_v1(text,bigint,integer,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_arxiv_tozalash_snap_tasdiqli_v1(integer,integer,boolean)', 'execute') then
    raise exception 'ACC2: anon/authenticated ruxsati bor';
  end if;
  if not has_function_privilege('service_role', 'public.t2_arxiv_tozalash_snap_sovut_v1(text,bigint,integer,boolean)', 'execute') then raise exception 'ACC3: service_role ruxsati yoq'; end if;
end $$;
