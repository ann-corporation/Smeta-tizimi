-- Acceptance (QO'LLASHDAN KEYIN, o'qish + ROLLBACK): preview == saqlangan akt jami. Sintetik yozuv YO'Q - mavjud qoralama aktni oling.
-- 1) Mavjud qoralama akt qatorlarini payload shaklida preview ga bering; natija t2_akt_summa_paket_v1 paketi bilan bir xil bo'lishi shart.
begin read only;
do $$
declare v_akt bigint; v_obyekt bigint; v_p jsonb; v_q jsonb; v_a jsonb;
begin
  select a.id, a.obyekt_id into v_akt, v_obyekt from public.t2_akt a where a.tur = 'f2' and a.holat = 'qoralama' order by a.id desc limit 1;
  if v_akt is null then raise notice 'qoralama akt yo''q - o''tkazildi'; return; end if;
  select jsonb_agg(jsonb_build_object('qator_id', aq.qator_id, 'certified_quantity', aq.certified_quantity, 'certified_unit_price', aq.certified_unit_price,
         'certified_amount', aq.certified_amount, 'price_intentionally_absent', aq.provenance_status = 'price_intentionally_absent', 'raw_snapshot', aq.raw_snapshot))
    into v_q from public.t2_akt_qator aq where aq.akt_id = v_akt;
  select x.paket - 'olchov' into v_a from public._t2_summa_paket_v1(array[v_obyekt], 'aktlar', array[v_akt]) x;
  select x.paket - 'olchov' into v_p from public._t2_summa_paket_v1(array[v_obyekt], 'aktlar', array[v_akt], null, null, v_q) x;
  if v_a is distinct from v_p then raise exception 'F2_PREVIEW_FARQ akt=% saqlangan=% preview=%', v_akt, v_a, v_p; end if;
  raise notice 'OK akt=% preview == saqlangan', v_akt;
end $$;
rollback;
