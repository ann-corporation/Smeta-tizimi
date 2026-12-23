-- 20270216100000 — «Pul qayerda qotgan» va «Qaysi obyekt zarar qilyapti» (docs/PUL_VA_ZARAR.md).
-- FAQAT O'QISH + kesh. Yangi jadval YO'Q, yangi pul formulasi YO'Q: summalar mavjud funksiyalardan olinadi
--   (_t2_summa_paket_kesh_v1, _t2_summa_paket_v1, t2_qarz_svod_v1, t2_qarzdorlik_royxat_v1, t2_rahbar_pult_pnl_v1, _t2_sklad_summa_v1, _t2_pul_farq_v1).
-- null = noma'lum (0 emas). QQS bilan kelgan summalar kalitida `_qqs_bilan` deb yozilgan; QQS siz qiymat ekranda hisob-yadro bilan ajratiladi.
-- Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql, supabase/tests/pul-va-zarar-pglite.mjs.
begin;

-- 1. Ruxsat: moliya o'qish + Qarzdorlik sahifasidagi rollar (tannarx va kreditor ma'lumoti bor; buyurtmachi/prorab ko'rmaydi).
create or replace function public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol is null or v_rol not in ('admin', 'superadmin', 'boss', 'director', 'rahbar', 'pto', 'bugalter') then
    raise exception 'PERMISSION_DENIED: pul nazorati' using errcode = '42501';
  end if;
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
end $$;

-- 2. Kompaniyaning hisobga kiradigan obyektlari: bekor va namuna obyektlarsiz.
create or replace function public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id bigint)
returns bigint[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(o.id order by o.id), '{}'::bigint[])
    from public.t2_obyekt o
   where o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, '') <> 'bekor'
     and not coalesce((to_jsonb(o)->>'namuna')::boolean, false)
$$;

