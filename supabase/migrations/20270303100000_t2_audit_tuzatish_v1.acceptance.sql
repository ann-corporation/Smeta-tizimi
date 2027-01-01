-- 20270303100000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare v text;
begin
  -- 1) Qaytarimni o'z ishorasi bilan ayiradigan o'qish funksiyasi qolmagan (istisnolar 20270220160000 bilan bir xil).
  select string_agg(p.proname, ', ' order by p.proname) into v from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc ~* '''qaytarim'' then -\s*\w+\.summa'
     and p.proname not in ('_t2_bux_kerak_avto', '_t2_bux_kerak_v2')
     and p.proname not in ('t2_sotuv_panel_v1', 't2_sotuv_tolov_yoz_v1');
  if v is not null then raise exception 'qaytarim o''z ishorasi bilan ayirilmoqda: %', v; end if;
  -- 2) Versiya qo'riqchisi bo'sh.
  select string_agg(a.nom, ', ' order by a.nom) into v from public.t2_versiya_xabardorlik_audit_v1() a;
  if v is not null then raise exception 'versiya qo''riqchisi bo''sh emas: %', v; end if;
  -- 3) Brauzer roli aktorga ishonadigan funksiyani chaqira olmaydi.
  if to_regprocedure('public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)') is not null
     and (has_function_privilege('authenticated', 'public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)', 'execute')
       or has_function_privilege('anon', 'public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)', 'execute')) then
    raise exception 't2_f2_resurs_tushgan_royxat_v1: brauzer roliga ochiq'; end if;
  -- 4) Triage qaytarish funksiyasi faqat service_role ga ochiq.
  if to_regprocedure('public.t2_kamchilik_triage_qaytar_v1(bigint[])') is null then raise exception 't2_kamchilik_triage_qaytar_v1 yo''q'; end if;
  if has_function_privilege('authenticated', 'public.t2_kamchilik_triage_qaytar_v1(bigint[])', 'execute')
     or has_function_privilege('anon', 'public.t2_kamchilik_triage_qaytar_v1(bigint[])', 'execute') then
    raise exception 't2_kamchilik_triage_qaytar_v1: brauzer roliga ochiq'; end if;
end $a$;
