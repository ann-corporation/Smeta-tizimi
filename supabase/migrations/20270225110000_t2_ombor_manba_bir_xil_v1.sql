-- T2-OMBOR-MANBA-BIR-XIL v1: tezkor kirim (ombor_prixod_v1) qoldiqda ko'rinardi, lekin markazdan berilmasdi va
-- kirim ro'yxatida yo'q edi (berdim va royxat faqat c11_* manbani sanardi).
-- Faqat funksiyalar: jadval/ustun/satr o'zgarmaydi, narx va pul hisobi o'zgarmaydi, ruxsat tekshiruvlari o'sha-o'sha.
-- Migratsiya faylida begin/commit YO'Q. EGASI TASDIG'I KUTILADI - qo'llanmagan.

DO $pre$
BEGIN
  IF to_regprocedure('public.t2_ombor_guruh_qoldiq_v1(bigint,bigint,text,text)') IS NULL
     OR to_regprocedure('public.t2_ombor_qoldiq_v2(bigint,bigint,bigint,jsonb,integer,integer)') IS NULL
     OR to_regprocedure('public.t2_sklad_kirim_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)') IS NULL
     OR to_regprocedure('public.t2_sklad_markaziy_berdim_v1(bigint,bigint,bigint,bigint,text,text,numeric,date,text,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'T2-OMBOR-MANBA prerequisites missing (20261224110000, 20270101000000 applied?)';
  END IF;
END
$pre$;

-- Markaziy ombor manbalari - BITTA ta'rif (qoldiq, berish, kirim ro'yxati shundan o'qiydi).
-- Kirim (prixod, ombor tashqarisidan): c11_warehouse_receipt_v1, ombor_prixod_v1, ombor_prixod_sinxron_v1.
-- Qoldiqqa kiradigan boshqalari: c11_warehouse_storno_v1 (kirim bekori), c11_warehouse_berdim_v1 (obyektga berish),
--   ombor_chiqim_v1 (chiqim), ombor_chiqim_qaytarish_v1 (qaytim), ombor_tuzat_storno_v1 (tuzatish teskarisi).
CREATE OR REPLACE FUNCTION public.t2_ombor_kirim_manba_v1()
RETURNS text[] LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $m$ SELECT ARRAY['c11_warehouse_receipt_v1','ombor_prixod_v1','ombor_prixod_sinxron_v1']::text[] $m$;

CREATE OR REPLACE FUNCTION public.t2_ombor_qoldiq_manba_v1()
RETURNS text[] LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $m$ SELECT public.t2_ombor_kirim_manba_v1() || ARRAY['c11_warehouse_storno_v1','c11_warehouse_berdim_v1',
  'ombor_chiqim_v1','ombor_chiqim_qaytarish_v1','ombor_tuzat_storno_v1']::text[] $m$;

REVOKE ALL ON FUNCTION public.t2_ombor_kirim_manba_v1(), public.t2_ombor_qoldiq_manba_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.t2_ombor_kirim_manba_v1(), public.t2_ombor_qoldiq_manba_v1() TO service_role;

-- Qoldiq (guruh): maqsad kaliti bir marta hisoblanadi (har kirim/chiqim yozuvi shu funksiyani chaqiradi).
CREATE OR REPLACE FUNCTION public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text)
RETURNS numeric
LANGUAGE sql STABLE
SET search_path TO ''
AS $function$
  -- Maqsad kaliti BIR MARTA hisoblanadi (avval har nom uchun qayta hisoblanardi: alias qidiruvi + normallashtirish x2).
  WITH m AS MATERIALIZED (
    SELECT public.t2_ombor_birlik_v1(p_birligi) AS bk, public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, p_nomi) AS gk
  ), p AS (
    SELECT h.nomi, h.birligi,
           sum(CASE WHEN h.operatsiya = 'prixod' THEN h.obyomi ELSE -h.obyomi END) AS s
      FROM public.t2_sklad_harakat h
     WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_sklad_id = p_sklad_id AND h.holat = 'faol'
       AND h.manba = ANY (public.t2_ombor_qoldiq_manba_v1())
     GROUP BY h.nomi, h.birligi
  )
  SELECT coalesce(sum(p.s), 0) FROM p CROSS JOIN m
   WHERE public.t2_ombor_birlik_v1(p.birligi) = m.bk
     AND public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, p.nomi) = m.gk;
