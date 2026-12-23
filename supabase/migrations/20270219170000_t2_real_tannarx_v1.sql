-- 20270219170000 — «Narx va tannarx»: obyekt aslida qancha turdi, qolgan ish bugungi narxda, yopilgan qatorlar, narx tarixi (docs/REAL_TANNARX.md).
-- FAQAT O'QISH + kesh. Yangi jadval, trigger, indeks YO'Q; yangi pul formulasi YO'Q va mavjud raqam O'ZGARMAYDI:
--   kirim summasi _t2_sklad_summa_v1, kirim va xarajat ta'rifi t2_rahbar_pult_pnl_v1 dagidek (har kirim o'z narxida, ombordagi material ham ichida),
--   smeta narxi bilan moslik t2_pul_zarar_v1 dagidek, qolgan ish t2_obyekt_narx_kesh paketi, ombordagi material _t2_sklad_obyekt_zaxira_v1.
-- null = noma'lum (0 emas); narxsiz kirim summaga kirmaydi, soni alohida. Hamma summa QQS siz. Tahlil (oy -> chorak -> yil, arzon/qimmat, prognoz) ekranda
--   lib/real-tannarx va lib/taminot-nazorat da: Ta'minot nazorati bilan BITTA qoida.
-- Talab: 20270216120000 (ruxsat, obyekt ro'yxati), 20270218140000 (zaxira), 20270201000400 (narx keshi), 20270212002400 (kesh).
-- Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql, supabase/tests/real-tannarx-pglite.mjs.
begin;

-- 1. Obyekt kirimlari qatorma-qator: o'z narxidagi summa va (smetada bor bo'lsa) smeta narxidagi summa. Ichki yordamchi: ruxsat chaqiruvchida.
create or replace function public._t2_pul_kirim_v1(p_kompaniya_id bigint, p_obyektlar bigint[])
returns table(id bigint, obyekt_id bigint, sana date, nomi text, birligi text, nk text, bk text, hajm numeric, narx numeric, summa numeric, smeta_narx numeric, smeta_summa numeric, bekor boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with bekor as materialized (
    select distinct coalesce(s.c11_storno_of_id, s.c11_juft_id) as id from public.t2_sklad_harakat s
     where s.kompaniya_id = p_kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and coalesce(s.holat, 'faol') = 'faol'
       and coalesce(s.c11_storno_of_id, s.c11_juft_id) is not null
  ), h as materialized (
    select h.id, h.obyekt_id, h.sana, h.nomi, h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,
           public.t2_resurs_nom_kalit(h.nomi) as nk, public.t2_resurs_birlik_kalit(h.birligi) as bk, b.id is not null as bekor
      from public.t2_sklad_harakat h
      left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) kn on true
      left join bekor b on b.id = h.id
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = any (coalesce(p_obyektlar, '{}'::bigint[])) and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
  ), s as materialized (
    select distinct on (q.obyekt_id, q.nom_key, q.birlik_key) q.obyekt_id, q.nom_key, q.birlik_key, q.narx
      from public.t2_qator q join (select distinct x.obyekt_id, x.nk from h x where x.nk <> '') k on k.obyekt_id = q.obyekt_id and k.nk = q.nom_key
     where q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.narx > 0
     order by q.obyekt_id, q.nom_key, q.birlik_key, q.summa desc nulls last, q.id
  )
  select h.id, h.obyekt_id, h.sana, h.nomi, h.birligi, h.nk, h.bk, h.obyomi, h.narx, public._t2_sklad_summa_v1(h.obyomi, h.narx),
         s.narx, public._t2_sklad_summa_v1(h.obyomi, s.narx), h.bekor
    from h left join s on s.obyekt_id = h.obyekt_id and s.nom_key = h.nk and s.birlik_key is not distinct from h.bk
$$;

