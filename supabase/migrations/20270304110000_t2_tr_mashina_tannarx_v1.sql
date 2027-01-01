-- 20270304110000 t2_tr_mashina_tannarx_v1 - MASHINA ISHI VA IJARA AKTI OBYEKT XARAJATIGA (docs/REAL_TANNARX.md, "Mashina ishi").
-- QO'LLANMAGAN: egasi tasdig'i kerak. Faqat qo'shimcha: mavjud funksiya qayta yozilmaydi, mavjud summa va formula O'ZGARMAYDI.
--
-- MUAMMO: qabul qilingan texnika ijara akti (t2_texnika_ijara_akt) hech qaysi xarajatga yozilmasdi; yopilgan reys esa t2_tr_xarajat_otkaz_v1 bilan yozilishi mumkin edi,
--   lekin buxgalterda qaysi hujjat yozilgan, qaysisi yozilmaganini ko'rsatadigan joy yo'q edi. Natijada obyekt tannarxida mashina qismi kam chiqardi.
-- YECHIM: 1) t2_tr_mashina_tannarx_v1 - o'qish: obyekt bo'yicha hamma mashina hujjati (ijara akti, akt tuzilmagan imzoli kunlar, yopilgan reys, yuk birjasi reysi), har biri
--   xarajatga yozilganmi va ikki marta sanalish xavfi bormi. 2) t2_tr_mashina_xarajat_v1 - buxgalter bitta hujjatni obyekt xarajatiga yozadi (kat МАШ, QQS siz) - FAQAT mavjud
--   t2_xarajat_kirit_v1 orqali. Tannarx, "Real foyda" va daftar o'z manbasidan (t2_xarajat) o'zi yangilanadi: yangi pul formulasi YO'Q.
-- IKKI MARTA SANALMAYDI: bitta hujjat - bitta amaldagi xarajat (deterministik operation_id; bekor qilingandan keyingina qayta yoziladi). Bitta mashina ishi ikki hujjatda bo'lishi mumkin
--   bo'lsa (ijara + reys, reys + yuk birjasi), shu oyda o'xshash qo'lda yozilgan МАШ xarajati yoki obyektga yoqilg'i kirimi bo'lsa - shubha kodi qaytadi va yozish uchun buxgalter aynan
--   shu kodlarni tasdiqlashi kerak. Smeta МАШ qatorlari va t·km - REJA/F-2 tomoni, xarajatga qo'shilmaydi (faqat yonma-yon ko'rsatiladi). M-29 da pul yo'q.
-- NARX NOMA'LUM: 0 emas. Stavkasi 0 bo'lgan akt va tannarxi to'liq bo'lmagan reys alohida holatda turadi; reysning yetishmagan qismi nomi bilan aytiladi.
-- YOPIQ OY: hujjat oyi buxgalteriyada yopilgan bo'lsa xarajat bugungi sana bilan yoziladi (yopiq oy raqami o'zgarmaydi).
-- Ruxsat: o'qish - "Narx va tannarx" bilan bir xil (_t2_pul_nazorat_ruxsat_v1); yozish - financial.write. Faqat service_role (shlyuz).
-- Rollback: .rollback.sql (yozilgan xarajat qatorlari qoladi). Tekshiruv: .acceptance.sql, supabase/tests/mashina-tannarx-pglite.mjs.
begin;
set local lock_timeout = '3s';

do $pre$
begin
  if to_regclass('public.t2_texnika_ijara_akt') is null or to_regclass('public.t2_tr_taqsim') is null or to_regclass('public.t2_yb_bron') is null or to_regclass('public.t2_bux_davr') is null
     or to_regprocedure('public.t2_xarajat_kirit_v1(bigint,bigint,bigint,bigint,date,text,numeric,text,text,uuid)') is null
     or to_regprocedure('public.t2_tr_xarajat_otkaz_v1(bigint,bigint,uuid,jsonb)') is null
     or to_regprocedure('public._t2_pul_nazorat_ruxsat_v1(bigint,bigint)') is null or to_regprocedure('public._t2_summa_paket_kesh_v1(bigint[],text,date,date)') is null then
    raise exception '20270304110000: oldingi migratsiyalar yetishmaydi (20261123000000, 20270212004990, 20270216120000, 20270218110000)';
  end if;
