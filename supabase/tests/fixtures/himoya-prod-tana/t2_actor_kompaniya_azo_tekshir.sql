-- PROD surati (pg_get_functiondef, 22.12, faqat o'qish) — t2_actor_kompaniya_azo_tekshir. Faqat pglite testi uchun (himoya-tuzatish-pglite.mjs); migratsiya emas.
CREATE OR REPLACE FUNCTION public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id bigint, p_actor_id bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_rol text;
begin
  if p_kompaniya_id is null or p_kompaniya_id<=0 or p_actor_id is null or p_actor_id<=0 then
    raise exception 'authenticated actor va kompaniya majburiy' using errcode='22023';
  end if;
  if not exists(select 1 from public.t2_foydalanuvchi where id=p_actor_id and holat='faol')
    or not exists(select 1 from public.t2_kompaniya where id=p_kompaniya_id and faol=true) then
    raise exception 'actor yoki kompaniya faol emas' using errcode='42501';
  end if;
  -- Platform authority FIRST. A PTO membership must not downgrade a superadmin.
  if public.t2_platforma_superadmin(p_actor_id) then return 'superadmin'; end if;
  select a.rol into v_rol from public.t2_azolik a
    where a.kompaniya_id=p_kompaniya_id and a.foydalanuvchi_id=p_actor_id and a.holat='faol';
  if found then return v_rol; end if;
  raise exception 'actor bu kompaniyaning faol a''zosi emas' using errcode='42501';
end $function$;
