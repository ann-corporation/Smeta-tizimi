-- Rollback: yangi funksiyalar olinadi, t2_ombor_prixod_v3 (20270201000200) va t2_ombor_narx_qoy_v1 (20270107000100) asl holiga qaytadi.
-- Yozilgan narx va kuzatuvlar SAQLANADI. Gateway 404 olsa «hali yoqilmagan» deydi.
begin;
drop function if exists public.t2_haqiqiy_narx_yoz_v1(bigint, bigint, uuid, jsonb, jsonb);
drop function if exists public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint);
create or replace function public.t2_ombor_prixod_v3(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_postavshik text, p_tur text, p_izoh text, p_sf text,
  p_narx numeric, p_nds_holati text, p_narx_xom numeric, p_operation_id uuid,
  p_ishonch text default 'kuzatilgan'
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
  v_nds text := coalesce(nullif(pg_catalog.btrim(p_nds_holati), ''), 'nomalum');
  v_sana date := coalesce(p_sana, (pg_catalog.now() at time zone 'Asia/Tashkent')::date);
  v_res jsonb; v_k jsonb; v_hid bigint; v_xom numeric;
begin
  -- ishonch: faqat 'kuzatilgan' (kuzatilgan qiymat) yoki 'taxminiy' (QQS siz qiymat HISOBLANGAN — kuzatilmagan). 'tasdiqlangan' bu yerdan berilmaydi (hujjat + inson kerak).
  if v_nds not in ('nds_siz', 'nds_bilan', 'nomalum') or coalesce(p_ishonch, 'kuzatilgan') not in ('kuzatilgan', 'taxminiy') then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if p_narx is not null then
    if p_narx <= 0 or p_narx > 1000000000000 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
    if v_nds = 'nds_bilan' then
      -- QQS siz narxni chaqiruvchi beradi; bu yerda QQS HISOBLANMAYDI (F1 NARX_XOM_REQUIRED bilan bir xil qoida; prixod yozilmasdan oldin rad).
      if p_narx_xom is null or p_narx_xom < p_narx or p_narx_xom > 1000000000000 then
        return pg_catalog.jsonb_build_object('ok', false, 'code', 'NARX_XOM_REQUIRED');
      end if;
      v_xom := p_narx_xom;
    end if;
  end if;

  v_res := public.t2_ombor_yozuv_v2(p_actor_id, p_kompaniya_id, p_sklad_id, 'prixod', p_nomi, p_birligi, p_miqdor, v_sana,
    p_postavshik, p_tur, p_izoh, p_sf, null, null, p_operation_id, false,
    case when v_nds = 'nomalum' then null else p_narx end);   -- QQS holati noma'lum bo'lsa harakat.narx NULL (QQS siz deb da'vo qilinmaydi)
  if coalesce((v_res ->> 'ok')::boolean, false) is not true or p_narx is null then
    return v_res || pg_catalog.jsonb_build_object('kuzatuv', null);
  end if;

  v_hid := (v_res ->> 'harakat_id')::bigint;
  begin
    v_k := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id,
      pg_catalog.md5('narx_kuzatuv_prixod:' || p_operation_id::text)::uuid,
      null, p_nomi, p_birligi, 'МАТ', null, v_sana, p_narx, v_nds, v_xom, 'prixod', v_hid,
      pg_catalog.jsonb_build_object('sklad_id', p_sklad_id, 'postavshik', nullif(pg_catalog.btrim(coalesce(p_postavshik, '')), '')),
      coalesce(p_ishonch, 'kuzatilgan'), null);
  exception when others then
    v_k := pg_catalog.jsonb_build_object('ok', false, 'code', 'KUZATUV_XATO');   -- savepoint: faqat kuzatuv qaytadi, prixod saqlanadi
  end;
  return v_res || pg_catalog.jsonb_build_object('kuzatuv', pg_catalog.jsonb_build_object(
    'ok', coalesce((v_k ->> 'ok')::boolean, false), 'id', v_k -> 'id', 'takror', v_k -> 'takror', 'code', v_k -> 'code'));
end $function$;

CREATE OR REPLACE FUNCTION public.t2_ombor_narx_qoy_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_harakat_id bigint, p_narx numeric
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_k text; v_h public.t2_sklad_harakat%ROWTYPE;
BEGIN
  IF p_harakat_id IS NULL OR p_narx IS NULL OR p_narx <= 0 OR p_narx > 1000000000000 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  END IF;
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  IF v_k <> 'OK' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', v_k); END IF;
  SELECT h.* INTO v_h FROM public.t2_sklad_harakat h
   WHERE h.id = p_harakat_id AND h.kompaniya_id = p_kompaniya_id AND h.c11_sklad_id = p_sklad_id AND h.holat = 'faol';
  IF NOT FOUND OR v_h.operatsiya <> 'prixod' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND'); END IF;
  INSERT INTO public.t2_ombor_narx_keyin (kompaniya_id, harakat_id, narx, kim)
  VALUES (p_kompaniya_id, p_harakat_id, p_narx, 'actor:' || p_actor_id::text)
  ON CONFLICT (kompaniya_id, harakat_id) DO UPDATE SET narx = EXCLUDED.narx, kim = EXCLUDED.kim, yangilandi = pg_catalog.now();
  PERFORM public.t2_audit_yoz(p_kompaniya_id, 'ombor_narx_qoyildi', 'sklad', NULL::bigint,
    pg_catalog.format('sklad_id=%s; harakat_id=%s; narx=%s', p_sklad_id, p_harakat_id, p_narx), 'actor:' || p_actor_id::text, NULL);
  RETURN pg_catalog.jsonb_build_object('ok', true, 'harakat_id', p_harakat_id, 'narx', p_narx);
END
$function$;

drop function if exists public._t2_haqiqiy_narx_kirim_v1(bigint, bigint, uuid, bigint, numeric, text, numeric, text, jsonb, text);
drop function if exists public._t2_ombor_narx_keyin_yoz_v1(bigint, bigint, bigint, numeric);
drop index if exists public.t2_narx_kuzatuv_prixod_bitta_uq;
commit;
