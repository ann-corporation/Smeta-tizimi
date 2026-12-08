-- Orqaga qaytarish: OSTATKA-TEZ-20261208. _t2_ostatka_agg_v1 ni 20270211000100 dagi ta'rifga AYNAN qaytaradi.
begin;

create or replace function public._t2_ostatka_agg_v1(p_kompaniya_id bigint, p_obyekt_ids bigint[])
returns table(obyekt_id bigint, agg jsonb, nomalum_soni int)
language plpgsql stable
set search_path to 'public', 'pg_temp'
as $function$
#variable_conflict use_column
begin
  return query
  with recursive
  q as materialized (
    select id,obyekt_id,ota_id,tur,kat,(coalesce(nom,'') ~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ') as driver_labor,hajm,narx,summa,norma,versiya_holat
    from public.t2_qator
    where kompaniya_id=p_kompaniya_id and obyekt_id=any(p_obyekt_ids)
  ),
  parents as materialized (select distinct ota_id from q where ota_id is not null),
  leaves as materialized (
    select q.* from q left join parents ch on ch.ota_id=q.id
    where q.tur in ('rs','mat','ob','bl') and ch.ota_id is null
  ),
  acts as materialized (
    select id,obyekt_id from public.t2_akt
    where obyekt_id=any(p_obyekt_ids)
      and (kompaniya_id=p_kompaniya_id or kompaniya_id is null)
      and tur='fakt' and holat<>'bekor'
  ),
  line_agg as materialized (
    select aq.qator_id, count(*) as fakt_count, sum(aq.hajm) as fakt_hajm
    from acts a
    join public.t2_akt_qator aq on aq.akt_id=a.id and aq.obyekt_id=a.obyekt_id
    join q on q.id=aq.qator_id and q.obyekt_id=a.obyekt_id
    where aq.kompaniya_id=p_kompaniya_id or aq.kompaniya_id is null
    group by aq.qator_id
  ),
  source_rows as (
    select l.*, coalesce(d.fakt_hajm,0) as direct_hajm, coalesce(pd.fakt_hajm,0) as parent_hajm,
      l.tur='rs' and l.norma is not null and p.tur='bl' and coalesce(d.fakt_hajm,0)=0 as derive_parent
    from leaves l
    left join line_agg d on d.qator_id=l.id
    left join q p on p.id=l.ota_id and p.obyekt_id=l.obyekt_id
    left join line_agg pd on pd.qator_id=p.id
  ),
  valued as (
    -- t2_object_financials_v1.ostatka_value bilan AYNAN bir xil formula.
    select s.id, s.obyekt_id, s.kat,
      case
        when s.versiya_holat <> 'faol' then 0::numeric
        when s.hajm is null or (case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end) is null then
          case when s.driver_labor then 0::numeric end
        when (s.hajm>=0 and s.hajm-(case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end)<=0)
          or (s.hajm<0 and s.hajm-(case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end)>=0) then 0::numeric
        when s.driver_labor then coalesce(round((s.hajm-(case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end))*s.narx,2),0)
        else round((s.hajm-(case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end))*s.narx,2)
      end as v
    from source_rows s
  ),
  bolim0 as (
    select y.id, y.obyekt_id, y.qator_id, y.turi from public.t2_svod_yaxlit y
    where y.faol and y.obyekt_id=any(p_obyekt_ids)
      and exists (select 1 from public.t2_qator qq where qq.id=y.qator_id and qq.versiya_holat='faol')
  ),
  yr as (
    select b.id as bolim_id, b.qator_id as id from bolim0 b
    union all
    select yr.bolim_id, c.id from public.t2_qator c join yr on c.ota_id=yr.id
  ),
  yb as (select distinct on (yr.id) yr.id, yr.bolim_id from yr order by yr.id, yr.bolim_id),
  r as (
    select v.obyekt_id, v.kat, v.v, b.turi
    from valued v left join yb on yb.id=v.id left join bolim0 b on b.id=yb.bolim_id
  ),
  ag as (
    select r.obyekt_id,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat='ЧЕЛ'),0) as chel,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat='МАШ'),0) as mash,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat in ('МАТ','М/К','КАБ','БЕЗСКЛАД')),0) as mat,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat='ОБ'),0) as ob,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat='М/К'),0) as mk,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat='КАБ'),0) as kab,
      coalesce(sum(r.v) filter (where r.turi is null and r.kat='БЕЗСКЛАД'),0) as bez,
      coalesce(sum(r.v) filter (where r.turi is null and (r.kat is null or r.kat not in ('ЧЕЛ','МАШ','МАТ','М/К','КАБ','БЕЗСКЛАД','ОБ'))),0) as nomalum,
      coalesce(sum(r.v) filter (where r.turi='svod'),0) as svod,
      coalesce(sum(r.v) filter (where r.turi='subpudrat'),0) as subpudrat,
      coalesce(sum(r.v) filter (where r.turi='ustamasiz'),0) as ustamasiz,
      count(*) filter (where r.v is not null and r.v<>0) as qator_soni,
      count(*) filter (where r.v is null) as nom_soni
    from r group by r.obyekt_id
  )
  select o.id,
    jsonb_build_object('chel',coalesce(ag.chel,0),'mash',coalesce(ag.mash,0),'mat',coalesce(ag.mat,0),'ob',coalesce(ag.ob,0),
      'mk',coalesce(ag.mk,0),'kab',coalesce(ag.kab,0),'bez',coalesce(ag.bez,0),'nomalum',coalesce(ag.nomalum,0),
      'svod',coalesce(ag.svod,0),'svod_qqssiz',coalesce(ag.svod,0),'subpudrat',coalesce(ag.subpudrat,0),'ustamasiz',coalesce(ag.ustamasiz,0),
      'qator_soni',coalesce(ag.qator_soni,0)),
    coalesce(ag.nom_soni,0)::int
  from unnest(p_obyekt_ids) as o(id) left join ag on ag.obyekt_id=o.id;
end
$function$;

commit;
