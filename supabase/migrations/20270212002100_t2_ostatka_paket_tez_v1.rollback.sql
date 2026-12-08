-- Orqaga qaytarish: OSTATKA-TEZ-20261208. t2_object_ostatka_paket_v1 ni 20270211000100 dagi ta'rifga AYNAN qaytaradi, yangi yadroni olib tashlaydi.
begin;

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
    from public._t2_ostatka_agg_v1(p_kompaniya_id, v_ids) a
    cross join lateral (select public._t2_obyekt_nk_v1(a.obyekt_id) as x) n;
  return jsonb_build_object('ok',true,'kompaniya_id',p_kompaniya_id,'objects',v_out);
end
$function$;

drop function if exists public._t2_ostatka_agg_tez_v1(bigint, bigint[]);

commit;
