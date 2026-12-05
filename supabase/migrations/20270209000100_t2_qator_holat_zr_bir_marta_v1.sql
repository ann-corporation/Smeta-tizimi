-- 20270209000100_t2_qator_holat_zr_bir_marta_v1
--
-- MAQSAD: fakt kiritish ekrani katta obyektda (151 «Amfiteatr va sahna», 12 369 qator) sekin: t2_qator_holat o'qilishi
-- PostgREST'da o'rtacha 3-5 s, eng ko'pi 22 s; paket (t2_obyekt_paket_etag_v1) yuklanishda 14-26 s.
-- SABAB (prod EXPLAIN, obyekt 151): view'dagi `zr` (zamena reja hajmi) — oddiy `CROSS JOIN LATERAL (SELECT CASE ... END AS v)`.
-- Planner uni view ichiga ochib yuboradi (subquery pull-up), shu sababli `zr.v` ishlatilgan HAR ustun ifodasida
-- (smeta_hajm, qoldiq_hajm, qoldiq_summa x3, f2_mumkin_hajm/summa) CASE ichidagi
--   EXISTS (select 1 from t2_qator zp where zp.id = q.ota_id and ...)
-- alohida SubPlan sifatida QAYTA bajariladi: 8 ta SubPlan x 11 067 qator x ~4 buffer = ~354 000 buffer (obyekt 151 da
-- butun view ~570 000 buffer, ~1,05 s toza CPU). Prodda EXPLAIN: bitta SubPlan = 44 309 buffer, 8 ta = 354 472 buffer
-- (118 ms o'rniga 710 ms alohida o'lchov). Bu per-row quyi so'rov 8 marta takrorlanishi — asosiy xarajat.
-- YECHIM: `zr` ga `OFFSET 0` (xuddi shu view dagi `hs` va `zm` allaqachon shunday — optimizatsiya to'sig'i): CASE har qatorga
-- BIR marta hisoblanadi, qiymat ustunlarga uzatiladi. Ifoda matni, ustunlar, tartib, turlar, grant, reloptions o'zgarmaydi.
-- Yangi jadval/indeks/trigger YO'Q -> DB hajmi +0 MB. Pul formulasi o'zgarmadi (null = noma'lum, ustamasiz/ustamali semantikasi
-- bir xil: bu view faqat QACHON hisoblashini o'zgartiradi, nimani emas).
-- Ekvivalentlik dalili: supabase/tests/t2-qator-holat-zr-pglite.mjs (eski view <-> yangi view, EXCEPT ALL ikki tomon = 0,
-- zr ifodasi qatorga bir martadan) + prod read-only taqqoslash (PR tavsifi).
-- Eslatma: t2_obyekt_paket_muhr_v1 view md5 ni muhrlaydi — qo'llangach mavjud paket ETag'lari bir marta «eskirgan» bo'ladi
-- (mijozlar paketni qayta oladi, keyin yana 304).
-- Rollback: .rollback.sql (prod ta'rifi aynan).

begin;

do $pre$
begin
  if md5(pg_get_viewdef('public.t2_qator_holat'::regclass)) <> '1d975613d60541c8a9adcf04578349c2' then
    raise exception 'HOLAT_ZR: t2_qator_holat kutilgan ta''rifda emas (md5 mos emas) — rollback ni yangilamasdan qo''llanmaydi';
  end if;
end $pre$;

create or replace view public.t2_qator_holat as
 SELECT q.id,
    q.id AS qator_id,
    q.obyekt_id,
    q.tur,
    q.raqam,
    q.kod,
    q.nom,
    q.birlik,
    q.kat,
        CASE
            WHEN q.versiya_holat = 'almashtirilgan'::text THEN 0::numeric
            ELSE COALESCE(zr.v, q.hajm)
        END AS smeta_hajm,
    q.narx AS smeta_narx,
        CASE
            WHEN q.versiya_holat = 'almashtirilgan'::text THEN 0::numeric
            ELSE q.summa
        END AS smeta_summa,
    e.fakt_hajm,
        CASE
            WHEN d.f2_hajm <> 0::numeric AND d.f2_summa_yoq = 0 AND e.fakt_hajm IS NOT NULL AND e.fakt_summa IS NOT NULL THEN _t2_f2_narxda_v1(e.fakt_hajm, d.f2_hajm, d.f2_summa_malum)
            ELSE e.fakt_summa
        END AS fakt_summa,
    d.f2_hajm,
    d.f2_summa_malum AS f2_summa,
        CASE
            WHEN q.versiya_holat = 'almashtirilgan'::text THEN 0::numeric
            ELSE COALESCE(zr.v, q.hajm) - d.f2_hajm - al.v
        END AS qoldiq_hajm,
        CASE
            WHEN q.versiya_holat = 'almashtirilgan'::text THEN 0::numeric
            ELSE
            CASE
                WHEN zr.v IS NOT NULL AND q.change_type IS DISTINCT FROM 'REPLACEMENT'::text THEN
                CASE
                    WHEN q.hajm <> 0::numeric AND q.summa IS NOT NULL THEN q.summa / q.hajm * (zr.v - d.f2_hajm - al.v)
                    ELSE NULL::numeric
                END
                ELSE
                CASE
                    WHEN zr.v IS NOT NULL AND q.hajm <> 0::numeric AND q.summa IS NOT NULL THEN q.summa * zr.v / q.hajm
                    ELSE q.summa
                END - d.f2_summa_malum - COALESCE(als.s, 0::numeric)
            END
        END AS qoldiq_summa,
    _t2_f2_mumkin_v1(e.fakt_hajm - d.f2_hajm, _t2_f2_manfiy_v1(COALESCE(zr.v, q.hajm), e.fakt_hajm, d.f2_hajm)) AS f2_mumkin_hajm,
    _t2_f2_mumkin_v1(e.fakt_summa - d.f2_summa_malum, _t2_f2_manfiy_v1(COALESCE(zr.v, q.hajm), e.fakt_hajm, d.f2_hajm)) AS f2_mumkin_summa,
        CASE
            WHEN d.f2_hajm <> 0::numeric THEN round(d.f2_summa_malum / d.f2_hajm, 2)
            ELSE NULL::numeric
        END AS f2_narx,
        CASE
            WHEN e.fakt_hajm <> 0::numeric THEN round(e.fakt_summa / e.fakt_hajm, 2)
            ELSE NULL::numeric
        END AS fakt_narx,
        CASE
            WHEN d.f2_hajm <> 0::numeric AND q.narx IS NOT NULL AND q.narx <> 0::numeric THEN round((d.f2_summa_malum / d.f2_hajm - q.narx) / q.narx * 100::numeric, 1)
            ELSE NULL::numeric
        END AS f2_narx_farq_foiz,
    q.ota_id,
    q.norma,
    d.direct_fakt_hajm,
    d.direct_fakt_summa,
    e.fakt_manbasi,
    d.f2_summa_nomalum,
    al.v AS almashtirilgan_hajm,
    als.s AS almashtirilgan_summa,
    q.versiya_holat,
    q.hajm AS asl_smeta_hajm,
    q.summa AS asl_smeta_summa,
    d.f2_summa_yoq,
        CASE
            WHEN e.fakt_manbasi = 'BL_NORMA'::text THEN
            CASE
                WHEN e.fakt_summa IS NULL AND COALESCE(e.fakt_hajm, 0::numeric) <> 0::numeric THEN 1::bigint
                ELSE 0::bigint
            END
            ELSE d.fakt_summa_nomalum
        END AS fakt_summa_nomalum
   FROM t2_qator q
     LEFT JOIN LATERAL ( SELECT h0.hajm,
            h0.stale
           FROM t2_rs_hosila_v1 h0
          WHERE h0.qator_id = q.id AND q.tur = 'rs'::text AND (q.norma IS NULL OR (EXISTS ( SELECT 1
                   FROM t2_qator p0
                  WHERE p0.id = q.ota_id AND p0.tur = 'rz'::text)))
         OFFSET 0) hs ON true
     LEFT JOIN LATERAL ( SELECT q.id,
            q.obyekt_id,
            t2_almashtirilgan_hajm(q.id) AS v
          WHERE (q.id IN ( SELECT zz.replaces_line_id
                   FROM t2_qator zz
                  WHERE zz.replaces_line_id IS NOT NULL)) OR (q.ota_id IN ( SELECT zz.replaces_line_id
                   FROM t2_qator zz
                  WHERE zz.replaces_line_id IS NOT NULL))
         OFFSET 0) zm ON true
     CROSS JOIN LATERAL ( SELECT
                CASE
                    WHEN zm.id IS NOT NULL THEN zm.v
                    ELSE 0::numeric
                END AS v) al
     CROSS JOIN LATERAL ( SELECT
                CASE
                    WHEN q.change_type = 'REPLACEMENT'::text AND q.replaces_line_id IS NOT NULL AND q.almashtirish_hajm IS NULL OR (q.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])) AND q.ota_id IS NOT NULL AND (EXISTS ( SELECT 1
                       FROM t2_qator zp
                      WHERE zp.id = q.ota_id AND zp.change_type = 'REPLACEMENT'::text AND zp.replaces_line_id IS NOT NULL AND zp.almashtirish_hajm IS NULL)) THEN t2_zamena_reja_hajm(q.id)
                    ELSE NULL::numeric
                END AS v OFFSET 0) zr
     CROSS JOIN LATERAL ( SELECT
                CASE
                    WHEN COALESCE(al.v, 0::numeric) = 0::numeric THEN 0::numeric
                    WHEN q.narx IS NOT NULL AND NOT (q.narx = 0::numeric AND COALESCE(q.summa, 0::numeric) <> 0::numeric) THEN al.v * q.narx
                    WHEN q.hajm IS NOT NULL AND q.hajm <> 0::numeric AND q.summa IS NOT NULL THEN al.v * q.summa / q.hajm
                    ELSE NULL::numeric
                END AS s) als
     LEFT JOIN LATERAL ( SELECT COALESCE(sum(aq.hajm) FILTER (WHERE a.tur = 'fakt'::text AND a.holat <> 'bekor'::text), 0::numeric) AS direct_fakt_hajm,
            COALESCE(sum(aq.summa) FILTER (WHERE a.tur = 'fakt'::text AND a.holat <> 'bekor'::text), 0::numeric) AS direct_fakt_summa,
            COALESCE(sum(COALESCE(aq.certified_quantity, aq.hajm)) FILTER (WHERE a.tur = 'f2'::text AND a.holat = 'tasdiqlangan'::text), 0::numeric) AS f2_hajm,
            COALESCE(sum(COALESCE(aq.certified_amount, aq.summa)) FILTER (WHERE a.tur = 'f2'::text AND a.holat = 'tasdiqlangan'::text), 0::numeric) AS f2_summa_malum,
            count(*) FILTER (WHERE a.tur = 'f2'::text AND a.holat = 'tasdiqlangan'::text AND (q.tur <> ALL (ARRAY['rz'::text, 'bl'::text])) AND COALESCE(q.nom, ''::text) !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ'::text AND COALESCE(aq.certified_amount, aq.summa) IS NULL AND COALESCE(aq.certified_quantity, aq.hajm, 0::numeric) <> 0::numeric) AS f2_summa_nomalum,
            count(*) FILTER (WHERE a.tur = 'f2'::text AND a.holat = 'tasdiqlangan'::text AND COALESCE(aq.certified_amount, aq.summa) IS NULL AND COALESCE(aq.certified_quantity, aq.hajm, 0::numeric) <> 0::numeric) AS f2_summa_yoq,
            count(*) FILTER (WHERE a.tur = 'fakt'::text AND a.holat <> 'bekor'::text AND aq.summa IS NULL AND COALESCE(aq.hajm, 0::numeric) <> 0::numeric) AS fakt_summa_nomalum
           FROM t2_akt_qator aq
             LEFT JOIN t2_akt a ON a.id = aq.akt_id
          WHERE aq.qator_id = q.id) d ON true
     LEFT JOIN LATERAL ( SELECT count(p.id) AS bl_soni,
            COALESCE(sum(paq.hajm) FILTER (WHERE pa.tur = 'fakt'::text AND pa.holat <> 'bekor'::text), 0::numeric) AS fakt_hajm,
            COALESCE(sum(paq.hajm) FILTER (WHERE pa.tur = 'fakt'::text AND pa.holat <> 'bekor'::text AND paq.narx_manba = 'f2_sertifikat'::text), 0::numeric) AS f2s_hajm
           FROM t2_qator p
             LEFT JOIN t2_akt_qator paq ON paq.qator_id = p.id
             LEFT JOIN t2_akt pa ON pa.id = paq.akt_id
          WHERE q.tur = 'rs'::text AND q.norma IS NOT NULL AND p.id = q.ota_id AND p.obyekt_id = q.obyekt_id AND p.tur = 'bl'::text) bl ON true
     CROSS JOIN LATERAL ( SELECT
                CASE
                    WHEN (bl.bl_soni > 0 OR hs.hajm IS NOT NULL) AND (d.direct_fakt_hajm = 0::numeric OR COALESCE(hs.stale, false)) THEN COALESCE(hs.hajm, (bl.fakt_hajm - bl.f2s_hajm) * q.norma)
                    ELSE d.direct_fakt_hajm
                END AS fakt_hajm,
                CASE
                    WHEN (bl.bl_soni > 0 OR hs.hajm IS NOT NULL) AND (d.direct_fakt_hajm = 0::numeric OR COALESCE(hs.stale, false)) THEN
                    CASE
                        WHEN q.narx IS NULL THEN NULL::numeric
                        ELSE COALESCE(hs.hajm, (bl.fakt_hajm - bl.f2s_hajm) * q.norma) * q.narx
                    END
                    ELSE d.direct_fakt_summa
                END AS fakt_summa,
                CASE
                    WHEN (bl.bl_soni > 0 OR hs.hajm IS NOT NULL) AND (d.direct_fakt_hajm = 0::numeric OR COALESCE(hs.stale, false)) THEN 'BL_NORMA'::text
                    ELSE 'DIRECT'::text
                END AS fakt_manbasi) e;

commit;
