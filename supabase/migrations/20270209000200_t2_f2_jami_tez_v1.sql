-- TEZ-F2-JAMI (2026-12-05): F-2 reestr / F-2 oynasi / obyekt kartochkasi / nakopitelniy summa yadrosi — HISOB O'ZGARMAYDI, faqat reja (plan).
--
-- Dalil (prod, sql_oqish, obyekt 151 «Amfiteatr va sahna», 12 369 smeta qatori, 25 430 akt qatori, 6 tasdiqlangan F-2 podvalli):
--  1) _t2_summa_agg_v1 (7 arg) LANGUAGE sql => parametrlar bilan UMUMIY (generic) reja: t2_akt_qator (75 078 qator, 58 MB) TO'LIQ Seq Scan
--     (indeks o'rniga; akt_id = ANY($3) bahosi yo'q). Podvalli aktda har (akt, blok) uchun yana bir agg chaqiruvi (N+1), shu sabab
--     t2_akt_summa_paket_v1 ~2.1 s, f2_portfel_summa (har akt = _t2_summa_paket_v1) 102 chaqiruv x 2.1 s = 212 s.
--     Oldin: bitta 'bor' agg ~550 ms (generic reja ~38-205 ms + sovuq bufer o'qishlar); keyin: ~19 ms (reja 9.5 + bajarish ~10).
--  2) _t2_transport_chiqar_v1 LANGUAGE sql => generic reja: t2_qator ni to'liq o'qiydi; t2_obyekt_nakrutka_v1 (obyekt kartochkasi,
--     nakrutka_paket_v1 — jsonb p_juftlar) da 1.15 s / 2.2 s. Prodda transport_usul NULL bo'lmagan qator 298 ta (1 obyekt) —
--     qisman indeks (~16 kB) + custom reja.
--  3) t2_obyekt_jami (iflos obyektda jonli yo'l): DISTINCT ota_id kesimi t2_qator_tur_idx bo'yicha 12 334 qatorni sochma o'qiydi (404 ms/558 ms);
--     ekvivalent NOT EXISTS (ota_idx) => ~92 ms.
-- Yechim (HAMMASI natija bo'yicha AYNAN bir xil, matn so'zma-so'z):
--  A) _t2_summa_agg_v1(7 arg): tana o'zgarmagan (md5 prod bilan teng, 21bc7182...), LANGUAGE plpgsql + RETURN QUERY + plan_cache_mode = force_custom_plan.
--  B) _t2_transport_chiqar_v1: tana o'zgarmagan, plpgsql + custom reja.
--  C) t2_qator_transport_usul_ix: qisman indeks (obyekt_id) WHERE transport_usul IN ('tkm','narx_ichida') (~16 kB).
--  D) t2_obyekt_jami: faqat ch (farzand bormi) kesimi: DISTINCT ota_id LEFT JOIN => NOT EXISTS (ota_id = q.id AND obyekt_id = o.id). Ustun/tur/tartib o'zgarmagan.
-- Yangi saqlanadigan ma'lumot YO'Q (kesh jadvali qo'shilmaydi); jami hajm = faqat C indeksi (~16 kB).
-- Qo'llash: egasi. Rollback: 20270209000200_t2_f2_jami_tez_v1.rollback.sql. Dalil: supabase/tests/f2-jami-tez-pglite.mjs.
begin;

-- A) summa agregati: custom reja
create or replace function public._t2_summa_agg_v1(p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[], p_dan date, p_gacha date, p_podval text, p_blok text)
 returns table(obyekt_id bigint, agg jsonb)
 language plpgsql
 stable
 set search_path to 'public', 'pg_temp'
 set plan_cache_mode to 'force_custom_plan'
