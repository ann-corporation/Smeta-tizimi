-- Acceptance (BEGIN..ROLLBACK, prodga ta'sir qilmaydi): t2_ombor_prixod_v3 mavjud, faqat service_role chaqira oladi.
begin;
do $$ begin
  if to_regprocedure('public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)') is null then
    raise exception 'ACC1: t2_ombor_prixod_v3 yoq'; end if;
  if has_function_privilege('anon', 'public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)', 'execute') then
    raise exception 'ACC2: anon/authenticated chaqira oladi'; end if;
  if not has_function_privilege('service_role', 'public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)', 'execute') then
    raise exception 'ACC3: service_role chaqira olmaydi'; end if;
end $$;
rollback;
