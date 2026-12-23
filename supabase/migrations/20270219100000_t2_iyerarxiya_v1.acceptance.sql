-- ACCEPTANCE 20270219100000_t2_iyerarxiya_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi/yozilmaydi; ROLLBACK).
-- Sintetik qator YARATMAYDI. Ma'no isboti (sintetik baza): supabase/tests/iyerarxiya-pglite.mjs.
begin;
set transaction read only;

do $acc$
declare v_f regprocedure := 'public.t2_kesh_iyerarxiya_v1(bigint,bigint)'::regprocedure; v_src text;
begin
  select p.prosrc into v_src from pg_proc p where p.oid = v_f::oid and p.prosecdef and p.provolatile = 'v'
     and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0;
  if v_src is null then raise exception 'ACC 1: definer/volatile/search_path'; end if;
  if not has_function_privilege('service_role', v_f::oid, 'execute') then raise exception 'ACC 2: service_role grant yo''q'; end if;
  if has_function_privilege('anon', v_f::oid, 'execute') or has_function_privilege('authenticated', v_f::oid, 'execute') then
    raise exception 'ACC 3: anon/authenticated ga ochiq'; end if;
  if position('t2_require_permission_v2' in v_src) = 0 or position('t2_require_permission_v2' in v_src) > position('_t2_kesh_ol' in v_src) then
    raise exception 'ACC 4: ruxsat keshdan keyin'; end if;
  if position('_t2_obyekt_doira_ok' in v_src) = 0 then raise exception 'ACC 5: obyekt doirasi tekshirilmaydi'; end if;
end $acc$;

rollback;
