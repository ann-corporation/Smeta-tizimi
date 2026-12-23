-- 20270217100000 — «Kim kechiktiryapti», «Smeta va haqiqat: material», «Bu oy nima kerak» (docs/NAZORAT_2.md).
-- FAQAT O'QISH + kesh. Yangi jadval va trigger YO'Q, yangi pul formulasi YO'Q: fakt hajmi _t2_fakt_olchov_v1, grafik _t2_grafik_json_v1,
--   narx t2_narx_joriy_v1, hajm x narx _t2_sklad_summa_v1, qotgan pul t2_pul_qotgan_v1 dan.
-- null = noma'lum (0 emas). QQS bilan kelgan summa kalitida `_qqs_bilan` deb yozilgan, qolgani QQS siz.
-- Talab: 20270216120000 (ruxsat, obyekt ro'yxati, qotgan pul), 20270212009200, 20270212009300, 20261215500000.
-- Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql, supabase/tests/nazorat-2-pglite.mjs.
begin;

-- 1. Material holati: obyekt + material kaliti bo'yicha smeta, bajarilgan ishga norma, olingan, hisobdan chiqarilgan.
--    obyekt_id null — markaziy ombor (hamma yozuv ishorasi bilan). Ichki yordamchi: ruxsat chaqiruvchida tekshiriladi.
create or replace function public._t2_pul_material_v1(p_kompaniya_id bigint)
returns table(obyekt_id bigint, nk text, bk text, nomi text, birligi text, smeta_bor boolean, smeta_hajm numeric, norma_hajm numeric, smeta_narx numeric,
              olingan numeric, chiqarilgan numeric, narx numeric, narx_sana date, narxsiz_soni bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with ob as materialized (select public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id) as ids),
  olchov as materialized (select f.qator_id, f.smeta_hajm, f.fakt_hajm from ob, public._t2_fakt_olchov_v1(ob.ids) f),
  ota as materialized (select distinct c.obyekt_id, c.ota_id from public.t2_qator c, ob where c.obyekt_id = any (ob.ids) and c.ota_id is not null and c.versiya_holat = 'faol'),
  sm as (
    select q.obyekt_id, q.nom_key as nk, coalesce(q.birlik_key, '') as bk, (array_agg(q.nom order by q.id))[1] as nomi, (array_agg(q.birlik order by q.id))[1] as birligi,
           coalesce(sum(o.smeta_hajm), 0) as smeta_hajm, coalesce(sum(o.fakt_hajm), 0) as norma_hajm,
           (array_agg(q.narx order by o.smeta_hajm desc nulls last, q.id) filter (where q.narx > 0))[1] as smeta_narx
      from public.t2_qator q cross join ob join olchov o on o.qator_id = q.id
      left join ota on ota.obyekt_id = q.obyekt_id and ota.ota_id = q.id
     where q.obyekt_id = any (ob.ids) and q.versiya_holat = 'faol' and ota.ota_id is null and coalesce(q.nom_key, '') <> ''
       and (q.tur in ('mat', 'ob') or (q.tur = 'rs' and upper(btrim(coalesce(q.kat, ''))) in ('МАТ', 'ОБ', 'КАБ', 'М/К', 'БЕЗ СКЛАД', 'БЕЗСКЛАД', 'БЕЗ_СКЛАД', 'BEZ_SKLAD')))
     group by q.obyekt_id, q.nom_key, coalesce(q.birlik_key, '')
  ),
  lug as (
    select distinct on (public.t2_resurs_nom_kalit(l.ibora), public.t2_resurs_birlik_kalit(l.birlik)) public.t2_resurs_nom_kalit(l.ibora) as ibora,
           nullif(public.t2_resurs_birlik_kalit(l.birlik), '') as bk, public.t2_resurs_nom_kalit(l.kanonik) as kanonik
      from public.t2_ombor_lugat l where l.kompaniya_id = p_kompaniya_id and l.tur = 'material' and l.holat = 'faol'
     order by public.t2_resurs_nom_kalit(l.ibora), public.t2_resurs_birlik_kalit(l.birlik), l.id desc
  ),
  bekor as (
    select coalesce(s.c11_storno_of_id, s.c11_juft_id) as id from public.t2_sklad_harakat s
     where s.kompaniya_id = p_kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and coalesce(s.holat, 'faol') = 'faol'
  ),
  h as materialized (
    select h.id, h.obyekt_id, h.operatsiya, h.sana, h.nomi, h.birligi, h.obyomi, h.manba, h.c11_hedef_obyekt_id as hedef, h.c11_juft_id as juft,
           coalesce(nullif(h.narx, 0), kn.narx) as narx, coalesce(l.kanonik, k.nk) as nk, k.bk,
           coalesce(h.manba, '') in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1') or h.id in (select b.id from bekor b where b.id is not null) as storno
      from public.t2_sklad_harakat h
      cross join lateral (select public.t2_resurs_nom_kalit(h.nomi) as nk, coalesce(public.t2_resurs_birlik_kalit(h.birligi), '') as bk) k
      left join lateral (select x.kanonik from lug x where x.ibora = k.nk and (x.bk is null or x.bk = k.bk) order by x.bk nulls last limit 1) l on true
      left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) kn on true
     where h.kompaniya_id = p_kompaniya_id and coalesce(h.holat, 'faol') = 'faol' and h.operatsiya in ('prixod', 'rasxod') and h.obyomi is not null
  ),
  oqim as (
    -- obyektga to'g'ridan-to'g'ri kirim va obyekt chiqimi
    select h.obyekt_id, h.nk, h.bk, h.nomi, h.birligi, h.id, h.sana, case when h.operatsiya = 'prixod' then h.obyomi else 0 end as olingan,
           case when h.operatsiya = 'rasxod' then h.obyomi else 0 end as chiqarilgan, case when h.operatsiya = 'prixod' then h.narx end as narx,
           h.operatsiya = 'prixod' and h.narx is null as narxsiz
      from h, ob where h.obyekt_id = any (ob.ids) and not h.storno
    union all
    -- mustaqil ombordan obyektga berilgani
    select h.hedef, h.nk, h.bk, h.nomi, h.birligi, h.id, h.sana, h.obyomi, 0, null, false
      from h, ob where h.obyekt_id is null and h.hedef = any (ob.ids) and h.operatsiya = 'rasxod' and h.manba = 'ombor_chiqim_v1' and not h.storno
    union all
    -- omborga qaytarilgani
    select a.hedef, a.nk, a.bk, a.nomi, a.birligi, q.id, q.sana, -q.obyomi, 0, null, false
      from h q join h a on a.id = q.juft cross join ob
     where q.manba = 'ombor_chiqim_qaytarish_v1' and a.obyekt_id is null and a.hedef = any (ob.ids) and not a.storno
    union all
    -- markaziy ombor: qoldiq uchun storno ham kiradi
    select null, h.nk, h.bk, h.nomi, h.birligi, h.id, h.sana, case when h.operatsiya = 'prixod' then h.obyomi else 0 end,
           case when h.operatsiya = 'rasxod' then h.obyomi else 0 end, case when h.operatsiya = 'prixod' and not h.storno then h.narx end, false
      from h where h.obyekt_id is null
  ),
  hr as (
    select x.obyekt_id, x.nk, x.bk, (array_agg(x.nomi order by x.sana desc nulls last, x.id desc))[1] as nomi, (array_agg(x.birligi order by x.sana desc nulls last, x.id desc))[1] as birligi,
           sum(x.olingan) as olingan, sum(x.chiqarilgan) as chiqarilgan,
           (array_agg(x.narx order by x.sana desc nulls last, x.id desc) filter (where x.narx is not null))[1] as narx,
           max(x.sana) filter (where x.narx is not null) as narx_sana, count(*) filter (where x.narxsiz) as narxsiz_soni
      from oqim x where x.nk <> '' group by x.obyekt_id, x.nk, x.bk
  )
  select coalesce(sm.obyekt_id, hr.obyekt_id), coalesce(sm.nk, hr.nk), coalesce(sm.bk, hr.bk), coalesce(sm.nomi, hr.nomi), coalesce(sm.birligi, hr.birligi), sm.nk is not null,
         sm.smeta_hajm, sm.norma_hajm, sm.smeta_narx, coalesce(hr.olingan, 0), coalesce(hr.chiqarilgan, 0), hr.narx, hr.narx_sana, coalesce(hr.narxsiz_soni, 0)
    from sm full join hr on hr.obyekt_id = sm.obyekt_id and hr.nk = sm.nk and hr.bk = sm.bk