as $function$
#variable_conflict use_column
begin
  return query
  with recursive
  bolim0 as (
    select y.id, y.obyekt_id, y.qator_id, y.turi, y.kontragent_nom, y.svod_summa, y.qqs_stavka
      from public.t2_svod_yaxlit y where y.faol and y.obyekt_id = any(p_obyekt_ids)
       and (p_olchov not in ('smeta', 'smeta_joriy') or exists (select 1 from public.t2_qator qq where qq.id = y.qator_id and qq.versiya_holat = 'faol'
              and (p_olchov = 'smeta_joriy' or public.t2_qator_asl_v1(qq.change_type, qq.qoshimcha, qq.zamena))))
  ),
  yr as (
    select b.id as bolim_id, b.qator_id as id from bolim0 b
    union all
    select yr.bolim_id, q.id from public.t2_qator q join yr on q.ota_id = yr.id
  ),
  yb as (select distinct on (yr.id) yr.id, yr.bolim_id from yr order by yr.id, yr.bolim_id),
  ota as (select distinct q.ota_id as id from public.t2_qator q where q.obyekt_id = any(p_obyekt_ids) and q.ota_id is not null),
  miqdor as (
    -- Smeta (asl) — CONST: qo'shimcha/zamena qatorlari kirmaydi (egasi 2026-11-06).
    select q.id as qator_id, q.summa as s, q.hajm as h, (q.summa is null and coalesce(q.hajm, 0) <> 0) as nom, null::numeric as osh
      from public.t2_qator q
     where p_olchov = 'smeta' and q.obyekt_id = any(p_obyekt_ids) and q.versiya_holat = 'faol'
       and public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)
    union all
    -- Smeta + o'zgarishlar (hosila): asl − almashtirilgan − bajarilmadi + qo'shimcha + zamena.
    select l.qator_id, l.joriy_summa, l.joriy_hajm, (l.joriy_summa is null and coalesce(l.joriy_hajm, 0) <> 0), null::numeric
      from public._t2_smeta_qatlam_qator_v1(p_obyekt_ids) l
     where p_olchov = 'smeta_joriy'
    union all
    select h.qator_id, h.fakt_summa, h.fakt_hajm, (h.fakt_summa is null and coalesce(h.fakt_hajm, 0) <> 0),
           case when coalesce(h.f2_hajm, 0) > coalesce(h.smeta_hajm, 0) and h.smeta_narx is not null
                then (h.f2_hajm - coalesce(h.smeta_hajm, 0)) * h.smeta_narx end
      from public.t2_qator_holat h
     where p_olchov = 'fakt' and h.obyekt_id = any(p_obyekt_ids)
    union all
    select aq.qator_id, coalesce(aq.certified_amount, aq.summa), coalesce(aq.certified_quantity, aq.hajm, 0),
           (coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0), null::numeric
      from public.t2_akt a
      join public.t2_akt_qator aq on aq.akt_id = a.id
     where p_olchov in ('f2', 'f2_qoralama', 'aktlar')
       and a.obyekt_id = any(p_obyekt_ids)
       and case p_olchov
             when 'f2' then a.tur = 'f2' and a.holat = 'tasdiqlangan'
             when 'f2_qoralama' then a.tur = 'f2' and a.holat = 'qoralama'
             else a.id = any(coalesce(p_akt_ids, '{}'::bigint[])) end
       and case coalesce(p_podval, 'hammasi')
             when 'siz' then not exists (select 1 from public.t2_akt_podval ap where ap.akt_id = a.id and ap.blok = coalesce(aq.raw_snapshot->>'stornoOf', ''))
             when 'bor' then exists (select 1 from public.t2_akt_podval ap where ap.akt_id = a.id and ap.blok = coalesce(aq.raw_snapshot->>'stornoOf', '')
                                        and (p_blok is null or ap.blok = p_blok))
             else true end
       and (p_dan is null or a.oy >= p_dan)
       and (p_gacha is null or a.oy <= p_gacha)
  ),
  qm as (
    select m.qator_id, sum(m.s) as s, sum(m.h) as h, bool_or(m.nom) as nom_bor, sum(m.osh) as osh
      from miqdor m group by m.qator_id
  ),
  r as (
    select q.obyekt_id, q.id, q.tur, q.kat,
                      -- 20270123000101 (egasi: bitta dvigatel): transport usuli HAMMA o'lchovda — sayt yadrosi (f2AktBaho) bilan bir xil;
           -- t·km / narx ichida transportli material podval transport % bazasiga kirmaydi (ikki marta transport yo'q).
           q.transport_usul as tr_usul,
           coalesce(q.birlik, '') as birlik, qm.s, qm.h, qm.osh,
           (qm.nom_bor and q.tur not in ('rz', 'bl') and coalesce(q.nom, '') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ') as narxsiz,
           case when u.ustama_bor then null else b.id end as bolim_id,
           case when u.ustama_bor then null else b.turi end as turi,
           case when u.ustama_bor then null else b.kontragent_nom end as kontragent_nom
      from qm
      join public.t2_qator q on q.id = qm.qator_id and q.obyekt_id = any(p_obyekt_ids)
      left join ota on ota.id = q.id
      left join yb on yb.id = q.id
      left join bolim0 b on b.id = yb.bolim_id
      -- F2 o'lchovlarida svod bo'limi ichidagi pudratchi mehnati (ЧЕЛ/МАШ) yaxlit emas (TS: f2YaxlitdanChiqadi)
      cross join lateral (select (p_olchov in ('f2', 'f2_qoralama', 'aktlar') and b.turi = 'svod' and q.kat in ('ЧЕЛ', 'МАШ')) as ustama_bor) u
     where ota.id is null
  ),
  bs as (select r.bolim_id, sum(r.s) as s from r where r.bolim_id is not null group by r.bolim_id),
  svq as (
    select b.obyekt_id,
           sum(case when p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null then round(b.svod_summa / (1 + b.qqs_stavka / 100), 2)
                    else coalesce(bs.s, 0) end) as qqssiz,
           -- Svod summasi (QQS BILAN, yakuniy) bor bo'limlar: yadro 'qqsdan_keyin' — НДС dan keyin aynan.
           sum(b.svod_summa) filter (where p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null) as summa_qqs_bilan,
           sum(round(b.svod_summa / (1 + b.qqs_stavka / 100), 2)) filter (where p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null) as summa_qqssiz,
           count(*) filter (where p_olchov in ('smeta', 'smeta_joriy') and b.svod_summa is not null) as summa_soni
      from bolim0 b left join bs on bs.bolim_id = b.id
     where b.turi = 'svod'
     group by b.obyekt_id
  ),
  sub as (
    select x.obyekt_id, jsonb_agg(jsonb_build_object('kontragent', x.k, 'summa', x.summa) order by x.summa desc) as royxat
      from (select r.obyekt_id, coalesce(r.kontragent_nom, '—') as k, round(sum(r.s), 2) as summa
              from r where r.turi = 'subpudrat' group by 1, 2) x
     group by x.obyekt_id
  ),
  ag as (
    select r.obyekt_id,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'ЧЕЛ'), 0) as chel,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'МАШ'), 0) as mash,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat in ('МАТ','М/К','КАБ','БЕЗСКЛАД')), 0) as mat,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'ОБ'), 0) as ob,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'М/К'), 0) as mk,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'КАБ'), 0) as kab,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.kat = 'БЕЗСКЛАД'), 0) as bez,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.tr_usul in ('tkm', 'narx_ichida') and r.kat in ('МАТ','М/К','БЕЗСКЛАД')), 0) as tr_ex_mat,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.tr_usul in ('tkm', 'narx_ichida') and r.kat = 'КАБ'), 0) as tr_ex_kab,
      coalesce(sum(r.s) filter (where r.bolim_id is null and r.tr_usul in ('tkm', 'narx_ichida') and r.kat = 'ОБ'), 0) as tr_ex_ob,
      coalesce(sum(r.s) filter (where r.bolim_id is null and (r.kat is null or r.kat not in ('ЧЕЛ','МАШ','МАТ','М/К','КАБ','БЕЗСКЛАД','ОБ'))), 0) as nomalum,
      coalesce(sum(r.s) filter (where r.turi = 'svod'), 0) as svod,
      coalesce(sum(r.s) filter (where r.turi = 'subpudrat'), 0) as subpudrat,
      coalesce(sum(r.s) filter (where r.turi = 'ustamasiz'), 0) as ustamasiz,
      coalesce(sum(r.h) filter (where r.bolim_id is null and r.kat = 'ЧЕЛ' and r.birlik ~ '^(ЧЕЛ|чел|Чел)'), 0) as chel_soat,
      coalesce(sum(r.h) filter (where r.bolim_id is null and r.kat = 'МАШ' and r.birlik ~ '^(МАШ|маш|Маш)'), 0) as mash_soat,
      coalesce(sum(r.h) filter (where r.bolim_id is null and r.kat = 'МАШ' and r.birlik ~ '^(ЧЕЛ|чел|Чел)'), 0) as mashinist_soat,
      count(*) filter (where r.narxsiz) as narxsiz_soni,
      count(*) filter (where r.s is not null and r.s <> 0) as qator_soni,
      sum(r.osh) filter (where r.osh > 0) as osh,
      count(*) filter (where r.osh > 0) as osh_soni
    from r group by r.obyekt_id
  )
  select o.id,
    jsonb_build_object('chel', coalesce(ag.chel, 0), 'mash', coalesce(ag.mash, 0), 'mat', coalesce(ag.mat, 0), 'ob', coalesce(ag.ob, 0),
      'mk', coalesce(ag.mk, 0), 'kab', coalesce(ag.kab, 0), 'bez', coalesce(ag.bez, 0),
      'tr_ex_mat', coalesce(ag.tr_ex_mat, 0), 'tr_ex_kab', coalesce(ag.tr_ex_kab, 0), 'tr_ex_ob', coalesce(ag.tr_ex_ob, 0), 'nomalum', coalesce(ag.nomalum, 0),
      'svod', coalesce(ag.svod, 0), 'svod_qqssiz', coalesce(svq.qqssiz, 0), 'subpudrat', coalesce(ag.subpudrat, 0), 'ustamasiz', coalesce(ag.ustamasiz, 0),
      'svod_qqs_bilan', coalesce(svq.summa_qqs_bilan, 0), 'svod_summa_qqssiz', coalesce(svq.summa_qqssiz, 0), 'svod_summa_soni', coalesce(svq.summa_soni, 0),
      'chel_soat', coalesce(ag.chel_soat, 0), 'mash_soat', coalesce(ag.mash_soat, 0), 'mashinist_soat', coalesce(ag.mashinist_soat, 0),
      'narxsiz_soni', coalesce(ag.narxsiz_soni, 0), 'qator_soni', coalesce(ag.qator_soni, 0),
      'subpudratchilar', coalesce(sub.royxat, '[]'::jsonb))
    || case when p_olchov = 'fakt' then jsonb_build_object('smetadan_oshgan', coalesce(ag.osh, 0), 'smetadan_oshgan_soni', coalesce(ag.osh_soni, 0))
            else '{}'::jsonb end
  from unnest(p_obyekt_ids) as o(id)
  left join ag on ag.obyekt_id = o.id
  left join svq on svq.obyekt_id = o.id
  left join sub on sub.obyekt_id = o.id;
