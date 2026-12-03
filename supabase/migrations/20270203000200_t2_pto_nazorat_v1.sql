-- 20270203000200_t2_pto_nazorat_v1 — «PTO nazorat» hisoboti (tun dasturi 2.2). FAQAT O'QISH; jadval/ma'lumot/trigger o'zgarmaydi.
--
-- VAZIFALAR A11 (6: F-2 ≠ reestr; 7: F-2 > fakt) va A13 (reestr yetim qatorlar, dublikat gumonlari) qo'lda tekshiruvini
-- obyekt bo'yicha avtomatik tekshiruvga aylantiradi. HECH NARSA O'ZI TUZATILMAYDI — faqat ro'yxat («gumon»).
--
-- t2_pto_nazorat_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_limit default 50) → jsonb, 5 bo'lim:
--   1) f2_reestr_farq  — F-2 akti ustamali jami (mavjud _t2_f2_ustamali, NDS siz; yangi formula YO'Q) ≠ rasmiy reestr
--                        (t2_f2_reestr_jami.qqssiz, faol qator). Tolerans = t2_akt_reestr viewidagi bilan bir xil: max(1, |reestr|·0.0001).
--                        Ustamali noma'lum (NULL) bo'lsa — farq HISOBLANMAYDI (nomalum_soni); reestrsiz tasdiqlangan akt — reestr_yoq_soni.
--   2) f2_fakt_ortiqcha — t2_qator_holat (faol versiya, AGENTS §2c): f2_hajm > fakt_hajm (qator darajasida). fakt NULL — hisobga olinmaydi.
--   3) reestr_yetim    — obyektning faol shartnomasidagi reestr qatori: akt_id NULL | akt topilmadi | akt bekor. Faqat taxminiy akt
--                        (raqami bir xil) ko'rsatiladi, bog'lash O'ZI qilinmaydi.
--   4) narxsiz         — jamiga kirgan (tur='f2', holat<>'bekor') qatorlar: COALESCE(certified_amount, summa) IS NULL (narx_yoq) yoki = 0,
--                        hajm<>0 (narx_nol). Pul NULL — NULL qoladi (0 emas).
--   5) dublikat_gumon  — heuristika: faqat ish qatorlari (t2_qator.tur='bl', kod bo'sh emas, hajm<>0) F-2 aktlarda.
--                        kalit = (upper(trim(kod)), ota_id = bo'lim, hajm). «bir_akt»: bitta aktda kalit ≥2 marta;
--                        «akt_aro»: kalit ≥2 TURLI aktda. Tuzatish bilan almashtirilgan (t2_akt_correction_link.original) va bekor aktlar chiqarilgan.
-- Har bo'lim: soni (to'liq), royxat (p_limit gacha, 1..200), kesilgan (soni > royxat). Chiqish chegaralangan.
-- Ruxsat: a'zolik (t2_actor_kompaniya_azo_tekshir) + f2.read; obyekt kompaniyaga tegishli bo'lishi shart. statement_timeout funksiya ichida 20s.
-- PRODGA L0 qo'llaydi (agent qo'llamaydi). Rollback: 20270203000200_t2_pto_nazorat_v1.rollback.sql

begin;

create or replace function public.t2_pto_nazorat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_limit integer default 50)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
set statement_timeout = '20s'
as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_obyekt_nom text;
  v_n1 integer; v_l1 jsonb; v_nom1 integer; v_yoq1 integer;
  v_n2 integer; v_l2 jsonb;
  v_n3 integer; v_l3 jsonb;
  v_n4 integer; v_l4 jsonb; v_yoq4 integer; v_nol4 integer;
  v_n5 integer; v_l5 jsonb;