$function$;

CREATE OR REPLACE FUNCTION public.t2_ombor_qoldiq_v2(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_filtr jsonb DEFAULT '{}'::jsonb,
  p_limit integer DEFAULT 50, p_offset integer DEFAULT 0
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_k text; v_f jsonb := coalesce(p_filtr, '{}'::jsonb);
  v_q text; v_bk text; v_tur text; v_musbat boolean; v_tartib text; v_natija jsonb;
BEGIN
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, false);
  IF v_k <> 'OK' THEN RETURN pg_catalog.jsonb_build_object('ok', false, 'code', v_k); END IF;
  IF p_limit < 1 OR p_limit > 500 OR p_offset < 0 OR pg_catalog.jsonb_typeof(v_f) <> 'object' THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'FILTER_INVALID');
  END IF;
  v_q := public.t2_ombor_kalit_v1(nullif(pg_catalog.btrim(coalesce(v_f->>'qidir','')), ''));
  v_bk := public.t2_ombor_birlik_v1(nullif(pg_catalog.btrim(coalesce(v_f->>'birlik','')), ''));
  v_tur := nullif(pg_catalog.btrim(coalesce(v_f->>'tur','')), '');
  v_musbat := coalesce(v_f->>'musbat', '1') <> '0';
  v_tartib := CASE WHEN v_f->>'tartib' = 'qoldiq' THEN 'qoldiq' ELSE 'nom' END;

  WITH harakat AS MATERIALIZED (
    SELECT h.nomi, h.birligi, coalesce(h.c11_manba_turi, '') AS tur,
           sum(CASE WHEN h.operatsiya = 'prixod' THEN h.obyomi ELSE 0 END) AS kirim,
           sum(CASE WHEN h.operatsiya = 'rasxod' THEN h.obyomi ELSE 0 END) AS chiqim,
           count(*) AS soni, max(h.sana) AS oxirgi
      FROM public.t2_sklad_harakat h
     WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_sklad_id = p_sklad_id AND h.holat = 'faol'
       AND h.manba = ANY (public.t2_ombor_qoldiq_manba_v1())
     GROUP BY h.nomi, h.birligi, coalesce(h.c11_manba_turi, '')
  ), kalitli AS (
    SELECT x.*, public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, x.nomi) AS gk, public.t2_ombor_birlik_v1(x.birligi) AS bk
      FROM harakat x
  ), guruh AS (
    SELECT gk, bk,
           (array_agg(nomi ORDER BY soni DESC, nomi))[1] AS nomi,
           (array_agg(birligi ORDER BY soni DESC, birligi))[1] AS birligi,
           (array_agg(tur ORDER BY soni DESC, tur) FILTER (WHERE tur <> ''))[1] AS tur,
           sum(kirim) AS kirim, sum(chiqim) AS chiqim, sum(kirim) - sum(chiqim) AS qoldiq,
           count(*) AS variantlar_soni, sum(soni) AS harakatlar, max(oxirgi) AS oxirgi_sana,
           CASE WHEN v_q IS NULL THEN 1 ELSE public.t2_ombor_moslik_v1(v_q, gk) END AS ball
      FROM kalitli GROUP BY gk, bk
  ), filtr AS (
    SELECT g.* FROM guruh g
     WHERE (v_q IS NULL OR g.ball >= 0.45)
       AND (v_bk IS NULL OR g.bk = v_bk)
       AND (v_tur IS NULL OR g.tur = v_tur)
       AND (NOT v_musbat OR g.qoldiq > 0 OR v_q IS NOT NULL)
  ), sahifa AS (
    SELECT * FROM filtr
     ORDER BY (CASE WHEN v_q IS NOT NULL THEN ball END) DESC NULLS LAST,
              (CASE WHEN v_tartib = 'qoldiq' THEN qoldiq END) DESC NULLS LAST, nomi
     LIMIT p_limit OFFSET p_offset
  )
  SELECT pg_catalog.jsonb_build_object('ok', true,
      'jami', (SELECT count(*) FROM filtr), 'limit', p_limit, 'offset', p_offset,
      'turlar', coalesce((SELECT pg_catalog.jsonb_agg(DISTINCT g.tur) FROM guruh g WHERE g.tur IS NOT NULL), '[]'::jsonb),
      'qatorlar', coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'kalit', s.gk, 'nomi', s.nomi, 'birligi', s.birligi, 'tur', s.tur, 'kirim', s.kirim, 'chiqim', s.chiqim,
          'qoldiq', s.qoldiq, 'variantlar_soni', s.variantlar_soni, 'harakatlar', s.harakatlar,
          'oxirgi_sana', s.oxirgi_sana, 'ball', s.ball)
        ORDER BY (CASE WHEN v_q IS NOT NULL THEN s.ball END) DESC NULLS LAST,
                 (CASE WHEN v_tartib = 'qoldiq' THEN s.qoldiq END) DESC NULLS LAST, s.nomi) FROM sahifa s), '[]'::jsonb))
    INTO v_natija;
  RETURN v_natija;