end $pre$;

alter table public.t2_texnika_ijara_akt add column if not exists xarajat_id bigint references public.t2_xarajat(id) on delete set null;
comment on column public.t2_texnika_ijara_akt.xarajat_id is 'Shu akt bo''yicha obyekt xarajati (t2_xarajat, kat МАШ). NULL - hali yozilmagan. Xarajat bekor qilinsa akt yana "yozilmagan" bo''ladi.';

-- Akt jadvali texnika ijarasi domeniniki: bog'lanishni faqat shu nomli funksiya yozadi (qabul qilingan akt, amaldagi МАШ xarajati, shu obyekt).
create or replace function public._t2_texnika_akt_xarajat_v1(p_akt_id bigint, p_xarajat_id bigint)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.t2_texnika_ijara_akt a set xarajat_id = x.id, yangilandi = now()
    from public.t2_xarajat x, public.t2_texnika_ijara i
   where a.id = p_akt_id and i.id = a.ijara_id and a.holat = 'qabul' and x.id = p_xarajat_id and x.holat = 'faol' and x.kompaniya_id = i.kompaniya_id and x.obyekt_id = i.obyekt_id;
  if not found then raise exception 'AKT_XARAJAT: akt % va xarajat % mos emas', p_akt_id, p_xarajat_id; end if;
end $$;

-- 1. Obyektlarning mashina hujjatlari: bitta ta'rif, o'qish ham, yozish ham shundan. Ruxsat chaqiruvchida.
--    holat: yozilgan | yozilmagan | tasdiqlanmagan (akt hali qabul qilinmagan) | aktsiz (imzoli soat bor, akt yo'q) | narxsiz (summa noma'lum yoki stavka 0)
create or replace function public._t2_tr_mashina_hujjat_v1(p_kompaniya_id bigint, p_obyektlar bigint[])
returns table (tur text, id bigint, obyekt_id bigint, oy date, sana date, nom text, raqam text, hujjat text, egasi text, oz boolean, soat numeric, miqdor numeric, birlik text, narx numeric,
  summa numeric, holat text, akt_holat text, xarajat_id bigint, yetishmaydi jsonb, shubha text[])
