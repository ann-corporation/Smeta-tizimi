-- Acceptance (BEGIN..ROLLBACK, prodga ta'sir qilmaydi): funksiya mavjud, faqat service_role.
begin;
do $$ begin
  if to_regprocedure('public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)') is null then raise exception 'ACC1: funksiya yoq'; end if;
  if has_function_privilege('anon', 'public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)', 'execute') then raise exception 'ACC2: anon/authenticated chaqira oladi'; end if;
  if not has_function_privilege('service_role', 'public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)', 'execute') then raise exception 'ACC3: service_role chaqira olmaydi'; end if;
end $$;
rollback;