end
$function$;

-- B) transport chiqarish: custom reja
create or replace function public._t2_transport_chiqar_v1(p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public', 'pg_temp'
 set plan_cache_mode to 'force_custom_plan'
as $fn$
begin
  return (
  with recursive yr as (
    select y.qator_id as id from public.t2_svod_yaxlit y where y.obyekt_id = p_obyekt_id and y.faol
    union
    select q.id from public.t2_qator q join yr on q.ota_id = yr.id
  )
  select jsonb_build_object(
    'tr_ex_mat', coalesce(sum(q.summa) filter (where q.kat in ('МАТ', 'М/К', 'БЕЗСКЛАД')), 0),
    'tr_ex_kab', coalesce(sum(q.summa) filter (where q.kat = 'КАБ'), 0),
    'tr_ex_ob',  coalesce(sum(q.summa) filter (where q.kat = 'ОБ'), 0))
    from public.t2_qator q
   where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
     and q.transport_usul in ('tkm', 'narx_ichida') and q.tur in ('rs', 'mat', 'ob')
     and public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)
     and not exists (select 1 from public.t2_qator c where c.ota_id = q.id)
     and not exists (select 1 from yr where yr.id = q.id)
  );
end
$fn$;

-- C) kichik qisman indeks (transport_usul odatda NULL: prodda 298 / 140 714 qator)
create index if not exists t2_qator_transport_usul_ix on public.t2_qator (obyekt_id) where transport_usul in ('tkm', 'narx_ichida');

