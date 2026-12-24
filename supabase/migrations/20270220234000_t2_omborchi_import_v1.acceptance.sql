-- 20270220234000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare p record;
begin
  select x.oid, x.prosrc, x.prosecdef, x.proconfig into strict p from pg_proc x where x.pronamespace = 'public'::regnamespace and x.proname = 't2_sklad_markaziy_prixod_import_v1';
  if position('OIM-1' in p.prosrc) = 0 or position('''document.write''' in p.prosrc) = 0 then raise exception 'import: yamoq yo''q yoki asl tekshiruv yo''qolgan'; end if;
  if not p.prosecdef or p.proconfig::text not like '%search_path%' then raise exception 'import: security definer / search_path buzilgan'; end if;
  if has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') then raise exception 'import: brauzerga ochiq'; end if;
  if not has_function_privilege('service_role', p.oid, 'execute') then raise exception 'import: service_role yo''q'; end if;
end $a$;
