-- ACCEPTANCE 20270202000500_r2_arxiv_v1 (migratsiyadan keyin; faqat o'qish + tranzaksiya ichida sinov). Real ma'lumot yozilmaydi.
do $$
declare v jsonb;
begin
  if (select rejim from public.t2_arxiv_siyosat where jadval = 't2_signal') <> 'qator-arxiv' then raise exception 'ACC1: t2_signal qator-arxiv bo''lishi kerak'; end if;
  if (select saqlash_kun from public.t2_arxiv_siyosat where jadval = 't2_ozgarish') <> 30 then raise exception 'ACC2: t2_ozgarish 30 kun qolishi kerak'; end if;
  if public._t2_arxiv_shart_v1('t2_signal') not like '%resolved%' or public._t2_arxiv_shart_v1('t2_ozgarish') not like '%asos_vaqt%' then raise exception 'ACC3: shart funksiyasi'; end if;
  if public._t2_arxiv_shart_v1('t2_audit_log') <> '' then raise exception 'ACC4: ro''yxatdan tashqari jadval sharti bo''sh bo''lishi kerak'; end if;
  v := public.t2_arxiv_reja_v1();
  if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) < 6 then raise exception 'ACC5: reja massivi'; end if;
  if exists (select 1 from jsonb_array_elements(v) e where (e->>'qator')::bigint < 0) then raise exception 'ACC6: reja manfiy'; end if;
  -- ochiq signal HECH QACHON nomzod emas
  if exists (select 1 from public.t2_signal q where q.state = 'open' and public.t2_arxiv_batch_v1('t2_signal', 2000, null) @> jsonb_build_array(jsonb_build_object('k', q.id::text))) then
    raise exception 'ACC7: ochiq signal nomzod bo''lib qoldi';
  end if;
  -- service_role dan boshqaga yopiq
  if has_function_privilege('anon', 'public.t2_arxiv_reja_v1()', 'execute') or has_function_privilege('authenticated', 'public.t2_arxiv_batch_v1(text,integer,text)', 'execute') then
    raise exception 'ACC8: anon/authenticated ruxsati bor';
  end if;
end $$;