language sql stable security definer set search_path = public, pg_temp as $$
  with ij as materialized (
    select i.* from public.t2_texnika_ijara i where i.kompaniya_id = p_kompaniya_id and i.obyekt_id = any (coalesce(p_obyektlar, '{}'::bigint[])) and i.holat <> 'bekor'
  ), tq as materialized (
    select q.id as tq_id, q.reys_id, q.obyekt_id, q.summa_qqs_siz, q.xarajat_id, r.sana, r.raqam, r.mashina_id, r.tannarx, r.qqs_foiz, date_trunc('month', r.sana)::date as oy
      from public.t2_tr_taqsim q join public.t2_tr_reys r on r.id = q.reys_id and r.holat = 'yopildi'
     where q.kompaniya_id = p_kompaniya_id and q.obyekt_id = any (coalesce(p_obyektlar, '{}'::bigint[]))
  ), yb as materialized (
    select b.id, b.tr_reys_id, b.narx_qqs_siz, b.qqs_foiz, coalesce(b.yetkazildi_vaqt, b.yaratildi) as vaqt, y.nom, y.oz_mashina_id, coalesce(bu.obyekt_id, z.obyekt_id) as obyekt_id,
           md5('yb-reys-xarajat:' || b.id)::uuid as op
      from public.t2_yb_yuk y join public.t2_yb_bron b on b.yuk_id = y.id and b.holat in ('yetkazildi', 'yopildi')
      left join public.t2_buyurtma bu on bu.id = y.buyurtma_id and bu.kompaniya_id = p_kompaniya_id
      left join public.t2_erp_taminot z on z.id = y.zayavka_id and z.kompaniya_id = p_kompaniya_id
     where y.kompaniya_id = p_kompaniya_id and coalesce(bu.obyekt_id, z.obyekt_id) = any (coalesce(p_obyektlar, '{}'::bigint[]))
  ), h as (
    -- Ijara akti
    select 'ijara'::text as tur, a.id, i.obyekt_id, a.oy, least((a.oy + interval '1 month' - interval '1 day')::date, (now() at time zone 'Asia/Tashkent')::date) as sana, i.mashina_nom as nom, i.davlat_raqami as raqam,
           'ijara_akt:' || a.id as hujjat, ke.nom as egasi, i.egasi_kompaniya_id = i.kompaniya_id as oz, a.soat_jami as soat, a.miqdor, a.tarif_birlik as birlik, nullif(a.narx, 0) as narx, nullif(a.summa, 0) as summa, a.qqs_foiz,
           a.holat as akt_holat, x.id as xarajat_id, null::jsonb as yetishmaydi, i.mashina_id, null::bigint as reys_id,
           exists (select 1 from tq where tq.mashina_id = i.mashina_id and tq.obyekt_id = i.obyekt_id and tq.oy = a.oy) as juft, 'REYS_HAM_BOR'::text as juft_kod
      from ij i join public.t2_texnika_ijara_akt a on a.ijara_id = i.id join public.t2_kompaniya ke on ke.id = i.egasi_kompaniya_id
      left join public.t2_xarajat x on x.id = a.xarajat_id and x.holat = 'faol'
    union all
    -- Imzolangan, lekin akti tuzilmagan oylar: summa noma'lum (akt tuzilgach hisoblanadi)
    select 'ijara_kun', i.id, i.obyekt_id, k.oy, k.sana, i.mashina_nom, i.davlat_raqami, null, ke.nom, i.egasi_kompaniya_id = i.kompaniya_id, k.soat, null, i.tarif_birlik, nullif(i.narx, 0), null, i.qqs_foiz, null, null, null, i.mashina_id, null, false, null
      from ij i join public.t2_kompaniya ke on ke.id = i.egasi_kompaniya_id
      cross join lateral (select date_trunc('month', d.sana)::date as oy, max(d.sana) as sana, sum(d.soat) as soat from public.t2_texnika_ijara_kun d where d.ijara_id = i.id and d.imzolandi is not null group by 1) k
     where not exists (select 1 from public.t2_texnika_ijara_akt a where a.ijara_id = i.id and a.oy = k.oy)
    union all
    -- O'z parkidagi yopilgan reys (obyekt ulushi)
    select 'reys', q.tq_id, q.obyekt_id, q.oy, q.sana, m.nomi, m.davlat_raqami, 'transport:' || coalesce(q.raqam, q.reys_id::text), null, m.egalik = 'oz', (q.tannarx->>'soat')::numeric, (q.tannarx->>'km')::numeric, 'km', null, nullif(q.summa_qqs_siz, 0), q.qqs_foiz,
           null, x.id, case when coalesce((q.tannarx->>'toliq')::boolean, false) then null else coalesce(q.tannarx->'yetishmaydi', '[]'::jsonb) end, q.mashina_id, q.reys_id,
           exists (select 1 from ij i join public.t2_texnika_ijara_kun d on d.ijara_id = i.id where i.mashina_id = q.mashina_id and i.obyekt_id = q.obyekt_id and d.sana >= q.oy and d.sana < (q.oy + interval '1 month')::date), 'IJARA_HAM_BOR'
      from tq q join public.t2_tr_mashina m on m.id = q.mashina_id left join public.t2_xarajat x on x.id = q.xarajat_id and x.holat = 'faol'
    union all
    -- Yuk birjasi reysi: xarajatga mavjud t2_yb_p4_xarajat_yoz_v1 yozadi (yuk sahifasidan); bu yerda faqat ko'rinadi
    select 'yuk', b.id, b.obyekt_id, date_trunc('month', b.vaqt at time zone 'Asia/Tashkent')::date, (b.vaqt at time zone 'Asia/Tashkent')::date, b.nom, null, 'ЮТ-' || b.id, null, b.oz_mashina_id is not null, null, null, null, null, nullif(b.narx_qqs_siz, 0), b.qqs_foiz,
           null, x.id, null, null, b.tr_reys_id, b.tr_reys_id is not null and exists (select 1 from tq where tq.reys_id = b.tr_reys_id), 'REYS_HAM_BOR'
      from yb b left join public.t2_xarajat x on x.kompaniya_id = p_kompaniya_id and x.operation_id = b.op and x.holat = 'faol'
  ), bog as (   -- hujjatga bog'langan xarajatlar: "o'xshash qo'lda yozilgan" qidiruviga kirmaydi
    select h.xarajat_id as id from h where h.xarajat_id is not null
  ), mx as materialized (
    select x.id, x.obyekt_id, x.summa, date_trunc('month', x.sana)::date as oy, lower(coalesce(x.hujjat_ref, '') || ' ' || coalesce(x.izoh, '')) as matn from public.t2_xarajat x
     where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = any (coalesce(p_obyektlar, '{}'::bigint[])) and x.kat = 'МАШ' and x.holat = 'faol' and not exists (select 1 from bog where bog.id = x.id)
  ), yq as materialized (   -- obyektga yoqilg'i kirimi: material sifatida tannarxda allaqachon bor
    select distinct s.obyekt_id, date_trunc('month', s.sana)::date as oy from public.t2_sklad_harakat s
     where s.kompaniya_id = p_kompaniya_id and s.obyekt_id = any (coalesce(p_obyektlar, '{}'::bigint[])) and s.operatsiya = 'prixod' and coalesce(s.holat, 'faol') = 'faol'
       and s.nomi ~* '(дизел|солярк|бензин|dizel|solyar|benzin|yoqilg)'
  )
  select h.tur, h.id, h.obyekt_id, h.oy, h.sana, h.nom, h.raqam, h.hujjat, h.egasi, h.oz, h.soat, h.miqdor, h.birlik, h.narx, h.summa,
         case when h.xarajat_id is not null then 'yozilgan' when h.tur = 'ijara_kun' then 'aktsiz' when h.tur = 'ijara' and h.akt_holat <> 'qabul' then 'tasdiqlanmagan'
              when h.summa is null then 'narxsiz' else 'yozilmagan' end,
         h.akt_holat, h.xarajat_id, h.yetishmaydi,
         array_remove(array[
           case when h.juft then h.juft_kod end,
           case when h.tur = 'reys' and exists (select 1 from yb where yb.tr_reys_id = h.reys_id and yb.narx_qqs_siz > 0) then 'YUK_HAM_BOR' end,
           case when h.tur <> 'ijara_kun' and exists (select 1 from mx where mx.obyekt_id = h.obyekt_id and mx.oy = h.oy and (abs(mx.summa - h.summa) <= h.summa * 0.15
                  or (length(btrim(coalesce(h.raqam, ''))) >= 4 and position(lower(btrim(h.raqam)) in mx.matn) > 0))) then 'XARAJAT_OXSHASH' end,
           case when h.xarajat_id is null and (h.tur = 'reys' or (h.oz and h.tur = 'ijara')) and exists (select 1 from yq where yq.obyekt_id = h.obyekt_id and yq.oy = h.oy) then 'YOQILGI_KIRIM' end,
           case when h.xarajat_id is null and h.oz and h.tur = 'ijara' then 'OZ_MASHINA' end,
           case when h.xarajat_id is null and h.yetishmaydi is not null then 'TOLIQ_EMAS' end], null)
    from h
