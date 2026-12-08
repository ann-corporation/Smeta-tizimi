-- Qabul (sintetik, prodda ma'lumotni o'zgartirmaydi): funksiya mavjud, security definer, statement_timeout, grant faqat service_role.
begin;
do $$
declare v_p record;
begin
  select p.prosecdef, p.proconfig into v_p from pg_proc p where p.oid = 'public.t2_pto_nazorat_v1(bigint,bigint,bigint,integer)'::regprocedure;
  if not v_p.prosecdef then raise exception 'PTO_NAZORAT: security definer emas'; end if;
  if not (v_p.proconfig::text like '%statement_timeout=20s%') then raise exception 'PTO_NAZORAT: statement_timeout yo''q'; end if;
  if has_function_privilege('anon', 'public.t2_pto_nazorat_v1(bigint,bigint,bigint,integer)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_pto_nazorat_v1(bigint,bigint,bigint,integer)', 'execute') then
    raise exception 'PTO_NAZORAT: anon/authenticated ruxsati bor';
  end if;
  if (public.t2_pto_nazorat_v1(null, null, null))->>'code' is distinct from 'PARAMS' then raise exception 'PTO_NAZORAT: PARAMS'; end if;
end $$;
rollback;
