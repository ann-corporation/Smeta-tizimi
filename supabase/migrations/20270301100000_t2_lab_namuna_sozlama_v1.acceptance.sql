-- Acceptance 20270301100000: faqat tekshiradi (yozmaydi). Har qator «ok = true» bo'lishi shart; false bo'lsa exception.
do $$
declare r record; xato text := '';
begin
  for r in
    select 'jadval t2_lab_namuna' as nom, to_regclass('public.t2_lab_namuna') is not null as ok
    union all select 'jadval t2_lab_sozlama', to_regclass('public.t2_lab_sozlama') is not null
    union all select 'RLS ikkala jadvalda', (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_lab_namuna'::regclass, 'public.t2_lab_sozlama'::regclass))
    union all select 'funksiyalar 4 ta', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('t2_lab_ish_v1', 't2_lab_sozlama_saqla_v1', 't2_lab_namuna_yoz_v1', 't2_lab_namuna_amal_v1')) = 4
    union all select 'anon bajara olmaydi', not has_function_privilege('anon', 'public.t2_lab_ish_v1(bigint,bigint)', 'execute')
    union all select 'service_role bajaradi', has_function_privilege('service_role', 'public.t2_lab_namuna_yoz_v1(bigint,bigint,jsonb,uuid)', 'execute')
    union all select 'beton_kub katalogida kub maydonlari', (select count(*) from public.t2_lab_sinov_turi t, jsonb_array_elements(t.maydonlar) m
        where t.kalit = 'beton_kub' and m->>'kalit' in ('kub1_mpa', 'kub2_mpa', 'kub3_mpa', 'standart_tahrir')) = 4
  loop
    raise notice '% : %', r.nom, r.ok;
    if r.ok is not true then xato := xato || r.nom || '; '; end if;
  end loop;
  if xato <> '' then raise exception 'ACCEPTANCE_RAD: %', xato; end if;
end $$;
