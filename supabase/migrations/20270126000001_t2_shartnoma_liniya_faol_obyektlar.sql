-- Add the active linkage projection for readers; preserve the editor's full list.
create or replace function public.t2_shartnoma_liniya_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_res jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  with sh as (
    select s.*, (
        select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'rol', t.rol, 'nom', t.nom, 'inn', t.inn, 'kontragent_id', t.kontragent_id,
                 'tomon_kompaniya_id', t.tomon_kompaniya_id, 'rekvizit', t.rekvizit) order by t.tartib, t.id), '[]'::jsonb)
          from public.t2_shartnoma_tomon t where t.shartnoma_id = s.id) tomonlar,
      case when s.asosiy then (select coalesce(jsonb_agg(b.obyekt_id order by b.obyekt_id), '[]'::jsonb) from public.t2_shartnoma_bog b where b.shartnoma_id = s.id and b.holat = 'faol')
           else (select coalesce(jsonb_agg(b.obyekt_id order by b.obyekt_id), '[]'::jsonb) from public.t2_shartnoma_qoshimcha_bog b where b.shartnoma_id = s.id and b.holat = 'faol') end obyektlar
      from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor'
  )
  select jsonb_build_object(
    'loyihalar', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nom', l.nom, 'holat', l.holat) order by l.id), '[]'::jsonb) from public.t2_loyiha l where l.kompaniya_id = p_kompaniya_id),
    'shartnomalar', (select coalesce(jsonb_agg(jsonb_build_object('id', sh.id, 'loyiha_id', sh.loyiha_id, 'raqam', sh.raqam, 'nom', sh.nom, 'turi', sh.turi,
        'asosiy', sh.asosiy, 'holat', sh.holat, 'summa_bez_nds', sh.summa_bez_nds, 'nds', sh.nds, 'jami_nds_bilan', sh.jami_nds_bilan,
        'izoh', sh.izoh, 'versiya', sh.versiya, 'tomonlar', sh.tomonlar, 'obyektlar', sh.obyektlar,
        'faol_obyektlar', (select coalesce(jsonb_agg(o.id order by o.id), '[]'::jsonb)
          from jsonb_array_elements_text(sh.obyektlar) linked(id)
          join public.t2_obyekt o on o.id = linked.id::bigint
          where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor')) order by sh.loyiha_id nulls last, sh.asosiy desc, sh.id), '[]'::jsonb) from sh),
    'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'loyiha_id', o.loyiha_id,
        'asosiy_shartnoma_id', (select b.shartnoma_id from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.holat = 'faol' limit 1)) order by o.nom), '[]'::jsonb)
        from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'),
    'rollar', (select coalesce(jsonb_agg(distinct t.rol), '[]'::jsonb) from public.t2_shartnoma_tomon t where t.kompaniya_id = p_kompaniya_id),
    'turlar', (select coalesce(jsonb_agg(distinct s.turi), '[]'::jsonb) from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.turi is not null))
    into v_res;
  return v_res;
end $$;
