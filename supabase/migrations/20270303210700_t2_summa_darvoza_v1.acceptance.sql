-- Qabul 20270303210700 (BEGIN..ROLLBACK; iz qolmaydi): olti funksiya yopiq, stable, summa huquqqa bog'langan.
begin;
do $t$
declare f text; d text;
begin
  foreach f in array array['public.t2_bitim_ol_v1(bigint,bigint,bigint)', 'public.t2_bitim_kafolat_royxat_v1(bigint,bigint,bigint,bigint,text,integer)',
    'public.t2_shartnoma_liniya_v1(bigint,bigint)', 'public.t2_forma3_royxat_v1(bigint,bigint,bigint)', 'public.t2_tomon_tolov_royxat_v1(bigint,bigint,text,text,integer)',
    'public.t2_qarz_svod_v1(bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACCEPT_FAIL: % yo''q', f; end if;
    if (select provolatile from pg_proc where oid = f::regprocedure) <> 's' or not (select prosecdef from pg_proc where oid = f::regprocedure) then raise exception 'ACCEPT_FAIL: % stable + security definer emas', f; end if;
    if not coalesce((select proconfig::text like '%search_path=public, pg_temp%' from pg_proc where oid = f::regprocedure), false) then raise exception 'ACCEPT_FAIL: % search_path', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then raise exception 'ACCEPT_FAIL: % grant', f; end if;
    d := pg_get_functiondef(f::regprocedure);
    if f like '%forma3_royxat%' or f like '%qarz_svod%' then
      if position('t2_permission_allowed_v2' in d) = 0 or position('''financial.read''' in d) = 0 then raise exception 'ACCEPT_FAIL: % huquq so''ramaydi', f; end if;
    elsif position('_t2_tomon_pul_korinadi' in d) = 0 or position('summa_yashirin' in d) = 0 then raise exception 'ACCEPT_FAIL: % summani yashirmaydi', f; end if;
  end loop;
  if position('''f2.read''' in pg_get_functiondef('public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure)) > 0 then raise exception 'ACCEPT_FAIL: qarz svodi hamon f2.read bilan ochiladi'; end if;
  if position('summa_yashirin' in pg_get_functiondef('public.t2_shartnoma_hujjat_royxat_v1(bigint,bigint,bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT_FAIL: shartnoma fayllari summasi'; end if;
  if position('_t2_grafik_pulsiz_v1' in pg_get_functiondef('public.t2_grafik_reja_v1(bigint,bigint,bigint)'::regprocedure)) = 0 or position('_t2_obyekt_doira_ok' in pg_get_functiondef('public.t2_grafik_kalendar_ol_v1(bigint,bigint,bigint)'::regprocedure)) = 0 then
    raise exception 'ACCEPT_FAIL: grafik'; end if;
  raise notice 'ACCEPT_OK: 20270303210700 summa darvozasi';
end $t$;
rollback;
