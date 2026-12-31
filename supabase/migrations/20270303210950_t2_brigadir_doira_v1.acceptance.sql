-- Qabul 20270303210950_t2_brigadir_doira_v1 (BEGIN..ROLLBACK; iz qolmaydi, ma'lumot o'qilmaydi).
begin;
do $t$ declare x text; n integer; begin
  foreach x in array array['_t2_hr_brigadir_cheklangan_v1(bigint,bigint)', '_t2_hr_brigadir_ozimi_v1(bigint,bigint,bigint)', '_t2_hr_brigadir_brigada_ozinikimi_v1(bigint,bigint,bigint)', '_t2_hr_brigadir_qosha_oladi_v1(bigint,bigint,bigint)', '_t2_hr_brigadir_odami_v1(bigint,bigint,bigint,date,boolean)'] loop
    if to_regprocedure('public.' || x) is null then raise exception 'ACCEPT_FAIL: % yo''q', x; end if;
    if has_function_privilege('anon', 'public.' || x, 'execute') or has_function_privilege('authenticated', 'public.' || x, 'execute')
       or not has_function_privilege('service_role', 'public.' || x, 'execute') then raise exception 'ACCEPT_FAIL: % huquqi', x; end if;
  end loop;
  foreach x in array array['t2_hr_tuzatma_saqla_v1', 't2_hr_tabel_saqla_v1', 't2_maydon_brigada_saqla_v1', 't2_maydon_brigada_azo_v1', 't2_maydon_davomat_yoz_v1'] loop
    select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x and position('_t2_hr_brigadir_cheklangan_v1(' in p.prosrc) > 0 and position('BRIGADA_BEGONA' in p.prosrc) > 0
       and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute');
    if n <> 1 then raise exception 'ACCEPT_FAIL: % doirasiz', x; end if;
  end loop;
  if position('_t2_hr_brigadir_cheklangan_v1(' in pg_get_functiondef('public.t2_hr_xodimlar_v1(bigint,bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT_FAIL: t2_hr_xodimlar_v1 doirasiz'; end if;
  if public._t2_hr_brigadir_qosha_oladi_v1(-1, -1, -1) or public._t2_hr_brigadir_cheklangan_v1(-1, -1) or public._t2_hr_brigadir_odami_v1(-1, -1, -1, current_date, false) then raise exception 'ACCEPT_FAIL: begona odam'; end if;
  raise notice 'ACCEPT_OK: 20270303210950 brigadir doirasi';
end $t$;
rollback;