$$;

-- 2. O'qish: obyektlar yig'indisi; p_obyekt_id berilsa - hujjatlar ro'yxati va smeta/F-2 dagi mashina summasi (taqqoslash uchun, qo'shilmaydi).
create or replace function public.t2_tr_mashina_tannarx_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_ob bigint[]; v_r jsonb; v_h jsonb; v_q jsonb; v_sm jsonb; v_f2 jsonb;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);
  if p_obyekt_id is not null then
    if not p_obyekt_id = any (v_ob) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND', 'error', 'Obyekt topilmadi'); end if;
    v_ob := array[p_obyekt_id];
  end if;
  with d as materialized (select * from public._t2_tr_mashina_hujjat_v1(p_kompaniya_id, v_ob)),
  x as (
    select c.obyekt_id, count(*) as soni, sum(c.summa) as summa from public.t2_xarajat c
     where c.kompaniya_id = p_kompaniya_id and c.obyekt_id = any (v_ob) and c.kat = 'МАШ' and c.holat = 'faol' and not exists (select 1 from d where d.xarajat_id = c.id) group by 1
  ), g as (
    select d.obyekt_id, count(*) filter (where d.holat = 'yozilgan') as yoz_soni, sum(d.summa) filter (where d.holat = 'yozilgan') as yoz_summa,
           count(*) filter (where d.holat = 'yozilmagan') as qol_soni, sum(d.summa) filter (where d.holat = 'yozilmagan') as qol_summa,
           count(*) filter (where d.holat = 'yozilmagan' and cardinality(d.shubha) > 0) as shubha_soni,
           count(*) filter (where d.holat = 'tasdiqlanmagan') as kut_soni, count(*) filter (where d.holat = 'aktsiz') as aktsiz_soni, sum(d.soat) filter (where d.holat = 'aktsiz') as aktsiz_soat,
           count(*) filter (where d.holat = 'narxsiz') as narxsiz_soni
      from d group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', o.id, 'nom', o.nom, 'loyiha_id', o.loyiha_id,
           'yozilgan', jsonb_build_object('soni', coalesce(g.yoz_soni, 0), 'summa', public._t2_pul_yaxlit_v1(g.yoz_summa)),
           'yozilmagan', jsonb_build_object('soni', coalesce(g.qol_soni, 0), 'summa', public._t2_pul_yaxlit_v1(g.qol_summa), 'shubhali_soni', coalesce(g.shubha_soni, 0)),
           'tasdiqlanmagan_soni', coalesce(g.kut_soni, 0), 'aktsiz_soni', coalesce(g.aktsiz_soni, 0), 'aktsiz_soat', g.aktsiz_soat, 'narxsiz_soni', coalesce(g.narxsiz_soni, 0),
           'qolda', jsonb_build_object('soni', coalesce(x.soni, 0), 'summa', public._t2_pul_yaxlit_v1(x.summa))) order by o.nom, o.id), '[]'::jsonb)
    into v_r from public.t2_obyekt o left join g on g.obyekt_id = o.id left join x on x.obyekt_id = o.id
   where o.id = any (v_ob) and (g.obyekt_id is not null or x.obyekt_id is not null);
  if p_obyekt_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object('tur', d.tur, 'id', d.id, 'oy', d.oy, 'sana', d.sana, 'nom', d.nom, 'raqam', d.raqam, 'egasi', d.egasi, 'oz', d.oz, 'soat', d.soat, 'miqdor', d.miqdor, 'birlik', d.birlik,
             'narx', d.narx, 'summa', d.summa, 'holat', d.holat, 'akt_holat', d.akt_holat, 'xarajat_id', d.xarajat_id, 'yetishmaydi', coalesce(d.yetishmaydi, '[]'::jsonb), 'shubha', to_jsonb(d.shubha)) order by d.sana desc, d.tur, d.id desc), '[]'::jsonb)
      into v_h from (select * from public._t2_tr_mashina_hujjat_v1(p_kompaniya_id, v_ob) z order by (z.holat = 'yozilgan'), z.sana desc, z.id desc limit 500) d;
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'sana', c.sana, 'summa', c.summa, 'hujjat_ref', c.hujjat_ref, 'izoh', c.izoh) order by c.sana desc, c.id desc), '[]'::jsonb) into v_q
      from (select c.* from public.t2_xarajat c where c.kompaniya_id = p_kompaniya_id and c.obyekt_id = p_obyekt_id and c.kat = 'МАШ' and c.holat = 'faol'
               and not exists (select 1 from public._t2_tr_mashina_hujjat_v1(p_kompaniya_id, v_ob) z where z.xarajat_id = c.id) order by c.sana desc, c.id desc limit 200) c;
    select p.paket#>'{kesim,mash}' into v_sm from public._t2_summa_paket_kesh_v1(v_ob, 'smeta') p limit 1;
    select p.paket#>'{kesim,mash}' into v_f2 from public._t2_summa_paket_kesh_v1(v_ob, 'f2') p limit 1;
  end if;
  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'yozish', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write'), 'obyektlar', v_r,
    'hujjatlar', v_h, 'qolda', v_q, 'smeta_mash', v_sm, 'f2_mash', v_f2);