-- 2. Kompaniya: har obyekt, har oy — material kirimi, boshqa xarajat, smeta narxi bilan solishtirilgan qismi, qolgan ish (oxirgi hisoblangan paket).
create or replace function public.t2_pul_tannarx_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_ob bigint[]; v_r jsonb; v_boshlanmagan int;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);
  with k as materialized (select * from public._t2_pul_kirim_v1(p_kompaniya_id, v_ob)),
  x as materialized (
    select c.obyekt_id, c.sana, c.kat, c.summa from public.t2_xarajat c
     where c.kompaniya_id = p_kompaniya_id and c.obyekt_id = any (v_ob) and coalesce(c.holat, 'faol') <> 'bekor'
  ), bux as (select x.obyekt_id from x where x.kat = 'МАТ' group by x.obyekt_id),     -- material buxgalteriyada yozilgan: kirim ustiga qo'shilmaydi
  ko as (
    select k.obyekt_id, to_char(k.sana, 'YYYY-MM') as oy, sum(k.summa) as kirim, count(*) as kirim_soni, count(*) filter (where k.summa is null) as narxsiz_soni,
           sum(k.summa) filter (where k.smeta_summa is not null) as solish_haqiqiy, sum(k.smeta_summa) filter (where k.summa is not null) as solish_smeta,
           count(*) filter (where k.summa is not null and k.smeta_summa is null) as smetasiz_soni, sum(k.summa) filter (where k.smeta_summa is null) as smetasiz_summa
      from k group by 1, 2
  ), xo as (
    select x.obyekt_id, to_char(x.sana, 'YYYY-MM') as oy, sum(x.summa) filter (where x.kat = 'МАТ') as mat_bux, sum(x.summa) filter (where x.kat is distinct from 'МАТ') as boshqa
      from x group by 1, 2
  ), oylar as (
    select coalesce(ko.obyekt_id, xo.obyekt_id) as obyekt_id, coalesce(ko.oy, xo.oy) as oy, b.obyekt_id is not null as bux, ko.kirim, xo.mat_bux, xo.boshqa,
           coalesce(ko.kirim_soni, 0) as kirim_soni, coalesce(ko.narxsiz_soni, 0) as narxsiz_soni, ko.solish_haqiqiy, ko.solish_smeta, coalesce(ko.smetasiz_soni, 0) as smetasiz_soni, ko.smetasiz_summa
      from ko full join xo on xo.obyekt_id = ko.obyekt_id and xo.oy is not distinct from ko.oy
      left join bux b on b.obyekt_id = coalesce(ko.obyekt_id, xo.obyekt_id)
  ), oj as (
    select o.obyekt_id, jsonb_agg(jsonb_build_object('oy', o.oy, 'material', public._t2_pul_yaxlit_v1(case when o.bux then o.mat_bux else o.kirim end), 'boshqa', public._t2_pul_yaxlit_v1(o.boshqa),
             'kirim_soni', o.kirim_soni, 'narxsiz_soni', o.narxsiz_soni, 'solish_haqiqiy', o.solish_haqiqiy, 'solish_smeta', o.solish_smeta,
             'smetasiz_soni', o.smetasiz_soni, 'smetasiz_summa', o.smetasiz_summa) order by o.oy nulls first) as oylar
      from oylar o group by o.obyekt_id
  ), xk as (select z.obyekt_id, jsonb_object_agg(z.kat, public._t2_pul_yaxlit_v1(z.s)) as kesim from (select x.obyekt_id, coalesce(x.kat, 'KATSIZ') as kat, sum(x.summa) as s from x group by 1, 2) z group by 1),
  bk as (select k.obyekt_id, count(*) as soni, sum(k.summa) as summa from k where k.bekor group by 1),
  mz as (
    select h.c11_hedef_obyekt_id as obyekt_id, count(*) as soni from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id is null and h.c11_hedef_obyekt_id = any (v_ob) and h.operatsiya = 'rasxod' and h.manba = 'ombor_chiqim_v1' and coalesce(h.holat, 'faol') = 'faol' group by 1
  ), zx as (select * from public._t2_sklad_obyekt_zaxira_v1(p_kompaniya_id) z where z.obyekt_id is not null),
  nq as (
    select distinct on (n.obyekt_id) n.obyekt_id, n.hisob_sana, n.paket, n.iflos_versiya < coalesce((select i.versiya from public.t2_obyekt_narx_iflos i where i.obyekt_id = n.obyekt_id), 0) as eskirgan
      from public.t2_obyekt_narx_kesh n where n.obyekt_id = any (v_ob) and n.kompaniya_id = p_kompaniya_id order by n.obyekt_id, n.hisoblandi desc, n.hisob_sana desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', o.id, 'nom', o.nom, 'loyiha_id', o.loyiha_id, 'mat_manba', case when b.obyekt_id is not null then 'bux' else 'kirim' end,
           'oylar', coalesce(oj.oylar, '[]'::jsonb), 'xarajat_kesim', coalesce(xk.kesim, '{}'::jsonb),
           'bekor_qilingan', jsonb_build_object('soni', coalesce(bk.soni, 0), 'summa', bk.summa), 'markaziydan_soni', coalesce(mz.soni, 0),
           'omborda', jsonb_build_object('summa', zx.summa, 'narxsiz_soni', coalesce(zx.narxsiz_soni, 0)),
           'qoldiq', case when nq.obyekt_id is not null then jsonb_build_object('sana', nq.hisob_sana, 'eskirgan', nq.eskirgan,
             'baza', public._t2_pul_yaxlit_v1((nq.paket#>>'{qoldiq,baza}')::numeric), 'malum_baza', public._t2_pul_yaxlit_v1((nq.paket#>>'{qoldiq,malum,baza}')::numeric),
             'malum_joriy', public._t2_pul_yaxlit_v1((nq.paket#>>'{qoldiq,malum,joriy}')::numeric), 'malum_farq', public._t2_pul_yaxlit_v1((nq.paket#>>'{qoldiq,malum,farq}')::numeric),
             'nomalum_baza', public._t2_pul_yaxlit_v1((nq.paket#>>'{qoldiq,nomalum,baza}')::numeric)) end) order by o.nom, o.id), '[]'::jsonb),
         cardinality(v_ob) - count(*)::int
    into v_r, v_boshlanmagan
    from public.t2_obyekt o left join oj on oj.obyekt_id = o.id left join bux b on b.obyekt_id = o.id left join xk on xk.obyekt_id = o.id left join bk on bk.obyekt_id = o.id
    left join mz on mz.obyekt_id = o.id left join zx on zx.obyekt_id = o.id left join nq on nq.obyekt_id = o.id
   where o.id = any (v_ob) and (oj.obyekt_id is not null or nq.obyekt_id is not null);
  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'obyektlar', v_r, 'boshlanmagan_soni', v_boshlanmagan);
end $fn$;

-- 3. Bitta obyekt: material x oy (razdeli bilan), tasdiqlangan F-2 material qatorlari, ombordan chiqarilgani (M-29), qolgan ish paketi.
--    t2_qator: smeta narxi va razdel faqat faol versiyadan; F-2 qatorining nomi id bo'yicha (akt eski versiyaga bog'langan bo'lishi mumkin). versiya: tarix
create or replace function public.t2_pul_tannarx_obyekt_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_mat jsonb; v_yop jsonb; v_chiq jsonb; v_n record;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  if p_obyekt_id is null or not p_obyekt_id = any (public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id)) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND'); end if;

  with recursive k as materialized (select * from public._t2_pul_kirim_v1(p_kompaniya_id, array[p_obyekt_id])),
  mos as materialized (
    select q.id, q.ota_id, q.nom_key as nk, coalesce(q.birlik_key, '') as bk from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.nom_key in (select k.nk from k where k.nk <> '')
  ), yol as (
    select m.nk, m.bk, m.ota_id, 1 as d from mos m where m.ota_id is not null
    union
    select y.nk, y.bk, q.ota_id, y.d + 1 from yol y join public.t2_qator q on q.id = y.ota_id where q.tur <> 'rz' and q.ota_id is not null and y.d < 40
  ), rz as (
    select z.nk, z.bk, jsonb_agg(z.nom order by z.id) as razdellar from (
      select distinct y.nk, y.bk, q.id, q.nom from yol y join public.t2_qator q on q.id = y.ota_id where q.tur = 'rz') z group by 1, 2
  ), oy as (
    select k.nk, k.bk, to_char(k.sana, 'YYYY-MM') as oy, sum(k.hajm) filter (where k.summa is not null) as hajm, sum(k.summa) as summa, sum(k.smeta_summa) filter (where k.summa is not null) as smeta_summa,
           count(*) as soni, count(*) filter (where k.summa is null) as narxsiz_soni
      from k group by 1, 2, 3
  ), m as (
    select k.nk, k.bk, (array_agg(k.nomi order by k.sana desc nulls last, k.id desc))[1] as nomi, (array_agg(k.birligi order by k.sana desc nulls last, k.id desc))[1] as birligi, max(k.smeta_narx) as smeta_narx
      from k group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object('nomi', m.nomi, 'birligi', m.birligi, 'smeta_narx', m.smeta_narx, 'razdellar', coalesce(rz.razdellar, '[]'::jsonb),
           'oylar', (select jsonb_agg(jsonb_build_object('oy', o.oy, 'hajm', o.hajm, 'summa', o.summa, 'smeta_summa', o.smeta_summa, 'soni', o.soni, 'narxsiz_soni', o.narxsiz_soni) order by o.oy nulls first)
                       from oy o where o.nk = m.nk and o.bk = m.bk)) order by m.nomi, m.bk), '[]'::jsonb)
    into v_mat from m left join rz on rz.nk = m.nk and rz.bk = coalesce(m.bk, '');

  with recursive y as materialized (
    select aq.id, aq.qator_id, a.raqam, a.id as akt_id, coalesce(a.oy, a.sana) as oy, coalesce(aq.certified_quantity, aq.hajm) as hajm,
           coalesce(nullif(aq.certified_unit_price, 0), nullif(aq.narx, 0)) as narx, q.nom, q.birlik, q.tur, q.kat, q.ota_id
      from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id join public.t2_qator q on q.id = aq.qator_id
     where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and coalesce(a.oy, a.sana) is not null and q.tur in ('rs', 'mat', 'ob')
       and upper(btrim(coalesce(q.kat, ''))) not in ('ЧЕЛ', 'МАШ') and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0
  ), yol as (
    select distinct y.ota_id as bosh, y.ota_id as id, 1 as d from y where y.ota_id is not null
    union
    select p.bosh, q.ota_id, p.d + 1 from yol p join public.t2_qator q on q.id = p.id where q.tur <> 'rz' and q.ota_id is not null and p.d < 40
  ), rz as (select distinct on (p.bosh) p.bosh, q.nom from yol p join public.t2_qator q on q.id = p.id where q.tur = 'rz' order by p.bosh, p.d)
  select coalesce(jsonb_agg(jsonb_build_object('qator_id', y.qator_id, 'nomi', y.nom, 'birligi', y.birlik, 'tur', y.tur, 'kat', y.kat, 'hajm', y.hajm, 'narx', y.narx,
           'oy', to_char(y.oy, 'YYYY-MM'), 'akt', coalesce(y.raqam, y.akt_id::text), 'razdel', rz.nom) order by y.oy, y.id), '[]'::jsonb)
    into v_yop from y left join rz on rz.bosh = y.ota_id;

  with h as (
    select h.nomi, h.birligi, h.obyomi, to_char(h.sana, 'YYYY-MM') as oy, public.t2_resurs_nom_kalit(h.nomi) as nk, coalesce(public.t2_resurs_birlik_kalit(h.birligi), '') as bk
      from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'rasxod' and coalesce(h.holat, 'faol') = 'faol' and h.sana is not null and h.obyomi > 0
       and coalesce(h.manba, '') not in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1')
       and not exists (select 1 from public.t2_sklad_harakat s where s.kompaniya_id = h.kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1')
                         and coalesce(s.c11_storno_of_id, s.c11_juft_id) = h.id)
  ), s as (
    select distinct on (q.nom_key, coalesce(q.birlik_key, '')) q.nom_key, coalesce(q.birlik_key, '') as bk, q.narx from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.narx > 0 and q.nom_key in (select h.nk from h where h.nk <> '')
     order by q.nom_key, coalesce(q.birlik_key, ''), q.summa desc nulls last, q.id
  ), g as (select min(h.nomi) as nomi, min(h.birligi) as birligi, h.nk, h.bk, h.oy, sum(h.obyomi) as hajm from h group by h.nk, h.bk, h.oy)
  select coalesce(jsonb_agg(jsonb_build_object('nomi', g.nomi, 'birligi', g.birligi, 'oy', g.oy, 'hajm', g.hajm, 'smeta_narx', s.narx) order by g.oy, g.nomi), '[]'::jsonb)
    into v_chiq from g left join s on s.nom_key = g.nk and s.bk = g.bk;

  select n.hisob_sana, n.paket, n.iflos_versiya < coalesce((select i.versiya from public.t2_obyekt_narx_iflos i where i.obyekt_id = n.obyekt_id), 0) as eskirgan into v_n
    from public.t2_obyekt_narx_kesh n where n.obyekt_id = p_obyekt_id and n.kompaniya_id = p_kompaniya_id order by n.hisoblandi desc, n.hisob_sana desc limit 1;
  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'obyekt_id', p_obyekt_id, 'nom', (select o.nom from public.t2_obyekt o where o.id = p_obyekt_id),
    'materiallar', v_mat, 'yopilgan', v_yop, 'chiqim', v_chiq,
    'qoldiq', case when v_n.paket is not null then jsonb_build_object('sana', v_n.hisob_sana, 'eskirgan', v_n.eskirgan, 'paket', v_n.paket) end);
end $fn$;

-- 4. Narx tarixi: hamma kuzatuv manbasi bilan va haqiqiy kirimlar (yetkazib beruvchi, miqdor). Storno va ombordan obyektga ichki berish kirmaydi.
create or replace function public.t2_pul_narx_tarixi_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_kuz jsonb; v_kir jsonb; v_sm jsonb; v_kuz_jami bigint; v_kir_jami bigint; v_chegara constant int := 20000;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  with bekor as materialized (
    select distinct coalesce(s.c11_storno_of_id, s.c11_juft_id) as id from public.t2_sklad_harakat s
     where s.kompaniya_id = p_kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and coalesce(s.c11_storno_of_id, s.c11_juft_id) is not null
  ), z as materialized (
    select n.* from public.t2_narx_kuzatuv n left join bekor b on n.manba_tur = 'prixod' and b.id = n.manba_id
     where n.kompaniya_id = p_kompaniya_id and n.holat = 'faol' and b.id is null
  ), t as (select * from z order by z.sana desc, z.id desc limit v_chegara)
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'manba_tur', t.manba_tur, 'manba_id', t.manba_id, 'narx', t.narx, 'nds_holati', t.nds_holati, 'ishonch', t.ishonch, 'sana', t.sana,
           'nom_key', t.nom_key, 'birlik_key', t.birlik_key, 'manba_snapshot', jsonb_strip_nulls(jsonb_build_object('nom', t.manba_snapshot->'nom', 'birlik', t.manba_snapshot->'birlik',
             'postavshik', t.manba_snapshot->'postavshik', 'hujjat_raqam', t.manba_snapshot->'hujjat_raqam', 'asl_nom', t.manba_snapshot->'asl_nom'))) order by t.sana, t.id), '[]'::jsonb), (select count(*) from z)
    into v_kuz, v_kuz_jami from t;

  with z as materialized (
    select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.postavshik, coalesce(h.obyekt_id, h.c11_hedef_obyekt_id) as obyekt_id, h.c11_sf_tasdiq as hujjat
      from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.sana is not null
       and coalesce(h.manba, '') not in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1', 'c11_berdim_obyekt_v1')
       and not exists (select 1 from public.t2_sklad_harakat s where s.kompaniya_id = h.kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1')
                         and coalesce(s.c11_storno_of_id, s.c11_juft_id) = h.id)
  ), t as (select * from z order by z.sana desc, z.id desc limit v_chegara)
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sana, t.id), '[]'::jsonb), (select count(*) from z) into v_kir, v_kir_jami from t;

  select coalesce(jsonb_agg(jsonb_build_object('nomi', x.nomi, 'birligi', x.birligi, 'obyekt_id', x.obyekt_id, 'narx', x.narx) order by x.nomi, x.obyekt_id), '[]'::jsonb) into v_sm
    from (select k.nk, k.bk, k.obyekt_id, min(k.nomi) as nomi, min(k.birligi) as birligi, max(k.smeta_narx) as narx
            from public._t2_pul_kirim_v1(p_kompaniya_id, public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id)) k where k.smeta_narx is not null group by 1, 2, 3) x;
  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'kuzatuvlar', v_kuz, 'kirimlar', v_kir, 'smeta', v_sm, 'kuzatuv_jami', v_kuz_jami, 'kirim_jami', v_kir_jami,
    'lugat', coalesce((select jsonb_agg(jsonb_build_object('ibora', l.ibora, 'kanonik', l.kanonik, 'birlik', l.birlik) order by l.id) from public.t2_ombor_lugat l
                        where l.kompaniya_id = p_kompaniya_id and l.tur = 'material' and l.holat = 'faol'), '[]'::jsonb));
