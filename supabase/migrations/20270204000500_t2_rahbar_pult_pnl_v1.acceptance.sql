-- Acceptance (tuzilma; ma'lumotga bog'liq emas, prodda ham xavfsiz: BEGIN..ROLLBACK).
begin;
do $$
declare v_oid regprocedure := 'public.t2_rahbar_pult_pnl_v1(bigint,bigint,bigint,text,text,integer,integer)'::regprocedure; r record;
begin
  select p.prosecdef, p.provolatile, p.proconfig into r from pg_proc p where p.oid = v_oid;
  if not r.prosecdef then raise exception 'ACC1: security definer emas'; end if;
  if r.provolatile <> 's' then raise exception 'ACC2: stable emas'; end if;
  if not exists (select 1 from unnest(r.proconfig) c where c like 'search_path=%') then raise exception 'ACC3: search_path yo''q'; end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'ACC4: anon/authenticated ruxsati bor'; end if;
  if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'ACC5: service_role ruxsati yo''q'; end if;
  if to_regclass('public.t2_narx_manba_qator_plat_kod_idx') is null or to_regclass('public.t2_narx_manba_qator_plat_nom_idx') is null then raise exception 'ACC6: indeks yo''q'; end if;
end $$;
rollback;
