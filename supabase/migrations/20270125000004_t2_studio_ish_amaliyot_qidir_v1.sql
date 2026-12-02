-- Work-name evidence is private to the company and uses only active estimate rows.
create or replace function public.t2_studio_ish_amaliyot_qidir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_matnlar text[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  g jsonb;
  found jsonb := '[]'::jsonb;
  phrase text;
  query tsquery;
  matches jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not coalesce((g->>'ok')::boolean, false) then return g; end if;
  if p_kompaniya_id is null or coalesce(cardinality(p_matnlar), 0) not between 1 and 40 then
    return jsonb_build_object('ok', false, 'code', 'SOROV_INVALID');
  end if;
  foreach phrase in array p_matnlar loop
    select to_tsquery('russian', string_agg(word, ' | ')) into query
    from (
      select word from regexp_split_to_table(lower(left(coalesce(phrase, ''), 300)), '[^[:alnum:]]+') with ordinality as s(word, n)
      where length(word) between 4 and 40
      group by word order by min(n) limit 12
    ) words;
    select coalesce(jsonb_agg(jsonb_build_object('kod', m.kod, 'nom', left(m.nom, 160), 'soni', m.soni)
                order by m.ball desc, m.soni desc, m.kod), '[]'::jsonb) into matches
    from (
      select public.t2_studio_resurs_kalit_v1(w.kod) as kod,
             mode() within group (order by w.nom) as nom,
             count(*) as soni,
             max(ts_rank(to_tsvector('russian', coalesce(w.nom, '')), query)) as ball
      from public.t2_qator w
      where query is not null and numnode(query) > 0 and w.kompaniya_id = p_kompaniya_id
        and w.tur = 'bl' and w.versiya_holat = 'faol'
        and to_tsvector('russian', coalesce(w.nom, '')) @@ query
      group by 1
      having public.t2_studio_resurs_kalit_v1(min(w.kod)) is not null
      order by ball desc, soni desc, kod limit 5
    ) m;
    found := found || jsonb_build_array(matches);
  end loop;
  return jsonb_build_object('ok', true, 'natijalar', found);
end $$;
revoke all on function public.t2_studio_ish_amaliyot_qidir_v1(bigint, bigint, text[]) from public, anon, authenticated;
grant execute on function public.t2_studio_ish_amaliyot_qidir_v1(bigint, bigint, text[]) to service_role;
