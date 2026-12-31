-- 20270303210980 orqaga: yamoqlar olinadi, uch ichki funksiya o'chadi. 20270303210900 va 210600 rollback laridan OLDIN qo'llanadi.
begin;
set local lock_timeout = '3s';
do $do$
declare r record; v_oid oid; d text; a text; b text; v_n integer;
begin
  for r in select * from (values
    ('_t2_hm_ozi_yopiq_v1', $y$where x <> all (array[$y$, $y$where regexp_replace(x, '^narx:', '') <> all (array[$y$),
    ('_t2_hm_kalit_yopiq_v1', $y$where public._t2_hm_tur_yopiq_v1(m[1], p_yopiq))$y$,
      $y$where public._t2_hm_tur_yopiq_v1(m[1], case when p_kalit ~ '(^|/)obyekt:\d{1,15}(/|$)' then public._t2_hm_yopiq_obyekt_v1(p_yopiq, substring(p_kalit from '(?:^|/)obyekt:(\d{1,15})')::bigint) else p_yopiq end))$y$),
    ('_t2_hujjat_yopiq_v1', $y$  if public._t2_hm_nom_tur_v1(p_nom) = any (p_yopiq) then return true; end if;$y$,
      $y$  p_yopiq := public._t2_hm_yopiq_obyekt_v1(p_yopiq, (select x.obyekt_id from public.t2_document_registry x where x.id = p_id));
  if public._t2_hm_nom_tur_v1(p_nom) = any (p_yopiq) then return true; end if;$y$),
    ('_t2_hm_fayl_yopiq_v1', $y$  if f.kompaniya_id is null then return false; end if;$y$,
      $y$  if f.kompaniya_id is null then return false; end if;
  if exists (select 1 from unnest(p_yopiq) x where x like 'oyna:%') then p_yopiq := public._t2_hm_yopiq_obyekt_v1(p_yopiq, public._t2_hm_fayl_obyekt_v1(p_fayl)); end if;$y$),
    ('_t2_hm_yopiq_v1', $y$  v := public._t2_hm_maxfiy_turlar_v1(public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya));$y$,
      $y$  v := public._t2_hm_maxfiy_turlar_v1(public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya)) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);$y$),
    ('_t2_hm_daraja_v1', $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r);$y$,
      $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);$y$),
    ('_t2_hujjat_azo_ochiq_v1', $y$select x.id, x.document_type, x.original_filename, x.actor_id into d$y$, $y$select x.id, x.document_type, x.original_filename, x.actor_id, x.kompaniya_id into d$y$),
    ('_t2_hujjat_azo_ochiq_v1', $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r);$y$,
      $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);
  if d.kompaniya_id is distinct from p_kompaniya then v_yopiq := public._t2_hm_yopiq_obyekt_v1(v_yopiq, null); end if; -- hamkor yuborgan hujjat: narxi ham o'shaniki$y$),
    ('_t2_hm_taqdim_yopiq_v1', $y$  return public._t2_hm_maxfiy_turlar_v1(v_r);$y$,
      $y$  v_r := public._t2_hm_maxfiy_turlar_v1(v_r) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);
  return case when p_kelgan then public._t2_hm_yopiq_obyekt_v1(v_r, null) else v_r end;$y$)
  ) t(f, a, b) loop
    select p.oid into strict v_oid from pg_proc p where p.proname = r.f and p.pronamespace = 'public'::regnamespace;
    d := replace(pg_get_functiondef(v_oid), E'\r', ''); a := replace(r.a, E'\r', ''); b := replace(r.b, E'\r', '');
    v_n := (length(d) - length(replace(d, b, ''))) / length(b);
    if v_n = 0 then continue; end if;
    if v_n <> 1 then raise exception 'OYNA_FAYL_DRIFT: % langar % marta', r.f, v_n; end if;
    execute replace(d, b, a);
  end loop;
end $do$;
drop function if exists public._t2_hm_oyna_belgi_v1(bigint, bigint);
drop function if exists public._t2_hm_yopiq_obyekt_v1(text[], bigint);
drop function if exists public._t2_hm_fayl_obyekt_v1(bigint);
commit;
