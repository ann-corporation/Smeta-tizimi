-- TEKSHIRUV: hamma qatorda ok = true bo'lishi kerak (faqat o'qish).
select 'holat jurnali bor, RLS yoqilgan, authenticated uchun yopiq' as tekshiruv,
       coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.t2_tr_mashina_holat')), false)
       and not has_table_privilege('authenticated', 'public.t2_tr_mashina_holat', 'select') as ok
union all
select '5 ta funksiya bor va faqat service_role',
       (select count(*) from unnest(array['t2_tr_mashina_holat_v1(bigint,bigint,uuid,jsonb)', 't2_tr_varaq_v1(bigint,bigint,uuid,jsonb)', 't2_transport_mexanik_v1(bigint,bigint)',
          't2_transport_ol_v1(bigint,bigint,text,jsonb)', 't2_texnika_ijara_royxat_v1(bigint,bigint,bigint)']) f
         where to_regprocedure('public.' || f) is not null and has_function_privilege('service_role', to_regprocedure('public.' || f), 'execute')
           and not has_function_privilege('authenticated', to_regprocedure('public.' || f), 'execute') and not has_function_privilege('anon', to_regprocedure('public.' || f), 'execute')) = 5
union all
select 'mexanik soat yozadi, imzolamaydi va buyurtma ochmaydi', public._t2_texnika_ijara_rol_ok('mexanik', 'yozish') and not public._t2_texnika_ijara_rol_ok('mexanik', 'imzo')
       and not public._t2_texnika_ijara_rol_ok('mexanik', 'boshqarish')
union all
select 'mexanik rolida pul, kadr, narx ruxsati yo''q', not (public.t2_role_permissions_v2('mexanik') && array['financial.read','accounting.read','payroll.read','hr.read','hr.pii.read','narx.read','smeta.read','logistics.dispatch']);
