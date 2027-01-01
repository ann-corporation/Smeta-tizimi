-- Qabul 20270303210500 (BEGIN..ROLLBACK; iz qolmaydi): faqat service_role chaqiradi, funksiya faqat o'qiydi, parametrsiz rad.
begin;
do $t$ declare f regprocedure := to_regprocedure('public.t2_akt_imzosiz_v1(bigint,bigint)'); begin
  if f is null then raise exception 'ACCEPT_FAIL: funksiya yo''q'; end if;
  if (select provolatile from pg_proc where oid = f) <> 's' or not (select prosecdef from pg_proc where oid = f) then raise exception 'ACCEPT_FAIL: stable + security definer emas'; end if;
  if not coalesce((select proconfig::text like '%search_path=public, pg_temp%' from pg_proc where oid = f), false) then raise exception 'ACCEPT_FAIL: search_path'; end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then raise exception 'ACCEPT_FAIL: grant'; end if;
  if public.t2_akt_imzosiz_v1(null, null)->>'code' is distinct from 'PARAMS' then raise exception 'ACCEPT_FAIL: PARAMS'; end if;
  if position('''soni'',0' in pg_get_functiondef('public.t2_boss_decision_v1(bigint,bigint)'::regprocedure)) > 0 then raise exception 'ACCEPT_FAIL: direktor sahifasida son qotirilgan'; end if;
  raise notice 'ACCEPT_OK: 20270303210500 imzosiz akt soni';
end $t$;
rollback;
