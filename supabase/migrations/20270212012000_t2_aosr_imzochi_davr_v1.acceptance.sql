-- Qabul 20270212012000 (faqat o'qish; hech narsa yozilmaydi): jadval, RLS va funksiya huquqlari.
do $$
declare v_f oid[]; v_o oid;
begin
  if to_regclass('public.t2_obyekt_imzochi_davr') is null then raise exception 'IMZOCHI_DAVR: jadval yo''q'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_obyekt_imzochi_davr'::regclass) then raise exception 'IMZOCHI_DAVR: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_obyekt_imzochi_davr', 'select') or has_table_privilege('authenticated', 'public.t2_obyekt_imzochi_davr', 'select') then
    raise exception 'IMZOCHI_DAVR: jadval anon/authenticated ga ochiq';
  end if;
  v_f := array[
    to_regprocedure('public.t2_imzochi_davr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,text,date,date,uuid)'),
    to_regprocedure('public.t2_imzochi_davr_royxat_v1(bigint,bigint,bigint)'),
    to_regprocedure('public.t2_imzochi_sanada_v1(bigint,bigint,bigint,bigint,date)')];
  foreach v_o in array v_f loop
    if v_o is null then raise exception 'IMZOCHI_DAVR: funksiya yo''q'; end if;
    if has_function_privilege('anon', v_o, 'execute') or has_function_privilege('authenticated', v_o, 'execute') then raise exception 'IMZOCHI_DAVR: anon/authenticated ochiq'; end if;
    if not has_function_privilege('service_role', v_o, 'execute') then raise exception 'IMZOCHI_DAVR: service_role yopiq'; end if;
  end loop;
end $$;