$$;

-- 2. Kim kechiktiryapti: ochiq ishlar bitta ro'yxatga keltiriladi, odam/rol bo'yicha guruhlanadi. Javobgar yozilmagan bo'lsa taxmin qilinmaydi.
create or replace function public.t2_pul_kechikish_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare
  v_ob bigint[]; v_q jsonb; v_kim jsonb; v_jami jsonb; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  -- Muddati yozilmagan ish uchun odatdagi kun (taklif, docs/NAZORAT_2.md §1).
  v_norma jsonb := '{"topshiriq":14,"topshiriq_qabul":3,"murojaat":7,"imzo":3,"taqdim":5,"m29":3,"f2_tasdiq":5,"zayavka_tasdiq":2,"xarid":7,"yetkazish":7,"yetkazuvchi_tolov":14,"f2_yoq":31,"f3_yoq":10,"buyurtmachi_tolov":30}'::jsonb;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);
  v_q := public.t2_pul_qotgan_v1(p_kompaniya_id, p_actor_id);
  if jsonb_typeof(v_q->'f2siz'->'top') is distinct from 'array' or jsonb_typeof(v_q->'f3siz'->'top') is distinct from 'array'
     or jsonb_typeof(v_q->'tolanmagan'->'shartnomalar') is distinct from 'array' then
    raise exception 'KECHIKISH: qotgan pul javobi kutilganidek emas';
  end if;

  with ish(bosqich, kim_tur, kim, obyekt_id, nom, dan, muddat, summa, summa_qqs_bilan) as (
    select 'topshiriq', case when tp.ijrochi_foydalanuvchi_id is not null then 'kishi' when tp.ijrochi_kompaniya_id <> p_kompaniya_id then 'kompaniya' else 'noaniq' end,
           case when tp.ijrochi_foydalanuvchi_id is not null then (select coalesce(nullif(btrim(u.ism), ''), '#' || u.id) from public.t2_foydalanuvchi u where u.id = tp.ijrochi_foydalanuvchi_id)
                when tp.ijrochi_kompaniya_id <> p_kompaniya_id then (select k.nom from public.t2_kompaniya k where k.id = tp.ijrochi_kompaniya_id) end,
           tp.obyekt_id, tp.sarlavha, tp.yaratildi::date, tp.muddat, null::numeric, null::numeric
      from public.t2_topshiriq tp where tp.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi') and p_kompaniya_id in (tp.kompaniya_id, tp.ijrochi_kompaniya_id)
    union all
    select 'topshiriq_qabul', 'kishi', (select coalesce(nullif(btrim(u.ism), ''), '#' || u.id) from public.t2_foydalanuvchi u where u.id = tp.yaratdi_actor_id),
           tp.obyekt_id, tp.sarlavha, tp.yangilandi::date, null, null, null
      from public.t2_topshiriq tp where tp.holat = 'bajarildi' and tp.kompaniya_id = p_kompaniya_id
    union all
    select 'murojaat', case when m.ijrochi_kompaniya_id = p_kompaniya_id then 'noaniq' else 'kompaniya' end,
           case when m.ijrochi_kompaniya_id <> p_kompaniya_id then (select k.nom from public.t2_kompaniya k where k.id = m.ijrochi_kompaniya_id) end,
           m.obyekt_id, m.sarlavha, m.yaratildi::date, m.muddat, null, null
      from public.t2_tomon_murojaat m where m.holat = 'ochiq' and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id)
    union all
    select 'imzo', case when s.kompaniya_id = p_kompaniya_id then 'rol' else 'kompaniya' end,
           case when s.kompaniya_id = p_kompaniya_id then s.rol else (select k.nom from public.t2_kompaniya k where k.id = s.kompaniya_id) end,
           z.obyekt_id, z.sarlavha, coalesce((select max(o.qaror_vaqti) from public.t2_hujjat_zanjir_qadam o where o.zanjir_id = z.id and o.tartib < s.tartib), z.yaratildi)::date, s.muddat, null, null
      from public.t2_hujjat_zanjir z join public.t2_hujjat_zanjir_qadam s on s.zanjir_id = z.id and s.holat = 'navbat'
     where z.holat = 'jarayonda' and p_kompaniya_id in (z.kompaniya_id, s.kompaniya_id)
    union all
    select 'taqdim', case when x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then 'noaniq' else 'kompaniya' end,
           case when x.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id then (select k.nom from public.t2_kompaniya k where k.id = x.qabul_qiluvchi_kompaniya_id) end,
           x.obyekt_id, x.nom, x.taqdim_vaqti::date, null, null, null
      from public.t2_tomon_taqdim x where x.holat in ('yuborilgan', 'ko_rilmoqda') and p_kompaniya_id in (x.taqdim_etuvchi_kompaniya_id, x.qabul_qiluvchi_kompaniya_id)
    union all
    select 'm29', case when t.holat = 'mjsh_kutmoqda' and j.id is not null then 'kishi' when t.holat = 'mjsh_kutmoqda' then 'noaniq' else 'rol' end,
           case t.holat when 'pto_kutmoqda' then 'pto' when 'bugalter_kutmoqda' then 'bugalter' else (select coalesce(nullif(btrim(u.ism), ''), '#' || u.id) from public.t2_foydalanuvchi u where u.id = j.foydalanuvchi_id) end,
           t.obyekt_id, 'M-29 ' || t.davr, (case t.holat when 'pto_kutmoqda' then t.tuzildi when 'mjsh_kutmoqda' then coalesce(t.pto_vaqt, t.tuzildi) else coalesce(t.mjsh_vaqt, t.pto_vaqt, t.tuzildi) end)::date, null, null, null
      from public.t2_m29_tasdiq t left join public.t2_sklad_mjsh j on j.id = t.mjsh_id
     where t.kompaniya_id = p_kompaniya_id and t.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda')
    union all
    select 'f2_tasdiq', 'rol', case a.lifecycle_status when 'submitted' then 'f2_tekshiruvchi' else 'f2_tasdiqlovchi' end,
           a.obyekt_id, 'F-2 ' || coalesce(a.raqam, '#' || a.id), coalesce(a.lifecycle_submitted_at, a.yangilandi)::date, null, null, null
      from public.t2_akt a where a.obyekt_id = any (v_ob) and a.tur = 'f2' and a.holat = 'qoralama' and a.lifecycle_status in ('submitted', 'checked')
    union all
    select case when z.status = 'submitted' then 'zayavka_tasdiq' else 'xarid' end, 'rol', case when z.status = 'submitted' then 'zayavka_tasdiqlovchi' else 'taminot' end,
           z.obyekt_id, z.item_text, (case when z.status = 'submitted' then z.created_at else coalesce(z.updated_at, z.created_at) end)::date,
           case when z.status <> 'submitted' then z.required_date end, null, null
      from public.t2_erp_taminot z
     where z.kompaniya_id = p_kompaniya_id and z.status in ('submitted', 'approved', 'procurement', 'ordered', 'partially_delivered')
       and not exists (select 1 from public.t2_zayavka_xarid x where x.zayavka_id = z.id and x.holat <> 'bekor')
    union all
    select 'yetkazish', 'kompaniya', x.yetkazuvchi, x.obyekt_id, x.nomi, x.olindi::date, z.required_date, public._t2_sklad_summa_v1(x.miqdor, x.narx), null
      from public.t2_zayavka_xarid x join public.t2_erp_taminot z on z.id = x.zayavka_id where x.kompaniya_id = p_kompaniya_id and x.holat = 'olindi'
    union all
    select 'yetkazuvchi_tolov', 'rol', 'bugalter', x.obyekt_id, x.nomi || ', ' || x.yetkazuvchi, x.keldi_vaqt::date, null, public._t2_sklad_summa_v1(x.keldi_miqdor, x.narx), null
      from public.t2_zayavka_xarid x where x.kompaniya_id = p_kompaniya_id and x.holat = 'keldi' and x.tolov_holat = 'tolanmagan'
    union all
    select 'f2_yoq', 'rol', 'pto', (e->>'obyekt_id')::bigint, e->>'nom', (e->>'dan')::date, null, (e->>'ustamali')::numeric, null from jsonb_array_elements(v_q->'f2siz'->'top') e
    union all
    select 'f3_yoq', 'rol', 'bugalter', (e->>'obyekt_id')::bigint, e->>'nom', (e->>'dan')::date, null, (e->>'ustamali')::numeric, null from jsonb_array_elements(v_q->'f3siz'->'top') e
    union all
    select 'buyurtmachi_tolov', case when nullif(btrim(e->>'kontragent'), '') is null then 'noaniq' else 'kompaniya' end, nullif(btrim(e->>'kontragent'), ''),
           null, e->>'raqam', (e->>'dan')::date, null, null, (e->>'qarz_qqs_bilan')::numeric from jsonb_array_elements(v_q->'tolanmagan'->'shartnomalar') e
  ), x as (
    -- kechikish: muddatdan, muddat yo'q bo'lsa odatdagi kundan keyin; sana ham yo'q bo'lsa noma'lum (null)
    select i.*, v_bugun - coalesce(i.muddat, i.dan + (v_norma->>i.bosqich)::int) as kech from ish i where i.obyekt_id is null or i.obyekt_id = any (v_ob)
  ), g as (
    select x.kim_tur, x.kim, count(*) as ochiq, count(*) filter (where x.kech > 0) as kechikkan, count(*) filter (where x.kech is null) as sanasiz, coalesce(max(x.kech) filter (where x.kech > 0), 0) as eng_kun
      from x group by x.kim_tur, x.kim
  ), t as (
    select x.*, o.nom as obyekt, row_number() over (partition by x.kim_tur, x.kim order by x.kech desc nulls last, x.nom) as rn from x left join public.t2_obyekt o on o.id = x.obyekt_id
  )
  select (select jsonb_build_object('ochiq', count(*), 'kechikkan', count(*) filter (where x.kech > 0), 'sanasiz', count(*) filter (where x.kech is null),
                                    'kim_soni', (select count(*) from g where g.kechikkan > 0)) from x),
         coalesce((select jsonb_agg(jsonb_build_object('kim_tur', g.kim_tur, 'kim', g.kim, 'ochiq', g.ochiq, 'kechikkan', g.kechikkan, 'sanasiz', g.sanasiz, 'eng_kun', g.eng_kun,
                    'ishlar', (select jsonb_agg(jsonb_build_object('bosqich', t.bosqich, 'nom', t.nom, 'obyekt_id', t.obyekt_id, 'obyekt', t.obyekt, 'dan', t.dan, 'muddat', t.muddat,
                                                                   'kech', t.kech, 'summa', t.summa, 'summa_qqs_bilan', t.summa_qqs_bilan) order by t.rn)
                                 from t where t.kim_tur = g.kim_tur and t.kim is not distinct from g.kim and t.rn <= 10)) order by g.eng_kun desc, g.kechikkan desc, g.kim)
                    from (select * from g g1 where g1.kechikkan > 0 or g1.sanasiz > 0 order by g1.eng_kun desc, g1.kechikkan desc, g1.kim limit 60) g), '[]'::jsonb)
    into v_jami, v_kim;

  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'normalar', v_norma, 'jami', v_jami, 'kimlar', v_kim,
    'f2_yoq_qolgan', greatest(coalesce((v_q->'f2siz'->>'soni')::int, 0) - jsonb_array_length(v_q->'f2siz'->'top'), 0),
    'f2_nomalum', coalesce((v_q->'f2siz'->>'nomalum_soni')::int, 0));
