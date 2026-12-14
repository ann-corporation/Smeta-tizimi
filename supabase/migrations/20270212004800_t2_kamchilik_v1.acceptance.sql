-- Qabul: t2_kamchilik_v1 (jadval, RLS, ruxsat, sozlama placeholder).
do $$
begin
  if to_regclass('public.t2_kamchilik') is null or to_regclass('public.t2_kamchilik_mukofot_sozlama') is null then raise exception 'ACCEPT: jadval yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_kamchilik'::regclass) then raise exception 'ACCEPT: RLS yoq'; end if;
  if has_table_privilege('authenticated', 'public.t2_kamchilik', 'select') or has_table_privilege('anon', 'public.t2_kamchilik', 'select') then raise exception 'ACCEPT: jadval ochiq'; end if;
  if has_function_privilege('authenticated', 'public.t2_kamchilik_holat_v1(bigint,bigint,text,text,numeric,bigint,uuid)', 'execute') then raise exception 'ACCEPT: holat funksiyasi ochiq'; end if;
  if (select count(*) from public.t2_kamchilik_mukofot_sozlama where kalit like 'ogirlik_%') <> 4 then raise exception 'ACCEPT: sozlama yoq'; end if;
end $$;
