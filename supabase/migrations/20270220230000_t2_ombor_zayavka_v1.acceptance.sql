-- 20270220230000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare f text; x record;
begin
  if position('ZOB-1' in pg_get_functiondef('public.t2_zayavka_xarid_oldim_v1(bigint,bigint,bigint,numeric,numeric,numeric,text,bigint,text,text,uuid)'::regprocedure)) = 0
     or position('ZOB-2' in pg_get_functiondef('public.t2_zayavka_navbatim_v1(bigint,bigint)'::regprocedure)) = 0
     or position('ZOB-5' in pg_get_functiondef('public.t2_ombor_harakat_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)'::regprocedure)) = 0
     or to_regprocedure('public.t2_ombor_kirim_hujjat_v1(bigint,bigint,bigint,bigint,bigint[])') is null
     or position('ZOB-3' in pg_get_functiondef('public.t2_sklad_markaziy_prixod_storno_v1(bigint,bigint,bigint,text,uuid)'::regprocedure)) = 0 then raise exception 'ZOB yamog''i yo''q'; end if;
  for x in select * from (values ('public.t2_ombor_zayavka_navbat_v1(bigint,bigint,bigint)', 's'),
      ('public.t2_ombor_zayavka_berdim_v1(bigint,bigint,bigint,bigint,text,text,numeric,text,uuid)', 'v'),
      ('public.t2_ombor_kirim_hujjat_v1(bigint,bigint,bigint,bigint,bigint[])', 'v'),
      ('public.t2_zayavka_navbatim_v1(bigint,bigint)', 's'),
      ('public.t2_zayavka_xarid_oldim_v1(bigint,bigint,bigint,numeric,numeric,numeric,text,bigint,text,text,uuid)', 'v')) v(fn, vol) loop
    f := x.fn;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception '%: brauzerga ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception '%: service_role yo''q', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef and p.provolatile::text = x.vol and p.proconfig::text like '%search_path%') then
      raise exception '%: security definer / turi / search_path buzilgan', f; end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_zayavka_ombor_berdim'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.t2_ombor_kirim_hujjat'::regclass) then raise exception 'RLS yo''q'; end if;
  if has_table_privilege('anon', 'public.t2_zayavka_ombor_berdim', 'select') or has_table_privilege('authenticated', 'public.t2_zayavka_ombor_berdim', 'select') then
    raise exception 'jadval brauzerga ochiq'; end if;
end $a$;