-- 20270220232000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare x record;
begin
  for x in select * from (values ('public.t2_zayavka_tasdiq_v1(bigint,bigint,bigint,text,text,uuid)', 'v', 'PZT-1'), ('public.t2_zayavka_navbatim_v1(bigint,bigint)', 's', 'PZT-3'),
      ('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)', 's', 'PZT-5')) v(fn, vol, belgi) loop
    if position(x.belgi in pg_get_functiondef(x.fn::regprocedure)) = 0 then raise exception '%: yamoq yo''q', x.fn; end if;
    if has_function_privilege('anon', x.fn, 'execute') or has_function_privilege('authenticated', x.fn, 'execute') then raise exception '%: brauzerga ochiq', x.fn; end if;
    if not has_function_privilege('service_role', x.fn, 'execute') then raise exception '%: service_role yo''q', x.fn; end if;
    if not exists (select 1 from pg_proc p where p.oid = x.fn::regprocedure and p.prosecdef and p.provolatile::text = x.vol and p.proconfig::text like '%search_path%') then
      raise exception '%: security definer / turi / search_path buzilgan', x.fn; end if;
  end loop;
  if has_function_privilege('service_role', 'public._t2_zayavka_dala_tasdiq_v1(bigint,bigint,bigint,text)', 'execute') then raise exception 'ichki funksiya ochiq'; end if;
end $a$;
