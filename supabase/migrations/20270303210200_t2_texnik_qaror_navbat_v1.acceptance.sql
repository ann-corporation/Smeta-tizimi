-- Qabul 20270303210200_t2_texnik_qaror_navbat_v1 (BEGIN..ROLLBACK; iz qolmaydi).
begin;
do $t$ declare f regprocedure; x text; begin
  f := 'public.t2_texnik_qaror_navbat_v1(bigint,bigint,text,integer,integer)'::regprocedure;
  if not (select p.prosecdef and p.provolatile = 's' and p.proconfig::text like '%search_path%' from pg_proc p where p.oid = f) then raise exception 'ACCEPT_FAIL: himoya'; end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then raise exception 'ACCEPT_FAIL: grant'; end if;
  if has_function_privilege('anon', 'public._t2_bosh_muhandis_yakunlaydi_v1(bigint,bigint)', 'execute') then raise exception 'ACCEPT_FAIL: yordamchi ochiq'; end if;
  foreach x in array array['public.t2_akt_lifecycle_transition_v1(bigint,bigint,text,bigint,integer,uuid,text)', 'public._t2_suhbat_hujjat_karta_v1(bigint,text,bigint)', 'public.t2_nashr_holat_v1(text,bigint)'] loop
    if (select count(*) from regexp_matches(pg_get_functiondef(x::regprocedure), 'bosh_muhandis', 'g')) <> 1 then raise exception 'ACCEPT_FAIL: yamoq %', x; end if;
  end loop;
  -- Begona odam (mavjud bo'lmagan foydalanuvchi) rad etiladi.
  begin perform public.t2_texnik_qaror_navbat_v1(-1, -1); raise exception 'ACCEPT_FAIL: begona o''tdi';
  exception when insufficient_privilege then null; end;
  raise notice 'ACCEPT_OK: 20270303210200 texnik qarorlar navbati';
end $t$;
rollback;
