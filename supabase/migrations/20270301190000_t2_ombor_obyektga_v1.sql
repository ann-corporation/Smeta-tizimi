-- T2-OMBOR-OBYEKTGA v1 (egasi tasdiqlagan, 2026-12-26): markaziy ombordan obyekt ko'rsatib «Chiqim» = KO'CHIRISH.
-- Bitta operatsiya: markazda chiqim VA obyekt qoldig'ida kirim (mavjud «berdim» yo'li, bir xil manbalar — M-29, ta'minot nazorati va
-- tannarx uni allaqachon to'g'ri sanaydi). Obyektsiz chiqim o'zgarmaydi. Eski yozuvlar QAYTA YOZILMAYDI. M-29 (ishga sarf) alohida
-- keyingi qadam, arifmetikasi o'zgarmaydi. Jadval/ustun o'zgarmaydi. begin/commit YO'Q. QO'LLANMAGAN.

DO $pre$
BEGIN
  IF to_regprocedure('public.t2_ombor_yozuv_v1(bigint,bigint,bigint,text,text,text,numeric,date,text,text,text,text,bigint,text,uuid,boolean)') IS NULL
     OR to_regprocedure('public.t2_ombor_tuzat_v1(bigint,bigint,bigint,bigint,jsonb,text,uuid)') IS NULL
     OR to_regprocedure('public.t2_skladga_yozish(bigint,text,bigint,text,date,text,text,numeric,text,text,text,text,uuid,text,text)') IS NULL THEN
    RAISE EXCEPTION 'T2-OMBOR-OBYEKTGA prerequisites missing (20270101000000, t2_skladga_yozish/15)';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.t2_ombor_obyektga_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_qabul_qiluvchi text, p_qabul_turi text, p_obyekt_id bigint, p_izoh text, p_operation_id uuid, p_manfiy_ruxsat boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_k text; v_nomi text := nullif(pg_catalog.btrim(coalesce(p_nomi,'')), ''); v_birligi text := nullif(pg_catalog.btrim(coalesce(p_birligi,'')), '');
  v_sana date := coalesce(p_sana, (pg_catalog.now() AT TIME ZONE 'Asia/Tashkent')::date);
  v_qabul text := nullif(pg_catalog.btrim(coalesce(p_qabul_qiluvchi,'')), ''); v_izoh text := nullif(pg_catalog.btrim(coalesce(p_izoh,'')), '');
  v_hash text; v_mavjud public.t2_sklad_harakat%ROWTYPE; v_qoldiq numeric; v_r jsonb; v_obyekt bigint; v_markaz bigint;
