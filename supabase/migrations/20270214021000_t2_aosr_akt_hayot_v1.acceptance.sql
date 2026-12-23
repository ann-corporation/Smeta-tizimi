-- Qabul 20270214021000. FAQAT O'QISH: ustunlar, ko'rinishlar, huquqlar, backfill yo'qligi.
-- Fayl: psql -v ON_ERROR_STOP=1 -f ...
do $$
declare f text;
begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr' and column_name in ('qoralama_belgi', 'manba_aosr_id') and is_nullable = 'YES' and column_default is null) <> 2 then
    raise exception 'AOSR_HAYOT: yangi ustunlar nullable va defaultsiz bo''lishi shart';
  end if;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr_reestr_v2' and column_name in ('qoralama_sabab', 'qoralama_belgi', 'skan_bor', 'manba_aosr_id', 'manba_raqam', 'manba_obyekt')) <> 6 then
    raise exception 'AOSR_HAYOT: t2_aosr_reestr_v2 ustunlari to''liq emas';
  end if;
  if has_table_privilege('anon', 'public.t2_aosr_reestr_v2', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_reestr_v2', 'select')
     or has_table_privilege('anon', 'public.t2_aosr_hodisa_v1', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_hodisa_v1', 'select')
     or has_table_privilege('anon', 'public.t2_aosr_hodisa', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_hodisa', 'select') then
    raise exception 'AOSR_HAYOT: anon/authenticated ga ochiq';
  end if;
  foreach f in array array['public.t2_aosr_tasdiqla_v1(bigint,bigint,bigint[],boolean,boolean,uuid)',
    'public.t2_aosr_kochir_v1(bigint,bigint,bigint,bigint,text,integer,text,boolean,uuid)', 'public.t2_aosr_nusxa_v1(bigint,bigint,bigint,jsonb,boolean,uuid)'] loop
    if to_regprocedure(f) is null then raise exception 'AOSR_HAYOT: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'AOSR_HAYOT: % ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'AOSR_HAYOT: % service_role yopiq', f; end if;
  end loop;
  if exists (select 1 from public.t2_aosr a where a.qoralama_belgi is not null and not exists (select 1 from public.t2_aosr_hodisa h where h.aosr_id = a.id)) then
    raise exception 'AOSR_HAYOT: tarixsiz qoralama belgisi (backfill bo''lmasligi kerak)';
  end if;
end $$;