end $fn$;

-- 5. Kesh kaliti: hisob kodi, obyekt/kompaniya o'zgarish oqimi (kirim, narx, xarajat, smeta, F-2), narx dinamikasi paketi holati, kuzatuvlar, lug'at.
create or replace function public._t2_pul_tannarx_versiya_v1(p_kompaniya_id bigint, p_obyekt_id bigint)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_hisob_versiya_v1(p_kompaniya_id, p_obyekt_id,
    (select md5(string_agg(p.proname || md5(p.prosrc), ',' order by p.proname, p.oid::regprocedure::text)) from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname = any (array['_t2_pul_kirim_v1', 't2_pul_tannarx_v1', 't2_pul_tannarx_obyekt_v1', 't2_pul_narx_tarixi_v1', '_t2_pul_nazorat_obyekt_v1', '_t2_sklad_obyekt_zaxira_v1',
         '_t2_sklad_summa_v1', '_t2_pul_yaxlit_v1', 't2_resurs_nom_kalit', 't2_resurs_birlik_kalit'])), null,
    md5(jsonb_build_array(
      (select md5(string_agg(n.obyekt_id || ':' || n.hisob_sana || ':' || n.hisoblandi || ':' || (n.iflos_versiya < coalesce(i.versiya, 0)), ',' order by n.obyekt_id, n.hisob_sana))
         from public.t2_obyekt_narx_kesh n left join public.t2_obyekt_narx_iflos i on i.obyekt_id = n.obyekt_id where n.kompaniya_id = p_kompaniya_id and (coalesce(p_obyekt_id, 0) = 0 or n.obyekt_id = p_obyekt_id)),
      case when coalesce(p_obyekt_id, 0) = 0 then (select jsonb_build_array(count(*), max(x.id), sum(x.versiya)) from public.t2_narx_kuzatuv x where x.kompaniya_id = p_kompaniya_id) end,
      case when coalesce(p_obyekt_id, 0) = 0 then (select md5(string_agg(l.id || ':' || l.ibora || ':' || l.kanonik || ':' || coalesce(l.birlik, ''), ',' order by l.id)) from public.t2_ombor_lugat l
        where l.kompaniya_id = p_kompaniya_id and l.tur = 'material' and l.holat = 'faol') end)::text))
