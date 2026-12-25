-- Rollback: 20270225100000_t2_nakopitelniy_reja_v1 (aynan teskari almashtirish; oldingi tana tiklanadi). Qayta ishga tushirish xavfsiz.
do $rb$
declare d text; i int; v_eski text[]; v_yangi text[];
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nakop_reja_v1' in d) = 0 then return; end if;
  v_yangi := array[
    'with pa as materialized (',
    'full join pa p on p.qator_id = q.id',
    'full join pa x on x.qator_id = q.id',
    'full join unnest(v_hq, v_hh, v_hs) as fh(',
    'full join unnest(v_aq, v_av) as al(',
    'coalesce(q.id in (select w.id from public.t2_qator w where w.obyekt_id = p_obyekt_id order by w.tartib, w.id offset v_off limit v_lim + 1), false)',
    'v_aq bigint[]; v_av numeric[]; v_alm_jami numeric := 0; v_nl text := current_setting(''enable_nestloop''); v_jit text := current_setting(''jit''); /* nakop_reja_v1 */',
    'if (select count(*) from public.t2_qator where obyekt_id = p_obyekt_id) > 5000 then perform set_config(''enable_nestloop'', ''off'', true), set_config(''jit'', ''off'', true); end if; select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),',
    'perform set_config(''enable_nestloop'', v_nl, true), set_config(''jit'', v_jit, true); select array_agg(z.id), array_agg(z.v),',
    'from (select t.* from public.t2_qator t where t.obyekt_id = p_obyekt_id) q',
    'where true /* obyekt ichki so''rovda */'];
  v_eski := array[
    'with pa as (',
    'left join pa p on p.qator_id = q.id',
    'left join pa x on x.qator_id = q.id',
    'left join unnest(v_hq, v_hh, v_hs) as fh(',
    'left join unnest(v_aq, v_av) as al(',
    'q.id in (select w.id from public.t2_qator w where w.obyekt_id = p_obyekt_id order by w.tartib, w.id offset v_off limit v_lim + 1)',
    'v_aq bigint[]; v_av numeric[]; v_alm_jami numeric := 0;',
    'select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),',
    'select array_agg(z.id), array_agg(z.v),',
    'from public.t2_qator q',
    'where q.obyekt_id = p_obyekt_id'];
  for i in 1 .. array_length(v_yangi, 1) loop
    if position(v_yangi[i] in d) = 0 then raise exception 'NAKOP_REJA rollback: drift - topilmadi: %', v_yangi[i]; end if;
    d := replace(d, v_yangi[i], v_eski[i]);
  end loop;
  execute d;
end $rb$;
