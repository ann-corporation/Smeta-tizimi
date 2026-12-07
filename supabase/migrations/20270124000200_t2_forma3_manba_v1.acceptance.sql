begin read only;
do $test$
declare p text := 'public.t2_forma3_qayta_hisobla_v1(bigint,bigint,bigint,integer,text,boolean)';
begin
  if not has_function_privilege('service_role', p, 'execute') or has_function_privilege('authenticated', p, 'execute')
     or has_function_privilege('anon', p, 'execute') then raise exception 'FAIL: Forma 3 qayta hisoblash ruxsati'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_akt'::regclass and tgname = 't2_forma3_f2_eskirgan_trg'
      and tgenabled <> 'D' and not tgisinternal) then raise exception 'FAIL: bog‘langan F-3 eskirish signali'; end if;
  if to_regprocedure('public.t2_forma3_shartnoma_smeta_ol_v1(bigint,bigint)') is null
     or to_regprocedure('public.t2_forma3_shartnoma_royxat_v2(bigint,bigint)') is null then raise exception 'FAIL: Forma 3 o‘quvchi RPC'; end if;
  raise notice 'OK: Forma 3 qayta hisoblash va eskirish shartnomasi';
end $test$;
rollback;