end $fn$;

-- 3. Smeta va haqiqat: material. To'rt ro'yxat bir-biriga qo'shilmaydi; 5 % dan kichik farq aytilmaydi.
create or replace function public.t2_pul_material_farq_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_r jsonb; v_s jsonb;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  with m as materialized (select * from public._t2_pul_material_v1(p_kompaniya_id) x where x.obyekt_id is not null),
  f as (
    select 'ortiq_olingan' as tur, m.*, m.smeta_hajm as asos, m.olingan as haqiqiy, m.olingan - m.smeta_hajm as farq from m where m.smeta_bor
    union all select 'ortiq_sarf', m.*, m.norma_hajm, m.chiqarilgan, m.chiqarilgan - m.norma_hajm from m where m.smeta_bor and m.norma_hajm > 0
    union all select 'kam_sarf', m.*, m.norma_hajm, m.chiqarilgan, m.norma_hajm - m.chiqarilgan from m where m.smeta_bor and m.norma_hajm > 0 and m.olingan > 0
    union all select 'faktsiz', m.*, m.norma_hajm, m.chiqarilgan, m.chiqarilgan from m where m.smeta_bor and m.norma_hajm <= 0
  ), y as (
    select f.*, public._t2_sklad_summa_v1(f.farq, f.narx) as summa from f where f.farq > 0 and f.farq > 0.05 * greatest(f.asos, 0)
  ), z as (
    select y.*, o.nom as obyekt, row_number() over (partition by y.tur order by y.summa desc nulls last, y.nomi, y.obyekt_id) as rn from y join public.t2_obyekt o on o.id = y.obyekt_id
  ), a as (
    select t.tur, jsonb_build_object('soni', count(z.tur), 'summa', case when count(z.tur) > 0 and count(z.summa) = 0 then null else public._t2_pul_yaxlit_v1(coalesce(sum(z.summa), 0)) end,
             'narxsiz_soni', count(z.tur) filter (where z.summa is null),
             'top', coalesce(jsonb_agg(jsonb_build_object('obyekt_id', z.obyekt_id, 'obyekt', z.obyekt, 'nomi', z.nomi, 'birligi', z.birligi, 'asos', z.asos, 'haqiqiy', z.haqiqiy,
                                                          'farq', z.farq, 'narx', z.narx, 'narx_sana', z.narx_sana, 'summa', z.summa) order by z.rn) filter (where z.rn <= 30), '[]'::jsonb)) as j
      from (values ('ortiq_olingan'), ('ortiq_sarf'), ('kam_sarf'), ('faktsiz')) t(tur) left join z on z.tur = t.tur group by t.tur
  )
  select (select jsonb_object_agg(a.tur, a.j) from a),
         jsonb_build_object(
           'material_soni', count(*) filter (where m.smeta_bor), 'solishtirildi', count(*) filter (where m.smeta_bor and (m.olingan <> 0 or m.chiqarilgan <> 0)),
           'kirimsiz_soni', count(*) filter (where m.smeta_bor and m.norma_hajm > 0 and m.olingan = 0),
           'birlik_boshqa_soni', count(*) filter (where not m.smeta_bor and exists (select 1 from m s where s.obyekt_id = m.obyekt_id and s.nk = m.nk and s.smeta_bor)),
           'topilmadi_soni', count(*) filter (where not m.smeta_bor and not exists (select 1 from m s where s.obyekt_id = m.obyekt_id and s.nk = m.nk and s.smeta_bor)),
           'narxsiz_kirim_soni', coalesce(sum(m.narxsiz_soni), 0))
    into v_r, v_s from m;
  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'royxat', v_r, 'qamrov', v_s);
