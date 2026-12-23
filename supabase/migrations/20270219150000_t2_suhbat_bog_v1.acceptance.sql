-- ACCEPTANCE 20270219150000_t2_suhbat_bog_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi/yozilmaydi; ROLLBACK).
-- Sintetik qator YARATMAYDI. Ma'no isboti (sintetik baza): supabase/tests/suhbat-bog-pglite.mjs.
begin;
set transaction read only;

do $acc$
declare f text; v regprocedure;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.t2_suhbat_bog'::regclass) then raise exception 'ACC 1: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_suhbat_bog', 'select') or has_table_privilege('authenticated', 'public.t2_suhbat_bog', 'select') then
    raise exception 'ACC 2: jadval ochiq'; end if;
  foreach f in array array['public.t2_suhbat_bog_royxat_v1(bigint,bigint,text[])', 'public.t2_suhbat_bog_yoz_v1(bigint,bigint,text,bigint,bigint,bigint,text)'] loop
    v := f::regprocedure;
    if not exists (select 1 from pg_proc p where p.oid = v::oid and p.prosecdef
        and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0
        and position('t2_require_permission_v2' in p.prosrc) > 0) then raise exception 'ACC 3: definer/search_path/ruxsat %', f; end if;
    if not has_function_privilege('service_role', v::oid, 'execute') or has_function_privilege('anon', v::oid, 'execute')
        or has_function_privilege('authenticated', v::oid, 'execute') then raise exception 'ACC 4: grant %', f; end if;
  end loop;
end $acc$;

rollback;
