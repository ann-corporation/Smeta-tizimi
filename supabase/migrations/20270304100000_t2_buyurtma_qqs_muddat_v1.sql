-- 20270304100000 — to'g'ridan-to'g'ri xarid buyurtmasida QQS stavkasi va yetkazish muddati. Faqat ADDITIVE, yangi jadval va ustun yo'q.
-- Nega:
-- a) So'rovdan berilgan buyurtmada QQS maydoni yo'q edi: stavka NULL (noma'lum), lekin qabulda qarz jimgina 12 % bilan yozilardi, yetkazuvchi ekranida esa «noma'lum» turardi.
-- b) Yetkazish sanasi ham so'ralmasdi: shart.oyna_gacha hech qachon to'lmagani uchun «yetkazish kechikdi» xabari (20270303132000, 6-bo'lim) buyurtmalarda chiqmasdi.
-- Qoida:
-- 1. Stavka shart.qqs_foiz bilan keladi va t2_buyurtma.qqs_foiz ga yoziladi (0 — ongli «QQSsiz»). Berilmasa NULL qoladi.
-- 2. Stavka noma'lum bo'lsa qabulda qarz qatori miqdori bilan yoziladi, narxi va summasi NULL (12 ham, 0 ham emas), javobda QQS_NOMALUM ogohlantirishi.
-- 3. Stavkani keyin xaridor (procurement.write) shu amalning o'zi bilan bir marta aytadi: noma'lum turgan qarz qatorlari to'ladi. Kelishilgan stavka o'zgarmaydi, summasi yozilgan qarzga tegilmaydi.
-- 4. Tender g'olibining buyurtmasida sana aytilmagan bo'lsa muddat taklifdagi eng uzoq yetkazish kunidan olinadi (shart.oyna_manba = 'taklif'); biror qatorda kun yozilmagan bo'lsa — noma'lum.
-- YANGI (ichki): _t2_buyurtma_shart_muddat_v1, _t2_qarz_asos_qqs_toldir_v1.
-- JONLI TA'RIFGA YAMA (langar aynan bir marta, tanasi ko'chirilmagan): t2_buyurtma_yarat_v1, _t2_buyurtma_yarat_ichki, t2_buyurtmalar_v1, t2_buyurtma_qabul_yakunla_v1.
--   t2_buyurtma_qabul_yakunla_v1 ga oxirgi ixtiyoriy parametr qo'shildi (p_qqs_foiz), eski chaqiruvlar o'zgarishsiz ishlaydi. 20270303134000 dan oldin ham, keyin ham qo'llanadi.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_buyurtma_shart_muddat_v1(p_shart jsonb, p_qatorlar jsonb, p_taklif_id bigint) returns jsonb
language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$
  select case when p_taklif_id is null or jsonb_typeof(p_shart) <> 'object' or nullif(btrim(coalesce(p_shart->>'oyna_gacha', '')), '') is not null or q.kun is null then p_shart
    else p_shart || jsonb_build_object('oyna_gacha', to_char((now() at time zone 'Asia/Tashkent')::date + q.kun, 'YYYY-MM-DD'), 'oyna_manba', 'taklif') end
    from (select case when count(*) = count(nullif(x->>'muddat_kun', '')) then max(nullif(x->>'muddat_kun', '')::integer) end as kun from jsonb_array_elements(p_qatorlar) x) q
$function$;
comment on function public._t2_buyurtma_shart_muddat_v1(jsonb, jsonb, bigint) is 'Tender g''olibining buyurtmasi: yetkazish sanasi aytilmagan bo''lsa taklifdagi eng uzoq yetkazish kunidan. Ichki, STABLE.';

-- Qarz yozuvi moliyaniki: noma'lum turgan summani faqat shu funksiya to'ldiradi (qabul yakuni chaqiradi). Yozilgan summaga tegmaydi.
-- Bir qatorga bir necha yozuv bo'lsa (kirim va undan qaytarilgani) jami = qolgan miqdor x narx, tiyinigacha.
create or replace function public._t2_qarz_asos_qqs_toldir_v1(p_kompaniya_id bigint, p_buyurtma_id bigint, p_koef numeric, p_kim text) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_n integer;
begin
  with y as (
    select a.id, a.summa, q.narx, a.hajm, sum(a.hajm) over (partition by a.buyurtma_qator_id order by a.id) as jami
      from public.t2_qarz_asos a join public.t2_buyurtma_qator q on q.id = a.buyurtma_qator_id
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.tur = 'yetkazib_berish' and q.buyurtma_id = p_buyurtma_id and q.narx is not null)
  update public.t2_qarz_asos a set narx = public._t2_pul_yaxlit_v1(y.narx * p_koef),
      summa = public._t2_pul_yaxlit_v1(y.jami * y.narx * p_koef) - public._t2_pul_yaxlit_v1((y.jami - y.hajm) * y.narx * p_koef),
      versiya = a.versiya + 1, yangilandi = now(), kim = p_kim
    from y where a.id = y.id and y.summa is null and y.hajm is not null and p_koef is not null;
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
comment on function public._t2_qarz_asos_qqs_toldir_v1(bigint, bigint, numeric, text) is 'Buyurtma QQS stavkasi ma''lum bo''lgach summasi noma''lum qarz qatorlarini to''ldiradi. Ichki.';
revoke all on function public._t2_buyurtma_shart_muddat_v1(jsonb, jsonb, bigint) from public, anon, authenticated;
revoke all on function public._t2_qarz_asos_qqs_toldir_v1(bigint, bigint, numeric, text) from public, anon, authenticated;
grant execute on function public._t2_buyurtma_shart_muddat_v1(jsonb, jsonb, bigint) to service_role;
grant execute on function public._t2_qarz_asos_qqs_toldir_v1(bigint, bigint, numeric, text) to service_role;

