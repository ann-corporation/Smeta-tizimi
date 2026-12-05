-- PROD-REBASE (2026-12-05): migratsiya prodning JORIY ta'riflari ustiga qayta yozildi: (a) _t2_summa_agg_v1 7 arg prodda #931 (20270209000200) dan beri
--   LANGUAGE plpgsql + plan_cache_mode=force_custom_plan + #variable_conflict use_column (md5 prosrc 5f7b2bca...) — 8 arg yadro va 7 arg wrapper shu shaklda;
--   (b) _t2_summa_paket_v1 5 arg prodda 20261221620000 (smetadan_tashqari) dan beri siz-qismda `|| _t2_summa_paket_tashqari_v1(a.agg, n.x->'nk')` ni qo'shadi —
--   6 arg tana ham shuni saqlaydi. Rollback prodning shu joriy ta'riflarini tiklaydi.
-- 20270203000300 - F-2 oynasi: SAQLANMAGAN qoralama jami SERVER yadrosidan (egasi 2026-11-17 «F2 oynasi: saqlanmagan qoralama ham server dvigatelidan chiqishi kerak»).
-- Yangi formula YO'Q: `_t2_summa_agg_v1` / `_t2_summa_paket_v1` (akt jami bilan bir xil yadro) ga ixtiyoriy `p_qoralama` jsonb qo'shildi: berilsa
-- akt qatorlari o'rniga SHU qatorlar (sbT2AktYaratV2 / f2_qoralama_yangila payloadi shaklida) olinadi; null bo'lsa natija AYNAN avvalgidek.
-- Eski 7/5 argumentli imzolar yupqa wrapper (bitta tana). Yangi o'lchov 'qoralama_yangi' - hali akt yo'q qoralama (podvalsiz).
-- t2_f2_qoralama_preview_v1: FAQAT O'QISH (stable, yozmaydi), faqat shu obyekt qatorlari, statement_timeout 10s, <= 20000 qator.
-- Saqlangan akt qatori: hajm=certified_quantity, narx=certified_unit_price (narxsiz bo'lsa NULL), summa = hajm*narx (generated), hujjat summasi = certified_amount.
-- NULL = noma'lum: narxsiz qator summasi NULL, narxsiz_soni da sanaladi, 0 emas. Qo'llanmagan: L0 qo'llaydi. Rollback: .rollback.sql.
begin;

-- Tartib himoyasi: #850 (transport_toliq, 'ish' usuli) shu migratsiyadan KEYIN qo'llanadi. Agar 7 arg yadroda 'ish' allaqachon bor bo'lsa, bu fayl uni (8 arg tanada) yo'qotardi.
do $g$ begin
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_t2_summa_agg_v1' and p.pronargs = 7 and p.prosrc like '%''narx_ichida'', ''ish''%') then
    raise exception 'F2_QORALAMA_TARTIB: _t2_summa_agg_v1 da transport usuli ish bor (#850 oldin qo''llangan) - avval shu migratsiya, keyin 20270204000600';
  end if;
end $g$;

create or replace function public._t2_f2_qoralama_qator_v1(p jsonb)
returns table(ord int, qator_id bigint, qty numeric, narx numeric, amt numeric, summa numeric, raw_snapshot jsonb)
language sql immutable set search_path = public, pg_temp as $$
  select e.n::int, (e.x->>'qator_id')::bigint, (e.x->>'certified_quantity')::numeric,
         case when f.nx then null else (e.x->>'certified_unit_price')::numeric end,
         case when f.nx then null else (e.x->>'certified_amount')::numeric end,
         (e.x->>'certified_quantity')::numeric * case when f.nx then null else (e.x->>'certified_unit_price')::numeric end,
         e.x->'raw_snapshot'
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality e(x, n)
   cross join lateral (select coalesce((e.x->>'price_intentionally_absent')::boolean, false) as nx) f;
$$;
revoke all on function public._t2_f2_qoralama_qator_v1(jsonb) from public, anon, authenticated;
grant execute on function public._t2_f2_qoralama_qator_v1(jsonb) to service_role;

CREATE OR REPLACE FUNCTION public._t2_summa_agg_v1(p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[], p_dan date, p_gacha date, p_podval text, p_blok text, p_qoralama jsonb)
 RETURNS TABLE(obyekt_id bigint, agg jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
#variable_conflict use_column
begin
  return query
  with recursive
  ov as (select x.* from public._t2_f2_qoralama_qator_v1(p_qoralama) x),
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
      -- 20270203000300: saqlanmagan qoralama (p_qoralama) bo'lsa akt qatorlari o'rniga SHU qatorlar (saqlash payloadi) olinadi; null - avvalgidek.
      join lateral (
        select q1.qator_id, q1.certified_amount, q1.summa, q1.certified_quantity, q1.hajm, q1.raw_snapshot
          from public.t2_akt_qator q1 where q1.akt_id = a.id and p_qoralama is null
        union all
        select o.qator_id, o.amt, o.summa, o.qty, o.qty, o.raw_snapshot from ov o where p_qoralama is not null and p_olchov = 'aktlar'
      ) aq on true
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
    union all
    -- Yangi (hali akt yo'q) qoralama: podvalsiz, faqat 'siz' qism.
    select o.qator_id, coalesce(o.amt, o.summa), coalesce(o.qty, 0), (coalesce(o.amt, o.summa) is null and coalesce(o.qty, 0) <> 0), null::numeric
      from ov o where p_olchov = 'qoralama_yangi' and coalesce(p_podval, 'hammasi') <> 'bor'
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
revoke all on function public._t2_summa_agg_v1(bigint[], text, bigint[], date, date, text, text, jsonb) from public, anon, authenticated;
grant execute on function public._t2_summa_agg_v1(bigint[], text, bigint[], date, date, text, text, jsonb) to service_role;

-- Eski 7 argumentli imzo: wrapper (natija avvalgidek).
CREATE OR REPLACE FUNCTION public._t2_summa_agg_v1(p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[], p_dan date, p_gacha date, p_podval text, p_blok text)
 RETURNS TABLE(obyekt_id bigint, agg jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
#variable_conflict use_column
begin
  return query select x.obyekt_id, x.agg from public._t2_summa_agg_v1(p_obyekt_ids, p_olchov, p_akt_ids, p_dan, p_gacha, p_podval, p_blok, null::jsonb) x;
end
$function$;

create or replace function public._t2_summa_paket_v1(
  p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[], p_dan date, p_gacha date, p_qoralama jsonb)
returns table(obyekt_id bigint, paket jsonb)
language sql stable set search_path = public, pg_temp as $$
  with siz as (
    select a.obyekt_id,
           public._t2_summa_paket_hisob_v1(a.agg, n.x->'nk')
             || jsonb_build_object('nk_manba', n.x->>'nk_manba', 'podval_id', n.x->'podval_id', 'olchov', p_olchov) || public._t2_summa_paket_tashqari_v1(a.agg, n.x->'nk') as paket
      from public._t2_summa_agg_v1(p_obyekt_ids, p_olchov, p_akt_ids, p_dan, p_gacha, 'siz', null, p_qoralama) a
      cross join lateral (select public._t2_obyekt_nk_v1(a.obyekt_id) as x) n
     where n.x is not null
  ),
  bor as (
    select ap.obyekt_id, ap.akt_id, ap.blok, public._t2_summa_paket_hisob_v1(g.agg, ap.nk) as paket
      from (select p.akt_id, p.blok, p.nk, a.obyekt_id
              from public.t2_akt_podval p
              join public.t2_akt a on a.id = p.akt_id
             where p_olchov in ('f2', 'f2_qoralama', 'aktlar')
               and a.obyekt_id = any(p_obyekt_ids)
               and (p_olchov = 'aktlar' or a.tur = 'f2')
               and case p_olchov
                     when 'f2' then a.holat = 'tasdiqlangan'
                     when 'f2_qoralama' then a.holat = 'qoralama'
                     else a.id = any(coalesce(p_akt_ids, '{}'::bigint[])) end
               and (p_dan is null or a.oy >= p_dan)
               and (p_gacha is null or a.oy <= p_gacha)) ap
      cross join lateral (select x.agg from public._t2_summa_agg_v1(array[ap.obyekt_id], 'aktlar', array[ap.akt_id], null, null, 'bor', ap.blok, p_qoralama) x) g
  )
  select s.obyekt_id,
         case when exists (select 1 from bor b where b.obyekt_id = s.obyekt_id)
              then (public._t2_summa_paket_jam_v1((select jsonb_agg(z.p) from (
                        select s.paket as p
                        union all
                        select b.paket from bor b where b.obyekt_id = s.obyekt_id) z)) - 'obyekt_soni')
                   || jsonb_build_object('nk_manba', s.paket->>'nk_manba', 'podval_id', s.paket->'podval_id', 'olchov', p_olchov,
                        'akt_podvalli', (select count(*) from bor b where b.obyekt_id = s.obyekt_id))
              else s.paket end
    from siz s;
$$;
revoke all on function public._t2_summa_paket_v1(bigint[], text, bigint[], date, date, jsonb) from public, anon, authenticated;
grant execute on function public._t2_summa_paket_v1(bigint[], text, bigint[], date, date, jsonb) to service_role;

create or replace function public._t2_summa_paket_v1(
  p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[] default null, p_dan date default null, p_gacha date default null)
returns table(obyekt_id bigint, paket jsonb)
language sql stable set search_path = public, pg_temp as $$
  select x.obyekt_id, x.paket from public._t2_summa_paket_v1(p_obyekt_ids, p_olchov, p_akt_ids, p_dan, p_gacha, null::jsonb) x;
$$;

-- Saqlanmagan F-2 qoralama preview (faqat o'qish).
create or replace function public.t2_f2_qoralama_preview_v1(p_obyekt_id bigint, p_akt_id bigint, p_actor_id bigint, p_qatorlar jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set statement_timeout to '10s'
as $$
declare v_komp bigint; v_p jsonb; v_soni int; v_bor int; v_dub int; v_q jsonb;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'f2.read');
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'QATORLAR_MASSIV_EMAS'); end if;
  v_soni := jsonb_array_length(p_qatorlar);
  if v_soni > 20000 then return jsonb_build_object('ok', false, 'code', 'QATOR_KOP'); end if;
  if p_akt_id is not null and not exists (select 1 from public.t2_akt a where a.id = p_akt_id and a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'qoralama') then
    return jsonb_build_object('ok', false, 'code', 'AKT_QORALAMA_EMAS');
  end if;
  select count(*), count(distinct o.qator_id), count(*) filter (where o.qator_id is null or o.qty is null) into v_bor, v_dub, v_soni
    from public._t2_f2_qoralama_qator_v1(p_qatorlar) o;
  if v_soni > 0 then return jsonb_build_object('ok', false, 'code', 'QATOR_MIQDOR_YOQ'); end if;
  if v_dub <> v_bor then return jsonb_build_object('ok', false, 'code', 'QATOR_TAKROR'); end if;
  select count(*) into v_soni from public._t2_f2_qoralama_qator_v1(p_qatorlar) o
   join public.t2_qator q on q.id = o.qator_id and q.obyekt_id = p_obyekt_id;
  if v_soni <> v_bor then return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ'); end if;
  select x.paket into v_p from public._t2_summa_paket_v1(array[p_obyekt_id], case when p_akt_id is null then 'qoralama_yangi' else 'aktlar' end,
         case when p_akt_id is null then null else array[p_akt_id] end, null, null, p_qatorlar) x limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('qator_id', o.qator_id, 'hajm', o.qty, 'narx', o.narx, 'summa', coalesce(o.amt, o.summa)) order by o.ord), '[]'::jsonb)
    into v_q from public._t2_f2_qoralama_qator_v1(p_qatorlar) o;
  return jsonb_build_object('ok', true, 'saqlanmagan', true, 'obyekt_id', p_obyekt_id, 'akt_id', p_akt_id, 'qator_soni', v_bor, 'paket', v_p, 'qatorlar', v_q);
end;
$$;
revoke all on function public.t2_f2_qoralama_preview_v1(bigint, bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.t2_f2_qoralama_preview_v1(bigint, bigint, bigint, jsonb) to service_role;
comment on function public.t2_f2_qoralama_preview_v1(bigint, bigint, bigint, jsonb) is
  'Saqlanmagan F-2 qoralama jami: yagona yadro _t2_summa_paket_v1 (p_qoralama), faqat o''qish; saqlagandagi raqam bilan bir xil. f2.read. versiya: texnik — qator mavjudligi faqat id va obyekt bo''yicha tekshiriladi; summa yadrosi faol versiyani o''zi hisobga oladi.';

commit;
