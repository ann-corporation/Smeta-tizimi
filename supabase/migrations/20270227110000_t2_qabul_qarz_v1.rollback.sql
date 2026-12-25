-- ROLLBACK 20270227110000_t2_qabul_qarz_v1: aniq teskari almashtirish, yordamchilar o'chiriladi. Ma'lumotga tegmaydi.
begin;

do $mig$
declare d text; v_f regprocedure; v_bor text; v_eski text;
begin
  v_f := 'public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('qabul_qarz_v1' in d) > 0 then
    v_bor := '''shartnomalar'', v_shartnoma, ''qabul'', public._t2_qabul_xulosa_v1(p_kompaniya_id, v_ob, v_aktlar, v_f2, (j_f2->>''qqs_bilan'')::numeric, v_tolov) /* qabul_qarz_v1 */);';
    v_eski := '''shartnomalar'', v_shartnoma);';
    if (length(d) - length(replace(d, v_bor, ''))) <> length(v_bor) then
      raise exception 'QABUL rollback: t2_rahbar_panel_v1 drift';
    end if;
    execute replace(d, v_bor, v_eski);
  end if;

  v_f := 'public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('qabul_qarz_v1' in d) > 0 then
    v_bor := 'v_qosh := md5(/* qabul_qarz_v1 */ coalesce(public._t2_qabul_belgi_v1(p_kompaniya_id), '''') || ';
    v_eski := 'v_qosh := md5(';
    if (length(d) - length(replace(d, v_bor, ''))) <> length(v_bor) then
      raise exception 'QABUL rollback: t2_kesh_rahbar_panel_v1 drift';
    end if;
    execute replace(d, v_bor, v_eski);
  end if;
end $mig$;

drop function if exists public._t2_qabul_xulosa_v1(bigint, bigint[], jsonb, jsonb, numeric, numeric);
drop function if exists public._t2_qabul_belgi_v1(bigint);

commit;
