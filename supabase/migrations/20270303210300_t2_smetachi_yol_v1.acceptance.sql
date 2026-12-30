-- Qabul 20270303210300_t2_smetachi_yol_v1 (BEGIN..ROLLBACK; iz qolmaydi).
begin;
do $t$ declare x text; n integer; begin
  foreach x in array array['t2_smeta_import_ruxsat','t2_addrepl_execute_v1','t2_zamena_almashtirish_belgila_v1','t2_resurs_kategoriya_belgila_v1','t2_smeta_narxla_res_v3',
      't2_smeta_import_bulk_unlocked_v1','t2_nakrutka_koef_saqla_v1'] loop
    select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x
       and position('t2_permission_allowed_v2(' in pg_get_functiondef(p.oid)) > 0;
    if n <> 1 then raise exception 'ACCEPT_FAIL: % smetachini tanimaydi', x; end if;
    if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x
                and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then
      raise exception 'ACCEPT_FAIL: % ochiq', x; end if;
  end loop;
  -- Tasdiq amallari smetachiga ochilmagan.
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname in ('t2_smeta_ozgarish_tasdiqlash_v1','t2_smeta_ozgarish_qaytar_v1','t2_smeta_ierarxiya_tikla_v1','t2_smeta_ierarxiya_qaytar_v1')
       and position('smetachi' in pg_get_functiondef(p.oid)) > 0) then raise exception 'ACCEPT_FAIL: tasdiq amali ochilgan'; end if;
  if has_function_privilege('anon', 'public.t2_smeta_navbat_v1(bigint,bigint)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_smeta_navbat_v1(bigint,bigint)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_smeta_navbat_v1(bigint,bigint)', 'execute') then raise exception 'ACCEPT_FAIL: navbat huquqi'; end if;
  if to_regclass('public.t2_qator_ozgarish_komp_ix') is null then raise exception 'ACCEPT_FAIL: indeks'; end if;
  if to_regprocedure('public.t2_versiya_xabardorlik_audit_v1()') is not null and exists (
       select 1 from public.t2_versiya_xabardorlik_audit_v1() v where to_jsonb(v)::text like '%t2_smeta_navbat_v1%') then raise exception 'ACCEPT_FAIL: versiya xabardorligi'; end if;
  raise notice 'ACCEPT_OK: 20270303210300 smetachi yo''li';
end $t$;
rollback;
