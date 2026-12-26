-- TEKSHIRUV: hamma qatorda ok = true bo'lishi kerak.
select 'yukda mijoz va o''z-reys ustunlari' as tekshiruv,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_yuk'
         and column_name in ('oz_mashina_id', 'oz_haydovchi_id', 'mijoz_ism', 'mijoz_telefon')) = 4 as ok
union all
select 'haydovchi login-siz bo''la oladi', (select is_nullable = 'YES' from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_haydovchi' and column_name = 'foydalanuvchi_id')
union all
select 'login-siz kartochkada ism va telefon majburiy', exists (select 1 from pg_constraint where conname = 't2_yb_haydovchi_kim_chk')
union all
select '4 ta RPC bor va faqat service_role',
       (select count(*) from unnest(array['t2_yb_haydovchi_karta_qosh_v1(bigint,uuid,jsonb)', 't2_yb_haydovchi_bogla_v1(bigint,uuid,jsonb)',
          't2_yb_oz_reys_saqla_v1(bigint,uuid,jsonb)', 't2_yb_oz_park_v1(bigint,jsonb)']) f
         where to_regprocedure('public.' || f) is not null
           and has_function_privilege('service_role', to_regprocedure('public.' || f), 'execute')
           and not has_function_privilege('authenticated', to_regprocedure('public.' || f), 'execute')) = 4
union all
select 'e''lon qilinsa biriktiruv tozalanadi (trigger)', exists (select 1 from pg_trigger where tgname = 't2_yb_oz_elon' and not tgisinternal);
