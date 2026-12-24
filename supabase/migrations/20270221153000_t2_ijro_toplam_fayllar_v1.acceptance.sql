-- Qabul tekshiruvi (faqat o'qiydi): funksiya bor, definer, search_path qat'iy, faqat service_role chaqira oladi.
do $$
declare f regprocedure := 'public.t2_aosr_fayl_royxat_v1(bigint,bigint,bigint)'::regprocedure;
begin
  if not (select prosecdef and provolatile = 's' and coalesce(array_to_string(proconfig, ','), '') like '%search_path=%' from pg_proc where oid = f) then
    raise exception 't2_aosr_fayl_royxat_v1: definer/stable/search_path yo''q';
  end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
    raise exception 't2_aosr_fayl_royxat_v1: anon/authenticated chaqira olmasligi kerak';
  end if;
  if not has_function_privilege('service_role', f, 'execute') then
    raise exception 't2_aosr_fayl_royxat_v1: service_role chaqira olmayapti';
  end if;
end $$;
