-- Qabul 20270219140000. Faqat tuzilma, huquq va rad javobi (ma'lumot yozilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare v_oid oid := to_regprocedure('public.t2_nashr_dalil_v1(text,bigint)'); d text;
begin
  if v_oid is null then raise exception 'QR_DALIL: funksiya yo''q'; end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'QR_DALIL: ochiq funksiya'; end if;
  if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'QR_DALIL: service_role ruxsati yo''q'; end if;
  d := pg_get_functiondef(v_oid);
  if d ~* '(insert\s+into|update\s+public|delete\s+from)' then raise exception 'QR_DALIL: o''qish funksiyasi yozmasligi kerak'; end if;
  if public.t2_nashr_dalil_v1('yoq', null)->>'code' is distinct from 'TOPILMADI' or public.t2_nashr_dalil_v1(repeat('0', 22), null)->>'code' is distinct from 'TOPILMADI' then raise exception 'QR_DALIL: soxta token'; end if;
end $$;
rollback;