BEGIN
  IF p_operation_id IS NULL OR p_obyekt_id IS NULL OR v_nomi IS NULL OR v_birligi IS NULL OR p_miqdor IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'REQUIRED_FIELD');
  END IF;
  IF p_miqdor <= 0 OR p_miqdor > 1000000000 OR pg_catalog.length(v_nomi) > 500 OR pg_catalog.length(v_birligi) > 100
     OR pg_catalog.length(coalesce(v_qabul,'')) > 500 OR pg_catalog.length(coalesce(v_izoh,'')) > 1000 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  END IF;
  IF v_sana > (pg_catalog.now() AT TIME ZONE 'Asia/Tashkent')::date + 1 THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); END IF;
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  IF v_k <> 'OK' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', v_k); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.t2_obyekt o WHERE o.id = p_obyekt_id AND o.kompaniya_id = p_kompaniya_id) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OBJECT_SCOPE_MISMATCH');
  END IF;
  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_object(
    'a', p_actor_id, 'k', p_kompaniya_id, 's', p_sklad_id, 'o', 'obyektga', 'n', v_nomi, 'b', v_birligi, 'm', p_miqdor::text, 'd', v_sana,
    'c', v_qabul, 'i', v_izoh, 'y', p_obyekt_id, 'q', p_qabul_turi)::text, 'UTF8')), 'hex');
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('c11-warehouse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ombor:' || p_kompaniya_id::text || ':' || p_sklad_id::text, 0));
  SELECT h.* INTO v_mavjud FROM public.t2_sklad_harakat h
   WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_operation_id = p_operation_id ORDER BY h.id LIMIT 1;
  IF FOUND THEN
    -- Migratsiyadan OLDIN yozilgan chiqimning qayta yuborilishi: o'sha yozuv qaytadi, yangi ko'chirish yaratilmaydi.
    IF v_mavjud.manba = 'ombor_chiqim_v1' THEN
      RETURN public.t2_ombor_yozuv_v1(p_actor_id, p_kompaniya_id, p_sklad_id, 'rasxod', p_nomi, p_birligi, p_miqdor, p_sana,
        p_qabul_qiluvchi, NULL, p_izoh, NULL, p_obyekt_id, p_qabul_turi, p_operation_id, p_manfiy_ruxsat);
    END IF;
    IF v_mavjud.manba <> 'c11_warehouse_berdim_v1' OR v_mavjud.c11_request_hash IS DISTINCT FROM v_hash THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT');
    END IF;
    RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', true, 'kochirildi', true, 'harakat_id', v_mavjud.id, 'obyekt_harakat_id', v_mavjud.c11_juft_id);
  END IF;
  v_qoldiq := public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, p_sklad_id, v_nomi, v_birligi);
  IF v_qoldiq - p_miqdor < 0 AND NOT coalesce(p_manfiy_ruxsat, false) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'qoldiq', v_qoldiq, 'so_ralgan', p_miqdor);
  END IF;
  -- Obyekt tomoni: mavjud yagona yo'l (t2_sklad_qoldiq + t2_sklad_harakat); M-29 shu qoldiqdan yechadi.
  v_r := public.t2_skladga_yozish(p_kompaniya_id, 'prixod', p_obyekt_id, 'mat', v_sana, v_nomi, v_birligi, p_miqdor,
           'Markaziy ombor #' || p_sklad_id::text, v_qabul, 'markaziy_ombor',
           pg_catalog.left('BERDIM markaziy ombor #' || p_sklad_id::text || coalesce(': ' || v_izoh, ''), 1000),
           pg_catalog.md5('ombor_obyektga:' || p_kompaniya_id::text || ':' || p_operation_id::text)::uuid,
           'c11_berdim_obyekt_v1', 'actor:' || p_actor_id::text);
  IF coalesce(v_r->>'ok','false') <> 'true' THEN
    RAISE EXCEPTION 'BERDIM_OBYEKT_YOZISH_RAD: %', v_r::text USING errcode = 'P0001';
  END IF;
  v_obyekt := (v_r->>'harakat_id')::bigint;
  INSERT INTO public.t2_sklad_harakat (
    kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, qabul_qiluvchi, qabul_turi, izoh, holat, operation_id, manba, kim,
    c11_sklad_id, c11_operation_id, c11_request_hash, c11_actor_id, c11_hedef_obyekt_id, c11_juft_id
  ) VALUES (
    p_kompaniya_id, NULL, 'rasxod', 'mat', v_sana, v_nomi, v_birligi, p_miqdor, v_qabul,
    coalesce(nullif(pg_catalog.btrim(coalesce(p_qabul_turi,'')), ''), 'obyekt'), v_izoh, 'faol',
    pg_catalog.md5('ombor_obyektga_markaz:' || p_kompaniya_id::text || ':' || p_operation_id::text)::uuid,
    'c11_warehouse_berdim_v1', 'actor:' || p_actor_id::text,
    p_sklad_id, p_operation_id, v_hash, p_actor_id, p_obyekt_id, v_obyekt
  ) RETURNING id INTO v_markaz;
  PERFORM public.t2_audit_yoz(p_kompaniya_id, 'ombor_obyektga_berildi', 'sklad', p_obyekt_id,
    pg_catalog.format('sklad_id=%s; markaz=%s; obyekt_harakat=%s; miqdor=%s; operation_id=%s', p_sklad_id, v_markaz, v_obyekt, p_miqdor, p_operation_id),
    'actor:' || p_actor_id::text, NULL);
  RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', false, 'kochirildi', true, 'harakat_id', v_markaz,
    'obyekt_harakat_id', v_obyekt, 'qoldiq_keyin', v_qoldiq - p_miqdor);
END
$function$;

