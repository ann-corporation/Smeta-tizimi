-- TEKSHIRUV: hamma qatorda ok = true bo'lishi kerak.
select 'haydovchi kartochkasida yangi ustunlar' as tekshiruv,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_haydovchi'
         and column_name in ('mashina_id', 'dam', 'guvohnoma_raqam', 'guvohnoma_muddat')) = 4 as ok
union all
select 'yangi jadvallar RLS bilan', (select count(*) from pg_class where relnamespace = 'public'::regnamespace
       and relname in ('t2_yb_mashina_hujjat', 't2_yb_reys_qayd') and relrowsecurity) = 2
union all
select 'jadvallar authenticated uchun yopiq', not has_table_privilege('authenticated', 'public.t2_yb_mashina_hujjat', 'select')
       and not has_table_privilege('authenticated', 'public.t2_yb_reys_qayd', 'select')
union all
select '5 ta RPC bor va faqat service_role',
       (select count(*) from unnest(array['t2_yb_park_qayd_ol_v1(bigint,jsonb)', 't2_yb_park_haydovchi_v1(bigint,uuid,jsonb)',
          't2_yb_park_mashina_hujjat_v1(bigint,uuid,jsonb)', 't2_yb_reys_qayd_v1(bigint,uuid,jsonb)', 't2_yb_reys_qayd_ol_v1(bigint,bigint)']) f
         where to_regprocedure('public.' || f) is not null
           and has_function_privilege('service_role', to_regprocedure('public.' || f), 'execute')
           and not has_function_privilege('authenticated', to_regprocedure('public.' || f), 'execute')) = 5;