END
$function$;

CREATE OR REPLACE FUNCTION public.t2_sklad_markaziy_berdim_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_obyekt_id bigint,
  p_nomi text, p_birligi text, p_miqdor numeric, p_sana date, p_qabul_qiluvchi text,
  p_izoh text, p_operation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_nomi text := nullif(pg_catalog.btrim(coalesce(p_nomi,'')),'');
  v_birligi text := nullif(pg_catalog.btrim(coalesce(p_birligi,'')),'');
  v_qabul text := nullif(pg_catalog.btrim(coalesce(p_qabul_qiluvchi,'')),'');
  v_izoh text := nullif(pg_catalog.btrim(coalesce(p_izoh,'')),'');
  v_sana date := coalesce(p_sana, (pg_catalog.now() AT TIME ZONE 'Asia/Tashkent')::date);
  v_hash text; v_role text; v_qoldiq numeric; v_existing public.t2_sklad_harakat%ROWTYPE;
  v_r jsonb; v_obyekt_harakat bigint; v_markaz_harakat bigint; v_nom_obyekt text;
BEGIN
  IF p_actor_id IS NULL OR p_kompaniya_id IS NULL OR p_sklad_id IS NULL OR p_obyekt_id IS NULL
     OR p_operation_id IS NULL OR v_nomi IS NULL OR v_birligi IS NULL OR p_miqdor IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'REQUIRED_FIELD');
  END IF;
  IF p_miqdor <= 0 OR pg_catalog.length(v_nomi) > 500 OR pg_catalog.length(v_birligi) > 100
     OR pg_catalog.length(coalesce(v_qabul,'')) > 300 OR pg_catalog.length(coalesce(v_izoh,'')) > 1000 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'BERDIM_INVALID');
  END IF;

  v_role := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  IF NOT (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write')
          OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) THEN
    RAISE EXCEPTION 'PERMISSION_DENIED' USING errcode = '42501';
  END IF;

  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_object(
    'actor_id', p_actor_id, 'kompaniya_id', p_kompaniya_id, 'sklad_id', p_sklad_id, 'obyekt_id', p_obyekt_id,
    'nomi', v_nomi, 'birligi', v_birligi, 'miqdor', p_miqdor::text, 'sana', v_sana, 'qabul', v_qabul, 'izoh', v_izoh
  )::text, 'UTF8')), 'hex');

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('c11-warehouse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));

  SELECT h.* INTO v_existing FROM public.t2_sklad_harakat h
   WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_operation_id = p_operation_id AND h.manba = 'c11_warehouse_berdim_v1';
  IF FOUND THEN
    IF v_existing.c11_request_hash IS DISTINCT FROM v_hash THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT');
    END IF;
    RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', true, 'markaz_harakat_id', v_existing.id,
                                         'obyekt_harakat_id', v_existing.c11_juft_id);
  END IF;
  IF EXISTS (SELECT 1 FROM public.t2_sklad_harakat h WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_operation_id = p_operation_id) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.t2_sklad_mustaqil s WHERE s.id = p_sklad_id AND s.kompaniya_id = p_kompaniya_id AND s.holat = 'faol') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'WAREHOUSE_SCOPE_MISMATCH');
  END IF;
  SELECT o.nom INTO v_nom_obyekt FROM public.t2_obyekt o WHERE o.id = p_obyekt_id AND o.kompaniya_id = p_kompaniya_id;
  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OBJECT_SCOPE_MISMATCH');
  END IF;

  -- Kirim/chiqim/tuzatish (t2_ombor_yozuv_*, t2_ombor_tuzat_v1) bilan bitta ombor qulfi: ikkisi bir qoldiqni ikki marta sarflamasin.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ombor:' || p_kompaniya_id::text || ':' || p_sklad_id::text, 0));
  -- Bir xil material bo'yicha parallel BERDIM lar ketma-ket (qoldiq ikki marta "yetarli" bo'lmasin).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'c11-stock:' || p_kompaniya_id::text || ':' || p_sklad_id::text || ':' || v_nomi || ':' || v_birligi, 0));
  SELECT coalesce(sum(CASE WHEN h.operatsiya = 'prixod' THEN h.obyomi ELSE -h.obyomi END), 0) INTO v_qoldiq
    FROM public.t2_sklad_harakat h
   WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_sklad_id = p_sklad_id AND h.nomi = v_nomi AND h.birligi = v_birligi
     AND h.holat = 'faol'
     AND h.manba = ANY (public.t2_ombor_qoldiq_manba_v1());
  -- Aniq nom qoldig'i va guruh (variant nomlar) qoldig'idan KICHIGI: boshqa yozuvda berilgan variant ikki marta chiqmasin.
  IF v_qoldiq >= p_miqdor THEN
    v_qoldiq := least(v_qoldiq, public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, p_sklad_id, v_nomi, v_birligi));
  END IF;
  IF v_qoldiq < p_miqdor THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'qoldiq', v_qoldiq);
  END IF;

  -- (b) obyekt tomoni: MAVJUD yo'l (t2_sklad_qoldiq + t2_sklad_harakat); M-29 shu qoldiqdan yechadi.
  v_r := public.t2_skladga_yozish(p_kompaniya_id, 'prixod', p_obyekt_id, 'mat', v_sana, v_nomi, v_birligi, p_miqdor,
           'Markaziy ombor #' || p_sklad_id::text, v_qabul, 'markaziy_ombor',
           pg_catalog.left('BERDIM markaziy ombor #' || p_sklad_id::text || coalesce(': ' || v_izoh, ''), 1000),
           pg_catalog.md5('c11_berdim_obyekt:' || p_kompaniya_id::text || ':' || p_operation_id::text)::uuid,
           'c11_berdim_obyekt_v1', 'actor:' || p_actor_id::text);
  IF coalesce(v_r->>'ok','false') <> 'true' THEN
    RAISE EXCEPTION 'BERDIM_OBYEKT_YOZISH_RAD: %', v_r::text USING ERRCODE = 'P0001';   -- butun RPC qaytadi
  END IF;
  v_obyekt_harakat := (v_r->>'harakat_id')::bigint;

  -- (a) markaziy tomon: rasxod, obyekt NULL; hedef obyekt va juft qator bilan bog'langan (izlash mumkin).
  INSERT INTO public.t2_sklad_harakat (
    kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi,
    qabul_qiluvchi, qabul_turi, izoh, holat, operation_id, manba, kim,
    c11_sklad_id, c11_operation_id, c11_request_hash, c11_actor_id, c11_hedef_obyekt_id, c11_juft_id
  ) VALUES (
    p_kompaniya_id, NULL, 'rasxod', 'mat', v_sana, v_nomi, v_birligi, p_miqdor,
    v_qabul, 'obyekt', pg_catalog.left('BERDIM obyektga #' || p_obyekt_id::text || coalesce(': ' || v_izoh, ''), 1000),
    'faol', pg_catalog.md5('c11_berdim_markaz:' || p_kompaniya_id::text || ':' || p_operation_id::text)::uuid,
    'c11_warehouse_berdim_v1', 'actor:' || p_actor_id::text,
    p_sklad_id, p_operation_id, v_hash, p_actor_id, p_obyekt_id, v_obyekt_harakat
  ) RETURNING id INTO v_markaz_harakat;

  PERFORM public.t2_audit_yoz(p_kompaniya_id, 'c11_warehouse_berdim_posted', 'sklad', p_obyekt_id,
    pg_catalog.format('sklad_id=%s; obyekt_id=%s; markaz=%s; obyekt_harakat=%s; actor_role=%s; operation_id=%s',
      p_sklad_id, p_obyekt_id, v_markaz_harakat, v_obyekt_harakat, v_role, p_operation_id),
    'actor:' || p_actor_id::text, NULL);

  RETURN pg_catalog.jsonb_build_object('ok', true, 'takror', false, 'markaz_harakat_id', v_markaz_harakat,
    'obyekt_harakat_id', v_obyekt_harakat, 'qoldiq_keyin', v_qoldiq - p_miqdor, 'obyekt_nomi', v_nom_obyekt);
