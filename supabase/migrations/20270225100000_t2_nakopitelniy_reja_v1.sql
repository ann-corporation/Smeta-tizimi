-- 20270225100000 - NAKOPITELNIY REJA (faqat tezlik; arifmetika, yaxlitlash, chiqish JSON, imzo, ruxsat o'zgarmaydi).
-- Muammo: katta obyektda t2_nakopitelniy_v2 ~35 s. Qatorlar/jami so'rovlari CTE (pa) va massivlarga (fh, al) `left join` qiladi: ularning hajmi
-- noto'g'ri baholansa planner join-filter'li nested loop tanlaydi (qator x qator).
-- Yechim:
--   1) bu join'lar FULL JOIN (faqat hash/merge bo'la oladi); obyekt qatorlari ichki so'rovda filtrlanadi (indeks bilan), tashqi shart strict emas,
--      aks holda planner FULL JOIN ni LEFT JOIN ga soddalashtiradi. O'ng tomonda obyektdan tashqari qator yo'q, shuning uchun natija o'sha.
--      pa CTE materialized (bir marta hisoblanadi).
--   2) holat (_t2_qator_holat_v2) so'rovi: FAQAT 5000 dan ortiq qatorli obyektda tranzaksiya-ichi enable_nestloop=off (+jit=off), so'ng tiklanadi.
--      Kichik obyektlar rejasi o'zgarmaydi. Bu so'rov qator-boshi jadval funksiyalarini chaqirmaydi.
-- Global enable_nestloop=off ISHLATILMAYDI (prod'da kichik obyektni 4-37 marta sekinlashtirgan).
-- Usul: JONLI ta'rif (pg_get_functiondef) ichida aniq almashtirish; har langar kutilgan sonda bo'lishi shart (aks holda EXCEPTION).
-- Qayta qo'llash xavfsiz (belgi 'nakop_reja_v1'). Tranzaksiya buyruqlari yo'q (bitta DO = atomar). Rollback: .rollback.sql. EGASI qo'llaydi.
do $mig$
declare
  d text; i int; v_eski text[]; v_yangi text[]; v_soni int[];
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nakop_reja_v1' in d) > 0 then return; end if;
  if position('tez_v1' in d) = 0 or position('nomalum_nol_emas_v1' in d) = 0 then
    raise exception 'NAKOP_REJA: t2_nakopitelniy_v2 ta''rifi kutilgan holatda emas (drift)';
  end if;

  v_eski := array[
    'with pa as (',
    'left join pa p on p.qator_id = q.id',
    'left join pa x on x.qator_id = q.id',
    'left join unnest(v_hq, v_hh, v_hs) as fh(',
    'left join unnest(v_aq, v_av) as al(',
    'q.id in (select w.id from public.t2_qator w where w.obyekt_id = p_obyekt_id order by w.tartib, w.id offset v_off limit v_lim + 1)',
    'v_aq bigint[]; v_av numeric[]; v_alm_jami numeric := 0;',
    'select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),',
    'select array_agg(z.id), array_agg(z.v),'];
  v_yangi := array[
    'with pa as materialized (',
    'full join pa p on p.qator_id = q.id',
    'full join pa x on x.qator_id = q.id',
    'full join unnest(v_hq, v_hh, v_hs) as fh(',
    'full join unnest(v_aq, v_av) as al(',
    'coalesce(q.id in (select w.id from public.t2_qator w where w.obyekt_id = p_obyekt_id order by w.tartib, w.id offset v_off limit v_lim + 1), false)',
    'v_aq bigint[]; v_av numeric[]; v_alm_jami numeric := 0; v_nl text := current_setting(''enable_nestloop''); v_jit text := current_setting(''jit''); /* nakop_reja_v1 */',
    'if (select count(*) from public.t2_qator where obyekt_id = p_obyekt_id) > 5000 then perform set_config(''enable_nestloop'', ''off'', true), set_config(''jit'', ''off'', true); end if; select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),',
    'perform set_config(''enable_nestloop'', v_nl, true), set_config(''jit'', v_jit, true); select array_agg(z.id), array_agg(z.v),'];
  v_soni := array[2, 1, 1, 1, 1, 1, 1, 1, 1];
  for i in 1 .. array_length(v_eski, 1) loop
    if (length(d) - length(replace(d, v_eski[i], ''))) / length(v_eski[i]) <> v_soni[i] then
      raise exception 'NAKOP_REJA: drift - langar % marta bo''lishi kerak edi: %', v_soni[i], v_eski[i];
    end if;
    d := replace(d, v_eski[i], v_yangi[i]);
  end loop;

  -- qatorlar va jami so'rovlari: obyekt filtri ichki so'rovga ko'chadi (pa CTE lardagi `join` li so'rovlarga tegmaydi).
  v_eski := array[
    'from public\.t2_qator q(\s+full join pa )',
    'where q\.obyekt_id = p_obyekt_id(\s+and \(v_faol)',
    '(full join pa x on x\.qator_id = q\.id\s+)where q\.obyekt_id = p_obyekt_id'];
  v_yangi := array[
    'from (select t.* from public.t2_qator t where t.obyekt_id = p_obyekt_id) q\1',
    'where true /* obyekt ichki so''rovda */\1',
    '\1where true /* obyekt ichki so''rovda */'];
  v_soni := array[2, 1, 1];
  for i in 1 .. array_length(v_eski, 1) loop
    if (select count(*) from regexp_matches(d, v_eski[i], 'g')) <> v_soni[i] then
      raise exception 'NAKOP_REJA: drift - naqsh % marta bo''lishi kerak edi: %', v_soni[i], v_eski[i];
    end if;
    d := regexp_replace(d, v_eski[i], v_yangi[i], 'g');
  end loop;
  execute d;
end $mig$;