-- Juft teskari: faqat t2_ombor_tuzat_v1 ichidan (ruxsat va ombor qulfi o'sha yerda olingan). p_yangi bo'sh - faqat bekor.
CREATE OR REPLACE FUNCTION public._t2_ombor_obyektga_tuzat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_harakat_id bigint, p_yangi jsonb, p_sabab text, p_operation_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  o public.t2_sklad_harakat%ROWTYPE; j public.t2_sklad_harakat%ROWTYPE; v_y jsonb := coalesce(p_yangi, '{}'::jsonb);
  v_nomi text; v_birligi text; v_miqdor numeric; v_sana date; v_qabul text; v_izoh text; v_bor numeric; v_kerak numeric;
  v_teskari bigint; v_r jsonb;
BEGIN
  SELECT h.* INTO o FROM public.t2_sklad_harakat h
   WHERE h.id = p_harakat_id AND h.kompaniya_id = p_kompaniya_id AND h.c11_sklad_id = p_sklad_id AND h.manba = 'c11_warehouse_berdim_v1';
  IF NOT FOUND THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND'); END IF;
  IF EXISTS (SELECT 1 FROM public.t2_sklad_harakat r WHERE r.kompaniya_id = p_kompaniya_id AND r.c11_juft_id = o.id AND r.manba = 'ombor_tuzat_storno_v1') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'ALREADY_REVERSED');
  END IF;
  SELECT h.* INTO j FROM public.t2_sklad_harakat h
   WHERE h.id = o.c11_juft_id AND h.kompaniya_id = p_kompaniya_id AND h.obyekt_id = o.c11_hedef_obyekt_id FOR UPDATE;
  IF NOT FOUND OR coalesce(j.holat, 'faol') <> 'faol' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'JUFT_TOPILMADI'); END IF;
  v_nomi := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'nomi','')), ''), o.nomi);
  v_birligi := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'birligi','')), ''), o.birligi);
  v_qabul := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'kontragent','')), ''), o.qabul_qiluvchi);
  v_izoh := coalesce(nullif(pg_catalog.btrim(coalesce(v_y->>'izoh','')), ''), o.izoh);
  BEGIN
    v_miqdor := coalesce(nullif(v_y->>'miqdor','')::numeric, o.obyomi);
    v_sana := coalesce(nullif(v_y->>'sana','')::date, o.sana);
  EXCEPTION WHEN OTHERS THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); END;
  -- Obyektda ishlatib bo'lingan mol orqaga olinmaydi: qoldiq manfiyga tushmaydi.
  SELECT q.qoldiq INTO v_bor FROM public.t2_sklad_qoldiq q WHERE q.obyekt_id = j.obyekt_id AND q.nomi = j.nomi FOR UPDATE;
  v_kerak := j.obyomi - CASE WHEN v_y <> '{}'::jsonb AND v_nomi = j.nomi THEN v_miqdor ELSE 0 END;
  IF v_kerak > 0 AND coalesce(v_bor, 0) < v_kerak THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OBYEKT_QOLDIQ_YETMAYDI', 'qoldiq', coalesce(v_bor, 0));
  END IF;
  -- Obyekt tomoni: o'chirilmaydi — 'bekor' + qoldiqdan ayiriladi (sarf sifatida yozilmaydi, M-29 ga kirmaydi).
  UPDATE public.t2_sklad_qoldiq SET qoldiq = qoldiq - j.obyomi, oxirgi_harakat = pg_catalog.now() WHERE obyekt_id = j.obyekt_id AND nomi = j.nomi;
  UPDATE public.t2_sklad_harakat SET holat = 'bekor', izoh = pg_catalog.left(coalesce(izoh, '') || ' | Tuzatish: ' || p_sabab, 1000) WHERE id = j.id;
  -- Markaz tomoni: mavjud teskari yozuv shakli.
  INSERT INTO public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, izoh,
      holat, manba, kim, c11_sklad_id, c11_operation_id, c11_request_hash, c11_actor_id, c11_juft_id)
  VALUES (p_kompaniya_id, NULL, 'prixod', 'mat', o.sana, o.nomi, o.birligi, o.obyomi, 'Tuzatish #' || o.id::text || ': ' || p_sabab,
      'faol', 'ombor_tuzat_storno_v1', 'actor:' || p_actor_id::text, p_sklad_id, p_operation_id,
      pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_object('a', p_actor_id, 'h', p_harakat_id, 'y', v_y, 's', p_sabab)::text, 'UTF8')), 'hex'),
      p_actor_id, o.id)
  RETURNING id INTO v_teskari;
  IF v_y <> '{}'::jsonb THEN
    v_r := public.t2_ombor_obyektga_yoz_v1(p_actor_id, p_kompaniya_id, p_sklad_id, v_nomi, v_birligi, v_miqdor, v_sana, v_qabul, o.qabul_turi,
             o.c11_hedef_obyekt_id, v_izoh, pg_catalog.md5('ombor_obyektga_tuzat:' || p_operation_id::text)::uuid, false);
    IF coalesce(v_r->>'ok','false') <> 'true' THEN
      RAISE EXCEPTION '%', coalesce(v_r->>'code', 'INVALID_INPUT') USING errcode = 'P0001';  -- butun blok qaytadi
    END IF;
  END IF;
  PERFORM public.t2_audit_yoz(p_kompaniya_id, 'ombor_obyektga_tuzatildi', 'sklad', o.c11_hedef_obyekt_id,
    pg_catalog.format('sklad_id=%s; harakat_id=%s; teskari=%s; yangi=%s; sabab=%s; operation_id=%s', p_sklad_id, o.id, v_teskari, coalesce(v_r->>'harakat_id', '-'), p_sabab, p_operation_id),
    'actor:' || p_actor_id::text, NULL);
  RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', false, 'teskari_id', v_teskari, 'yangi_id', (v_r->>'harakat_id')::bigint,
    'qoldiq_keyin', public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, p_sklad_id, o.nomi, o.birligi));