$$;

create or replace function public.t2_kesh_pul_tannarx_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_tannarx_versiya_v1(p_kompaniya_id, 0);
  v_r := public._t2_kesh_ol('pul_tannarx', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_tannarx_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_kesh_yoz('pul_tannarx', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- Obyekt ochilganda qolgan ish paketi yo'q, eskirgan yoki o'tgan oyniki bo'lsa bir marta yangilanadi (mavjud yozuvchi _t2_narx_kesh_yoz_v1).
create or replace function public.t2_kesh_pul_tannarx_obyekt_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  if p_obyekt_id is null or not p_obyekt_id = any (public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id)) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND'); end if;
  if not exists (select 1 from public.t2_obyekt_narx_kesh n where n.obyekt_id = p_obyekt_id and n.hisob_sana >= date_trunc('month', now() at time zone 'Asia/Tashkent')::date
                   and n.iflos_versiya >= coalesce((select i.versiya from public.t2_obyekt_narx_iflos i where i.obyekt_id = p_obyekt_id), 0))
     and pg_try_advisory_xact_lock(hashtext('t2_narx_dinamika_yangila_v1:' || p_obyekt_id::text)) then
    perform public._t2_narx_kesh_yoz_v1(p_obyekt_id);
  end if;
  v_ver := public._t2_pul_tannarx_versiya_v1(p_kompaniya_id, p_obyekt_id);
  v_r := public._t2_kesh_ol('pul_tannarx_obyekt', p_obyekt_id, '', v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_tannarx_obyekt_v1(p_kompaniya_id, p_actor_id, p_obyekt_id);
  perform public._t2_kesh_yoz('pul_tannarx_obyekt', p_kompaniya_id, p_obyekt_id, '', v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

create or replace function public.t2_kesh_pul_narx_tarixi_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_tannarx_versiya_v1(p_kompaniya_id, 0);
  v_r := public._t2_kesh_ol('pul_narx_tarixi', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_narx_tarixi_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_kesh_yoz('pul_narx_tarixi', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

revoke all on function public._t2_pul_kirim_v1(bigint, bigint[]), public._t2_pul_tannarx_versiya_v1(bigint, bigint), public.t2_pul_tannarx_v1(bigint, bigint),
  public.t2_pul_tannarx_obyekt_v1(bigint, bigint, bigint), public.t2_pul_narx_tarixi_v1(bigint, bigint), public.t2_kesh_pul_tannarx_v1(bigint, bigint),
  public.t2_kesh_pul_tannarx_obyekt_v1(bigint, bigint, bigint), public.t2_kesh_pul_narx_tarixi_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_pul_tannarx_v1(bigint, bigint), public.t2_pul_tannarx_obyekt_v1(bigint, bigint, bigint), public.t2_pul_narx_tarixi_v1(bigint, bigint),
  public.t2_kesh_pul_tannarx_v1(bigint, bigint), public.t2_kesh_pul_tannarx_obyekt_v1(bigint, bigint, bigint), public.t2_kesh_pul_narx_tarixi_v1(bigint, bigint) to service_role;

comment on function public.t2_pul_tannarx_v1(bigint, bigint) is 'Obyektlar haqiqiy xarajati oylar bo''yicha: har kirim o''z narxida, narxsizi alohida; smeta narxi bilan farq; qolgan ish. O''qish; null = noma''lum.';
comment on function public.t2_pul_tannarx_obyekt_v1(bigint, bigint, bigint) is 'Bitta obyekt: material x oy, tasdiqlangan F-2 material qatorlari, ombordan chiqim, qolgan ish paketi. F-2 qatori nomi id bo''yicha. versiya: tarix';
comment on function public.t2_pul_narx_tarixi_v1(bigint, bigint) is 'Kompaniya narx kuzatuvlari manbasi bilan va haqiqiy kirimlar (yetkazib beruvchi). O''qish.';
comment on function public._t2_pul_kirim_v1(bigint, bigint[]) is 'Ichki: obyekt kirimlari o''z narxida va smeta narxida. Faqat faol smeta versiyasi.';

commit;