-- D) t2_obyekt_jami: jonli yo'lda farzand kesimi indeks bo'yicha
CREATE OR REPLACE VIEW public.t2_obyekt_jami AS
 SELECT o.id,
    o.nom,
    o.tur,
    COALESCE(jk.qator_soni, a.qator_soni, 0::bigint) AS qator_soni,
    COALESCE(jk.razdel, a.razdel, 0::bigint) AS razdel,
    COALESCE(jk.ish, a.ish, 0::bigint) AS ish,
    COALESCE(jk.resurs, a.resurs, 0::bigint) AS resurs,
    COALESCE(jk.jami, a.barg_asl) AS jami,
    COALESCE(jk.narxsiz, a.narxsiz, 0::bigint) AS narxsiz,
    COALESCE(jk.chel, a.chel) AS chel,
    COALESCE(jk.mash, a.mash) AS mash,
    COALESCE(jk.mat, a.mat) AS mat,
    COALESCE(jk.ob, a.ob) AS ob,
    o.yangilandi,
    o.kompaniya_id,
    o.lat,
    o.lng,
    o.versiya,
    o.loyiha_id
   FROM t2_obyekt o
     LEFT JOIN ( SELECT k.obyekt_id,
            k.qator_soni,
            k.razdel,
            k.ish,
            k.resurs,
            k.jami,
            k.narxsiz,
            k.chel,
            k.mash,
            k.mat,
            k.ob,
            k.hisoblandi
           FROM t2_obyekt_jami_kesh k
          WHERE NOT (EXISTS ( SELECT 1
                   FROM t2_obyekt_kesh_iflos i
                  WHERE i.obyekt_id = k.obyekt_id))) jk ON jk.obyekt_id = o.id
     LEFT JOIN LATERAL ( SELECT count(*) AS qator_soni,
            count(*) FILTER (WHERE q.tur = 'rz'::text) AS razdel,
            count(*) FILTER (WHERE q.tur = 'bl'::text) AS ish,
            count(*) FILTER (WHERE q.tur = 'rs'::text) AS resurs,
            sum(q.summa) FILTER (WHERE NOT ch.bor AND t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)) AS barg_asl,
            count(DISTINCT ROW(upper(btrim(COALESCE(q.nom, ''::text))), COALESCE(q.birlik, ''::text))) FILTER (WHERE (q.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])) AND q.narx IS NULL AND COALESCE(q.nom, ''::text) !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ'::text) AS narxsiz,
            sum(q.summa) FILTER (WHERE (q.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])) AND q.kat = 'ЧЕЛ'::text AND t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)) AS chel,
            sum(q.summa) FILTER (WHERE (q.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])) AND q.kat = 'МАШ'::text AND t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)) AS mash,
            sum(q.summa) FILTER (WHERE (q.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])) AND q.kat = 'МАТ'::text AND t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)) AS mat,
            sum(q.summa) FILTER (WHERE (q.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])) AND q.kat = 'ОБ'::text AND t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)) AS ob
           FROM t2_qator q
             CROSS JOIN LATERAL ( SELECT EXISTS ( SELECT 1
                   FROM t2_qator c
                  WHERE c.ota_id = q.id AND c.obyekt_id = o.id) AS bor) ch
          WHERE q.obyekt_id = o.id AND q.versiya_holat = 'faol'::text AND jk.obyekt_id IS NULL) a ON true
  WHERE o.holat <> 'bekor'::text;

commit;