EXCEPTION WHEN SQLSTATE 'P0001' THEN
  RETURN pg_catalog.jsonb_build_object('ok', false, 'code', SQLERRM);
END
$function$;

-- Obyekt ko'rsatilmagan chiqim - o'zgarishsiz; obyektli chiqim - ko'chirish.
CREATE OR REPLACE FUNCTION public.t2_ombor_chiqim_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_qabul_qiluvchi text, p_qabul_turi text, p_obyekt_id bigint, p_izoh text, p_operation_id uuid, p_manfiy_ruxsat boolean DEFAULT false
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT CASE WHEN p_obyekt_id IS NULL
    THEN public.t2_ombor_yozuv_v1(p_actor_id, p_kompaniya_id, p_sklad_id, 'rasxod', p_nomi, p_birligi, p_miqdor, p_sana,
      p_qabul_qiluvchi, NULL, p_izoh, NULL, p_obyekt_id, p_qabul_turi, p_operation_id, p_manfiy_ruxsat)
    ELSE public.t2_ombor_obyektga_yoz_v1(p_actor_id, p_kompaniya_id, p_sklad_id, p_nomi, p_birligi, p_miqdor, p_sana,
      p_qabul_qiluvchi, p_qabul_turi, p_obyekt_id, p_izoh, p_operation_id, p_manfiy_ruxsat)
  END;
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
  -- Obyektga berish (juft yozuv): ikkala tomon birga teskari qilinadi.
  IF o.manba = 'c11_warehouse_berdim_v1' THEN
    RETURN public._t2_ombor_obyektga_tuzat_v1(p_actor_id, p_kompaniya_id, p_sklad_id, o.id, v_y, v_sabab, p_operation_id);
  END IF;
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

-- Ruxsatlar: faqat service_role; ichki yordamchi hech kimga (faqat tuzat ichidan).
DO $g$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_catalog.pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('t2_ombor_obyektga_yoz_v1','_t2_ombor_obyektga_tuzat_v1','t2_ombor_chiqim_v1','t2_ombor_tuzat_v1')
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END
$g$;
REVOKE ALL ON FUNCTION public._t2_ombor_obyektga_tuzat_v1(bigint,bigint,bigint,bigint,jsonb,text,uuid) FROM service_role;

NOTIFY pgrst, 'reload schema';
