-- Rollback 20270304100000: to'rt funksiya eski matniga, qabul yakuni eski parametrlariga qaytadi. Yozilgan stavka, sana va qarz summalari qoladi.
begin;
do $yama$
declare r record; f oid; d text;
begin
  for r in select * from (values
    (1, 't2_buyurtma_qabul_yakunla_v1', $a$  if v_b.qqs_foiz is not null then perform public._t2_qarz_asos_qqs_toldir_v1(p_kompaniya_id, v_b.id, v_k, v_kim);
  elsif jsonb_array_length(v_mq) > 0 then v_ogoh := array_append(v_ogoh, 'QQS_NOMALUM'::text); end if;
  if v_qarz_kutilmoqda > 0 then v_ogoh :=$a$, $a$  if v_qarz_kutilmoqda > 0 then v_ogoh :=$a$),
    (2, 't2_buyurtma_qabul_yakunla_v1', $a$v_k := 1 + v_b.qqs_foiz / 100;$a$, $a$v_k := 1 + coalesce(v_b.qqs_foiz, 12) / 100;$a$),
    (3, 't2_buyurtma_qabul_yakunla_v1', $a$  -- 20270304100000: QQS stavkasi noma'lum buyurtmada uni keyin aytish mumkin (bir marta); kelishilgani o'zgartirilmaydi.
  if p_qqs_foiz is not null and v_b.qqs_foiz is null then
    perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'xarid_yoz');
    if p_qqs_foiz < 0 or p_qqs_foiz >= 100 or p_qqs_foiz <> round(p_qqs_foiz, 2) then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI'); end if;
    update public.t2_buyurtma set qqs_foiz = p_qqs_foiz, versiya = versiya + 1, yangilandi = now() where id = v_b.id returning * into v_b;
    perform public.t2_audit_yoz(p_kompaniya_id, 'buyurtma_qqs_belgilandi', 'taminot', v_b.obyekt_id, 'buyurtma #' || v_b.id::text || ': QQS ' || v_b.qqs_foiz::text || ' %', v_kim, null);
  elsif p_qqs_foiz is not null and p_qqs_foiz <> v_b.qqs_foiz then
    return jsonb_build_object('ok', false, 'code', 'QQS_KELISHILGAN', 'qqs_foiz', v_b.qqs_foiz);
  end if;
  select nom into v_ijrochi from public.t2_kompaniya where id = v_b.ijrochi_kompaniya_id;$a$, $a$  select nom into v_ijrochi from public.t2_kompaniya where id = v_b.ijrochi_kompaniya_id;$a$),
    (4, 't2_buyurtma_qabul_yakunla_v1', $a$p_shartnoma_id bigint DEFAULT NULL::bigint, p_qqs_foiz numeric DEFAULT NULL::numeric)$a$, $a$p_shartnoma_id bigint DEFAULT NULL::bigint)$a$),
    (5, 't2_buyurtmalar_v1', $a$'qqs_foiz', b.qqs_foiz, 'muddat', b.shart->>'oyna_gacha', 'versiya', b.versiya,$a$, $a$'qqs_foiz', b.qqs_foiz, 'versiya', b.versiya,$a$),
    (6, '_t2_buyurtma_yarat_ichki', $a$p_yetkazish_narx, p_qqs, public._t2_buyurtma_shart_muddat_v1(coalesce(p_shart, '{}'::jsonb), p_qatorlar, p_taklif_id), nullif($a$, $a$p_yetkazish_narx, p_qqs, coalesce(p_shart, '{}'::jsonb), nullif($a$),
    (7, 't2_buyurtma_yarat_v1', $a$p_shart - 'qqs_foiz', null, v_qqs, null);$a$, $a$p_shart, null, null, null);$a$),
    (8, 't2_buyurtma_yarat_v1', $a$  -- 20270304100000: kelishilgan QQS stavkasi (shart.qqs_foiz). Berilmasa noma'lum: 12 ham, 0 ham deb olinmaydi.
  if nullif(btrim(coalesce(p_shart->>'qqs_foiz', '')), '') is not null then
    if btrim(p_shart->>'qqs_foiz') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$' then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI'); end if;
    v_qqs := btrim(p_shart->>'qqs_foiz')::numeric;
  end if;
  v_qat := p_qatorlar;  if v_ij is null or v_ij = p_kompaniya_id then$a$, $a$  v_qat := p_qatorlar;  if v_ij is null or v_ij = p_kompaniya_id then$a$),
    (9, 't2_buyurtma_yarat_v1', $a$v_tur text := p_tur; v_obyekt bigint := p_obyekt_id; v_qqs numeric;$a$, $a$v_tur text := p_tur; v_obyekt bigint := p_obyekt_id;$a$)
  ) as t(n, fn, hozir, eski) order by n loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.hozir in d) = 0 then continue; end if;
    execute replace(d, r.hozir, r.eski);
    if r.n = 4 then drop function public.t2_buyurtma_qabul_yakunla_v1(bigint, bigint, uuid, bigint, bigint, numeric); end if;
  end loop;
end $yama$;
revoke all on function public.t2_buyurtma_qabul_yakunla_v1(bigint, bigint, uuid, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_buyurtma_qabul_yakunla_v1(bigint, bigint, uuid, bigint, bigint) to service_role;
drop function if exists public._t2_buyurtma_shart_muddat_v1(jsonb, jsonb, bigint);
drop function if exists public._t2_qarz_asos_qqs_toldir_v1(bigint, bigint, numeric, text);
notify pgrst, 'reload schema';
commit;
