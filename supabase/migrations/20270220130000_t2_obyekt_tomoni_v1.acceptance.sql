-- 20270220130000 qabul tekshiruvi: FAQAT O'QISH (yozuv yo'q, funksiyalar chaqirilmaydi).
do $a$
declare h text := pg_get_functiondef('public.t2_hr_xodimlar_v1(bigint,bigint)'::regprocedure);
        k text := pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure);
        f text;
begin
  if position('''hr.tabel.write''' in h) = 0 or position('/*OBT-2*/' in h) = 0 then raise exception 'hr_xodimlar: yamoq yo''q'; end if;
  foreach f in array array['t2_usta_fakt_qoralama', 't2_naryad', 't2_erp_taminot', 't2_zayavka_xarid', 't2_tomon_taqdim', 't2_topshiriq'] loop
    if position('public.' || f in k) = 0 then raise exception 'kutilmoqda: % yo''q', f; end if;
  end loop;
  foreach f in array array['public.t2_hr_xodimlar_v1(bigint,bigint)', 'public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception '%: brauzerga ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception '%: service_role yo''q', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef and p.provolatile = 's' and p.proconfig::text like '%search_path%') then
      raise exception '%: security definer / stable / search_path buzilgan', f; end if;
  end loop;
end $a$;
