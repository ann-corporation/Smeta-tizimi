-- ROLLBACK 20270227110000_t2_qabul_qarz_v1: aniq teskari almashtirish, yordamchilar o'chiriladi. Ma'lumotga tegmaydi.
begin;
set local lock_timeout = '3s';

do $mig$
declare d text; v_f regprocedure; x record;
begin
  for x in select * from (values
    ('public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)',
     '''shartnomalar'', v_shartnoma, ''qabul'', public._t2_qabul_xulosa_v1(p_kompaniya_id, v_ob, v_aktlar, v_f2, (j_f2->>''qqs_bilan'')::numeric, v_tolov) /* qabul_qarz_v1 */);',
     '''shartnomalar'', v_shartnoma);'),
    ('public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)',
     'v_qosh := md5(/* qabul_qarz_v1 */ coalesce(public._t2_qabul_belgi_v1(p_kompaniya_id), '''') || ',
     'v_qosh := md5('),
    ('public.t2_zakazchik_bugun_v1(bigint,bigint)',
     'v_out := v_out || jsonb_build_array(public._t2_tomon_qabul_mijoz_v1(p_kompaniya_id, vx)); /* qabul_qarz_v1 */',
     'v_out := v_out || jsonb_build_array(vx);'),
    ('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)',
     '(select ''tasdiq'', ''t2_akt'', a.id, a.obyekt_id, left(''F-2 '' || coalesce(nullif(btrim(a.raqam), ''''), ''#'' || a.id), 200), k.nom, null::date, ''yuborildi'', /* qabul_qarz_v1 */
            ''["ochish"]''::jsonb, null::numeric, coalesce(a.lifecycle_submitted_at, a.yaratildi), null::jsonb
       from public.t2_akt a join public.t2_kompaniya k on k.id = a.kompaniya_id
      where a.kompaniya_id = p_kompaniya_id and a.tur = ''f2'' and a.holat = ''qoralama''
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, ''f2.approve'')
        and (a.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, a.obyekt_id))
      order by a.id desc limit 100)
    union all
    (select ''javob'', ''t2_izoh'', i.id,',
     '(select ''javob'', ''t2_izoh'', i.id,')
  ) as v(imzo, bor, eski) loop
    v_f := x.imzo::regprocedure;
    d := pg_get_functiondef(v_f);
    continue when position('qabul_qarz_v1' in d) = 0;
    if (length(d) - length(replace(d, x.bor, ''))) <> length(x.bor) then
      raise exception 'QABUL rollback: % drift', x.imzo;
    end if;
    execute replace(d, x.bor, x.eski);
  end loop;
end $mig$;

drop function if exists public._t2_tomon_qabul_mijoz_v1(bigint, jsonb);
drop function if exists public._t2_qabul_xulosa_v1(bigint, bigint[], jsonb, jsonb, numeric, numeric);
drop function if exists public._t2_qabul_belgi_v1(bigint);
drop function if exists public._t2_tomon_f2_qabul_mi(bigint, bigint);

commit;
