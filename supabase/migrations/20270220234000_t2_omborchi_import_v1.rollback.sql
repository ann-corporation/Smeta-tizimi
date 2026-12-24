-- 20270220234000 qaytarish: OIM belgilari orasidagi yamoq olib tashlanadi.
begin;
set local lock_timeout = '3s';
do $p$
declare f regprocedure; d text;
begin
  select p.oid::regprocedure into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_sklad_markaziy_prixod_import_v1';
  d := regexp_replace(pg_get_functiondef(f), '/\*OIM-([12])\*/.*?/\*/OIM-\1\*/', '', 'g');
  if position('OIM-' in d) > 0 then raise exception 'rollback: OIM yamog''i qoldi'; end if;
  execute d;
end $p$;
commit;