end $fn$;

-- 4. Shu oyga kerak. p_ulush: {"razdel_id": 0..1} — qolgan ishning shu oy oxirigacha tushadigan qismi (yagona grafik formulasi mijozda: lib/grafik/reja.ts).
create or replace function public.t2_pul_oy_kerak_v1(p_kompaniya_id bigint, p_actor_id bigint, p_ulush jsonb, p_kech bigint[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_ob bigint[]; v_mat jsonb; v_boshqa jsonb; v_qarz jsonb;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  if p_ulush is null or jsonb_typeof(p_ulush) <> 'object' or exists (
       select 1 from jsonb_each(p_ulush) e where e.key !~ '^[1-9][0-9]{0,17}$' or jsonb_typeof(e.value) <> 'number' or (e.value#>>'{}')::numeric not between 0 and 1) then
    raise exception 'ULUSH_NOTOGRI' using errcode = '22023';
  end if;
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);

  with recursive u as materialized (
    select q.id as rz_id, q.obyekt_id, (e.value#>>'{}')::numeric as ulush, q.id = any (coalesce(p_kech, '{}'::bigint[])) as kech
      from jsonb_each(p_ulush) e join public.t2_qator q on q.id = e.key::bigint
     where q.obyekt_id = any (v_ob) and q.tur = 'rz' and q.versiya_holat = 'faol' and (e.value#>>'{}')::numeric > 0
  ), sub(rz_id, obyekt_id, qid) as (
    select u.rz_id, u.obyekt_id, u.rz_id from u
    union all
    select s.rz_id, s.obyekt_id, c.id from sub s join public.t2_qator c on c.ota_id = s.qid and c.obyekt_id = s.obyekt_id and c.tur <> 'rz' and c.versiya_holat = 'faol'
  ), olchov as materialized (
    select f.qator_id, f.smeta_hajm, f.fakt_hajm from public._t2_fakt_olchov_v1((select coalesce(array_agg(distinct u.obyekt_id), '{}'::bigint[]) from u)) f
  ), barg as materialized (
    select q.nom, q.birlik, q.nom_key as nk, coalesce(q.birlik_key, '') as bk, q.narx, u.kech, greatest(coalesce(o.smeta_hajm, 0) - coalesce(o.fakt_hajm, 0), 0) * u.ulush as kerak,
           case when q.tur = 'rs' and upper(btrim(coalesce(q.kat, ''))) = 'ЧЕЛ' then 'ish_haqi' when q.tur = 'rs' and upper(btrim(coalesce(q.kat, ''))) = 'МАШ' then 'mashina'
                when q.tur in ('mat', 'ob') or upper(btrim(coalesce(q.kat, ''))) in ('МАТ', 'ОБ', 'КАБ', 'М/К', 'БЕЗ СКЛАД', 'БЕЗСКЛАД', 'БЕЗ_СКЛАД', 'BEZ_SKLAD') then 'material' else 'katsiz' end as tur
      from sub s join u on u.rz_id = s.rz_id join public.t2_qator q on q.id = s.qid and q.versiya_holat = 'faol' join olchov o on o.qator_id = q.id
     where q.tur in ('rs', 'mat', 'ob') and not exists (select 1 from public.t2_qator c where c.ota_id = q.id and c.obyekt_id = q.obyekt_id and c.versiya_holat = 'faol')
  ), qoldiq as (
    -- bajarilgan ishga norma bo'yicha ketgan, lekin hali hisobdan chiqarilmagan material ham ayriladi
    select m.nk, m.bk, sum(greatest(m.olingan - greatest(m.chiqarilgan, coalesce(m.norma_hajm, 0)), 0)) as qoldiq from public._t2_pul_material_v1(p_kompaniya_id) m group by m.nk, m.bk
  ), yol as (
    select public.t2_resurs_nom_kalit(x.nomi) as nk, coalesce(public.t2_resurs_birlik_kalit(x.birligi), '') as bk, sum(x.miqdor) as miqdor
      from public.t2_zayavka_xarid x where x.kompaniya_id = p_kompaniya_id and x.holat = 'olindi' group by 1, 2
  ), k as (
    select b.nk, b.bk, (array_agg(b.nom order by b.kerak desc))[1] as nomi, (array_agg(b.birlik order by b.kerak desc))[1] as birligi, sum(b.kerak) as kerak,
           coalesce(sum(b.kerak) filter (where b.kech), 0) as kech, (array_agg(b.narx order by b.kerak desc) filter (where b.narx > 0))[1] as smeta_narx
      from barg b where b.tur = 'material' and b.kerak > 0 and coalesce(b.nk, '') <> '' group by b.nk, b.bk
  ), o as (
    select k.*, coalesce(q.qoldiq, 0) as qoldiq, coalesce(y.miqdor, 0) as yolda, round(greatest(k.kerak - coalesce(q.qoldiq, 0) - coalesce(y.miqdor, 0), 0), 4) as olish
      from k left join qoldiq q on q.nk = k.nk and q.bk = k.bk left join yol y on y.nk = k.nk and y.bk = k.bk
  ), n as (
    select o.*, case when o.olish > 0 then public.t2_narx_joriy_v1(p_kompaniya_id, null, o.nomi, o.birligi, null, current_date, null, 'МАТ') end as j from o
  ), s as (
    select n.*, coalesce(nullif(n.j->>'narx', '')::numeric, n.smeta_narx) as narx, case when nullif(n.j->>'narx', '') is not null then coalesce(n.j->>'manba', 'kuzatuv') when n.smeta_narx is not null then 'smeta' end as narx_manba
      from n
  ), t as (
    select s.*, public._t2_sklad_summa_v1(s.olish, s.narx) as summa from s
  )
  select (select jsonb_build_object('soni', count(*), 'olish_soni', count(*) filter (where t.olish > 0),
            'summa', case when count(*) filter (where t.olish > 0) > 0 and count(t.summa) filter (where t.olish > 0) = 0 then null else public._t2_pul_yaxlit_v1(coalesce(sum(t.summa) filter (where t.olish > 0), 0)) end,
            'narxsiz_soni', count(*) filter (where t.olish > 0 and t.narx is null), 'smeta_narxli_soni', count(*) filter (where t.olish > 0 and t.narx_manba = 'smeta'),
            'nds_nomalum_soni', count(*) filter (where t.olish > 0 and nullif(t.j->>'narx', '') is not null and t.j->>'nds_holati' = 'nomalum'),
            'top', coalesce((select jsonb_agg(jsonb_build_object('nomi', z.nomi, 'birligi', z.birligi, 'kerak', round(z.kerak, 4), 'qoldiq', z.qoldiq, 'yolda', z.yolda, 'olish', z.olish,
                               'narx', z.narx, 'narx_manba', z.narx_manba, 'summa', z.summa, 'kech', z.kech > 0) order by z.summa desc nulls last, z.nomi)
                               from (select * from t t1 where t1.olish > 0 order by t1.summa desc nulls last, t1.nomi limit 40) z), '[]'::jsonb)) from t),
         (select jsonb_object_agg(v.tur, (select jsonb_build_object('soni', count(*), 'narxsiz_soni', count(*) filter (where b.narx is null),
                    'summa', case when count(*) > 0 and count(b.narx) = 0 then null else public._t2_pul_yaxlit_v1(coalesce(sum(public._t2_sklad_summa_v1(b.kerak, b.narx)), 0)) end)
                    from barg b where b.tur = v.tur and b.kerak > 0)) from (values ('ish_haqi'), ('mashina'), ('katsiz')) v(tur))
    into v_mat, v_boshqa;

  select jsonb_build_object('soni', count(*), 'narxsiz_soni', count(*) filter (where x.narx is null),
           'summa', case when count(*) > 0 and count(x.narx) = 0 then null else public._t2_pul_yaxlit_v1(coalesce(sum(public._t2_sklad_summa_v1(coalesce(x.keldi_miqdor, x.miqdor), x.narx)), 0)) end)
    into v_qarz from public.t2_zayavka_xarid x where x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor' and x.tolov_holat = 'tolanmagan';

  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'material', v_mat, 'ish_haqi', v_boshqa->'ish_haqi', 'mashina', v_boshqa->'mashina',
    'katsiz_soni', coalesce((v_boshqa->'katsiz'->>'soni')::int, 0), 'yetkazuvchi_qarz', v_qarz);
end $fn$;

-- 5. Kesh versiyasi: umumiy versiya + shu yerdagi kod + oqimga yozilmaydigan manbalar imzosi (trigger qo'yilmaydi: boshqa og'ir keshlar bekor bo'lmasin).
create or replace function public._t2_pul_nazorat2_versiya_v1(p_kompaniya_id bigint, p_tur text, p_qosh text default '')
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select md5(public._t2_pul_nazorat_versiya_v1(p_kompaniya_id) || (now() at time zone 'Asia/Tashkent')::date::text || p_tur || coalesce(p_qosh, '')
    || coalesce((select md5(string_agg(p.proname || md5(p.prosrc), ',' order by p.proname, p.oid::regprocedure::text)) from pg_proc p where p.pronamespace = 'public'::regnamespace
         and p.proname = any (array['t2_pul_kechikish_v1', 't2_pul_material_farq_v1', 't2_pul_oy_kerak_v1', '_t2_pul_material_v1', '_t2_fakt_olchov_v1', 't2_narx_joriy_v1'])), '')
    || coalesce((select string_agg(x.id || ':' || x.holat || ':' || x.tolov_holat, ',' order by x.id) from public.t2_zayavka_xarid x
                  where x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor' and (x.holat <> 'keldi' or x.tolov_holat <> 'tolandi')), '')
    || case when p_tur = 'kechikish' then
         coalesce((select md5(string_agg(x.id || ':' || x.versiya, ',' order by x.id)) from public.t2_topshiriq x where p_kompaniya_id in (x.kompaniya_id, x.ijrochi_kompaniya_id)
                    and x.holat not in ('rad', 'tasdiqlandi', 'bekor')), '')
      || coalesce((select md5(string_agg(x.id || ':' || x.versiya, ',' order by x.id)) from public.t2_tomon_murojaat x where x.holat = 'ochiq' and p_kompaniya_id in (x.beruvchi_kompaniya_id, x.ijrochi_kompaniya_id)), '')
      || coalesce((select md5(string_agg(s.id || ':' || coalesce(s.muddat::text, ''), ',' order by s.id)) from public.t2_hujjat_zanjir z join public.t2_hujjat_zanjir_qadam s on s.zanjir_id = z.id and s.holat = 'navbat'
                    where z.holat = 'jarayonda' and p_kompaniya_id in (z.kompaniya_id, s.kompaniya_id)), '')
      || coalesce((select md5(string_agg(x.id::text, ',' order by x.id)) from public.t2_tomon_taqdim x where x.holat in ('yuborilgan', 'ko_rilmoqda')
                    and p_kompaniya_id in (x.taqdim_etuvchi_kompaniya_id, x.qabul_qiluvchi_kompaniya_id)), '')
      || coalesce((select md5(string_agg(x.id || ':' || x.holat || ':' || coalesce(x.mjsh_id, 0), ',' order by x.id)) from public.t2_m29_tasdiq x where x.kompaniya_id = p_kompaniya_id
                    and x.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda')), '')
       else
         coalesce((select md5(string_agg(x.id || ':' || x.ibora || ':' || x.kanonik || ':' || coalesce(x.birlik, ''), ',' order by x.id)) from public.t2_ombor_lugat x
                    where x.kompaniya_id = p_kompaniya_id and x.tur = 'material' and x.holat = 'faol'), '')
       end
    || case when p_tur = 'oy_kerak' then coalesce((select count(*) || ':' || max(x.id) || ':' || sum(x.versiya) from public.t2_narx_kuzatuv x where x.kompaniya_id = p_kompaniya_id), '') else '' end)
$$;

create or replace function public.t2_kesh_pul_kechikish_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_nazorat2_versiya_v1(p_kompaniya_id, 'kechikish');
  v_r := public._t2_kesh_ol('pul_kechikish', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_kechikish_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_kesh_yoz('pul_kechikish', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

create or replace function public.t2_kesh_pul_material_farq_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_nazorat2_versiya_v1(p_kompaniya_id, 'material_farq');
  v_r := public._t2_kesh_ol('pul_material_farq', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_material_farq_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_kesh_yoz('pul_material_farq', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

create or replace function public.t2_kesh_pul_oy_kerak_v1(p_kompaniya_id bigint, p_actor_id bigint, p_ulush jsonb, p_kech bigint[] default '{}')
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ver := public._t2_pul_nazorat2_versiya_v1(p_kompaniya_id, 'oy_kerak', md5(coalesce(p_ulush::text, '') || coalesce(p_kech::text, '')));
  v_r := public._t2_kesh_ol('pul_oy_kerak', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_oy_kerak_v1(p_kompaniya_id, p_actor_id, p_ulush, p_kech);
  perform public._t2_kesh_yoz('pul_oy_kerak', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- Hamma obyekt grafigi. Obyektma-obyekt keshlanadi; vaqt tugasa qolgani soni qaytadi va keyingi chaqiruv davom ettiradi.
create or replace function public.t2_kesh_pul_grafik_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_o bigint; v_kod text; v_ver text; v_r jsonb; v_out jsonb := '[]'::jsonb; v_qolgan int := 0; v_t0 timestamptz := clock_timestamp(); v_t1 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  select public._t2_hisob_kod_v1() || coalesce(string_agg(md5(p.prosrc), ',' order by p.proname, p.oid::regprocedure::text), '') into v_kod
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_t2_grafik_json_v1', '_t2_fakt_olchov_v1');
  foreach v_o in array public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id) loop
    v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, v_o, v_kod, null,
      (select count(*) || ':' || coalesce(max(g.id), 0) || ':' || coalesce(sum(g.versiya), 0) from public.t2_grafik_sozlama g where g.obyekt_id = v_o));
    v_r := public._t2_kesh_ol('pul_grafik', v_o, '', v_ver);
    if v_r is null then
      if clock_timestamp() - v_t0 > interval '15 seconds' then v_qolgan := v_qolgan + 1; continue; end if;
      v_t1 := clock_timestamp();
      v_r := public._t2_grafik_json_v1(v_o) - array['paket_smeta', 'paket_fakt', 'f2_oylik', 'tolov_oylik'];
      perform public._t2_kesh_yoz('pul_grafik', p_kompaniya_id, v_o, '', v_ver, v_r, (extract(epoch from clock_timestamp() - v_t1) * 1000)::integer);
    end if;
    v_out := v_out || jsonb_build_array(v_r);
  end loop;
  return jsonb_build_object('ok', true, 'bugun', (now() at time zone 'Asia/Tashkent')::date, 'obyektlar', v_out, 'qolgan_soni', v_qolgan);
end $$;

revoke all on function public._t2_pul_material_v1(bigint), public._t2_pul_nazorat2_versiya_v1(bigint, text, text), public.t2_pul_kechikish_v1(bigint, bigint),
  public.t2_pul_material_farq_v1(bigint, bigint), public.t2_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]), public.t2_kesh_pul_kechikish_v1(bigint, bigint),
  public.t2_kesh_pul_material_farq_v1(bigint, bigint), public.t2_kesh_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]), public.t2_kesh_pul_grafik_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_pul_material_v1(bigint), public._t2_pul_nazorat2_versiya_v1(bigint, text, text), public.t2_pul_kechikish_v1(bigint, bigint),
  public.t2_pul_material_farq_v1(bigint, bigint), public.t2_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]), public.t2_kesh_pul_kechikish_v1(bigint, bigint),
  public.t2_kesh_pul_material_farq_v1(bigint, bigint), public.t2_kesh_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]), public.t2_kesh_pul_grafik_v1(bigint, bigint) to service_role;

comment on function public.t2_pul_kechikish_v1(bigint, bigint) is 'Ochiq ishlar odam/rol/kompaniya bo''yicha: qancha kechikkan. Javobgar yozilmagan bo''lsa taxmin qilinmaydi. O''qish.';
comment on function public.t2_pul_material_farq_v1(bigint, bigint) is 'Material: smeta va norma bilan haqiqiy olingan va chiqarilgan farqi, haqiqiy kirim narxida. O''qish; null = noma''lum.';
comment on function public.t2_pul_oy_kerak_v1(bigint, bigint, jsonb, bigint[]) is 'Shu oy oxirigacha kerak material va pul: qolgan ish x grafik ulushi - qoldiq - yo''ldagi. O''qish; null = noma''lum.';

commit;
