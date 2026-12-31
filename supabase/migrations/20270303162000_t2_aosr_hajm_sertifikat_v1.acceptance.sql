-- Acceptance 20270303162000 (faqat o'qiydi). Aniq 9 qator qaytadi, har birida ok = true bo'lishi shart.
with f(nom, imzo) as (values ('ulush', 'public._t2_aosr_ulush_ishlatilgan_v1(bigint,bigint)'), ('toldir', 'public._t2_aosr_toldir_v1(bigint,bigint,bigint[])'),
  ('qoralama', 'public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)'), ('kalit', 'public._t2_aosr_material_kalit_v1(text)'),
  ('eski hajm', 'public._t2_aosr_eski_hajm_v1(bigint,boolean,bigint)'), ('F-2 qamrovi', 'public.t2_f2_aosr_qamrov_v1(bigint,bigint,bigint,bigint)'))
select 'faqat service_role: ' || nom as tekshiruv,
  coalesce(not has_function_privilege('anon', to_regprocedure(imzo), 'execute') and not has_function_privilege('authenticated', to_regprocedure(imzo), 'execute')
    and has_function_privilege('service_role', to_regprocedure(imzo), 'execute'), false) as ok from f
union all
select 'yangi ta''riflar', coalesce(pg_get_functiondef(to_regprocedure('public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)')) like '%oldingi_hajm_nomalum%'
  and pg_get_functiondef(to_regprocedure('public._t2_aosr_toldir_v1(bigint,bigint,bigint[])')) like '%t2_sklad_kirish_nazorat%', false)
union all
select 'natural yig''indi va qo''riqchi akt turi bo''yicha', coalesce(pg_get_functiondef(to_regprocedure('public._t2_aosr_natural_ishlatilgan_v1(bigint,bigint)')) like '%a.tur = %'
  and pg_get_functiondef(to_regprocedure('public._t2_aosr_bog_natural_tr_v1()')) like '%a.tur = %', false)
union all
select 'hajm qorovuli va tasdiq ustunlari', exists (select 1 from pg_trigger where tgname = 't2_aosr_hajm_qorovul' and tgrelid = 'public.t2_aosr'::regclass and tgenabled <> 'D')
  and (select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr_bog' and column_name in ('oldingi_hajm', 'oldingi_aktlar', 'oldingi_natural', 'oldingi_natural_aktlar'));