-- 3. Pul qayerda qotgan.
create or replace function public.t2_pul_qotgan_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare
  v_ob bigint[]; v_f2siz jsonb; v_f3siz jsonb; v_tolanmagan jsonb; v_material jsonb; v_avans jsonb; v_svod jsonb; v_royxat jsonb;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);

  -- 3.1. Bajarilgan ish, tasdiqlangan F-2 yo'q: fakt paketi - F-2 paketi (rahbar paneli bilan bir xil paketlar).
  with fk as (select p.obyekt_id, p.paket from public._t2_summa_paket_kesh_v1(v_ob, 'fakt') p),
  f2 as (select p.obyekt_id, p.paket from public._t2_summa_paket_kesh_v1(v_ob, 'f2') p),
  qr as (select p.obyekt_id, p.paket from public._t2_summa_paket_kesh_v1(v_ob, 'f2_qoralama') p),
  ak as (
    select a.obyekt_id, bool_or(a.tur = 'fakt') as fakt_bor, bool_or(a.tur = 'f2' and a.holat = 'tasdiqlangan') as f2_bor,
           max(coalesce(a.sana, a.oy)) filter (where a.tur = 'f2' and a.holat = 'tasdiqlangan') as oxirgi_f2
      from public.t2_akt a where a.obyekt_id = any (v_ob) and a.holat <> 'bekor' group by a.obyekt_id
  ), x as (
    select o.id, o.nom, coalesce(ak.fakt_bor, false) as fakt_bor,
           (fk.paket->>'ustamali')::numeric as fk_u, (fk.paket->>'ustamasiz')::numeric as fk_s,
           case when coalesce(ak.f2_bor, false) then (f2.paket->>'ustamali')::numeric else 0 end as f2_u,
           case when coalesce(ak.f2_bor, false) then (f2.paket->>'ustamasiz')::numeric else 0 end as f2_s,
           (qr.paket->>'ustamali')::numeric as qr_u, coalesce((fk.paket->>'narxsiz_soni')::int, 0) as narxsiz,
           coalesce((select min(coalesce(a.sana, a.oy)) from public.t2_akt a
                      where a.obyekt_id = o.id and a.tur = 'fakt' and a.holat <> 'bekor'
                        and (ak.oxirgi_f2 is null or coalesce(a.sana, a.oy) > ak.oxirgi_f2)), ak.oxirgi_f2) as dan
      from public.t2_obyekt o
      left join ak on ak.obyekt_id = o.id left join fk on fk.obyekt_id = o.id
      left join f2 on f2.obyekt_id = o.id left join qr on qr.obyekt_id = o.id
     where o.id = any (v_ob)
  ), y as (
    select x.*, public._t2_pul_farq_v1(x.fk_u, x.f2_u) as farq_u, public._t2_pul_farq_v1(x.fk_s, x.f2_s) as farq_s from x
  )
  select jsonb_build_object(
           'ustamali', public._t2_pul_yaxlit_v1(coalesce(sum(y.farq_u) filter (where y.farq_u > 0), 0)),
           'ustamasiz', public._t2_pul_yaxlit_v1(coalesce(sum(y.farq_s) filter (where y.farq_u > 0), 0)),
           'soni', count(*) filter (where y.farq_u > 0),
           'nomalum_soni', count(*) filter (where y.fakt_bor and y.farq_u is null),
           'narxsiz_qator_soni', coalesce(sum(y.narxsiz) filter (where y.farq_u > 0), 0),
           'dan', min(y.dan) filter (where y.farq_u > 0),
           'top', coalesce((select jsonb_agg(jsonb_build_object('obyekt_id', z.id, 'nom', z.nom, 'ustamali', z.farq_u, 'ustamasiz', z.farq_s,
                                                               'qoralama_ustamali', z.qr_u, 'dan', z.dan) order by z.farq_u desc, z.id)
                              from (select * from y y1 where y1.farq_u > 0 order by y1.farq_u desc, y1.id limit 5) z), '[]'::jsonb))
    into v_f2siz from y;

  -- 3.2. Tasdiqlangan F-2, sotuv F-3 yo'q. Shartnomani aniqlash t2_qarz_svod_v1 dagi bilan bir xil.
  with a as (
    select a.id, a.obyekt_id, coalesce(a.sana, a.oy) as sana,
           coalesce(a.shartnoma_id, (select b.shartnoma_id from public.t2_shartnoma_bog b
                                      where b.obyekt_id = a.obyekt_id and b.holat = 'faol' order by b.shartnoma_id limit 1)) as sh,
           exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                    where fa.akt_id = a.id and f.holat <> 'bekor' and f.manba is distinct from 'sotuv') as f3_tayyor
      from public.t2_akt a
     where a.obyekt_id = any (v_ob) and a.tur = 'f2' and a.holat = 'tasdiqlangan'
       and not exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                        where fa.akt_id = a.id and f.holat <> 'bekor' and f.manba = 'sotuv')
  ), b as (
    -- Shartnomada aktga bog'lanmagan sotuv F-3 bor: bu akt yopilganmi - aniqlab bo'lmaydi.
    select a.*, exists (select 1 from public.t2_forma3 f where f.shartnoma_id = a.sh and f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv'
                          and f.holat <> 'bekor' and not exists (select 1 from public.t2_forma3_akt fa where fa.forma3_id = f.id)) as noaniq
      from a
  ), g as (
    select b.obyekt_id, array_agg(b.id order by b.id) as ids, count(*) as soni, min(b.sana) as dan, bool_or(b.f3_tayyor) as f3_tayyor
      from b where not b.noaniq group by b.obyekt_id
  ), x as (
    select g.*, o.nom, (p.paket->>'ustamali')::numeric as u, (p.paket->>'ustamasiz')::numeric as s
      from g join public.t2_obyekt o on o.id = g.obyekt_id
      left join lateral (select q.paket from public._t2_summa_paket_v1(array[g.obyekt_id], 'aktlar', g.ids) q limit 1) p on true
  )
  select jsonb_build_object(
           'ustamali', public._t2_pul_yaxlit_v1(coalesce(sum(x.u), 0)), 'ustamasiz', public._t2_pul_yaxlit_v1(coalesce(sum(x.s), 0)),
           'soni', coalesce(sum(x.soni), 0), 'nomalum_soni', coalesce(sum(x.soni) filter (where x.u is null), 0),
           'noaniq_soni', (select count(*) from b where b.noaniq),
           'dan', min(x.dan),
           'esf_yuborilmagan_soni', (select count(*) from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv'
                                       and f.holat <> 'bekor' and f.esf_holat in ('tayyor', 'rad')),
           'top', coalesce((select jsonb_agg(jsonb_build_object('obyekt_id', z.obyekt_id, 'nom', z.nom, 'ustamali', public._t2_pul_yaxlit_v1(z.u),
                                                               'ustamasiz', public._t2_pul_yaxlit_v1(z.s), 'akt_soni', z.soni, 'dan', z.dan,
                                                               'f3_tayyor', z.f3_tayyor) order by z.u desc nulls last, z.obyekt_id)
                              from (select * from x x1 order by x1.u desc nulls last, x1.obyekt_id limit 5) z), '[]'::jsonb))
    into v_f3siz from x;

  -- 3.3. F-3 berilgan, buyurtmachi to'lamagan (QQS bilan; QQS siz qiymat ekranda F-3 foizi bilan ajratiladi). Hamma qarzdor shartnoma beriladi.
  v_svod := public.t2_qarz_svod_v1(p_kompaniya_id, p_actor_id);
  if v_svod->>'ok' is distinct from 'true' or jsonb_typeof(v_svod->'qatorlar') is distinct from 'array' then
    raise exception 'PUL_QOTGAN: qarz svodi javobi kutilganidek emas';
  end if;
  with q as (
    select (e->>'shartnoma_id')::bigint as sh, e->>'raqam' as raqam, e->>'kontragent' as kontragent, (e->>'qarz')::numeric as qarz
      from jsonb_array_elements(v_svod->'qatorlar') e
     where e->>'yonalish' = 'debitor'
       -- faqat namuna/bekor obyektlarga tegishli shartnoma kirmaydi
       and (jsonb_array_length(coalesce(e->'obyektlar', '[]'::jsonb)) = 0
            or exists (select 1 from jsonb_array_elements(e->'obyektlar') ob where (ob->>'id')::bigint = any (v_ob)))
  ), f as (
    select f.shartnoma_id as sh, count(distinct f.nds_foiz) as foiz_soni, min(f.nds_foiz) as foiz, bool_or(f.nds_foiz is null) as foizsiz,
           count(*) filter (where f.sotuv_summa is null) as summasiz
      from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv' and f.holat <> 'bekor' group by f.shartnoma_id
  ), x as (
    select q.*, case when f.foiz_soni = 1 and not f.foizsiz then f.foiz end as nds_foiz, coalesce(f.summasiz, 0) as summasiz,
           -- to'lov eng eski F-3 larni yopadi: qolgan qarz oxirgi F-3 lardan; yoshi shularning eng eskisidan
           (select min(k.sana) from (select f3.sotuv_sana as sana, coalesce(sum(f3.sotuv_summa) over (order by f3.sotuv_sana desc nulls last, f3.id desc
                                                                              rows between unbounded preceding and 1 preceding), 0) as oldin
                                       from public.t2_forma3 f3 where f3.shartnoma_id = q.sh and f3.kompaniya_id = p_kompaniya_id
                                        and f3.manba = 'sotuv' and f3.holat <> 'bekor' and f3.sotuv_summa > 0) k where k.oldin < q.qarz) as dan
      from q left join f on f.sh = q.sh
  )
  select jsonb_build_object(
           'soni', count(*) filter (where x.qarz > 0), 'nomalum_soni', coalesce(sum(x.summasiz), 0), 'dan', min(x.dan) filter (where x.qarz > 0),
           'shartnomalar', coalesce(jsonb_agg(jsonb_build_object('shartnoma_id', x.sh, 'raqam', x.raqam, 'kontragent', x.kontragent,
                                                                'qarz_qqs_bilan', x.qarz, 'nds_foiz', x.nds_foiz, 'dan', x.dan)
                                              order by x.qarz desc, x.sh) filter (where x.qarz > 0), '[]'::jsonb))
    into v_tolanmagan from x;

  -- 3.4. Olingan, hisobdan chiqarilmagan material: kompaniya bo'yicha kirim - chiqim; qolgani oxirgi kirimlardan, o'sha kirimning haqiqiy narxida.
  with h as (
    select h.id, h.obyekt_id, h.operatsiya, h.sana, h.nomi, h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), nk.narx) as narx,
           public.t2_resurs_nom_kalit(h.nomi) as nk, coalesce(public.t2_resurs_birlik_kalit(h.birligi), '') as bk
      from public.t2_sklad_harakat h
      left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) nk on true
     where h.kompaniya_id = p_kompaniya_id and coalesce(h.holat, 'faol') = 'faol' and h.operatsiya in ('prixod', 'rasxod')
       and (h.obyekt_id is null or h.obyekt_id = any (v_ob))
  ), q as (
    select h.nk, h.bk, coalesce(sum(h.obyomi) filter (where h.operatsiya = 'prixod'), 0) - coalesce(sum(h.obyomi) filter (where h.operatsiya = 'rasxod'), 0) as qoldiq
      from h group by h.nk, h.bk
  ), p as (
    select h.*, q.qoldiq, coalesce(sum(h.obyomi) over (partition by h.nk, h.bk order by h.sana desc nulls last, h.id desc
                                                       rows between unbounded preceding and 1 preceding), 0) as oldin
      from h join q on q.nk = h.nk and q.bk = h.bk
     where h.operatsiya = 'prixod' and h.obyomi > 0 and q.qoldiq > 0
  ), r as (
    select p.*, least(p.obyomi, p.qoldiq - p.oldin) as qolgan from p where p.oldin < p.qoldiq
  ), m as (
    select r.nk, r.bk, (array_agg(r.nomi order by r.sana desc nulls last, r.id desc))[1] as nomi,
           (array_agg(r.birligi order by r.sana desc nulls last, r.id desc))[1] as birligi, max(r.qoldiq) as qoldiq, min(r.sana) as dan,
           sum(public._t2_sklad_summa_v1(r.qolgan, r.narx)) as summa, sum(r.qolgan) filter (where r.narx is null) as narxsiz_qoldiq
      from r group by r.nk, r.bk
  )
  select jsonb_build_object(
           'summa', public._t2_pul_yaxlit_v1(coalesce(sum(m.summa), 0)), 'soni', count(*), 'nomalum_soni', count(*) filter (where m.narxsiz_qoldiq > 0),
           'ortiqcha_chiqim_soni', (select count(*) from q where q.qoldiq < 0), 'dan', min(m.dan),
           'top', coalesce((select jsonb_agg(jsonb_build_object('nomi', z.nomi, 'birligi', z.birligi, 'qoldiq', z.qoldiq, 'summa', z.summa, 'dan', z.dan,
                                                               'narxsiz', coalesce(z.narxsiz_qoldiq, 0) > 0, 'obyekt_id', j.obyekt_id, 'obyekt', j.nom)
                                             order by z.summa desc nulls last, z.nomi)
                              from (select * from m m1 order by m1.summa desc nulls last, m1.nomi limit 5) z
                              left join lateral (
                                select h.obyekt_id, o.nom from h left join public.t2_obyekt o on o.id = h.obyekt_id
                                 where h.nk = z.nk and h.bk = z.bk group by h.obyekt_id, o.nom
                                 order by sum(case when h.operatsiya = 'prixod' then h.obyomi else -h.obyomi end) desc, h.obyekt_id nulls last limit 1) j on true), '[]'::jsonb))
    into v_material from m;

  -- 3.5. Subpudratga avans, qabul qilingan akt yo'q (QQS bilan; foizi yozilmagan - QQS siz yig'indiga qo'shilmaydi).
  v_royxat := public.t2_qarzdorlik_royxat_v1(p_kompaniya_id, p_actor_id);
  if v_royxat->>'ok' is distinct from 'true' or jsonb_typeof(v_royxat->'shartnomalar') is distinct from 'array' then
    raise exception 'PUL_QOTGAN: qarzdorlik ro''yxati javobi kutilganidek emas';
  end if;
  with q as (
    select (e->>'shartnoma_id')::bigint as sh, e->>'raqam' as raqam, e->>'kontragent' as kontragent, (e->>'qarz')::numeric as qarz,
           coalesce((e->>'noma_lumot_qator')::int, 0) as nomalum
      from jsonb_array_elements(v_royxat->'shartnomalar') e
     where lower(coalesce(e->>'turi', '')) like 'subpudrat%'
       and (jsonb_array_length(coalesce(e->'obyektlar', '[]'::jsonb)) = 0
            or exists (select 1 from jsonb_array_elements(e->'obyektlar') ob where (ob->>'id')::bigint = any (v_ob)))
  ), x as (
    select q.*, public._t2_pul_farq_v1(0, q.qarz) as avans,
           (select min(k.sana) from (
              select t.sana, coalesce(sum(t.summa) over (order by t.sana desc nulls last rows between unbounded preceding and 1 preceding), 0) as oldin
                from (select t1.sana, t1.summa from public.t2_tolov t1 where t1.kompaniya_id = p_kompaniya_id and t1.shartnoma_id = q.sh
                         and t1.holat <> 'bekor' and t1.tur is distinct from 'qaytarim' and t1.summa > 0
                      union all
                      select a.sana, a.summa from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.shartnoma_id = q.sh
                         and a.holat = 'faol' and a.tur = 'tolov' and a.tolov_id is null and a.summa > 0) t) k
            where k.oldin < public._t2_pul_farq_v1(0, q.qarz)) as dan
      from q
  )
  select jsonb_build_object(
           'summa_qqs_bilan', public._t2_pul_yaxlit_v1(coalesce(sum(x.avans) filter (where x.avans > 0 and x.nomalum = 0), 0)),
           'soni', count(*) filter (where x.avans > 0 and x.nomalum = 0), 'nomalum_soni', count(*) filter (where x.nomalum > 0),
           'dan', min(x.dan) filter (where x.avans > 0 and x.nomalum = 0),
           'top', coalesce((select jsonb_agg(jsonb_build_object('shartnoma_id', z.sh, 'raqam', z.raqam, 'kontragent', z.kontragent,
                                                               'summa_qqs_bilan', z.avans, 'dan', z.dan) order by z.avans desc, z.sh)
                              from (select * from x x1 where x1.avans > 0 and x1.nomalum = 0 order by x1.avans desc, x1.sh limit 5) z), '[]'::jsonb))
    into v_avans from x;

  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'obyekt_soni', cardinality(v_ob),
    'f2siz', v_f2siz, 'f3siz', v_f3siz, 'tolanmagan', v_tolanmagan, 'material', v_material, 'avans', v_avans,
    'kesh', public._t2_kesh_panel_holat_v1(v_ob));
