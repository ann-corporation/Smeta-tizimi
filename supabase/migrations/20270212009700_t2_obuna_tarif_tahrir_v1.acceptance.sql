-- Acceptance: 20270212009700_t2_obuna_tarif_tahrir_v1. Faqat o'qiydi.
do $$
begin
  if to_regprocedure('public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint,jsonb,uuid)') is null then raise exception 'ACCEPT: tarif tahrir RPC yoq'; end if;
  if has_function_privilege('anon', 'public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint,jsonb,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint,jsonb,uuid)', 'execute') then raise exception 'ACCEPT: tarif tahrir RPC ochiq'; end if;
  if not has_function_privilege('service_role', 'public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint,jsonb,uuid)', 'execute') then raise exception 'ACCEPT: service_role RPC yoq'; end if;
end $$;