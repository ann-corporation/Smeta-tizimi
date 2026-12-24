-- Faqat o'qiydi.
do $$
declare f text;
begin
  foreach f in array array['public.t2_taminotchilar_v1(bigint,bigint)', 'public.t2_taminotchi_qosh_v1(bigint,bigint,text,text,uuid)'] loop
    if to_regprocedure(f) is null then raise exception 'ACCEPTANCE: % yoq', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then
      raise exception 'ACCEPTANCE: % grant notogri', f; end if;
  end loop;
  if has_function_privilege('service_role', 'public._t2_taminotchi_huquq_v1(bigint,bigint)', 'execute') then raise exception 'ACCEPTANCE: ichki funksiya ochiq'; end if;
end $$;
