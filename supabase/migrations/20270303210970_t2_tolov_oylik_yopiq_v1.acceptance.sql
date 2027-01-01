-- Qabul 20270303210970_t2_tolov_oylik_yopiq_v1 (BEGIN..ROLLBACK; iz qolmaydi, ma'lumot o'qilmaydi).
begin;
do $t$ declare x text; n integer; begin
  if to_regprocedure('public._t2_tolov_korinadi_v1(bigint,bigint)') is null then raise exception 'ACCEPT_FAIL: yordamchi yo''q'; end if;
  if has_function_privilege('anon', 'public._t2_tolov_korinadi_v1(bigint,bigint)', 'execute') or has_function_privilege('authenticated', 'public._t2_tolov_korinadi_v1(bigint,bigint)', 'execute')
     or not has_function_privilege('service_role', 'public._t2_tolov_korinadi_v1(bigint,bigint)', 'execute') then raise exception 'ACCEPT_FAIL: yordamchi huquqi'; end if;
  foreach x in array array['t2_shartnoma_svod_v1', 't2_sverka_moslash_v1', 't2_sub_tolov_holati_v1', 't2_sub_qamrov_hisob_kitob_v1', 't2_yet_tolov_holati_v1', 't2_zakazchik_bugun_v1', 't2_tomon_grafik_v1', 't2_zakazchik_sverka_v1'] loop
    select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x and position('_t2_tolov_korinadi_v1(' in p.prosrc) > 0
       and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute');
    if n <> 1 then raise exception 'ACCEPT_FAIL: % to''lovni yopmaydi', x; end if;
  end loop;
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_hr_oy_v1' and position('summa_yashirin' in p.prosrc) > 0
     and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute');
  if n <> 1 then raise exception 'ACCEPT_FAIL: oy jadvali bonus summasini yopmaydi'; end if;
  if public._t2_tolov_korinadi_v1(-1, -1) then raise exception 'ACCEPT_FAIL: begona odam'; end if;
  raise notice 'ACCEPT_OK: 20270303210970 to''lov va oylik yopiq';
end $t$;
rollback;
