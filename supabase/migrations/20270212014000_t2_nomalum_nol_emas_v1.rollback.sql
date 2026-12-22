-- ROLLBACK 20270212014000_t2_nomalum_nol_emas_v1: aynan teskari almashtirish -> oldingi tanalar bayt-bayt tiklanadi
-- (t2_qarz_svod_v1: F-3 sotuvi yo'q debitor qarzi yana 0 - to'lov; t2_nakopitelniy_v2: baseline yo'q bo'lsa yana 0).
-- Belgi ('nomalum_nol_emas_v1') yo'q bo'lsa funksiya o'tkaziladi (qo'llanmagan). Yangi satr aynan 1 marta topilmasa EXCEPTION.
begin;

do $mig$
declare
  d text; i int;
  v_f3 constant text := 'exists (select 1 from public.t2_forma3 f where f.shartnoma_id = s.id and f.kompaniya_id = p_kompaniya_id and f.manba = ''sotuv'' and f.holat <> ''bekor'' and f.sotuv_summa is not null)';
  v_pb constant text := 'filter (where not public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx))';
  v_q_eski text[]; v_q_yangi text[]; v_n_eski text[]; v_n_yangi text[];
begin
  v_q_eski := array[
    '''qarz'', case when s.asosiy then',
    ') || jsonb_build_object('];
  v_q_yangi := array[
    '''qarz'', case when s.asosiy and /* nomalum_nol_emas_v1 */ ' || v_f3 || ' then',
    ') || case when s.asosiy and not ' || v_f3 || ' then jsonb_build_object(''qarz_sabab'', ''F3_YOQ'') else ''{}''::jsonb end || jsonb_build_object('];
  d := pg_get_functiondef('public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure);
  if position('nomalum_nol_emas_v1' in d) > 0 then
    for i in reverse array_length(v_q_yangi, 1) .. 1 loop
      if (length(d) - length(replace(d, v_q_yangi[i], ''))) / length(v_q_yangi[i]) <> 1 then
        raise exception 'NOMALUM_NOL_EMAS rollback: t2_qarz_svod_v1 drift - yangi satr aynan 1 marta topilmadi: %', v_q_yangi[i];
      end if;
      d := replace(d, v_q_yangi[i], v_q_eski[i]);
    end loop;
    execute d;
  end if;

  v_n_eski := array[
    '''jami_baseline_summa'', case when c.pb then null else coalesce(p.oldingi_baseline,0) + coalesce(p.joriy_baseline,0) end,',
    '    ) as r',
    'coalesce(sum(x.oldingi_baseline) ' || v_pb || ',0) + coalesce(sum(x.joriy_baseline) ' || v_pb || ',0) as baseline_summa,',
    '''narx_variance_summa'', vr_summa - baseline_summa,',
    'into v_jami from agg;'];
  v_n_yangi := array[
    '''jami_baseline_summa'', case when c.pb or (p.oldingi_baseline is null and p.joriy_baseline is null) /* nomalum_nol_emas_v1 */ then null else coalesce(p.oldingi_baseline,0) + coalesce(p.joriy_baseline,0) end,',
    '    ) || case when c.pb is not true and p.oldingi_baseline is null and p.joriy_baseline is null then jsonb_build_object(''baseline_sabab'', ''BASELINE_YOQ'') else ''{}''::jsonb end as r',
    'case when sum(x.oldingi_baseline) ' || v_pb || ' is null and sum(x.joriy_baseline) ' || v_pb || ' is null then null else coalesce(sum(x.oldingi_baseline) ' || v_pb || ',0) + coalesce(sum(x.joriy_baseline) ' || v_pb || ',0) end as baseline_summa,',
    '''narx_variance_summa'', case when baseline_summa is null then null else vr_summa - baseline_summa end,',
    'into v_jami from agg; if jsonb_typeof(v_jami->''baseline_summa'') = ''null'' then v_jami := v_jami || jsonb_build_object(''baseline_sabab'', ''BASELINE_YOQ''); end if;'];
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nomalum_nol_emas_v1' in d) > 0 then
    for i in reverse array_length(v_n_yangi, 1) .. 1 loop
      if (length(d) - length(replace(d, v_n_yangi[i], ''))) / length(v_n_yangi[i]) <> 1 then
        raise exception 'NOMALUM_NOL_EMAS rollback: t2_nakopitelniy_v2 drift - yangi satr aynan 1 marta topilmadi: %', v_n_yangi[i];
      end if;
      d := replace(d, v_n_yangi[i], v_n_eski[i]);
    end loop;
    execute d;
  end if;
end $mig$;

commit;
