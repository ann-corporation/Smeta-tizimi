-- 20270212012200_t2_narx_anomaliya_v1  (WP-11 narx yaxlitligi: N-01, N-02, N-03, N-05, N-06, N-07, N-08)
--
-- MUAMMO: bir kod bir narx bo'lishi tekshirilmaydi; birlik bilan narx masshtabi (kg narxida tonna narxi) tekshirilmaydi;
-- shubhali narxlar, narxsiz yoki takror resursli normalar, bir shifrdagi mehnat farqi, obyekt ichida bir material ikki narxda -
-- hammasi qo'lda topiladi.
--
-- YECHIM: FAQAT O'QIYDIGAN hisobot `t2_narx_anomaliya_v1`. Hech narsa yozilmaydi, hech qaysi narx/summa o'zgarmaydi, pul formulasi yo'q.
-- Qatorlarni tuzatish - egasining qarori (qaror tugmasi shu yerda yo'q). Faqat faol smeta (versiya_holat = 'faol').
--
-- BO'LIMLAR (javob kalitlari):
--   bir_kod_ikki_narx        N-01  bir kod + bir birlik, lekin bir nechta narx (nol narx - ongli nol, hisobga olinmaydi)
--   birlik_masshtab          N-02  kg/t birlikda narx shu kod medianasidan ~1000 marta farq qiladi (kg narxida tonna narxi)
--   shubhali_narx            N-03  (a) median bilan nisbat >= chegara; (b) tiyinli bir xil narx turli kod va turli nomda
--   obyekt_ichida_ikki_narx  N-07  bir obyektda bir xil kod (yoki bir xil nom) + birlik, lekin bir necha narx
--   norma_narxsiz            N-05  ish (bl): resursi narxsiz yoki umuman resursi yo'q va o'zi ham narxsiz
--   norma_xatolari           N-06  takror resurs; mashina-soat chegaradan katta; bir shifr + birlikda mehnat sarfi keskin farq
--   N-08: `_t2_kod_kalit_v1` - raqamli kodning bosh nollari tushiriladi ('003456' = '3456'); MCP tomonda ham shu qoida.
--
-- Cheklovlar (aniq aytiladi, javobdagi `eslatma`): t2_qator da hudud va davr ustuni yo'q, shuning uchun "bir kod / hudud / davr"
-- tekshiruvi bir kod + bir birlik darajasida; kod harf/raqam ko'rinishi (Kirill/Lotin o'xshash harf) bu yerda tenglashtirilmaydi.
-- Birlik-narx ABSOLYUT oralig'i (katalog) yo'q - faqat shu kodning o'z medianasi bilan nisbat. Yangi yozuvni RAD etish - alohida
-- (yozuv yo'li) ish, bu migratsiyada yo'q.
--
-- Huquq: faqat service_role; actor kompaniya a'zosi va 'smeta.read'. Jadval/indeks/ustun yo'q. Migratsiyani EGASI qo'llaydi.
begin;

create or replace function public._t2_kod_kalit_v1(p_kod text)
returns text
language sql
immutable
parallel safe
set search_path = public, pg_temp
as $$
  select case
    when nullif(btrim(p_kod), '') is null then null
    when btrim(p_kod) ~ '^[0-9]+$' then coalesce(nullif(ltrim(btrim(p_kod), '0'), ''), '0')
    else upper(regexp_replace(btrim(p_kod), '\s+', '', 'g'))
  end;
$$;
revoke all on function public._t2_kod_kalit_v1(text) from public, anon, authenticated;
grant execute on function public._t2_kod_kalit_v1(text) to service_role;
comment on function public._t2_kod_kalit_v1(text) is 'versiya: texnik. Kod kaliti: raqamli kodning bosh nollari tushiriladi, boshqasi katta harf va probelsiz. Faqat taqqoslash uchun.';

create or replace function public.t2_narx_anomaliya_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_limit integer default 50,
  p_nisbat numeric default 10, p_mash_soat numeric default 24, p_mehnat_nisbat numeric default 3)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set statement_timeout = '120s'