END
$function$;

CREATE OR REPLACE FUNCTION public.t2_sklad_kirim_royxat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint,
  p_filtr jsonb DEFAULT '{}'::jsonb, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $list$
DECLARE
  v_f jsonb := coalesce(p_filtr,'{}'::jsonb);
  v_dan date; v_gacha date;
  v_qidir text; v_tur text; v_yetkazuvchi text;
  v_limit integer := coalesce(p_limit,50);
  v_offset integer := coalesce(p_offset,0);
  v_natija jsonb;
BEGIN
  PERFORM public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id,p_actor_id);
  PERFORM public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'document.read');
  IF p_sklad_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.t2_sklad_mustaqil s
     WHERE s.id=p_sklad_id AND s.kompaniya_id=p_kompaniya_id AND s.holat='faol'
  ) THEN RETURN pg_catalog.jsonb_build_object('ok',false,'code','WAREHOUSE_SCOPE_MISMATCH'); END IF;
  IF v_limit<1 OR v_limit>1000 OR v_offset<0 THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'code','PAGINATION_INVALID');
  END IF;
  IF pg_catalog.jsonb_typeof(v_f)<>'object' THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'code','FILTER_INVALID');
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(v_f) k WHERE k NOT IN ('dan','gacha','qidir','tur','yetkazuvchi'))
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_each(v_f) e WHERE pg_catalog.jsonb_typeof(e.value) NOT IN ('string','null')) THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'code','FILTER_INVALID');
  END IF;
  BEGIN
    IF nullif(v_f->>'dan','') IS NOT NULL THEN
      IF (v_f->>'dan') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE invalid_datetime_format; END IF;
      v_dan := (v_f->>'dan')::date;
    END IF;
    IF nullif(v_f->>'gacha','') IS NOT NULL THEN
      IF (v_f->>'gacha') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE invalid_datetime_format; END IF;
      v_gacha := (v_f->>'gacha')::date;
    END IF;
  EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'code','FILTER_INVALID');
  END;
  IF v_dan>v_gacha THEN RETURN pg_catalog.jsonb_build_object('ok',false,'code','FILTER_INVALID'); END IF;
  v_qidir := public.t2_sklad_c11_qidiruv_kaliti_v1(nullif(pg_catalog.btrim(v_f->>'qidir'),''));
  v_tur := nullif(pg_catalog.btrim(v_f->>'tur'),'');
  v_yetkazuvchi := public.t2_sklad_c11_qidiruv_kaliti_v1(nullif(pg_catalog.btrim(v_f->>'yetkazuvchi'),''));
  IF pg_catalog.length(v_qidir)>500 OR pg_catalog.length(v_tur)>200 OR pg_catalog.length(v_yetkazuvchi)>500 THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'code','FILTER_INVALID');
  END IF;
  WITH filtered AS MATERIALIZED (
    SELECT h.*, r.id AS storno_id, r.obyomi AS storno_miqdor
      FROM public.t2_sklad_harakat h
      LEFT JOIN LATERAL (
        -- Bekor yozuvi ikki turda: c11 storno (c11_storno_of_id) yoki ombor tuzatishi (c11_juft_id). Kirim bir marta chiqadi.
        SELECT x.id, x.obyomi FROM public.t2_sklad_harakat x
         WHERE x.kompaniya_id=h.kompaniya_id AND x.c11_sklad_id=h.c11_sklad_id AND x.holat='faol'
           AND ((x.c11_storno_of_id=h.id AND x.manba='c11_warehouse_storno_v1')
             OR (x.c11_juft_id=h.id AND x.manba='ombor_tuzat_storno_v1'))
         ORDER BY x.id LIMIT 1
      ) r ON true
     WHERE h.kompaniya_id=p_kompaniya_id AND h.c11_sklad_id=p_sklad_id
       AND h.manba = ANY (public.t2_ombor_kirim_manba_v1()) AND h.operatsiya='prixod' AND h.holat='faol'
       AND (v_dan IS NULL OR h.sana>=v_dan) AND (v_gacha IS NULL OR h.sana<=v_gacha)
       AND (v_qidir IS NULL OR pg_catalog.strpos(public.t2_sklad_c11_qidiruv_kaliti_v1(h.nomi),v_qidir)>0)
       AND (v_tur IS NULL OR h.turi=v_tur OR h.c11_manba_turi=v_tur)
       AND (v_yetkazuvchi IS NULL OR pg_catalog.strpos(public.t2_sklad_c11_qidiruv_kaliti_v1(h.postavshik),v_yetkazuvchi)>0)
  ), page AS (
    SELECT * FROM filtered ORDER BY sana DESC,id DESC LIMIT v_limit OFFSET v_offset
  ), totals AS (
    SELECT nomi,birligi,pg_catalog.sum(obyomi) AS kirim,
      pg_catalog.sum(coalesce(storno_miqdor,0)) AS storno,
      pg_catalog.sum(obyomi-coalesce(storno_miqdor,0)) AS sof_kirim
      FROM filtered GROUP BY nomi,birligi
  )
  SELECT pg_catalog.jsonb_build_object(
    'ok',true,'jami',(SELECT pg_catalog.count(*) FROM filtered),
    'limit',v_limit,'offset',v_offset,'rasxod_kiritilgan',false,
    'qatorlar',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id',p.id,'kompaniya_id',p.kompaniya_id,'sklad_id',p.c11_sklad_id,'sana',p.sana,
      'nomi',p.nomi,'birligi',p.birligi,'obyomi',p.obyomi,'postavshik',p.postavshik,
      'turi',p.turi,'manba_turi',p.c11_manba_turi,'sf_tasdiq',p.c11_sf_tasdiq,
      'holat',p.holat,'manba',p.manba,'yaratildi',p.yaratildi,'actor_id',p.c11_actor_id,
      'manba_fayl_id',p.c11_document_id,'manba_sha256',p.c11_source_sha256,
      'manba_varaq',p.c11_source_sheet,'manba_qator',p.c11_source_row,
      'storno',p.storno_id IS NOT NULL,'storno_id',p.storno_id
    ) ORDER BY p.sana DESC,p.id DESC) FROM page p),'[]'::jsonb),
    'jami_materiallar',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) ORDER BY t.nomi,t.birligi) FROM totals t),'[]'::jsonb)
  ) INTO v_natija;
  RETURN v_natija;
END
$list$;

NOTIFY pgrst, 'reload schema';
