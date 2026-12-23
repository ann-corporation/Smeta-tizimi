-- Qabul tekshiruvi (faqat o'qish): yiqilsa — migratsiya to'liq qo'llanmagan.
do $$
begin
  if to_regclass('public.t2_narx_nom_juft') is null then raise exception 'JADVAL_YOQ'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_narx_nom_juft'::regclass) then raise exception 'RLS_YOQ'; end if;
  if has_table_privilege('anon', 'public.t2_narx_nom_juft', 'select') or has_table_privilege('authenticated', 'public.t2_narx_nom_juft', 'select') then raise exception 'JADVAL_OCHIQ'; end if;
  if has_function_privilege('anon', 'public.t2_narx_nom_juft_yoz_v1(bigint,bigint,uuid,jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_narx_nom_juft_royxat_v1(bigint,bigint)', 'execute')
     or has_function_privilege('service_role', 'public._t2_narx_manba_ortacha_v1(bigint,bigint)', 'execute') then raise exception 'FUNKSIYA_OCHIQ'; end if;
  if not has_function_privilege('service_role', 'public.t2_narx_nom_juft_yoz_v1(bigint,bigint,uuid,jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_narx_nom_juft_royxat_v1(bigint,bigint)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_haqiqiy_narx_toldir_v1(bigint,bigint,integer,text,bigint)', 'execute') then raise exception 'GRANT_YOQ'; end if;
  if position('_t2_narx_manba_ortacha_v1' in pg_get_functiondef('public.t2_haqiqiy_narx_toldir_v1(bigint,bigint,integer,text,bigint)'::regprocedure)) = 0 then raise exception 'TOLDIR_ESKI'; end if;
end $$;