end $fn$;

-- 4. Qaysi obyekt zarar qilyapti va nega. Foyda va xarajat: t2_rahbar_pult_pnl_v1 (ta'rif o'sha yerda). Sabablar ko'prigi ekranda yig'iladi.
create or replace function public.t2_pul_zarar_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare
  v_ob bigint[]; v_faol bigint[]; v_oy0 date := (date_trunc('month', current_date) - interval '5 months')::date; v_oy date;
  v_fk jsonb; v_f2oy jsonb := '{}'::jsonb; v_x jsonb; v_pnl jsonb; v_asos text; v_narx jsonb; v_oylar jsonb; v_out jsonb := '[]'::jsonb; r record;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);

  -- Harakati bor obyektlar: tasdiqlangan F-2, fakt, kirim yoki xarajat. Qolganlari hali boshlanmagan.
  select coalesce(array_agg(x.id order by x.id), '{}'::bigint[]) into v_faol from unnest(v_ob) x(id)
   where exists (select 1 from public.t2_akt a where a.obyekt_id = x.id and a.holat <> 'bekor' and (a.tur = 'fakt' or (a.tur = 'f2' and a.holat = 'tasdiqlangan')))
      or exists (select 1 from public.t2_xarajat c where c.obyekt_id = x.id and c.kompaniya_id = p_kompaniya_id and coalesce(c.holat, 'faol') <> 'bekor')
      or exists (select 1 from public.t2_sklad_harakat h where h.obyekt_id = x.id and h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol');

  select coalesce(jsonb_object_agg(p.obyekt_id::text, p.paket), '{}'::jsonb) into v_fk from public._t2_summa_paket_kesh_v1(v_faol, 'fakt') p;
  for v_oy in select g::date from generate_series(v_oy0, date_trunc('month', current_date), interval '1 month') g loop
    select coalesce(jsonb_object_agg(p.obyekt_id::text, p.paket->'ustamali'), '{}'::jsonb) into v_x
      from public._t2_summa_paket_kesh_v1(v_faol, 'f2', v_oy, (v_oy + interval '1 month' - interval '1 day')::date) p;
    v_f2oy := v_f2oy || jsonb_build_object(v_oy::text, v_x);
  end loop;

  for r in select o.id, o.nom from public.t2_obyekt o where o.id = any (v_faol) order by o.id loop
    v_pnl := public.t2_rahbar_pult_pnl_v1(p_kompaniya_id, p_actor_id, r.id, 'smeta');
    if v_pnl->>'ok' is distinct from 'true' then
      raise exception 'PUL_ZARAR: obyekt foydasi o''qilmadi (%)', coalesce(v_pnl->>'code', 'XATO');
    end if;
    v_asos := v_pnl->'fakt'->'manba'->>'МАТ';

    -- Kirim narxi smeta narxidan qancha farq qildi (narx kuzatuvidagi mos kelish qoidasi: nom + birlik kaliti, faol versiya).
    with p as (
      select h.nomi, h.obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,
             public.t2_resurs_nom_kalit(h.nomi) as nk, public.t2_resurs_birlik_kalit(h.birligi) as bk
        from public.t2_sklad_harakat h
        left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) kn on true
       where h.obyekt_id = r.id and h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
    ), s as (
      select distinct on (q.nom_key, q.birlik_key) q.nom_key, q.birlik_key, q.narx
        from public.t2_qator q
       where q.obyekt_id = r.id and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.narx > 0
         and exists (select 1 from p where p.nk = q.nom_key)
       order by q.nom_key, q.birlik_key, q.summa desc nulls last, q.id
    ), d as (
      select p.nk, p.nomi, p.narx, s.narx as smeta_narx,
             public._t2_pul_farq_v1(public._t2_sklad_summa_v1(p.obyomi, p.narx), public._t2_sklad_summa_v1(p.obyomi, s.narx)) as farq
        from p left join s on s.nom_key = p.nk and s.birlik_key is not distinct from p.bk
    ), t as (
      select d.nk, min(d.nomi) as nomi, sum(d.farq) as farq from d where d.farq is not null group by d.nk
    )
    select jsonb_build_object(
             'summa', public._t2_pul_yaxlit_v1((select sum(t.farq) from t)),
             'mos_soni', count(*) filter (where d.farq is not null),
             'topilmadi_soni', count(*) filter (where d.narx is not null and d.smeta_narx is null),
             'narxsiz_soni', count(*) filter (where d.narx is null),
             'top', coalesce((select jsonb_agg(jsonb_build_object('nomi', z.nomi, 'summa', z.farq) order by z.farq desc, z.nomi)
                                from (select * from t t1 where t1.farq > 0 order by t1.farq desc, t1.nomi limit 3) z), '[]'::jsonb))
      into v_narx from d;

    -- Oxirgi olti oy: F-2 (ustamali) va xarajat. Material asosi foyda hisobidagi bilan bir xil; narxsiz kirim bo'lgan oy - noma'lum.
    select jsonb_agg(jsonb_build_object(
             'oy', g.oy,
             'f2_ustamali', case when exists (select 1 from public.t2_akt a where a.obyekt_id = r.id and a.tur = 'f2' and a.holat = 'tasdiqlangan'
                                                and a.oy >= g.oy and a.oy < g.oy + interval '1 month')
                                 then v_f2oy->(g.oy::text)->(r.id::text) else to_jsonb(0) end,
             'xarajat', case when coalesce(m.narxsiz, 0) > 0 then null
                             else public._t2_pul_yaxlit_v1(coalesce(m.summa, 0) + coalesce(c.summa, 0)) end) order by g.oy)
      into v_oylar
      from (select x::date as oy from generate_series(v_oy0, date_trunc('month', current_date), interval '1 month') x) g
      left join lateral (
        select sum(public._t2_sklad_summa_v1(h.obyomi, coalesce(nullif(h.narx, 0), kn.narx))) as summa,
               count(*) filter (where coalesce(nullif(h.narx, 0), kn.narx) is null or h.obyomi is null) as narxsiz
          from public.t2_sklad_harakat h
          left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) kn on true
         where v_asos is distinct from 'bux' and h.obyekt_id = r.id and h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod'
           and coalesce(h.holat, 'faol') = 'faol' and h.sana >= g.oy and h.sana < g.oy + interval '1 month') m on true
      left join lateral (
        select sum(x.summa) as summa from public.t2_xarajat x
         where x.obyekt_id = r.id and x.kompaniya_id = p_kompaniya_id and coalesce(x.holat, 'faol') <> 'bekor'
           and x.sana >= g.oy and x.sana < g.oy + interval '1 month') c on true;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'obyekt_id', r.id, 'nom', r.nom, 'smeta', v_pnl->'smeta', 'fakt', v_fk->(r.id::text), 'f2', v_pnl->'f2',
      'xarajat', v_pnl->'fakt', 'foyda', v_pnl->'foyda', 'narx_tasiri', v_narx, 'oylar', coalesce(v_oylar, '[]'::jsonb)));
  end loop;

  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'obyektlar', v_out,
    'boshlanmagan_soni', cardinality(v_ob) - cardinality(v_faol), 'kesh', public._t2_kesh_panel_holat_v1(v_ob));
