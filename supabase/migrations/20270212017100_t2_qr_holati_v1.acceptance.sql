-- Qabul 20270212017100. Faqat tuzilma, huquq va «topilmadi» javobi tekshiriladi (ma'lumot yozilmaydi, hech bir kompaniya o'qilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare f text; v_oid oid; d text;
begin
  if to_regclass('public.t2_nashr_manba') is null then raise exception 'QR_HOLATI: jadval yo''q'; end if;
  if (select c.relrowsecurity from pg_class c where c.oid = 'public.t2_nashr_manba'::regclass) is not true then raise exception 'QR_HOLATI: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_nashr_manba', 'select') or has_table_privilege('authenticated', 'public.t2_nashr_manba', 'select') then raise exception 'QR_HOLATI: jadval ochiq'; end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.t2_nashr_manba'::regclass and not tgisinternal) <> 2 then raise exception 'QR_HOLATI: himoya triggerlari yo''q'; end if;
  foreach f in array array['public.t2_nashr_holat_v1(text,bigint)', 'public.t2_nashr_manba_v1(bigint,text,text,bigint)', 'public.t2_nashr_imzodan_v1(text)',
      'public.t2_nashr_tayyor_v1(bigint,bigint,bigint,text,text,text,text)', 'public._t2_nashr_manba_holat_v1(text,bigint)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'QR_HOLATI: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'QR_HOLATI: ochiq funksiya %', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'QR_HOLATI: service_role ruxsati yo''q %', f; end if;
  end loop;
  d := pg_get_functiondef('public.t2_nashr_holat_v1(text,bigint)'::regprocedure);
  if d ~* '(insert\s+into|update\s+public|delete\s+from)' then raise exception 'QR_HOLATI: o''qish funksiyasi yozmasligi kerak'; end if;
  if d ~* '(hujjat_jami|sotuv_summa|''summa'')' then raise exception 'QR_HOLATI: javobda summa bo''lmasligi kerak'; end if;
  if public.t2_nashr_holat_v1('x', null)->>'code' is distinct from 'TOPILMADI' or public.t2_nashr_holat_v1(repeat('-', 22), null)->>'code' is distinct from 'TOPILMADI' then
    raise exception 'QR_HOLATI: begona token TOPILMADI bo''lishi kerak';
  end if;
end $$;
rollback;
