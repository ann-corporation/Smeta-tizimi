-- Qabul (faqat o'qiydi, ma'lumotni o'zgartirmaydi): bitta manba ta'rifi, uchala o'quvchi shundan o'qiydi, huquqlar.
BEGIN;
SET TRANSACTION READ ONLY;
DO $acc$
DECLARE f text;
BEGIN
  IF NOT (public.t2_ombor_kirim_manba_v1() <@ public.t2_ombor_qoldiq_manba_v1()) THEN RAISE EXCEPTION 'ACC1 kirim manbalari qoldiqda yoq'; END IF;
  IF pg_catalog.cardinality(public.t2_ombor_kirim_manba_v1()) <> 3 OR pg_catalog.cardinality(public.t2_ombor_qoldiq_manba_v1()) <> 8 THEN
    RAISE EXCEPTION 'ACC2 manba soni'; END IF;
  FOREACH f IN ARRAY ARRAY[
    'public.t2_ombor_guruh_qoldiq_v1(bigint,bigint,text,text)',
    'public.t2_ombor_qoldiq_v2(bigint,bigint,bigint,jsonb,integer,integer)',
    'public.t2_sklad_markaziy_berdim_v1(bigint,bigint,bigint,bigint,text,text,numeric,date,text,text,uuid)'] LOOP
    IF pg_catalog.strpos(pg_catalog.pg_get_functiondef(f::regprocedure), 't2_ombor_qoldiq_manba_v1') = 0 THEN RAISE EXCEPTION 'ACC3 % umumiy manbadan oqimaydi', f; END IF;
  END LOOP;
  IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.t2_sklad_kirim_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)'::regprocedure), 't2_ombor_kirim_manba_v1') = 0 THEN
    RAISE EXCEPTION 'ACC4 royxat'; END IF;
  IF (SELECT provolatile FROM pg_catalog.pg_proc WHERE oid = 'public.t2_sklad_kirim_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ACC5 royxat STABLE emas'; END IF;
  FOREACH f IN ARRAY ARRAY[
    'public.t2_ombor_kirim_manba_v1()', 'public.t2_ombor_qoldiq_manba_v1()',
    'public.t2_ombor_guruh_qoldiq_v1(bigint,bigint,text,text)',
    'public.t2_ombor_qoldiq_v2(bigint,bigint,bigint,jsonb,integer,integer)',
    'public.t2_sklad_kirim_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)',
    'public.t2_sklad_markaziy_berdim_v1(bigint,bigint,bigint,bigint,text,text,numeric,date,text,text,uuid)'] LOOP
    IF pg_catalog.has_function_privilege('anon', f, 'EXECUTE') OR pg_catalog.has_function_privilege('authenticated', f, 'EXECUTE')
       OR NOT pg_catalog.has_function_privilege('service_role', f, 'EXECUTE') THEN RAISE EXCEPTION 'ACC6 huquq %', f; END IF;
  END LOOP;
END
$acc$;
ROLLBACK;
