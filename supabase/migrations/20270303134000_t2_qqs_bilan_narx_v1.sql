-- QQS BILAN KELISHILGAN NARX: jami = miqdor x o'sha narx, tiyinigacha. Avval birlik narxi faqat QQSsiz (2 xona) saqlanardi: 25 x 1 150 000 = 28 749 999,88 chiqardi.
-- Endi yetkazuvchi taklifda narxni QQS bilan yozsa, aynan o'sha narx taklif va buyurtma qatorida turadi (narx_qqs_bilan). Hisob (ekran), qarz (t2_qarz_asos) va to'lov
-- holati shu bitta narxdan: qator = _t2_pul_yaxlit_v1(miqdor x narx_qqs_bilan); QQSsiz va QQS qismi jamidan ajratiladi. Ekran juftligi: lib/tender/pul.ts kelishuvJuft.
-- Qisman qabulda miqdor = qabul qilingani. Mavjud taklif, buyurtma va qarz yozuvlari QAYTA HISOBLANMAYDI: ularda narx_qqs_bilan NULL, formulalari o'zgarmagan.
-- Yamalgan mavjud funksiyalar (jonli ta'rifdan, har langar aynan 1 marta, aks holda to'xtaydi): t2_tender_taklif_ber_v1, t2_tender_golib_v1, t2_tender_golib_v2,
--   t2_tender_tafsilot_v2, _t2_buyurtma_yarat_ichki, t2_buyurtma_tafsilot_v1, t2_buyurtma_qabul_yakunla_v1, t2_yet_qarz_v1. Yangi funksiya yo'q.
-- 20270302230000 dan keyin (t2_yet_qarz_v1 o'sha yerda). Hajm: qatorga 8 baytgacha.
begin;
set local lock_timeout = '3s';
alter table public.t2_birja_taklif_qator add column if not exists narx_qqs_bilan numeric(20,2) check (narx_qqs_bilan is null or narx_qqs_bilan > 0);
alter table public.t2_buyurtma_qator add column if not exists narx_qqs_bilan numeric(20,2) check (narx_qqs_bilan is null or narx_qqs_bilan > 0);
comment on column public.t2_birja_taklif_qator.narx_qqs_bilan is 'Birlik narxi QQS bilan kelishilgan bo''lsa — aynan o''sha narx; NULL — narx QQSsiz kelishilgan (narx ustuni)';
comment on column public.t2_buyurtma_qator.narx_qqs_bilan is 'Taklifdagi QQS bilan kelishilgan birlik narxi. To''lsa qator jami shundan: round(miqdor x narx_qqs_bilan, 2)';
do $yama$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    (1, 't2_tender_taklif_ber_v1', $a$v_narx1 numeric; v_say integer;$a$, $a$v_narx1 numeric; v_say integer; v_qqsli integer := 0;$a$),
    (2, 't2_tender_taklif_ber_v1', $a$    if coalesce(v_q->>'muddat_kun', '') <> '' and ($a$, $a$    if coalesce(v_q->>'narx_qqs_bilan', '') <> '' then   -- QQS bilan kelishilgan narx: faqat material, stavka ma'lum, QQSsiz narx shundan chiqqan
      if v_rfq.tur <> 'material' or v_qqs is null or v_q->>'narx_qqs_bilan' !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$'
         or (v_q->>'narx')::numeric <> public._t2_pul_yaxlit_v1((v_q->>'narx_qqs_bilan')::numeric * 100 / (100 + v_qqs)) then
        return jsonb_build_object('ok', false, 'code', 'QATOR_NARX', 'maydon', 'narx_qqs_bilan'); end if;
      v_qqsli := v_qqsli + 1;
    end if;
    if coalesce(v_q->>'muddat_kun', '') <> '' and ($a$),
    (3, 't2_tender_taklif_ber_v1', $a$  select * into v_old from public.t2_birja_taklif where rfq_id = v_rfq.id and kompaniya_id = p_kompaniya_id$a$, $a$  if v_qqsli not in (0, jsonb_array_length(p_qatorlar)) then return jsonb_build_object('ok', false, 'code', 'QATOR_NARX', 'maydon', 'narx_qqs_bilan'); end if;   -- bitta taklifda bitta usul
  select * into v_old from public.t2_birja_taklif where rfq_id = v_rfq.id and kompaniya_id = p_kompaniya_id$a$),
    (4, 't2_tender_taklif_ber_v1', $a$(kompaniya_id, taklif_id, rfq_qator_id, narx, muddat_kun, mavjud_miqdor, izoh)$a$, $a$(kompaniya_id, taklif_id, rfq_qator_id, narx, narx_qqs_bilan, muddat_kun, mavjud_miqdor, izoh)$a$),
    (5, 't2_tender_taklif_ber_v1', $a$(v_q->>'narx')::numeric, nullif(v_q->>'muddat_kun', '')::integer$a$, $a$(v_q->>'narx')::numeric, nullif(v_q->>'narx_qqs_bilan', '')::numeric, nullif(v_q->>'muddat_kun', '')::integer$a$),
    (6, 't2_tender_golib_v1', $a$'narx', tq.narx, 'muddat_kun'$a$, $a$'narx', tq.narx, 'narx_qqs_bilan', tq.narx_qqs_bilan, 'muddat_kun'$a$),
    (7, 't2_tender_golib_v2', $a$'narx', tq.narx, 'muddat_kun'$a$, $a$'narx', tq.narx, 'narx_qqs_bilan', tq.narx_qqs_bilan, 'muddat_kun'$a$),
    (8, 't2_tender_tafsilot_v2', $a$'narx', tq.narx, 'muddat_kun'$a$, $a$'narx', tq.narx, 'narx_qqs_bilan', tq.narx_qqs_bilan, 'muddat_kun'$a$),
    (9, 't2_tender_tafsilot_v2', $a$'valyuta', v_rfq.valyuta, 'qqs_foiz', v_rfq.qqs_foiz,$a$, $a$'valyuta', v_rfq.valyuta, 'qqs_bilan_narx', v_rfq.tur = 'material', 'qqs_foiz', v_rfq.qqs_foiz,$a$),
    (10, '_t2_buyurtma_yarat_ichki', $a$v_narxsiz boolean := false; v_narx numeric;$a$, $a$v_narxsiz boolean := false; v_narx numeric; v_qqsli integer := 0; v_bilan numeric := 0;$a$),
    (11, '_t2_buyurtma_yarat_ichki', $a$    if v_narx is null then v_narxsiz := true; else v_summa := v_summa + v_narx * (v_q->>'miqdor')::numeric; end if;$a$, $a$    if v_narx is null then v_narxsiz := true; else v_summa := v_summa + v_narx * (v_q->>'miqdor')::numeric; end if;
    if p_qqs is not null and nullif(v_q->>'narx_qqs_bilan', '') is not null then
      v_qqsli := v_qqsli + 1; v_bilan := v_bilan + public._t2_pul_yaxlit_v1((v_q->>'miqdor')::numeric * (v_q->>'narx_qqs_bilan')::numeric); end if;$a$),
    (12, '_t2_buyurtma_yarat_ichki', $a$then null else round(v_summa, 2) end$a$, $a$then null when v_qqsli = v_no then public._t2_pul_yaxlit_v1(v_bilan * 100 / (100 + p_qqs)) else round(v_summa, 2) end$a$),
    (13, '_t2_buyurtma_yarat_ichki', $a$nom, birlik, miqdor, narx, muddat_kun, resurs_kodi$a$, $a$nom, birlik, miqdor, narx, narx_qqs_bilan, muddat_kun, resurs_kodi$a$),
    (14, '_t2_buyurtma_yarat_ichki', $a$(v_q->>'miqdor')::numeric, nullif(v_q->>'narx', '')::numeric,$a$, $a$(v_q->>'miqdor')::numeric, nullif(v_q->>'narx', '')::numeric, case when p_qqs is not null then nullif(v_q->>'narx_qqs_bilan', '')::numeric end,$a$),
    (15, 't2_buyurtma_tafsilot_v1', $a$'miqdor', q.miqdor, 'narx', q.narx$a$, $a$'miqdor', q.miqdor, 'narx_qqs_bilan', q.narx_qqs_bilan, 'narx', q.narx$a$),
    (16, 't2_buyurtma_qabul_yakunla_v1', $a$v_narx_qqs := case when v_q.narx is null then null else round(v_q.narx * v_k, 2) end;$a$, $a$v_narx_qqs := case when v_q.narx_qqs_bilan is not null then v_q.narx_qqs_bilan when v_q.narx is null then null else round(v_q.narx * v_k, 2) end;$a$),
    (17, 't2_buyurtma_qabul_yakunla_v1', $a$case when v_q.narx is null then null else round(v_q.qabul_miqdor * v_q.narx * v_k, 2) end$a$, $a$case when v_q.narx_qqs_bilan is not null then public._t2_pul_yaxlit_v1(v_q.qabul_miqdor * v_q.narx_qqs_bilan) when v_q.narx is null then null else round(v_q.qabul_miqdor * v_q.narx * v_k, 2) end$a$),
    (18, 't2_yet_qarz_v1', $a$'miqdor', q.qabul_miqdor, 'narx', q.narx$a$, $a$'miqdor', q.qabul_miqdor, 'narx_qqs_bilan', q.narx_qqs_bilan, 'narx', q.narx$a$)
  ) as t(n, fn, eski, yangi) order by n loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.yangi in d) > 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270303134000: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $yama$;
notify pgrst, 'reload schema';
commit;
