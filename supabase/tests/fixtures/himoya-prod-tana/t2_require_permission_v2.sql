-- PROD surati (pg_get_functiondef, 22.12, faqat o'qish) — t2_require_permission_v2. Faqat pglite testi uchun (himoya-tuzatish-pglite.mjs); migratsiya emas.
CREATE OR REPLACE FUNCTION public.t2_require_permission_v2(p_kompaniya_id bigint, p_actor_id bigint, p_permission text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if not public.t2_permission_allowed_v2(p_kompaniya_id,p_actor_id,p_permission) then raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
end $function$;