as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_nis numeric := greatest(coalesce(p_nisbat, 10), 2);
  v_mash numeric := greatest(coalesce(p_mash_soat, 24), 0);
  v_meh numeric := greatest(coalesce(p_mehnat_nisbat, 3), 1.5);
  v_res jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;

  with p as materialized (
    select q.id, q.obyekt_id, q.ota_id, q.tur, q.kat, q.kod, q.nom, q.narx, q.norma,
           public._t2_kod_kalit_v1(q.kod) as kk,
           upper(regexp_replace(btrim(coalesce(q.birlik, '')), '[.\s]', '', 'g')) as bk,
           nullif(upper(regexp_replace(replace(replace(btrim(coalesce(q.nom, '')), U&'\0401', U&'\0415'), U&'\0451', U&'\0435'), '\s+', ' ', 'g')), '') as nk
      from public.t2_qator q
     where q.kompaniya_id = p_kompaniya_id
       and q.versiya_holat = 'faol'
       and (p_obyekt_id is null or q.obyekt_id = p_obyekt_id)
       and q.tur in ('rs', 'mat', 'ob', 'bl')
  ),
  res as materialized (   -- narxli resurs qatorlari (narx 0 = ongli nol, anomaliyada qatnashmaydi)
    select p.*,
           case when p.bk in ('KG', U&'\041A\0413') then 1
                when p.bk in ('T', U&'\0422', 'TN', U&'\0422\041D') then 1000 end as kgf
      from p
     where p.tur in ('rs', 'mat', 'ob') and p.narx is not null and p.narx > 0
  ),
  -- N-01
  g1a as (
    select kk, bk, round(narx, 2) as narx, count(*) as n, count(distinct obyekt_id) as ob, min(id) as misol_id
      from res where kk is not null group by kk, bk, round(narx, 2)
  ),
  g1 as (
    select kk, bk, count(*) as farqli_narx, sum(n)::bigint as qator_soni, min(narx) as eng_kam, max(narx) as eng_katta,
           round(max(narx) / nullif(min(narx), 0), 4) as nisbat,
           jsonb_agg(jsonb_build_object('narx', narx, 'qator_soni', n, 'obyekt_soni', ob, 'misol_qator_id', misol_id) order by n desc, narx) as narxlar
      from g1a group by kk, bk having count(*) > 1
  ),
  -- N-02 / N-03(a): shu kod + birlik guruhi (kg va t bitta guruh, kg ga keltirilgan) medianasi bilan nisbat
  rb as (
    select res.*, case when kgf is not null then 'MASSA' else bk end as guruh, narx / coalesce(kgf, 1) as bn from res where kk is not null
  ),
  med as (
    select kk, guruh, count(*) as n, percentile_cont(0.5) within group (order by bn::float8)::numeric as m
      from rb group by kk, guruh having count(*) >= 3
  ),
  ot as (
    select rb.id, rb.obyekt_id, rb.kk, rb.bk, rb.nom, rb.narx, round(med.m, 4) as median_narx, med.n as guruh_qator_soni,
           round(case when rb.bn >= med.m then rb.bn / nullif(med.m, 0) else med.m / nullif(rb.bn, 0) end, 2) as nisbat,
           (rb.bn > med.m) as qimmat,
           case when rb.kgf is not null and (rb.bn / nullif(med.m, 0) between 500 and 2000 or rb.bn / nullif(med.m, 0) between 0.0005 and 0.002)
                then 'masshtab_1000' else 'median_nisbat' end as sabab
      from rb join med on med.kk = rb.kk and med.guruh = rb.guruh and med.m > 0
     where rb.bn / med.m >= v_nis or rb.bn / med.m <= 1 / v_nis
  ),
  -- N-03(b): tiyinli bir xil narx, turli kod va turli nom
  sd as (
    select bk, round(narx, 2) as narx, count(distinct kk) as kod_soni, count(*) as qator_soni, (array_agg(distinct kk order by kk))[1:6] as kodlar
      from res where kk is not null and narx <> round(narx) group by bk, round(narx, 2)
    having count(distinct kk) > 1 and count(distinct nk) > 1
  ),
  -- N-07
  o1 as (
    select obyekt_id, 'kod'::text as kalit_turi, kk as kalit, bk, round(narx, 2) as narx, count(*) as n, min(id) as misol_id from res where kk is not null group by obyekt_id, kk, bk, round(narx, 2)
    union all
    select obyekt_id, 'nom', nk, bk, round(narx, 2), count(*), min(id) from res where nk is not null group by obyekt_id, nk, bk, round(narx, 2)
  ),
  o2 as (
    select obyekt_id, kalit_turi, kalit, bk, count(*) as farqli_narx, min(narx) as eng_kam, max(narx) as eng_katta,
           jsonb_agg(jsonb_build_object('narx', narx, 'qator_soni', n, 'misol_qator_id', misol_id) order by n desc, narx) as narxlar
      from o1 group by obyekt_id, kalit_turi, kalit, bk having count(*) > 1
  ),
  -- N-05
  ch as (
    select ota_id, count(*) as soni, count(*) filter (where narx is null) as narxsiz from p where tur in ('rs', 'mat', 'ob') and ota_id is not null group by ota_id
  ),
  n5 as (
    select b.id, b.obyekt_id, b.kod, b.nom, coalesce(c.soni, 0) as resurs_soni, coalesce(c.narxsiz, 0) as narxsiz_resurs_soni,
           case when c.soni is null then 'resursi_yoq' else 'resurs_narxsiz' end as sabab
      from p b left join ch c on c.ota_id = b.id
     where b.tur = 'bl' and (coalesce(c.narxsiz, 0) > 0 or (c.soni is null and b.narx is null))
  ),
  -- N-06
  ch2 as (select c.*, b.kod as ish_kod, b.nom as ish_nom from p c join p b on b.id = c.ota_id and b.tur = 'bl' where c.tur in ('rs', 'mat', 'ob')),
  n6a as (
    select ota_id as ish_id, max(ish_kod) as ish_kod, coalesce(kk, 'NOM:' || nk) as resurs_kalit, bk, count(*) as marta, (array_agg(id order by id))[1:6] as qator_idlar
      from ch2 where coalesce(kk, nk) is not null group by ota_id, coalesce(kk, 'NOM:' || nk), bk having count(*) > 1
  ),
  n6b as (
    select id as qator_id, ota_id as ish_id, ish_kod, kod, nom, norma from ch2 where kat in (U&'\041C\0410\0428') and norma is not null and norma > v_mash
  ),
  lab as (
    select ota_id as ish_id, sum(norma) as mehnat from ch2 where kat in (U&'\0427\0415\041B') and norma is not null and norma > 0 group by ota_id
  ),
  n6c as (
    select b.kk, b.bk, count(*) as ish_soni, min(l.mehnat) as eng_kam, max(l.mehnat) as eng_katta, round(max(l.mehnat) / nullif(min(l.mehnat), 0), 2) as nisbat,
           (array_agg(b.id order by l.mehnat))[1:6] as ish_idlar
      from p b join lab l on l.ish_id = b.id where b.tur = 'bl' and b.kk is not null group by b.kk, b.bk
    having count(*) > 1 and min(l.mehnat) > 0 and max(l.mehnat) / min(l.mehnat) >= v_meh
  )
  select jsonb_build_object(
    'ok', true, 'versiya', 't2_narx_anomaliya_v1', 'kompaniya_id', p_kompaniya_id, 'obyekt_id', p_obyekt_id, 'limit', v_lim,
    'chegaralar', jsonb_build_object('median_nisbat', v_nis, 'mashina_soat', v_mash, 'mehnat_nisbat', v_meh),
    'jami', jsonb_build_object(
      'bir_kod_ikki_narx', (select count(*) from g1),
      'birlik_masshtab', (select count(*) from ot where sabab = 'masshtab_1000'),
      'shubhali_narx_chetlangan', (select count(*) from ot where sabab = 'median_nisbat'),
      'shubhali_narx_bir_xil', (select count(*) from sd),
      'obyekt_ichida_ikki_narx', (select count(*) from o2),
      'norma_narxsiz', (select count(*) from n5),
      'norma_takror_resurs', (select count(*) from n6a),
      'norma_mashina_soat', (select count(*) from n6b),
      'norma_mehnat_farqi', (select count(*) from n6c)),
    'bir_kod_ikki_narx', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select kk as kod, bk as birlik, farqli_narx, qator_soni, eng_kam, eng_katta, nisbat, narxlar from g1 order by qator_soni desc, kk limit v_lim) t),
    'birlik_masshtab', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select id as qator_id, obyekt_id, kk as kod, bk as birlik, narx, median_narx, guruh_qator_soni, nisbat, qimmat from ot where sabab = 'masshtab_1000' order by nisbat desc, id limit v_lim) t),
    'shubhali_narx', jsonb_build_object(
      'chetlangan', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select id as qator_id, obyekt_id, kk as kod, bk as birlik, narx, median_narx, guruh_qator_soni, nisbat, qimmat from ot where sabab = 'median_nisbat' order by nisbat desc, id limit v_lim) t),
      'bir_xil_narx_turli_kod', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select bk as birlik, narx, kod_soni, qator_soni, kodlar from sd order by qator_soni desc, narx limit v_lim) t)),
    'obyekt_ichida_ikki_narx', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select obyekt_id, kalit_turi, kalit, bk as birlik, farqli_narx, eng_kam, eng_katta, narxlar from o2 order by obyekt_id, kalit limit v_lim) t),
    'norma_narxsiz', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select id as qator_id, obyekt_id, kod, left(nom, 80) as nom, sabab, resurs_soni, narxsiz_resurs_soni from n5 order by narxsiz_resurs_soni desc, id limit v_lim) t),
    'norma_xatolari', jsonb_build_object(
      'takror_resurs', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select ish_id, ish_kod, resurs_kalit, bk as birlik, marta, qator_idlar from n6a order by marta desc, ish_id limit v_lim) t),
      'mashina_soat_katta', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select qator_id, ish_id, ish_kod, kod, left(nom, 80) as nom, norma from n6b order by norma desc, qator_id limit v_lim) t),
      'mehnat_farqi', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (select kk as shifr, bk as birlik, ish_soni, eng_kam, eng_katta, nisbat, ish_idlar from n6c order by nisbat desc, kk limit v_lim) t)),
    'eslatma', 'Faqat o''qish: hech narsa yozilmadi, narx/summa o''zgarmadi. Faol smeta. Hudud va davr ustuni yo''q - bir kod + bir birlik darajasida. Nol narx hisobga olinmaydi. Tuzatish - egasining qarori.')
  into v_res;
  return v_res;
end $$;
revoke all on function public.t2_narx_anomaliya_v1(bigint, bigint, bigint, integer, numeric, numeric, numeric) from public, anon, authenticated;
grant execute on function public.t2_narx_anomaliya_v1(bigint, bigint, bigint, integer, numeric, numeric, numeric) to service_role;
comment on function public.t2_narx_anomaliya_v1(bigint, bigint, bigint, integer, numeric, numeric, numeric) is 'versiya: 20270212012200. Faqat o''qish: narx yaxlitligi anomaliyalari (bir kod ikki narx, birlik masshtabi, shubhali narx, obyekt ichida ikki narx, norma xatolari).';

commit;
