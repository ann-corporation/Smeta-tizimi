-- Rollback 20270303134000. QQS bilan kelishilgan narx yozilgan bo'lsa ustun o'chirilmaydi (narx yo'qolmasin): funksiyalar avvalgi holatiga qaytadi, yozilgan qarz o'zgarmaydi.
begin;
set local lock_timeout = '3s';
do $yama$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    (1, 't2_yet_qarz_v1', $a$'miqdor', q.qabul_miqdor, 'narx_qqs_bilan', q.narx_qqs_bilan, 'narx', q.narx$a$, $a$'miqdor', q.qabul_miqdor, 'narx', q.narx$a$),
    (2, 't2_buyurtma_qabul_yakunla_v1', $a$case when v_q.narx_qqs_bilan is not null then public._t2_pul_yaxlit_v1(v_q.qabul_miqdor * v_q.narx_qqs_bilan) when v_q.narx is null then null else round(v_q.qabul_miqdor * v_q.narx * v_k, 2) end$a$, $a$case when v_q.narx is null then null else round(v_q.qabul_miqdor * v_q.narx * v_k, 2) end$a$),
    (3, 't2_buyurtma_qabul_yakunla_v1', $a$v_narx_qqs := case when v_q.narx_qqs_bilan is not null then v_q.narx_qqs_bilan when v_q.narx is null then null else round(v_q.narx * v_k, 2) end;$a$, $a$v_narx_qqs := case when v_q.narx is null then null else round(v_q.narx * v_k, 2) end;$a$),
    (4, 't2_buyurtma_tafsilot_v1', $a$'miqdor', q.miqdor, 'narx_qqs_bilan', q.narx_qqs_bilan, 'narx', q.narx$a$, $a$'miqdor', q.miqdor, 'narx', q.narx$a$),
    (5, '_t2_buyurtma_yarat_ichki', $a$(v_q->>'miqdor')::numeric, nullif(v_q->>'narx', '')::numeric, case when p_qqs is not null then nullif(v_q->>'narx_qqs_bilan', '')::numeric end,$a$, $a$(v_q->>'miqdor')::numeric, nullif(v_q->>'narx', '')::numeric,$a$),
    (6, '_t2_buyurtma_yarat_ichki', $a$nom, birlik, miqdor, narx, narx_qqs_bilan, muddat_kun, resurs_kodi$a$, $a$nom, birlik, miqdor, narx, muddat_kun, resurs_kodi$a$),
    (7, '_t2_buyurtma_yarat_ichki', $a$then null when v_qqsli = v_no then public._t2_pul_yaxlit_v1(v_bilan * 100 / (100 + p_qqs)) else round(v_summa, 2) end$a$, $a$then null else round(v_summa, 2) end$a$),
    (8, '_t2_buyurtma_yarat_ichki', $a$    if v_narx is null then v_narxsiz := true; else v_summa := v_summa + v_narx * (v_q->>'miqdor')::numeric; end if;
    if p_qqs is not null and nullif(v_q->>'narx_qqs_bilan', '') is not null then
      v_qqsli := v_qqsli + 1; v_bilan := v_bilan + public._t2_pul_yaxlit_v1((v_q->>'miqdor')::numeric * (v_q->>'narx_qqs_bilan')::numeric); end if;$a$, $a$    if v_narx is null then v_narxsiz := true; else v_summa := v_summa + v_narx * (v_q->>'miqdor')::numeric; end if;$a$),
    (9, '_t2_buyurtma_yarat_ichki', $a$v_narxsiz boolean := false; v_narx numeric; v_qqsli integer := 0; v_bilan numeric := 0;$a$, $a$v_narxsiz boolean := false; v_narx numeric;$a$),
    (10, 't2_tender_tafsilot_v2', $a$'valyuta', v_rfq.valyuta, 'qqs_bilan_narx', v_rfq.tur = 'material', 'qqs_foiz', v_rfq.qqs_foiz,$a$, $a$'valyuta', v_rfq.valyuta, 'qqs_foiz', v_rfq.qqs_foiz,$a$),
    (11, 't2_tender_tafsilot_v2', $a$'narx', tq.narx, 'narx_qqs_bilan', tq.narx_qqs_bilan, 'muddat_kun'$a$, $a$'narx', tq.narx, 'muddat_kun'$a$),
    (12, 't2_tender_golib_v2', $a$'narx', tq.narx, 'narx_qqs_bilan', tq.narx_qqs_bilan, 'muddat_kun'$a$, $a$'narx', tq.narx, 'muddat_kun'$a$),
    (13, 't2_tender_golib_v1', $a$'narx', tq.narx, 'narx_qqs_bilan', tq.narx_qqs_bilan, 'muddat_kun'$a$, $a$'narx', tq.narx, 'muddat_kun'$a$),
    (14, 't2_tender_taklif_ber_v1', $a$(v_q->>'narx')::numeric, nullif(v_q->>'narx_qqs_bilan', '')::numeric, nullif(v_q->>'muddat_kun', '')::integer$a$, $a$(v_q->>'narx')::numeric, nullif(v_q->>'muddat_kun', '')::integer$a$),
    (15, 't2_tender_taklif_ber_v1', $a$(kompaniya_id, taklif_id, rfq_qator_id, narx, narx_qqs_bilan, muddat_kun, mavjud_miqdor, izoh)$a$, $a$(kompaniya_id, taklif_id, rfq_qator_id, narx, muddat_kun, mavjud_miqdor, izoh)$a$),
    (16, 't2_tender_taklif_ber_v1', $a$  if v_qqsli not in (0, jsonb_array_length(p_qatorlar)) then return jsonb_build_object('ok', false, 'code', 'QATOR_NARX', 'maydon', 'narx_qqs_bilan'); end if;   -- bitta taklifda bitta usul
  select * into v_old from public.t2_birja_taklif where rfq_id = v_rfq.id and kompaniya_id = p_kompaniya_id$a$, $a$  select * into v_old from public.t2_birja_taklif where rfq_id = v_rfq.id and kompaniya_id = p_kompaniya_id$a$),
    (17, 't2_tender_taklif_ber_v1', $a$    if coalesce(v_q->>'narx_qqs_bilan', '') <> '' then   -- QQS bilan kelishilgan narx: faqat material, stavka ma'lum, QQSsiz narx shundan chiqqan
      if v_rfq.tur <> 'material' or v_qqs is null or v_q->>'narx_qqs_bilan' !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$'
         or (v_q->>'narx')::numeric <> public._t2_pul_yaxlit_v1((v_q->>'narx_qqs_bilan')::numeric * 100 / (100 + v_qqs)) then
        return jsonb_build_object('ok', false, 'code', 'QATOR_NARX', 'maydon', 'narx_qqs_bilan'); end if;
      v_qqsli := v_qqsli + 1;
    end if;
    if coalesce(v_q->>'muddat_kun', '') <> '' and ($a$, $a$    if coalesce(v_q->>'muddat_kun', '') <> '' and ($a$),
    (18, 't2_tender_taklif_ber_v1', $a$v_narx1 numeric; v_say integer; v_qqsli integer := 0;$a$, $a$v_narx1 numeric; v_say integer;$a$)
  ) as t(n, fn, eski, yangi) order by n loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.eski in d) = 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270303134000: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $yama$;
do $ustun$ begin
  if not exists (select 1 from public.t2_buyurtma_qator where narx_qqs_bilan is not null) then alter table public.t2_buyurtma_qator drop column if exists narx_qqs_bilan; end if;
  if not exists (select 1 from public.t2_birja_taklif_qator where narx_qqs_bilan is not null) then alter table public.t2_birja_taklif_qator drop column if exists narx_qqs_bilan; end if;
end $ustun$;
notify pgrst, 'reload schema';
commit;
