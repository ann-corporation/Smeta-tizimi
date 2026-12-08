-- OSTATKA-TEZ-20261208: t2_object_ostatka_paket_v1 12-27 s (prod, kompaniya 123 ~140k qator) -> ~1 s. NATIJA AYNAN BIR XIL (tiyingacha).
-- Sabab: _t2_ostatka_agg_v1 (a) work_mem 2MB da 140k qatorli MATERIALIZED CTE'larni diskka to'kib (temp read/write),
-- (b) `nom ~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ'` regexini HAR QATORGA (140k) hisoblab (nom keng ustun), (c) faol bo'lmagan (almashtirilgan ~27%)
-- qatorlarni ham 5 ta hash-join orqali o'tkazib, ularning natijasi doim 0 bo'lsa-da; (d) har barg uchun ota qatorni
-- butun q jadvalidan qidirib (faqat tur='rs' va norma bor barglarga kerak).
-- Yangi _t2_ostatka_agg_tez_v1: formula/semantika o'zgarmagan, faqat: nom faqat kerak bo'lganda (hajm null yoki narx null) pkey orqali olinadi
-- (regex natijasi faqat shu ikki holatda ishlatiladi: coalesce(round(x*narx),0) narx<>null bo'lsa round'ga teng),
-- faol bo'lmagan barglar 0 beradi => oldindan tashlanadi (ota-bola aniqlash esa HAMMA qatorlar bilan), ota faqat 'bl' qatorlar ichidan,
-- work_mem=32MB funksiya darajasida. t2_object_ostatka_paket_v1 shu yangi yadroga yo'naltiriladi; eski _t2_ostatka_agg_v1 o'zgarmaydi.
-- Orqaga qaytarish: .rollback.sql (paket funksiyasini aynan avvalgi ta'rifga qaytaradi). Yozuv yo'q, indeks yo'q.
begin;

create or replace function public._t2_ostatka_agg_tez_v1(p_kompaniya_id bigint, p_obyekt_ids bigint[])
returns table(obyekt_id bigint, agg jsonb, nomalum_soni int)
language plpgsql stable
set search_path to 'public', 'pg_temp'
set work_mem to '32MB'
as $function$
#variable_conflict use_column
begin
  return query
  with recursive
  q as materialized (
    select t.id,t.obyekt_id,t.ota_id,t.tur,t.kat,t.hajm,t.narx,t.norma,t.versiya_holat
    from public.t2_qator t
    where t.kompaniya_id=p_kompaniya_id and t.obyekt_id=any(p_obyekt_ids)
  ),
  parents as (select distinct ota_id from q where ota_id is not null),
  leaves as (
    select q.id,q.obyekt_id,q.ota_id,q.tur,q.kat,q.hajm,q.narx,q.norma
    from q left join parents ch on ch.ota_id=q.id
    where q.tur in ('rs','mat','ob','bl') and ch.ota_id is null and q.versiya_holat='faol'
  ),
  acts as materialized (
    select id,obyekt_id from public.t2_akt
    where obyekt_id=any(p_obyekt_ids)
      and (kompaniya_id=p_kompaniya_id or kompaniya_id is null)
      and tur='fakt' and holat<>'bekor'
  ),
  line_agg as materialized (
    select aq.qator_id, sum(aq.hajm) as fakt_hajm
    from acts a
    join public.t2_akt_qator aq on aq.akt_id=a.id and aq.obyekt_id=a.obyekt_id
    join q on q.id=aq.qator_id and q.obyekt_id=a.obyekt_id
    where aq.kompaniya_id=p_kompaniya_id or aq.kompaniya_id is null
    group by aq.qator_id
  ),
  bls as (select q.id, q.obyekt_id from q where q.tur='bl'),
  source_rows as (
    select l.id, l.obyekt_id, l.kat, l.hajm, l.narx, l.norma,
      coalesce(d.fakt_hajm,0) as direct_hajm, coalesce(pd.fakt_hajm,0) as parent_hajm,
      (l.tur='rs' and l.norma is not null and p.id is not null and coalesce(d.fakt_hajm,0)=0) as derive_parent
    from leaves l
    left join line_agg d on d.qator_id=l.id
    left join bls p on p.id=l.ota_id and p.obyekt_id=l.obyekt_id
    left join line_agg pd on pd.qator_id=p.id
  ),
  valued as (
    -- t2_object_financials_v1.ostatka_value / _t2_ostatka_agg_v1 bilan AYNAN bir xil formula (faol bo'lmaganlar 0 => tashlangan).
    select s.id, s.obyekt_id, s.kat,
      case
        when s.hajm is null then
          case when exists (select 1 from public.t2_qator x where x.id=s.id and coalesce(x.nom,'') ~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ') then 0::numeric end
        when (s.hajm>=0 and s.hajm-(case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end)<=0)
          or (s.hajm<0 and s.hajm-(case when s.derive_parent then s.parent_hajm*s.norma else s.direct_hajm end)>=0) then 0::numeric
        when s.narx is null then
          case when exists (select 1 from public.t2_qator x where x.id=s.id and coalesce(x.nom,'') ~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ') then 0::numeric end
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
revoke all on function public._t2_ostatka_agg_tez_v1(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public._t2_ostatka_agg_tez_v1(bigint, bigint[]) to service_role;
comment on function public._t2_ostatka_agg_tez_v1(bigint, bigint[]) is
  'OSTATKA-TEZ-20261208: _t2_ostatka_agg_v1 bilan bir xil natija, ~10x tezroq (regex lazy, faol bo''lmaganlar oldindan tashlanadi, work_mem). Faqat o''qish.';

-- Paket: faqat yadro nomi o'zgargan (_t2_ostatka_agg_v1 -> _t2_ostatka_agg_tez_v1); qolgani avvalgi ta'rif bilan bir xil.
create or replace function public.t2_object_ostatka_paket_v1(p_kompaniya_id bigint, p_actor_id bigint, p_object_ids bigint[])
returns jsonb
language plpgsql stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_ids bigint[]; v_out jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id,p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.read');
  perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'smeta.read');
  perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'fakt.read');
  if p_object_ids is null or coalesce(array_ndims(p_object_ids),1) <> 1
     or exists(select 1 from unnest(p_object_ids) x(id) where id is null or id <= 0) then
    raise exception 'OBJECT_IDS_INVALID' using errcode='22023';
  end if;
  select coalesce(array_agg(distinct id order by id),'{}'::bigint[]) into v_ids from unnest(p_object_ids) x(id);
  if cardinality(v_ids) > 50 then raise exception 'OBJECT_IDS_LIMIT_50' using errcode='22023'; end if;
  if exists (select 1 from unnest(v_ids) x(id) left join public.t2_obyekt o on o.id=x.id and o.kompaniya_id=p_kompaniya_id where o.id is null) then
    raise exception 'OBJECT_SCOPE_INVALID' using errcode='42501';
  end if;
  -- paket: nakrutka koeffitsientlari yo'q obyektda null (0 emas); aks holda smeta/fakt/F2 bilan bir xil yadro.
  select coalesce(jsonb_agg(jsonb_build_object('obyekt_id',a.obyekt_id,'nomalum_soni',a.nomalum_soni,
      'paket', case when n.x is null then null
                    else public._t2_summa_paket_hisob_v1(a.agg, n.x->'nk') || jsonb_build_object('nk_manba', n.x->>'nk_manba', 'olchov', 'ostatka') end)
    order by a.obyekt_id),'[]'::jsonb)
    into v_out
    from public._t2_ostatka_agg_tez_v1(p_kompaniya_id, v_ids) a
    cross join lateral (select public._t2_obyekt_nk_v1(a.obyekt_id) as x) n;
  return jsonb_build_object('ok',true,'kompaniya_id',p_kompaniya_id,'objects',v_out);
end
$function$;

commit;
