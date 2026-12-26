-- 20270301190000 ni qaytarish: chiqim va tuzat avvalgi ta'riflariga, yangi funksiyalar olib tashlanadi. Yozilgan satrlarga tegilmaydi.
CREATE OR REPLACE FUNCTION public.t2_ombor_chiqim_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_qabul_qiluvchi text, p_qabul_turi text, p_obyekt_id bigint, p_izoh text, p_operation_id uuid, p_manfiy_ruxsat boolean DEFAULT false
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT public.t2_ombor_yozuv_v1(p_actor_id, p_kompaniya_id, p_sklad_id, 'rasxod', p_nomi, p_birligi, p_miqdor, p_sana,
    p_qabul_qiluvchi, NULL, p_izoh, NULL, p_obyekt_id, p_qabul_turi, p_operation_id, p_manfiy_ruxsat);
$function$;

CREATE OR REPLACE FUNCTION public.t2_ombor_tuzat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_harakat_id bigint, p_yangi jsonb, p_sabab text, p_operation_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_k text; o public.t2_sklad_harakat%ROWTYPE; v_y jsonb := coalesce(p_yangi, '{}'::jsonb); v_sabab text := nullif(pg_catalog.btrim(coalesce(p_sabab,'')), '');
  v_mavjud bigint; v_manba text; v_nomi text; v_birligi text; v_miqdor numeric; v_sana date; v_kont text; v_izoh text; v_qold numeric;
  v_teskari bigint; v_yangi bigint; v_hash text; v_yangimi boolean; v_pre numeric;