end $fn$;

-- 3. Yozish: bitta hujjatni obyekt xarajatiga (МАШ, QQS siz). p_data: {tur: ijara|reys, id, tasdiq: [shubha kodlari]}. Ko'rilmagan shubha bo'lsa SHUBHA qaytadi, hech narsa yozilmaydi.
create or replace function public.t2_tr_mashina_xarajat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_tur text := p_data->>'tur'; v_id bigint; v_ob bigint; v_reys bigint; d record; v_yangi text[]; v_sana date; v_n int; v_res jsonb; v_x bigint; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_eski bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  v_t := public._t2_tr_takror(p_kompaniya_id, p_operation_id, 'mashina_xarajat'); if v_t is not null then return v_t; end if;
  v_id := public._t2_tr_son(p_data, 'id')::bigint;
  if v_id is null or coalesce(v_tur, '') not in ('ijara', 'reys') then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'error', 'tur: ijara | reys; id kerak'); end if;
  if v_tur = 'ijara' then
    select i.obyekt_id, a.xarajat_id into v_ob, v_eski from public.t2_texnika_ijara_akt a join public.t2_texnika_ijara i on i.id = a.ijara_id where a.id = v_id and i.kompaniya_id = p_kompaniya_id for update of a;
  else
    select q.obyekt_id, q.reys_id, q.xarajat_id into v_ob, v_reys, v_eski from public.t2_tr_taqsim q where q.id = v_id and q.kompaniya_id = p_kompaniya_id for update;
  end if;
  if v_ob is null then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'error', 'Hujjat topilmadi'); end if;
  select * into d from public._t2_tr_mashina_hujjat_v1(p_kompaniya_id, array[v_ob]) z where z.tur = v_tur and z.id = v_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'error', 'Hujjat topilmadi yoki hali yopilmagan'); end if;
  if d.holat = 'yozilgan' then return jsonb_build_object('ok', true, 'takror', true, 'xarajat_id', d.xarajat_id); end if;
  if d.holat = 'tasdiqlanmagan' then return jsonb_build_object('ok', false, 'code', 'AKT_QABUL_QILINMAGAN', 'error', 'Avval ijara akti qabul qilinishi kerak'); end if;
  if d.holat <> 'yozilmagan' then return jsonb_build_object('ok', false, 'code', 'NARXSIZ', 'error', 'Summasi noma''lum hujjat xarajatga yozilmaydi'); end if;
  select array_agg(k) into v_yangi from unnest(d.shubha) k where not coalesce(jsonb_exists(case when jsonb_typeof(p_data->'tasdiq') = 'array' then p_data->'tasdiq' end, k), false);
  if v_yangi is not null then return jsonb_build_object('ok', false, 'code', 'SHUBHA', 'error', 'Bu mashina ishi boshqa hujjatda ham bo''lishi mumkin: tekshirib tasdiqlang', 'shubha', to_jsonb(d.shubha)); end if;

  v_sana := case when exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', d.sana)::date) then v_bugun else d.sana end;
  if v_tur = 'reys' and v_eski is null and v_sana = d.sana and (select count(*) from public.t2_tr_taqsim q where q.reys_id = v_reys and q.holat = 'hisoblangan' and q.summa_qqs_siz <> 0) = 1 then
    -- Bitta obyektli reys: mavjud yo'l o'zi yozadi (bir xil hujjat raqami va operation_id).
    v_res := public.t2_tr_xarajat_otkaz_v1(p_kompaniya_id, p_actor_id, md5('mashina-xarajat:' || p_operation_id)::uuid, jsonb_build_object('id', v_reys, 'toliq_emas_ham', d.yetishmaydi is not null));
    if not coalesce((v_res->>'ok')::boolean, false) then return v_res; end if;
    select q.xarajat_id into v_x from public.t2_tr_taqsim q where q.id = v_id;
  else
    -- Deterministik operation_id: bitta hujjat - bitta amaldagi xarajat; bekor qilingandan keyingi yozuv yangi raqam oladi. Birinchi yozuv t2_tr_xarajat_otkaz_v1 dagi bilan bir xil kalitda.
    select count(*) into v_n from public.t2_xarajat x where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = v_ob and x.hujjat_ref = d.hujjat and x.holat = 'bekor';
    v_res := public.t2_xarajat_kirit_v1(p_kompaniya_id, p_actor_id, v_ob, null, v_sana, 'МАШ', d.summa, d.hujjat,
      case v_tur when 'ijara' then format('Texnika ijarasi akti № %s, %s: %s%s (QQS siz)', v_id, to_char(d.oy, 'YYYY-MM'), d.nom, coalesce(' ' || d.raqam, ''))
                 else format('Transport reysi %s, %s (QQS siz)', d.hujjat, d.nom) end || case when v_sana <> d.sana then format('; ish oyi %s yopilgan', to_char(d.oy, 'YYYY-MM')) else '' end,
      case when v_tur = 'reys' and v_n = 0 then md5('tr-otkaz:' || p_kompaniya_id || ':' || v_reys || ':' || v_ob)::uuid else md5(format('tr-mashina-xarajat:%s:%s:%s:%s', p_kompaniya_id, v_tur, v_id, v_n))::uuid end);
    if not coalesce((v_res->>'ok')::boolean, false) then return v_res; end if;
    v_x := (v_res->>'xarajat_id')::bigint;
    if v_tur = 'ijara' then perform public._t2_texnika_akt_xarajat_v1(v_id, v_x);
    else update public.t2_tr_taqsim set holat = 'otkazilgan', xarajat_id = v_x where id = v_id; end if;
  end if;
  if not exists (select 1 from public.t2_xarajat x where x.id = v_x and x.holat = 'faol' and x.summa = d.summa and x.obyekt_id = v_ob) then raise exception 'MASHINA_XARAJAT: yozuv hujjatga mos emas (%:%)', v_tur, v_id; end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'mashina_xarajat', 'xarajat', v_ob, format('%s xarajat_id=%s tasdiq=%s', d.hujjat, v_x, array_to_string(d.shubha, ',')), 'actor:' || p_actor_id, null);
  return public._t2_tr_saqla_op(p_kompaniya_id, p_operation_id, 'mashina_xarajat', jsonb_build_object('ok', true, 'xarajat_id', v_x, 'summa', d.summa, 'sana', v_sana, 'yopiq_oy', v_sana <> d.sana));
end $$;

revoke all on function public._t2_texnika_akt_xarajat_v1(bigint, bigint), public._t2_tr_mashina_hujjat_v1(bigint, bigint[]), public.t2_tr_mashina_tannarx_v1(bigint, bigint, bigint), public.t2_tr_mashina_xarajat_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.t2_tr_mashina_tannarx_v1(bigint, bigint, bigint), public.t2_tr_mashina_xarajat_v1(bigint, bigint, uuid, jsonb) to service_role;
comment on function public.t2_tr_mashina_tannarx_v1(bigint, bigint, bigint) is 'Obyekt mashina ishi hujjatlari: xarajatga yozilgani, yozilmagani, narxi noma''lumi, ikki marta sanalish xavfi. O''qish; null = noma''lum.';
comment on function public.t2_tr_mashina_xarajat_v1(bigint, bigint, uuid, jsonb) is 'Qabul qilingan ijara akti yoki yopilgan reysni obyekt xarajatiga yozadi (МАШ, QQS siz) - t2_xarajat_kirit_v1 orqali; shubhali hujjat tasdiq so''raydi.';
commit;