begin
  if p_kompaniya_id is null or p_actor_id is null or p_obyekt_id is null then
    return jsonb_build_object('ok', false, 'code', 'PARAMS');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  select o.nom into v_obyekt_nom from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI'); end if;

  /* 1) F-2 ≠ reestr (akt darajasida). Faqat reestr qatori bor aktlar solishtiriladi. */
  with aktlar as (
    select a.id, a.raqam, a.oy, a.holat, a.shartnoma_id
      from public.t2_akt a
     where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat <> 'bekor'
       and not exists (select 1 from public.t2_akt_correction_link cl where cl.original_akt_id = a.id)),
  tahlil as (
    select a.id as akt_id, a.raqam as akt_raqam, a.oy, r.id as reestr_id, r.raqam as reestr_raqam, r.qqssiz as reestr_qqssiz,
           nullif(u.j->>'ustamali', '')::numeric as ustamali, nullif(u.j->>'pryamye', '')::numeric as ustamasiz
      from aktlar a
      join public.t2_f2_reestr_jami r on r.akt_id = a.id and r.holat = 'faol' and r.kompaniya_id = p_kompaniya_id
     cross join lateral (select public._t2_f2_ustamali(p_kompaniya_id, coalesce(a.shartnoma_id, r.shartnoma_id), array[a.id]) as j) u),
  farqli as (
    select t.*, (t.ustamali - t.reestr_qqssiz) as farq,
           row_number() over (order by abs(t.ustamali - t.reestr_qqssiz) desc, t.akt_id) as rn
      from tahlil t
     where t.ustamali is not null and t.reestr_qqssiz is not null
       and abs(t.ustamali - t.reestr_qqssiz) > greatest(1::numeric, abs(t.reestr_qqssiz) * 0.0001))
  select (select count(*) from farqli),
         coalesce((select jsonb_agg(jsonb_build_object('akt_id', f.akt_id, 'akt_raqam', f.akt_raqam, 'oy', f.oy, 'reestr_id', f.reestr_id,
                   'reestr_raqam', f.reestr_raqam, 'reestr_qqssiz', f.reestr_qqssiz, 'ustamali', f.ustamali, 'ustamasiz', f.ustamasiz, 'farq', f.farq)
                   order by f.rn) from farqli f where f.rn <= v_lim), '[]'::jsonb),
         (select count(*) from tahlil t where t.ustamali is null or t.reestr_qqssiz is null),
         (select count(*) from public.t2_akt a where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'tasdiqlangan'
             and not exists (select 1 from public.t2_akt_correction_link cl where cl.original_akt_id = a.id)
             and not exists (select 1 from public.t2_f2_reestr_jami r where r.akt_id = a.id and r.holat = 'faol'))
    into v_n1, v_l1, v_nom1, v_yoq1;

  /* 2) F-2 > fakt (qator darajasida; faqat joriy smeta versiyasi — AGENTS §2c, versiya_holat = 'faol'). */
  with oshgan as (
    select h.qator_id, h.kod, h.nom, h.birlik, h.f2_hajm, h.fakt_hajm, (h.f2_hajm - h.fakt_hajm) as ortiqcha_hajm,
           case when h.f2_summa_yoq > 0 then null else h.f2_summa end as f2_summa, h.f2_narx,
           row_number() over (order by (h.f2_hajm - h.fakt_hajm) * coalesce(h.f2_narx, 0) desc, (h.f2_hajm - h.fakt_hajm) desc, h.qator_id) as rn
      from public.t2_qator_holat h
     where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol'
       and h.f2_hajm > 0 and h.fakt_hajm is not null and h.f2_hajm - h.fakt_hajm > 0.0005)
  select (select count(*) from oshgan),
         coalesce((select jsonb_agg(jsonb_build_object('qator_id', o.qator_id, 'kod', o.kod, 'nom', left(o.nom, 200), 'birlik', o.birlik,
                   'f2_hajm', o.f2_hajm, 'fakt_hajm', o.fakt_hajm, 'ortiqcha_hajm', o.ortiqcha_hajm,
                   'ortiqcha_summa', case when o.f2_narx is null then null else round(o.ortiqcha_hajm * o.f2_narx, 2) end,
                   'f2_summa', o.f2_summa,
                   'aktlar', (select coalesce(jsonb_agg(z.akt_id order by z.akt_id), '[]'::jsonb) from (
                        select distinct aq.akt_id from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                         where aq.qator_id = o.qator_id and a.tur = 'f2' and a.holat <> 'bekor' order by aq.akt_id limit 5) z))
                   order by o.rn) from oshgan o where o.rn <= v_lim), '[]'::jsonb)
    into v_n2, v_l2;

  /* 3) Reestr yetim qatorlar. Obyektga shartnoma orqali bog'lanadi (akt_id NULL qatorda boshqa yo'l yo'q). */
  with yetim as (
    select r.id as reestr_id, r.raqam, r.shartnoma_id, r.lot, r.obyekt_ish, r.oy, r.qqssiz, r.akt_id,
           case when r.akt_id is null then 'akt_yoq' when a.id is null then 'akt_topilmadi' else 'akt_bekor' end as sabab,
           (select count(*) from public.t2_shartnoma_bog b2 where b2.shartnoma_id = r.shartnoma_id and b2.holat = 'faol') > 1 as kop_obyektli,
           (select coalesce(jsonb_agg(x.id order by x.id), '[]'::jsonb) from (
                select a2.id from public.t2_akt a2
                 where a2.obyekt_id = p_obyekt_id and a2.kompaniya_id = p_kompaniya_id and a2.tur = 'f2' and a2.holat <> 'bekor'
                   and a2.raqam is not null and btrim(a2.raqam) = btrim(r.raqam) order by a2.id limit 5) x) as taxminiy_aktlar,
           row_number() over (order by r.oy nulls last, r.raqam, r.id) as rn
      from public.t2_f2_reestr_jami r
      join public.t2_shartnoma_bog b on b.shartnoma_id = r.shartnoma_id and b.obyekt_id = p_obyekt_id and b.holat = 'faol'
      left join public.t2_akt a on a.id = r.akt_id
     where r.kompaniya_id = p_kompaniya_id and r.holat = 'faol'
       and (r.akt_id is null or a.id is null or a.holat = 'bekor'))
  select (select count(*) from yetim),
         coalesce((select jsonb_agg(jsonb_build_object('reestr_id', y.reestr_id, 'raqam', y.raqam, 'shartnoma_id', y.shartnoma_id, 'lot', y.lot,
                   'obyekt_ish', left(y.obyekt_ish, 200), 'oy', y.oy, 'qqssiz', y.qqssiz, 'akt_id', y.akt_id, 'sabab', y.sabab,
                   'kop_obyektli', y.kop_obyektli, 'taxminiy_aktlar', y.taxminiy_aktlar) order by y.rn) from yetim y where y.rn <= v_lim), '[]'::jsonb)
    into v_n3, v_l3;

  /* 4) Narxsiz / nol narxli qatorlar, jamiga kirgan F-2 aktlarda (f2_summa_yoq bilan bir xil ta'rif; pul NULL ≠ 0). */
  with q as (
    select aq.id as akt_qator_id, aq.akt_id, aq.qator_id, a.raqam as akt_raqam, a.oy, qq.kod, qq.nom, qq.birlik,
           coalesce(aq.certified_quantity, aq.hajm) as hajm, aq.narx, coalesce(aq.certified_amount, aq.summa) as summa,
           case when coalesce(aq.certified_amount, aq.summa) is null then 'narx_yoq' else 'narx_nol' end as tur,
           row_number() over (order by a.oy nulls last, aq.akt_id, aq.id) as rn
      from public.t2_akt a
      join public.t2_akt_qator aq on aq.akt_id = a.id
      left join public.t2_qator qq on qq.id = aq.qator_id
     where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat <> 'bekor'
       and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0
       and (coalesce(aq.certified_amount, aq.summa) is null or coalesce(aq.certified_amount, aq.summa) = 0))
  select (select count(*) from q), (select count(*) from q where q.tur = 'narx_yoq'), (select count(*) from q where q.tur = 'narx_nol'),
         coalesce((select jsonb_agg(jsonb_build_object('akt_qator_id', x.akt_qator_id, 'akt_id', x.akt_id, 'akt_raqam', x.akt_raqam, 'oy', x.oy,
                   'qator_id', x.qator_id, 'kod', x.kod, 'nom', left(x.nom, 200), 'birlik', x.birlik, 'hajm', x.hajm, 'narx', x.narx,
                   'summa', x.summa, 'tur', x.tur) order by x.rn) from q x where x.rn <= v_lim), '[]'::jsonb)
    into v_n4, v_yoq4, v_nol4, v_l4;

  /* 5) Dublikat gumonlari (heuristika yuqorida). Tarix o'quvchisi — versiya: tarix (F-2 qatorlari smeta versiyasidan mustaqil). */
  with asos as (
    select aq.id as akt_qator_id, aq.akt_id, aq.qator_id, upper(btrim(qq.kod)) as kod_kalit, qq.nom, qq.ota_id, aq.hajm,
           coalesce(aq.certified_amount, aq.summa) as summa
      from public.t2_akt a
      join public.t2_akt_qator aq on aq.akt_id = a.id
      join public.t2_qator qq on qq.id = aq.qator_id
     where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat <> 'bekor'
       and not exists (select 1 from public.t2_akt_correction_link cl where cl.original_akt_id = a.id)
       and qq.tur = 'bl' and qq.kod is not null and btrim(qq.kod) <> '' and aq.hajm is not null and aq.hajm <> 0),
  bir_akt as (
    select 'bir_akt'::text as tur, s.kod_kalit, s.ota_id, s.hajm, count(*)::integer as marta, array[s.akt_id] as aktlar,
           (array_agg(s.akt_qator_id order by s.akt_qator_id))[1:10] as akt_qatorlar, min(s.nom) as nom,
           case when bool_or(s.summa is null) then null else sum(s.summa) end as summa
      from asos s group by s.akt_id, s.kod_kalit, s.ota_id, s.hajm having count(*) > 1),
  akt_aro as (
    select 'akt_aro'::text, s.kod_kalit, s.ota_id, s.hajm, count(*)::integer, array_agg(distinct s.akt_id order by s.akt_id),
           (array_agg(s.akt_qator_id order by s.akt_qator_id))[1:10], min(s.nom),
           case when bool_or(s.summa is null) then null else sum(s.summa) end
      from asos s group by s.kod_kalit, s.ota_id, s.hajm having count(distinct s.akt_id) > 1),
  hammasi as (
    select b.*, row_number() over (order by b.marta desc, b.kod_kalit, b.hajm, b.tur) as rn
      from (select * from bir_akt union all select * from akt_aro) b)
  select (select count(*) from hammasi),
         coalesce((select jsonb_agg(jsonb_build_object('tur', h.tur, 'kod', h.kod_kalit, 'bolim_id', h.ota_id, 'hajm', h.hajm, 'marta', h.marta,
                   'nom', left(h.nom, 200), 'aktlar', to_jsonb(h.aktlar), 'akt_qatorlar', to_jsonb(h.akt_qatorlar), 'summa', h.summa,
                   'gumon', true) order by h.rn) from hammasi h where h.rn <= v_lim), '[]'::jsonb)
    into v_n5, v_l5;

  return jsonb_build_object(
    'ok', true, 'versiya', 1, 'generated_at', now(),
    'obyekt_id', p_obyekt_id, 'obyekt_nom', v_obyekt_nom, 'limit', v_lim,
    'jami', v_n1 + v_n2 + v_n3 + v_n4 + v_n5,
    'bolimlar', jsonb_build_object(
      'f2_reestr_farq', jsonb_build_object('soni', v_n1, 'nomalum_soni', v_nom1, 'reestr_yoq_soni', v_yoq1, 'kesilgan', v_n1 > v_lim, 'royxat', v_l1),
      'f2_fakt_ortiqcha', jsonb_build_object('soni', v_n2, 'kesilgan', v_n2 > v_lim, 'royxat', v_l2),
      'reestr_yetim', jsonb_build_object('soni', v_n3, 'kesilgan', v_n3 > v_lim, 'royxat', v_l3),
      'narxsiz', jsonb_build_object('soni', v_n4, 'narx_yoq_soni', v_yoq4, 'narx_nol_soni', v_nol4, 'kesilgan', v_n4 > v_lim, 'royxat', v_l4),
      'dublikat_gumon', jsonb_build_object('soni', v_n5, 'kesilgan', v_n5 > v_lim, 'royxat', v_l5)));
end $$;

comment on function public.t2_pto_nazorat_v1(bigint, bigint, bigint, integer) is
  'PTO nazorat (A11/A13): F-2 ≠ reestr, F-2 > fakt, yetim reestr, narxsiz, dublikat gumon. FAQAT O''QISH, hech narsa tuzatilmaydi. versiya: tarix (F-2 akt qatorlari smeta versiyasidan mustaqil; smeta asosi — t2_qator_holat faol).';

revoke all on function public.t2_pto_nazorat_v1(bigint, bigint, bigint, integer) from public, anon, authenticated;
grant execute on function public.t2_pto_nazorat_v1(bigint, bigint, bigint, integer) to service_role;

commit;