BEGIN
  IF p_harakat_id IS NULL OR p_operation_id IS NULL OR v_sabab IS NULL OR pg_catalog.length(v_sabab) > 500
     OR pg_catalog.jsonb_typeof(v_y) <> 'object' THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'REQUIRED_FIELD');
  END IF;
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  IF v_k <> 'OK' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', v_k); END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ombor:' || p_kompaniya_id::text || ':' || p_sklad_id::text, 0));
  SELECT h.id INTO v_mavjud FROM public.t2_sklad_harakat h
   WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_operation_id = p_operation_id AND h.manba = 'ombor_tuzat_storno_v1' LIMIT 1;
  IF FOUND THEN RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', true, 'teskari_id', v_mavjud); END IF;
  SELECT h.* INTO o FROM public.t2_sklad_harakat h
   WHERE h.id = p_harakat_id AND h.kompaniya_id = p_kompaniya_id AND h.c11_sklad_id = p_sklad_id AND h.holat = 'faol';
  IF NOT FOUND THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND'); END IF;
  IF o.manba NOT IN ('ombor_prixod_v1', 'ombor_chiqim_v1', 'ombor_prixod_sinxron_v1', 'c11_warehouse_receipt_v1') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_CORRECTABLE', 'manba', o.manba);
  END IF;
  IF EXISTS (SELECT 1 FROM public.t2_sklad_harakat r WHERE r.kompaniya_id = p_kompaniya_id AND r.c11_juft_id = o.id AND r.manba = 'ombor_tuzat_storno_v1')
     OR EXISTS (SELECT 1 FROM public.t2_sklad_harakat r WHERE r.kompaniya_id = p_kompaniya_id AND r.c11_storno_of_id = o.id) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'ALREADY_REVERSED');
  END IF;
  v_yangimi := v_y <> '{}'::jsonb;
  v_nomi := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'nomi','')), ''), o.nomi);
  v_birligi := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'birligi','')), ''), o.birligi);
  v_kont := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'kontragent','')), ''), CASE o.operatsiya WHEN 'prixod' THEN o.postavshik ELSE o.qabul_qiluvchi END);
  v_izoh := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'izoh','')), ''), o.izoh);
  BEGIN
    v_miqdor := coalesce(nullif(v_y->>'miqdor','')::numeric, o.obyomi);
    v_sana := coalesce(nullif(v_y->>'sana','')::date, o.sana);
  EXCEPTION WHEN OTHERS THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); END;
  IF v_miqdor <= 0 OR v_miqdor > 1000000000 OR pg_catalog.length(v_nomi) > 500 OR pg_catalog.length(v_birligi) > 100 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  END IF;
  v_pre := public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, p_sklad_id, o.nomi, o.birligi);
  -- Teskari yozuv: asl yozuvning ta'sirini bekor qiladi (qarama-qarshi yo'nalish).
  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_object(
    'a', p_actor_id, 'h', p_harakat_id, 'y', v_y, 's', v_sabab)::text, 'UTF8')), 'hex');
  INSERT INTO public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, postavshik, qabul_qiluvchi, izoh,
      holat, manba, kim, c11_sklad_id, c11_operation_id, c11_request_hash, c11_actor_id, c11_juft_id, c11_manba_turi)
  VALUES (p_kompaniya_id, NULL, CASE o.operatsiya WHEN 'prixod' THEN 'rasxod' ELSE 'prixod' END, 'mat', o.sana, o.nomi, o.birligi, o.obyomi,
      NULL, NULL, 'Tuzatish #' || o.id::text || ': ' || v_sabab, 'faol', 'ombor_tuzat_storno_v1', 'actor:' || p_actor_id::text,
      p_sklad_id, p_operation_id, v_hash, p_actor_id, o.id, o.c11_manba_turi)
  RETURNING id INTO v_teskari;
  IF v_yangimi THEN
    INSERT INTO public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, postavshik, qabul_qiluvchi, qabul_turi, izoh,
        holat, manba, kim, c11_sklad_id, c11_operation_id, c11_request_hash, c11_actor_id, c11_juft_id, c11_manba_turi, c11_sf_tasdiq, c11_hedef_obyekt_id)
    VALUES (p_kompaniya_id, NULL, o.operatsiya, 'mat', v_sana, v_nomi, v_birligi, v_miqdor,
        CASE o.operatsiya WHEN 'prixod' THEN v_kont END, CASE o.operatsiya WHEN 'rasxod' THEN v_kont END, o.qabul_turi, v_izoh, 'faol',
        CASE o.operatsiya WHEN 'prixod' THEN 'ombor_prixod_v1' ELSE 'ombor_chiqim_v1' END, 'actor:' || p_actor_id::text,
        p_sklad_id, p_operation_id, v_hash, p_actor_id, o.id, o.c11_manba_turi, o.c11_sf_tasdiq, o.c11_hedef_obyekt_id)
    RETURNING id INTO v_yangi;
  END IF;
  -- Natijada ostatka manfiyga tushmasin (tuzatishdan oldin ham manfiy bo'lsa — yomonlashmasligi yetarli).
  v_qold := public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, p_sklad_id, o.nomi, o.birligi);
  IF v_qold < 0 AND v_qold < v_pre THEN
    RAISE EXCEPTION 'QOLDIQ_YETMAYDI' USING errcode = 'P0001', detail = v_qold::text;
  END IF;
  PERFORM public.t2_audit_yoz(p_kompaniya_id, 'ombor_tuzatildi', 'sklad', NULL::bigint,
    pg_catalog.format('sklad_id=' || p_sklad_id::text || '; ' || 'harakat_id=%s; teskari=%s; yangi=%s; sabab=%s; operation_id=%s', o.id, v_teskari, coalesce(v_yangi::text, '-'), v_sabab, p_operation_id),
    'actor:' || p_actor_id::text, NULL);
  RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', false, 'teskari_id', v_teskari, 'yangi_id', v_yangi, 'qoldiq_keyin', v_qold);
EXCEPTION WHEN SQLSTATE 'P0001' THEN
  IF SQLERRM = 'QOLDIQ_YETMAYDI' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI'); END IF;
  RAISE;
END
$function$;

DROP FUNCTION IF EXISTS public._t2_ombor_obyektga_tuzat_v1(bigint,bigint,bigint,bigint,jsonb,text,uuid);
DROP FUNCTION IF EXISTS public.t2_ombor_obyektga_yoz_v1(bigint,bigint,bigint,text,text,numeric,date,text,text,bigint,text,uuid,boolean);

NOTIFY pgrst, 'reload schema';