end $fn$;

-- 5. Kesh kaliti: hisob kodi xeshi (umumiy + shu yerda chaqirilgan funksiyalar) va manbalar holati.
create or replace function public._t2_pul_nazorat_versiya_v1(p_kompaniya_id bigint)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_hisob_versiya_v1(p_kompaniya_id, 0,
    public._t2_hisob_kod_v1() || coalesce((select md5(string_agg(p.proname || md5(p.prosrc), ',' order by p.proname, p.oid::regprocedure::text)) from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname = any (array['t2_pul_qotgan_v1', 't2_pul_zarar_v1', '_t2_pul_nazorat_obyekt_v1',
        't2_qarz_svod_v1', 't2_qarzdorlik_royxat_v1', 't2_rahbar_pult_pnl_v1', '_t2_sklad_summa_v1', '_t2_pul_farq_v1', '_t2_pul_yaxlit_v1',
        't2_resurs_nom_kalit', 't2_resurs_birlik_kalit'])), ''),
    'kun',
    md5(public._t2_kesh_panel_holat_v1(public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id))::text
      || coalesce((select string_agg(k.obyekt_id || ':' || k.hisoblandi, ',' order by k.obyekt_id) from public.t2_obyekt_kesh k where k.kompaniya_id = p_kompaniya_id), '')
      || coalesce((select string_agg(i.obyekt_id::text, ',' order by i.obyekt_id) from public.t2_obyekt_kesh_iflos i where i.kompaniya_id = p_kompaniya_id), '')
      || coalesce((select string_agg(fa.forma3_id || ':' || fa.akt_id, ',' order by fa.forma3_id, fa.akt_id)
                     from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id where f.kompaniya_id = p_kompaniya_id), '')
      || public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id)::text))