do $yama$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    (1, 't2_buyurtma_yarat_v1', $a$v_tur text := p_tur; v_obyekt bigint := p_obyekt_id;$a$, $a$v_tur text := p_tur; v_obyekt bigint := p_obyekt_id; v_qqs numeric;$a$),
    (2, 't2_buyurtma_yarat_v1', $a$  v_qat := p_qatorlar;  if v_ij is null or v_ij = p_kompaniya_id then$a$, $a$  -- 20270304100000: kelishilgan QQS stavkasi (shart.qqs_foiz). Berilmasa noma'lum: 12 ham, 0 ham deb olinmaydi.
  if nullif(btrim(coalesce(p_shart->>'qqs_foiz', '')), '') is not null then
    if btrim(p_shart->>'qqs_foiz') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$' then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI'); end if;
    v_qqs := btrim(p_shart->>'qqs_foiz')::numeric;
  end if;
  v_qat := p_qatorlar;  if v_ij is null or v_ij = p_kompaniya_id then$a$),
    (3, 't2_buyurtma_yarat_v1', $a$p_shart, null, null, null);$a$, $a$p_shart - 'qqs_foiz', null, v_qqs, null);$a$),
    (4, '_t2_buyurtma_yarat_ichki', $a$p_yetkazish_narx, p_qqs, coalesce(p_shart, '{}'::jsonb), nullif($a$, $a$p_yetkazish_narx, p_qqs, public._t2_buyurtma_shart_muddat_v1(coalesce(p_shart, '{}'::jsonb), p_qatorlar, p_taklif_id), nullif($a$),
    (5, 't2_buyurtmalar_v1', $a$'qqs_foiz', b.qqs_foiz, 'versiya', b.versiya,$a$, $a$'qqs_foiz', b.qqs_foiz, 'muddat', b.shart->>'oyna_gacha', 'versiya', b.versiya,$a$),
    (6, 't2_buyurtma_qabul_yakunla_v1', $a$p_shartnoma_id bigint DEFAULT NULL::bigint)$a$, $a$p_shartnoma_id bigint DEFAULT NULL::bigint, p_qqs_foiz numeric DEFAULT NULL::numeric)$a$),
    (7, 't2_buyurtma_qabul_yakunla_v1', $a$  select nom into v_ijrochi from public.t2_kompaniya where id = v_b.ijrochi_kompaniya_id;$a$, $a$  -- 20270304100000: QQS stavkasi noma'lum buyurtmada uni keyin aytish mumkin (bir marta); kelishilgani o'zgartirilmaydi.
  if p_qqs_foiz is not null and v_b.qqs_foiz is null then
    perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'xarid_yoz');
    if p_qqs_foiz < 0 or p_qqs_foiz >= 100 or p_qqs_foiz <> round(p_qqs_foiz, 2) then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI'); end if;
    update public.t2_buyurtma set qqs_foiz = p_qqs_foiz, versiya = versiya + 1, yangilandi = now() where id = v_b.id returning * into v_b;
    perform public.t2_audit_yoz(p_kompaniya_id, 'buyurtma_qqs_belgilandi', 'taminot', v_b.obyekt_id, 'buyurtma #' || v_b.id::text || ': QQS ' || v_b.qqs_foiz::text || ' %', v_kim, null);
  elsif p_qqs_foiz is not null and p_qqs_foiz <> v_b.qqs_foiz then
    return jsonb_build_object('ok', false, 'code', 'QQS_KELISHILGAN', 'qqs_foiz', v_b.qqs_foiz);
  end if;
  select nom into v_ijrochi from public.t2_kompaniya where id = v_b.ijrochi_kompaniya_id;$a$),
    (8, 't2_buyurtma_qabul_yakunla_v1', $a$v_k := 1 + coalesce(v_b.qqs_foiz, 12) / 100;$a$, $a$v_k := 1 + v_b.qqs_foiz / 100;$a$),
    (9, 't2_buyurtma_qabul_yakunla_v1', $a$  if v_qarz_kutilmoqda > 0 then v_ogoh :=$a$, $a$  if v_b.qqs_foiz is not null then perform public._t2_qarz_asos_qqs_toldir_v1(p_kompaniya_id, v_b.id, v_k, v_kim);
  elsif jsonb_array_length(v_mq) > 0 then v_ogoh := array_append(v_ogoh, 'QQS_NOMALUM'::text); end if;
  if v_qarz_kutilmoqda > 0 then v_ogoh :=$a$)
  ) as t(n, fn, eski, yangi) order by n loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.yangi in d) > 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270304100000: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
    -- Yangi parametrli nusxa yaratildi: eskisi olinadi, PostgREST bitta nusxani ko'rsin.
    if r.n = 6 then drop function public.t2_buyurtma_qabul_yakunla_v1(bigint, bigint, uuid, bigint, bigint); end if;
  end loop;
end $yama$;
revoke all on function public.t2_buyurtma_qabul_yakunla_v1(bigint, bigint, uuid, bigint, bigint, numeric) from public, anon, authenticated;
grant execute on function public.t2_buyurtma_qabul_yakunla_v1(bigint, bigint, uuid, bigint, bigint, numeric) to service_role;
notify pgrst, 'reload schema';
commit;
