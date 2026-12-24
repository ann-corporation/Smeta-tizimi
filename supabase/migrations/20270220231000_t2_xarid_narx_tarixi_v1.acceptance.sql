-- 20270220231000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare x record; d text;
begin
  for x in select * from (values ('public.t2_xarid_narx_tarixi_v1(bigint,bigint)', 's'), ('public.t2_kesh_pul_xarid_narx_v1(bigint,bigint)', 'v')) v(fn, vol) loop
    if has_function_privilege('anon', x.fn, 'execute') or has_function_privilege('authenticated', x.fn, 'execute') then raise exception '%: brauzerga ochiq', x.fn; end if;
    if not has_function_privilege('service_role', x.fn, 'execute') then raise exception '%: service_role yo''q', x.fn; end if;
    if not exists (select 1 from pg_proc p where p.oid = x.fn::regprocedure and p.prosecdef and p.provolatile::text = x.vol and p.proconfig::text like '%search_path%') then
      raise exception '%: security definer / turi / search_path buzilgan', x.fn; end if;
  end loop;
  d := (select p.prosrc from pg_proc p where p.oid = 'public.t2_xarid_narx_tarixi_v1(bigint,bigint)'::regprocedure);
  if d ~ 't2_akt|smeta|t2_xarajat' then raise exception 'xarid narxi: smeta/F-2/xarajat manbasi bo''lmasligi kerak'; end if;
end $a$;
