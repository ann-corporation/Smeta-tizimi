-- Rollback: 20270225100000_t2_nakopitelniy_reja_v1 (aynan teskari almashtirish; oldingi tana tiklanadi). Qayta ishga tushirish xavfsiz.
do $rb$
declare
  d text; v_a int; v_b int;
  v_off constant text := 'perform set_config(''enable_nestloop'', ''off'', true), set_config(''jit'', ''off'', true); ';
  v_on constant text := 'perform set_config(''enable_nestloop'', v_nl, true), set_config(''jit'', v_jit, true); ';
  v_join constant text := 'left join unnest(v_zq, v_zv) as zr(id, v) on zr.id = q.id';
  v_boshi constant text := 'select array_agg(q.id), array_agg(public.t2_zamena_reja_hajm(q.id)) into v_zq, v_zv';
  v_where constant text := 'where q.obyekt_id = p_obyekt_id and (';
  v_shart text; v_qism text;
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nakop_reja_v1' in d) = 0 then return; end if;
  -- qo'shilgan zamena so'rovi: z-so'rov oxiridan keyingi qatordan `);<newline>  <off>` gacha
  v_a := position(E'\n  ' || v_boshi in d);
  if v_a = 0 then raise exception 'NAKOP_REJA rollback: drift (zamena so''rovi)'; end if;
  v_qism := substr(d, v_a);
  v_b := position(E');\n  ' || v_off in v_qism);
  if v_b = 0 then raise exception 'NAKOP_REJA rollback: drift (zamena so''rovi oxiri)'; end if;
  v_qism := substr(v_qism, 1, v_b + length(E');\n  ' || v_off) - 1);
  v_shart := substr(v_qism, position(v_where in v_qism) + length(v_where));
  v_shart := substr(v_shart, 1, length(v_shart) - length(E');\n  ' || v_off));
  d := replace(d, v_qism, '');
  d := replace(d, v_join, 'left join lateral (select case when ' || v_shart || ' then public.t2_zamena_reja_hajm(q.id) end as v) zr on true');
  d := replace(d, ' v_zq bigint[]; v_zv numeric[]; v_nl text := current_setting(''enable_nestloop''); v_jit text := current_setting(''jit''); /* nakop_reja_v1 */', '');
  d := replace(d, v_off, '');
  d := replace(d, v_on, '');
  d := replace(d, 'if v_off = 0 then ' || E'\n', 'if v_off = 0 then' || E'\n');
  d := replace(d, 'if v_off = 0 then ' || E'\r\n', 'if v_off = 0 then' || E'\r\n');
  execute d;
end $rb$;
