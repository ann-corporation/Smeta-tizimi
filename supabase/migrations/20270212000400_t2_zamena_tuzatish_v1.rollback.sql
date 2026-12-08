-- Orqaga qaytarish: ZAMENA-TUZATISH-20261208. Oldingi ta'riflar (20261108700000 va 20261203001500) qayta o'rnatiladi.
begin;
create or replace function public._t2_f2_almashtirilgan_oddiy(p_qatorlar jsonb) returns jsonb
language sql stable set search_path = public, pg_temp as $fn$
  select jsonb_agg(distinct q.id)
    from jsonb_array_elements(p_qatorlar) x
    join public.t2_qator q on q.id = (x->>'qator_id')::bigint and q.versiya_holat = 'almashtirilgan'
   where not public._t2_f2_storno_qatormi(x)
$fn$;
create or replace function public.t2_almashtirilgan_oz_hajm(p_qator_id bigint) returns numeric
language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $fn$
begin
  return (
  with o as (
    select greatest(coalesce(q.hajm, 0) - coalesce((
             select sum(coalesce(aq.certified_quantity, aq.hajm))
               from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
              where aq.qator_id = q.id and a.tur = 'f2' and a.holat = 'tasdiqlangan'), 0), 0) as rem
      from public.t2_qator q where q.id = p_qator_id),
  c as (
    select z.*,
           case when z.almashtirish_hajm is not null and coalesce(z.zamena_hajm, 0) > 0
                  then z.progress_hajm / z.zamena_hajm * z.almashtirish_hajm
                when z.almashtirish_hajm is null and z.ayni_birlik then z.progress_hajm
                when z.almashtirish_hajm is null and coalesce(z.zamena_hajm, 0) > 0
                  then least(z.progress_hajm / z.zamena_hajm, 1) * coalesce((select q.hajm from public.t2_qator q where q.id = p_qator_id), 0)
                else 0::numeric end as qoplash
      from public.t2_zamena_qoplash z where z.asl_qator_id = p_qator_id)
  select coalesce(case
           when not exists (select 1 from c) then 0::numeric
           else least(coalesce((select sum(qoplash) from c), 0), (select rem from o)) end, 0::numeric)
  );
end$fn$;
drop function if exists public.t2_zamena_yopilgan_v1(bigint);
drop function if exists public.t2_zamena_almashtirilgan_mi_v1(bigint);
drop function if exists public.t2_zamena_reja_qoplash_v1(bigint);
commit;
