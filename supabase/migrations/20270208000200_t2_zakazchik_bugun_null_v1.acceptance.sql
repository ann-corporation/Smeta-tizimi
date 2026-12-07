-- ACCEPTANCE 20270208000200 (faqat o'qish): tolangan.summa coalesce 0 qaytarmaydi, qarz F3 - coalesce(to'langan,0), ruxsat faqat service_role.
do $$
declare d text := pg_get_functiondef('public.t2_zakazchik_bugun_v1(bigint,bigint)'::regprocedure);
begin
  if d like '%coalesce(sum(case when t3.tur%' then raise exception 'ACC1: tolangan.summa hali coalesce 0'; end if;
  if d not like '%''summa'', sum(case when t3.tur = ''qaytarim''%' then raise exception 'ACC2: tolangan.summa sum emas'; end if;
  if d not like '%- coalesce((x->''tolangan''->>''summa'')::numeric, 0)%' then raise exception 'ACC3: qarz formulasi'; end if;
  if has_function_privilege('authenticated', 'public.t2_zakazchik_bugun_v1(bigint,bigint)', 'execute') or has_function_privilege('anon', 'public.t2_zakazchik_bugun_v1(bigint,bigint)', 'execute') then
    raise exception 'ACC4: anon/authenticated ruxsati';
  end if;
end $$;
