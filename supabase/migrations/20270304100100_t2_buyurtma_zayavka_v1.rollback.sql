-- 20270304100100 orqaga: beshta funksiya avvalgi matniga qaytadi, ichki funksiyalar va indekslar olinadi. So'rovlarning yozilgan holati va kirim bog'i saqlanadi (haqiqiy yetkazish).
begin;
set local lock_timeout = '3s';
do $yama$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    (1, 't2_buyurtma_yarat_v1', $a$  if v_aloqa is null then return jsonb_build_object('ok', false, 'code', 'ALOQA_KERAK'); end if;
  v_g := public._t2_buyurtma_zayavka_tekshir_v1(p_kompaniya_id, v_qat); if v_g is not null then return v_g; end if; -- 20270304100100$a$, $a$  if v_aloqa is null then return jsonb_build_object('ok', false, 'code', 'ALOQA_KERAK'); end if;$a$),
    (2, '_t2_buyurtma_yarat_ichki', $a$  perform public._t2_buyurtma_zayavka_yur_v1(p_actor_id, p_kompaniya_id, y.id, null) from (select s.id from public.t2_buyurtma_qator s where s.buyurtma_id = v_b.id order by s.zayavka_id, s.id) y; -- 20270304100100
  perform public._t2_yet_hodisa(p_kompaniya_id, 'buyurtma.yuborildi', 't2_buyurtma', v_b.id,$a$, $a$  perform public._t2_yet_hodisa(p_kompaniya_id, 'buyurtma.yuborildi', 't2_buyurtma', v_b.id,$a$),
    (3, 't2_buyurtma_qabul_yakunla_v1', $a$      v_yangi_h := v_yangi_h + 1; perform public._t2_buyurtma_zayavka_yur_v1(p_actor_id, p_kompaniya_id, v_q.id, v_h); -- 20270304100100$a$, $a$      v_yangi_h := v_yangi_h + 1;$a$),
    (4, 't2_zayavka_navbatim_v1', $a$where x.zayavka_id = z.id and x.holat <> 'bekor'), 0) - public._t2_zayavka_buyurtma_band_v1(z.id) qolgan$a$, $a$where x.zayavka_id = z.id and x.holat <> 'bekor'), 0) qolgan$a$),
    (5, 't2_zayavka_xarid_oldim_v1', $a$  v_qolgan := z.requested_qty - v_olingan - public._t2_zayavka_buyurtma_band_v1(z.id);$a$, $a$  v_qolgan := z.requested_qty - v_olingan;$a$)
  ) as t(n, fn, eski, yangi) order by n loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.eski in d) = 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270304100100: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $yama$;
drop function if exists public._t2_zayavka_buyurtma_band_v1(bigint);
drop function if exists public._t2_buyurtma_zayavka_tekshir_v1(bigint, jsonb);
drop function if exists public._t2_buyurtma_zayavka_yur_v1(bigint, bigint, bigint, bigint);
drop index if exists public.t2_buyurtma_qator_zayavka_ix;
drop index if exists public.t2_buyurtma_qator_rfq_ix;
drop index if exists public.t2_birja_rfq_qator_zayavka_ix;
commit;
