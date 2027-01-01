-- ACCEPTANCE 20270304110300_t2_bux_oy_solishtir_v1 (yengil: faqat katalog; biznes qatori o'qilmaydi va yozilmaydi; ROLLBACK).
-- Raqamlar isboti: supabase/tests/oy-yopilishi-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;
do $acc$
declare v_f oid := 'public.t2_bux_oy_solishtir_v1(bigint,bigint,date)'::regprocedure::oid; v_src text;
begin
  if not exists (select 1 from pg_proc p where p.oid = v_f and p.prosecdef and p.provolatile = 's' and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then
    raise exception 'ACC 1: definer/stable/search_path'; end if;
  if not has_function_privilege('service_role', v_f, 'execute') then raise exception 'ACC 2: service_role'; end if;
  if has_function_privilege('anon', v_f, 'execute') or has_function_privilege('authenticated', v_f, 'execute') then raise exception 'ACC 3: ochiq'; end if;
  select p.prosrc into v_src from pg_proc p where p.oid = v_f;
  if v_src ~* '(insert\s+into|update|delete\s+from)\s+public\.' then raise exception 'ACC 4: o''qish funksiyasi yozyapti'; end if;
  if position('_t2_bux_ruxsat' in v_src) = 0 or position('_t2_pul_nazorat_ruxsat_v1' in v_src) = 0 then raise exception 'ACC 5: ruxsat tekshiruvi yo''q'; end if;
end $acc$;
rollback;
