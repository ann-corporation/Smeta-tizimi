-- Match the same shifr across catalogue and estimate formatting, without rewriting source rows.
create or replace function public.t2_studio_resurs_kalit_v1(p_kod text)
returns text language sql immutable set search_path = pg_catalog as $$
  select regexp_replace(
    regexp_replace(public.t2_norma_kalit(translate(trim(p_kod), '–—−', '---')), '(^[A-Z]+|-)0+(?=[0-9])', '\1', 'g'),
    '^E(31[01])-', 'C\1-'
  );
$$;
revoke all on function public.t2_studio_resurs_kalit_v1(text) from public, anon, authenticated;
grant execute on function public.t2_studio_resurs_kalit_v1(text) to service_role;

create or replace function public.t2_studio_resurs_tajriba_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kodlar text[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g jsonb; result jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not coalesce((g->>'ok')::boolean, false) then return g; end if;
  if p_kompaniya_id is null or coalesce(cardinality(p_kodlar), 0) not between 1 and 200 then
    return jsonb_build_object('ok', false, 'code', 'SOROV_INVALID');
  end if;
  with keys as (
    select distinct public.t2_studio_resurs_kalit_v1(left(k, 100)) as kod from unnest(p_kodlar) k
  ), works as materialized (
    select w.id, w.obyekt_id, w.kompaniya_id, k.kod, w.kompaniya_id = p_kompaniya_id as own,
      coalesce(s.hissa and s.oqish, false) as shared,
      upper(left(w.kod, 120) || ' ' || left(coalesce(w.nom, ''), 400)) as annotation
    from keys k join public.t2_qator w on public.t2_studio_resurs_kalit_v1(w.kod) = k.kod
    left join public.t2_tajriba_sozlama s on s.kompaniya_id = w.kompaniya_id
    where w.tur = 'bl' and w.versiya_holat = 'faol'
      and (w.kompaniya_id = p_kompaniya_id or (s.hissa and s.oqish))
  ), resources as (
    select distinct w.kod, w.id, w.kompaniya_id, w.own, w.shared, upper(trim(r.kod)) as resurs
    from works w join public.t2_qator r on r.ota_id = w.id and r.obyekt_id = w.obyekt_id and r.kompaniya_id = w.kompaniya_id
    where r.tur in ('rs','mat','ob') and r.versiya_holat = 'faol'
      and trim(r.kod) ~ '^[A-Za-zА-Яа-яЁё0-9][-A-Za-zА-Яа-яЁё0-9._]{0,47}$'
  ), counts as (
    select kod, resurs, count(*) filter (where own) as local_n,
      case when count(distinct kompaniya_id) filter (where shared) >= 5
        then count(*) filter (where shared) else null end as global_n
    from resources group by kod, resurs
  ), ranked as (
    select *, row_number() over (partition by kod order by local_n desc, global_n desc nulls last, resurs) as rank
    from counts where local_n > 0 or global_n is not null
  ), coefficients as (
    select distinct w.kod, w.id, w.kompaniya_id, w.own, w.shared,
      translate(regexp_replace(m.parts[1], '\s+', '', 'g'), 'K,–—−', 'К.---') as koef
    from works w
    cross join lateral regexp_matches(w.annotation,
      '(?<![[:alnum:]])(?:[КK][[:alpha:]]{0,3}\s*=\s*[0-9]{1,6}(?:[.,][0-9]{1,6})?|[КK]\s*[-–—−]\s*[0-9]{1,4})(?![[:alnum:]_]|[.,][0-9])', 'g') m(parts)
  ), coefficient_counts as (
    select kod, koef, count(*) filter (where own) as local_n,
      case when count(distinct kompaniya_id) filter (where shared) >= 5
        then count(*) filter (where shared) else null end as global_n
    from coefficients group by kod, koef
  ), coefficient_ranks as (
    select *, row_number() over (partition by kod order by local_n desc, global_n desc nulls last, koef) as rank
    from coefficient_counts where local_n > 0 or global_n is not null
  ), totals as (
    select kod, count(*) filter (where own) as local_n, count(distinct obyekt_id) filter (where own) as local_objects,
      case when count(distinct kompaniya_id) filter (where shared) >= 5
        then count(*) filter (where shared) else null end as global_n
    from works group by kod
  )
  select coalesce(jsonb_object_agg(t.kod, jsonb_build_object(
    'kompaniya_ishlari', t.local_n, 'kompaniya_obyektlari', t.local_objects, 'tizim_ishlari', t.global_n,
    'koeflar', coalesce((select jsonb_agg(jsonb_build_object('koef', c.koef, 'kompaniya', c.local_n, 'tizim', c.global_n) order by c.rank)
      from coefficient_ranks c where c.kod = t.kod and c.rank <= 8), '[]'::jsonb),
    'resurslar', coalesce((select jsonb_agg(jsonb_build_object('kod', r.resurs, 'kompaniya', r.local_n, 'tizim', r.global_n) order by r.rank)
      from ranked r where r.kod = t.kod and r.rank <= 8), '[]'::jsonb)
  )) filter (where t.local_n > 0 or t.global_n is not null), '{}'::jsonb) into result from totals t;
  return jsonb_build_object('ok', true, 'normalar', result);
end $$;
revoke all on function public.t2_studio_resurs_tajriba_v1(bigint,bigint,text[]) from public, anon, authenticated;
grant execute on function public.t2_studio_resurs_tajriba_v1(bigint,bigint,text[]) to service_role;
