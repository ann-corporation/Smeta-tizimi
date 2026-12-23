-- T2 YUK-TAKSI — 3-bosqich: reysning yakuni (docs/YUK_TAKSI.md). ADDITIVE: faqat 3 ta yangi funksiya, jadval/ustun/trigger yo'q.
--   t2_yb_p4_yakun_v1       — bitta reys: qadam vaqtlari, yuklash/yetkazish fotolari ro'yxati; yuk egasiga narx, obyekt, omborga kirim va xarajat holati.
--   t2_yb_p4_dalil_ol_v1    — foto R2 kaliti (faqat shlyuz uchun; ruxsat bron bo'yicha).
--   t2_yb_p4_xarajat_yoz_v1 — reys narxini obyekt xarajatiga yozish: FAQAT mavjud t2_xarajat_kirit_v1 (financial.write; МАШ, QQS siz — t2_tr_xarajat_otkaz_v1 bilan bir xil).
-- Pul arifmetikasi YO'Q: summa t2_yb_bron.narx_qqs_siz dan o'zgarishsiz. Bir reys — bitta xarajat (deterministik operation_id). Hujjat raqami: ЮТ-<bron>.
-- Hamma funksiya faqat service_role. Rollback: .rollback.sql. BEGIN/COMMIT yo'q (qo'llovchi o'raydi).
set local statement_timeout = '120s';

create or replace function public.t2_yb_p4_yakun_v1(p_actor_id bigint, p_bron_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; y public.t2_yb_yuk; v_rol text; v_oid bigint; v_pul jsonb; v_x record; v_bh text; v_yn boolean := false; v_egasi boolean;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into b from public.t2_yb_bron where id = p_bron_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  select * into y from public.t2_yb_yuk where id = b.yuk_id;
  v_egasi := coalesce(public.t2_permission_allowed_v2(y.kompaniya_id, p_actor_id, 'procurement.read'), false);
  if v_egasi then
    v_oid := coalesce(
      (select bu.obyekt_id from public.t2_buyurtma bu where bu.id = y.buyurtma_id and bu.kompaniya_id = y.kompaniya_id),
      (select z.obyekt_id from public.t2_erp_taminot z where z.id = y.zayavka_id and z.kompaniya_id = y.kompaniya_id));
    select bu.holat, coalesce(bu.yetkazish_narx, 0) > 0 into v_bh, v_yn from public.t2_buyurtma bu where bu.id = y.buyurtma_id and bu.kompaniya_id = y.kompaniya_id;
    select x.id, x.holat into v_x from public.t2_xarajat x
      where x.operation_id = md5('yb-reys-xarajat:' || b.id)::uuid and x.kompaniya_id = y.kompaniya_id;
    v_pul := jsonb_build_object('kompaniya_id', y.kompaniya_id, 'narx_qqs_siz', b.narx_qqs_siz, 'qqs_foiz', b.qqs_foiz,
      'obyekt', (select jsonb_build_object('id', o.id, 'nom', o.nom) from public.t2_obyekt o where o.id = v_oid and o.kompaniya_id = y.kompaniya_id),
      'xarajat', case when v_x.id is null then null else jsonb_build_object('id', v_x.id, 'bekor', coalesce(v_x.holat = 'bekor', false)) end,
      'yoza_oladi', coalesce(public.t2_permission_allowed_v2(y.kompaniya_id, p_actor_id, 'financial.write'), false),
      'buyurtma_id', y.buyurtma_id, 'buyurtma_holat', v_bh, 'yetkazish_narx_bor', coalesce(v_yn, false));
  end if;
  return jsonb_build_object('ok', true, 'mening_rolim', v_rol, 'bron_id', b.id, 'holat', b.holat, 'qadam', b.qadam,
    'vaqtlar', jsonb_build_object('qabul', b.yaratildi, 'keldi', b.keldi_vaqt, 'yuklandi', b.yuklandi_vaqt, 'yetkazildi', b.yetkazildi_vaqt),
    'dalillar', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tur', d.tur, 'yaratildi', d.yaratildi) order by d.id)
      from public.t2_yb_dalil d where d.bron_id = b.id and d.tur in ('yuklash', 'yetkazish') and d.r2_kalit is not null), '[]'::jsonb),
    'pul', v_pul);
end $$;

create or replace function public.t2_yb_p4_dalil_ol_v1(p_actor_id bigint, p_dalil_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; v_kalit text; v_bron bigint;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select d.r2_kalit, d.bron_id into v_kalit, v_bron from public.t2_yb_dalil d where d.id = p_dalil_id;
  select * into b from public.t2_yb_bron where id = v_bron;
  -- Ruxsatsiz aktorga foto borligi ham bildirilmaydi.
  if v_kalit is null or b.id is null or public._t2_yb_reys_rol_v1(b, p_actor_id) is null then return jsonb_build_object('ok', false, 'code', 'DALIL_TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'r2_kalit', v_kalit);
end $$;

create or replace function public.t2_yb_p4_xarajat_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; y public.t2_yb_yuk; v_oid bigint; v_res jsonb; v_yn boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  -- Bron qulfi: bir vaqtdagi ikki bosish bitta xarajat beradi.
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  select * into y from public.t2_yb_yuk where id = b.yuk_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat not in ('yetkazildi', 'yopildi') then return jsonb_build_object('ok', false, 'code', 'YETKAZILMAGAN'); end if;
  if b.narx_qqs_siz is null or b.narx_qqs_siz <= 0 then return jsonb_build_object('ok', false, 'code', 'NARX_YOQ'); end if;
  v_oid := coalesce(
    (select bu.obyekt_id from public.t2_buyurtma bu where bu.id = y.buyurtma_id and bu.kompaniya_id = p_kompaniya_id),
    (select z.obyekt_id from public.t2_erp_taminot z where z.id = y.zayavka_id and z.kompaniya_id = p_kompaniya_id));
  if v_oid is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  -- Transport ikki marta olinmaydi: yetkazuvchi buyurtmasida yetkazish narxi bo'lsa — ochiq tasdiq kerak.
  select coalesce(bu.yetkazish_narx, 0) > 0 into v_yn from public.t2_buyurtma bu where bu.id = y.buyurtma_id and bu.kompaniya_id = p_kompaniya_id;
  if coalesce(v_yn, false) and coalesce(p_data ->> 'tasdiq_yetkazish', '') <> 'true' then return jsonb_build_object('ok', false, 'code', 'YETKAZISH_NARXI_BOR'); end if;
  v_res := public.t2_xarajat_kirit_v1(p_kompaniya_id, p_actor_id, v_oid, null,
    (coalesce(b.yetkazildi_vaqt, now()) at time zone 'Asia/Tashkent')::date, 'МАШ', b.narx_qqs_siz,
    'ЮТ-' || b.id, 'Yuk tashish reysi ЮТ-' || b.id || ': ' || left(coalesce(y.nom, ''), 200) || ' (QQS siz)', md5('yb-reys-xarajat:' || b.id)::uuid);
  return v_res;
end $$;

do $g$ declare f text; begin
  foreach f in array array['public.t2_yb_p4_yakun_v1(bigint,bigint)', 'public.t2_yb_p4_dalil_ol_v1(bigint,bigint)', 'public.t2_yb_p4_xarajat_yoz_v1(bigint,bigint,uuid,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $g$;
