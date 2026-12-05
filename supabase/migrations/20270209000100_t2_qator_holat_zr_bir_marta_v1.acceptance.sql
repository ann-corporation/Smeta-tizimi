-- 20270209000100_t2_qator_holat_zr_bir_marta_v1 — qabul tekshiruvi (faqat o'qish; qo'llagandan keyin ishga tushiring)
-- 1) ustunlar soni o'zgarmagan (36)
select count(*) = 36 as ustunlar_36 from pg_attribute where attrelid = 'public.t2_qator_holat'::regclass and attnum > 0 and not attisdropped;
-- 2) grant saqlangan
select relacl::text like '%service_role=arwdDxtm/postgres%' as grant_saqlangan from pg_class where oid = 'public.t2_qator_holat'::regclass;
-- 3) zr to'sig'i (OFFSET 0) bor
select regexp_replace(pg_get_viewdef('public.t2_qator_holat'::regclass, true), '\s+', ' ', 'g') like '%END AS v OFFSET 0) zr%' as zr_fence;
-- 4) versiya qo'riqchisi bo'sh bo'lishi shart
select * from public.t2_versiya_xabardorlik_audit_v1();
