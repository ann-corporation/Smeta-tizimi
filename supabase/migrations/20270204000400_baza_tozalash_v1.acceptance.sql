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
do $$
begin
  if public._t2_arxiv_shart_v1('t2_onboarding_command_log') not like '%arxivlangan_at is null%' then raise exception 'ACC4: onboarding sharti'; end if;
  if public._t2_onboarding_xulosa_v1('{"ok":true,"obyekt_id":5,"qatorlar":[1,2,3]}'::jsonb) <> '{"ok":true,"obyekt_id":5}'::jsonb then raise exception 'ACC5: xulosa'; end if;
  if public._t2_onboarding_xulosa_ruxsat_v1('smeta_versiya_yarat') or public._t2_onboarding_xulosa_ruxsat_v1(null) or not public._t2_onboarding_xulosa_ruxsat_v1('bux_hisob_saqla_v1') then raise exception 'ACC7: ruxsat royxati (noma''lum buyruq xulosalanmasligi kerak)'; end if;
  if has_function_privilege('anon', 'public.t2_arxiv_tozalash_onboarding_tikla_v1(text,jsonb)', 'execute') then raise exception 'ACC6: anon ruxsati'; end if;
end $$;
