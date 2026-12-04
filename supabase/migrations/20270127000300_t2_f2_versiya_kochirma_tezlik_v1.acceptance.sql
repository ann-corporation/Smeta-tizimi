-- ACCEPTANCE: t2_f2_versiya_kochirma_v1 yangi == eski (jsonb), vaqt oldin/keyin. Faqat o'qiydi; ROLLBACK ichida ishlatiladi.
-- Old nusxa public._ac_koch_eski sinov oldidan vaqtincha yaratiladi (mig_rb: nusxa, migratsiya, shu fayl).
set local statement_timeout = '3min';
set local lock_timeout = '10s';
do $$
declare
  r record; v_eski jsonb; v_yangi jsonb; t timestamptz; ms_e int; ms_y int; v_actor bigint; n_ok int := 0; n_bad int := 0; v_t_e bigint := 0; v_t_y bigint := 0;
begin
  select a.foydalanuvchi_id into v_actor from public.t2_azolik a where a.kompaniya_id = 123 and a.holat = 'faol' order by a.id limit 1;
  for r in
    select o.id from public.t2_obyekt o where o.kompaniya_id = 123
     order by (select count(*) from public.t2_qator q where q.obyekt_id = o.id and q.versiya_holat = 'almashtirilgan') desc, o.id
  loop
    t := clock_timestamp(); v_yangi := public.t2_f2_versiya_kochirma_v1(r.id, v_actor);
    ms_y := round(extract(epoch from clock_timestamp() - t) * 1000);
    t := clock_timestamp(); v_eski := public._ac_koch_eski(r.id, v_actor);
    ms_e := round(extract(epoch from clock_timestamp() - t) * 1000);
    v_t_e := v_t_e + ms_e; v_t_y := v_t_y + ms_y;
    if v_eski = v_yangi then n_ok := n_ok + 1; else n_bad := n_bad + 1; end if;
    raise notice 'obyekt % : eski % ms, yangi % ms, teng=% (qatorlar=%, moslanmagan=%)', r.id, ms_e, ms_y, (v_eski = v_yangi),
      jsonb_array_length(v_yangi->'qatorlar'), jsonb_array_length(v_yangi->'moslanmagan');
  end loop;
  raise notice 'JAMI: teng=% farqli=% ; eski % ms, yangi % ms', n_ok, n_bad, v_t_e, v_t_y;
  if n_bad > 0 then raise exception 'NATIJA FARQ QILADI'; end if;
end $$;
