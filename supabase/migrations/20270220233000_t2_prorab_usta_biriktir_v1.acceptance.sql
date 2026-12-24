-- 20270220233000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare x record;
begin
  for x in select * from (values ('public.t2_obyekt_ustalar_v1(bigint,bigint,bigint)', 's'), ('public.t2_obyekt_usta_biriktir_v1(bigint,bigint,bigint,bigint,boolean,uuid)', 'v')) v(fn, vol) loop
    if has_function_privilege('anon', x.fn, 'execute') or has_function_privilege('authenticated', x.fn, 'execute') then raise exception '%: brauzerga ochiq', x.fn; end if;
    if not has_function_privilege('service_role', x.fn, 'execute') then raise exception '%: service_role yo''q', x.fn; end if;
    if not exists (select 1 from pg_proc p where p.oid = x.fn::regprocedure and p.prosecdef and p.provolatile::text = x.vol and p.proconfig::text like '%search_path%') then
      raise exception '%: security definer / turi / search_path buzilgan', x.fn; end if;
  end loop;
end $a$;
