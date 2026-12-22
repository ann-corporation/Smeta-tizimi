-- PROD surati (pg_get_functiondef, 22.12, faqat o'qish) — _t2_f2_qator_kesish_v1. Faqat pglite testi uchun (himoya-tuzatish-pglite.mjs); migratsiya emas.
CREATE OR REPLACE FUNCTION public._t2_f2_qator_kesish_v1(p_obyekt_id bigint, p_oy date, p_qatorlar jsonb, p_akt_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object('akt_ids', to_jsonb(array_agg(distinct aq.akt_id)), 'qator_ids', to_jsonb(array_agg(distinct aq.qator_id)))
    from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
   where a.tur = 'f2' and a.holat = 'qoralama' and a.obyekt_id = p_obyekt_id
     and date_trunc('month', a.oy) = date_trunc('month', p_oy)
     and a.id is distinct from p_akt_id
     and coalesce(aq.raw_snapshot->>'source', '') <> 'storno'
     and aq.qator_id in (select (x->>'qator_id')::bigint from jsonb_array_elements(p_qatorlar) x
                          where nullif(x->>'qator_id', '') is not null and coalesce(x->'raw_snapshot'->>'source', x->>'source', '') <> 'storno')
  having count(*) > 0
$function$;
