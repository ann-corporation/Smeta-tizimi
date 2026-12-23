-- ACCEPTANCE: 20270218110000_t2_yuk_reys_yakun_v1 (faqat o'qiydi; migratsiyadan keyin).
do $a$
declare f text;
begin
  foreach f in array array['public.t2_yb_p4_yakun_v1(bigint,bigint)', 'public.t2_yb_p4_dalil_ol_v1(bigint,bigint)', 'public.t2_yb_p4_xarajat_yoz_v1(bigint,bigint,uuid,jsonb)'] loop
    if to_regprocedure(f) is null then raise exception 'FAIL funksiya yoq: %', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'FAIL ochiq ruxsat: %', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'FAIL service_role: %', f; end if;
    if not (select prosecdef from pg_proc where oid = f::regprocedure) then raise exception 'FAIL security definer: %', f; end if;
  end loop;
  if position('t2_xarajat_kirit_v1' in pg_get_functiondef('public.t2_yb_p4_xarajat_yoz_v1(bigint,bigint,uuid,jsonb)'::regprocedure)) = 0 then
    raise exception 'FAIL xarajat mavjud yozuvchidan otmayapti';
  end if;
  raise notice 'OK 20270218110000';
end $a$;
