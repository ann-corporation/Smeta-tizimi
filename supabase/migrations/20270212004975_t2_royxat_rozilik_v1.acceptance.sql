-- Qabul sinovi (faqat o'qish; psql o'zgaruvchisiz, DO bloklari): biror shart bajarilmasa EXCEPTION bilan to'xtaydi.
do $$
begin
  if to_regclass('public.t2_royxat_hujjat_versiya') is null or to_regclass('public.t2_royxat_rozilik') is null then raise exception 'ACCEPTANCE: jadval yo''q'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_royxat_rozilik'::regclass) then raise exception 'ACCEPTANCE: rozilik RLS o''chiq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_royxat_hujjat_versiya'::regclass) then raise exception 'ACCEPTANCE: versiya RLS o''chiq'; end if;
  if has_table_privilege('anon', 'public.t2_royxat_rozilik', 'select') or has_table_privilege('authenticated', 'public.t2_royxat_rozilik', 'select')
     or has_table_privilege('anon', 'public.t2_royxat_rozilik', 'insert') or has_table_privilege('authenticated', 'public.t2_royxat_rozilik', 'insert') then
    raise exception 'ACCEPTANCE: rozilik jadvali anon/authenticated ga ochiq'; end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.t2_royxat_rozilik'::regclass and not tgisinternal and tgname in ('t2_royxat_rozilik_ozgarmas', 't2_royxat_rozilik_truncate')) <> 2 then
    raise exception 'ACCEPTANCE: o''zgarmaslik triggerlari yo''q'; end if;
  if (select count(*) from public.t2_royxat_hujjat_versiya where joriy) <> 3 then raise exception 'ACCEPTANCE: 3 ta joriy hujjat versiyasi bo''lishi kerak'; end if;
  if exists (select 1 from public.t2_royxat_hujjat_versiya where matn_hash !~ '^[0-9a-f]{64}$') then raise exception 'ACCEPTANCE: matn xeshi yaroqsiz'; end if;
end $$;
do $$
begin
  if to_regprocedure('public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)') is null
     or to_regprocedure('public.t2_royxat_rozilik_holat_v1(bigint)') is null
     or to_regprocedure('public.t2_royxat_rozilik_qaytar_v1(bigint,text,text,text,text,uuid)') is null
     or to_regprocedure('public.t2_boshqaruv_rozilik_v1(bigint,integer,text)') is null then raise exception 'ACCEPTANCE: funksiya yo''q'; end if;
  if has_function_privilege('anon', 'public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_boshqaruv_rozilik_v1(bigint,integer,text)', 'execute')
     or has_function_privilege('anon', 'public.t2_royxat_rozilik_holat_v1(bigint)', 'execute') then raise exception 'ACCEPTANCE: funksiya anon/authenticated ga ochiq'; end if;
  if not (has_function_privilege('service_role', 'public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)', 'execute')
      and has_function_privilege('service_role', 'public.t2_boshqaruv_rozilik_v1(bigint,integer,text)', 'execute')) then raise exception 'ACCEPTANCE: service_role ruxsati yo''q'; end if;
  if exists (select 1 from pg_proc p where p.oid in ('public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)'::regprocedure, 'public.t2_royxat_rozilik_qaytar_v1(bigint,text,text,text,text,uuid)'::regprocedure,
        'public.t2_boshqaruv_rozilik_v1(bigint,integer,text)'::regprocedure) and not p.prosecdef) then raise exception 'ACCEPTANCE: security definer emas'; end if;
end $$;
select 'ok' as acceptance;