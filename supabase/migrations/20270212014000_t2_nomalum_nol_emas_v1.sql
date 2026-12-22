-- 20270212014000 - NOMA'LUM 0 EMAS (egasi 22.12.2026 tasdiqladi; ssenariy sinovi Q-Z1 va Q-N2, prod manbasi bilan solishtirilgan).
-- A. Q-Z1: t2_qarz_svod_v1 debitor qatorida F-3 sotuv yozuvi umuman yo'q bo'lsa qarz = 0 - to'lov (manfiy "qarz") chiqardi.
--    Endi: shu holatda qarz = NULL va 'qarz_sabab' = 'F3_YOQ'. F-3 sotuvi BOR qatorlar (va kreditor qatorlar) BAYT-BAYT o'zgarmaydi.
--    "F-3 sotuv yo'q" ta'rifi _t2_tolov_zanjir_svod_v1 dagi f3_soni bilan bir xil: manba='sotuv', holat<>'bekor', sotuv_summa is not null.
--    _t2_tolov_zanjir_svod_v1 o'zgarmaydi: u 'qarz_qqs_bilan' = q->'qarz' (NULL o'tadi) va qolgan kalitlarni (qarz_sabab ham) o'tkazadi.
--    To'lov ('tolangan') va F-3 ('f3_sotuv') ko'rinishi o'zgarmaydi.
-- B. Q-N2: t2_nakopitelniy_v2 da baseline umuman yo'q bo'lsa:
--    * qator 'jami_baseline_summa' = NULL (oldin 0) va qatorga 'baseline_sabab' = 'BASELINE_YOQ' (pul_bilan qatorlari avvalgidek NULL, sababsiz);
--    * jami 'baseline_summa' = NULL (oldin 0), jami 'narx_variance_summa' = NULL (oldin vr_summa - 0), jami 'baseline_sabab' = 'BASELINE_YOQ'.
--    Baseline BOR holatda qiymatlar bayt-bayt bir xil (kalit qo'shilmaydi).
-- Usul: JONLI ta'rif (pg_get_functiondef) ichida aniq bir martalik satrlar almashtiriladi; har satr aynan 1 marta topilishi shart,
-- aks holda EXCEPTION (drift). Imzo / SECURITY DEFINER / STABLE / search_path / grant o'zgarmaydi (CREATE OR REPLACE).
-- Qayta qo'llash xavfsiz (belgi 'nomalum_nol_emas_v1' bor bo'lsa o'tkaziladi). Rollback: .rollback.sql (aynan teskari almashtirish).
-- Kesh: t2_kesh_nakopitelniy_v1 kalitiga t2_nakopitelniy_v2 prosrc md5 kiradi (_t2_hisob_kod_v1) - eski kesh o'zi eskiradi.
begin;

do $mig$
declare
  d text; v_eski text; v_yangi text; i int;
  v_f3 constant text := 'exists (select 1 from public.t2_forma3 f where f.shartnoma_id = s.id and f.kompaniya_id = p_kompaniya_id and f.manba = ''sotuv'' and f.holat <> ''bekor'' and f.sotuv_summa is not null)';
  v_q_eski text[]; v_q_yangi text[]; v_n_eski text[]; v_n_yangi text[];
  v_pb constant text := 'filter (where not public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx))';
begin
  -- ---------- A. t2_qarz_svod_v1 ----------
  v_q_eski := array[
    '''qarz'', case when s.asosiy then',
    ') || jsonb_build_object('];
  v_q_yangi := array[
    '''qarz'', case when s.asosiy and /* nomalum_nol_emas_v1 */ ' || v_f3 || ' then',
    ') || case when s.asosiy and not ' || v_f3 || ' then jsonb_build_object(''qarz_sabab'', ''F3_YOQ'') else ''{}''::jsonb end || jsonb_build_object('];
  d := pg_get_functiondef('public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure);
  if position('nomalum_nol_emas_v1' in d) = 0 then
    for i in 1 .. array_length(v_q_eski, 1) loop
      if (length(d) - length(replace(d, v_q_eski[i], ''))) / length(v_q_eski[i]) <> 1 then
        raise exception 'NOMALUM_NOL_EMAS: t2_qarz_svod_v1 drift - kutilgan satr aynan 1 marta topilmadi: %', v_q_eski[i];
      end if;
      d := replace(d, v_q_eski[i], v_q_yangi[i]);
    end loop;
    execute d;
  end if;

  -- ---------- B. t2_nakopitelniy_v2 ----------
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
  if position('nomalum_nol_emas_v1' in d) = 0 then
    if position('tez_v1' in d) = 0 then
      raise exception 'NOMALUM_NOL_EMAS: t2_nakopitelniy_v2 tez_v1 (20270212002900) ta''rifida emas (drift)';
    end if;
    for i in 1 .. array_length(v_n_eski, 1) loop
      if (length(d) - length(replace(d, v_n_eski[i], ''))) / length(v_n_eski[i]) <> 1 then
        raise exception 'NOMALUM_NOL_EMAS: t2_nakopitelniy_v2 drift - kutilgan satr aynan 1 marta topilmadi: %', v_n_eski[i];
      end if;
      d := replace(d, v_n_eski[i], v_n_yangi[i]);
    end loop;
    execute d;
  end if;
end $mig$;

commit;