$$;

create or replace function public.t2_kesh_pul_qotgan_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_nazorat_versiya_v1(p_kompaniya_id);
  v_r := public._t2_kesh_ol('pul_qotgan', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_qotgan_v1(p_kompaniya_id, p_actor_id);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('pul_qotgan', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $$;

create or replace function public.t2_kesh_pul_zarar_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_nazorat_versiya_v1(p_kompaniya_id);
  v_r := public._t2_kesh_ol('pul_zarar', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_zarar_v1(p_kompaniya_id, p_actor_id);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('pul_zarar', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $$;

-- 6. Kesh yangilanishi: oldin oqimga yozilmagan manbalar. t2_sklad_harakat triggeri 20270212004100 da bor - faqat yo'q bo'lsa qo'yiladi.
do $$
declare r record; v_op text; v_ref text;
begin
  for r in select * from (values ('public.t2_ombor_narx_keyin'), ('public.t2_qarz_asos'), ('public.t2_sklad_harakat')) v(tbl) loop
    foreach v_op in array array['INSERT', 'UPDATE', 'DELETE'] loop
      if exists (select 1 from pg_trigger t where t.tgrelid = r.tbl::regclass and t.tgname = 't2_hisob_oqim_' || lower(v_op)) then continue; end if;
      v_ref := case v_op when 'INSERT' then 'NEW TABLE AS new_t' when 'DELETE' then 'OLD TABLE AS old_t' else 'OLD TABLE AS old_t NEW TABLE AS new_t' end;
      execute format('create trigger %I after %s on %s referencing %s for each statement execute function public._t2_hisob_oqim_komp_tr()',
                     't2_hisob_oqim_' || lower(v_op), v_op, r.tbl, v_ref);
    end loop;
  end loop;
end $$;

revoke all on function public._t2_pul_nazorat_ruxsat_v1(bigint, bigint), public._t2_pul_nazorat_obyekt_v1(bigint), public._t2_pul_nazorat_versiya_v1(bigint),
  public.t2_pul_qotgan_v1(bigint, bigint), public.t2_pul_zarar_v1(bigint, bigint),
  public.t2_kesh_pul_qotgan_v1(bigint, bigint), public.t2_kesh_pul_zarar_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_pul_nazorat_ruxsat_v1(bigint, bigint), public._t2_pul_nazorat_obyekt_v1(bigint), public._t2_pul_nazorat_versiya_v1(bigint),
  public.t2_pul_qotgan_v1(bigint, bigint), public.t2_pul_zarar_v1(bigint, bigint),
  public.t2_kesh_pul_qotgan_v1(bigint, bigint), public.t2_kesh_pul_zarar_v1(bigint, bigint) to service_role;

comment on function public.t2_pul_qotgan_v1(bigint, bigint) is 'Kompaniya bo''yicha pul qayerda qotgan: besh joy, summa, yoshi, eng kattalari. O''qish; null = noma''lum.';
comment on function public.t2_pul_zarar_v1(bigint, bigint) is 'Obyektlar foydasi, xarajat turlari, narx ta''siri va oxirgi olti oy. Foyda ta''rifi t2_rahbar_pult_pnl_v1 dan. O''qish; null = noma''lum.';

commit;
