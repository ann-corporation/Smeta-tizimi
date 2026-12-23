-- 20270219180000 — «Narx va tannarx»: M-29 qatorlari va yetkazib beruvchi dalili ham serverda (docs/REAL_TANNARX.md). FAQAT FAYL: prodga QO'LLANMAGAN.
-- FAQAT O'QISH + kesh (t2_hisob_kesh). Yangi jadval, trigger va pul formulasi YO'Q:
--   M-29: miqdor va smeta narxi t2_kesh_pul_tannarx_obyekt_v1 dan, solishtirish _t2_narx_nazorat_yopish_v1 (F-2 bilan bitta qoida);
--   dalil: kirim va narx _t2_narx_nazorat_kirim_v1, foiz va ortiqcha _t2_narx_nazorat_foiz_v1 / _ortiqcha_v1 — Ta'minot nazoratidagi ta'minotchi xulosasining qatorlari.
-- null = noma'lum (0 emas). QQS siz. Bekor qilingan (storno) kirim narxi ishlatilmaydi.
-- Ruxsat keshdan OLDIN: M-29 — pul nazorati roli + financial.read, document.read, narx.read, smeta.read; dalil — document.read + narx.read.
-- Talab: 20270219120000 (_t2_narx_nazorat_*), 20270219170000 (tannarx). Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql, supabase/tests/tannarx-server-pglite.mjs.
begin;

-- 1. Bitta yetkazib beruvchining solishtirilgan kirimlari: shu oyda shu materialni bergan BOSHQALAR medianasi bilan. Ichki yordamchi: ruxsat chaqiruvchida.
create or replace function public._t2_narx_dalil_v1(p_kompaniya_id bigint, p_dan text, p_kalit text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with d as materialized (
    select z.id, z.sana, substr(z.sana, 1, 7) as oy, z.nomi, z.birligi, z.kalit, z.miqdor, z.narx, z.narx::float8 as nf, z.nds = 'nomalum' as nomalum, z.tk, z.hujjat
      from public._t2_narx_nazorat_kirim_v1(p_kompaniya_id, true) z where z.sana collate "C" >= p_dan and z.kalit is not null and z.narx is not null
  ), tanlov as materialized (
    -- QQS holati aralashsa bittasi olinadi: soni ko'pi, teng bo'lsa ma'lumi (_t2_narx_nazorat_hisob_v1 dagi qoida)
    select d.kalit, count(*) filter (where d.nomalum) > count(*) filter (where not d.nomalum) as nomalum from d group by d.kalit
  ), n as materialized (
    select d.* from d join tanlov t on t.kalit = d.kalit and t.nomalum = d.nomalum where d.tk is not null
  ), asos as (
    select m.kalit, m.oy, public._t2_narx_nazorat_mediana_v1(array_agg(y.nf order by y.nf)) as asos
      from (select distinct n.kalit, n.oy from n where n.tk = p_kalit) m join n y on y.kalit = m.kalit and y.oy = m.oy and y.tk <> p_kalit group by m.kalit, m.oy
  ), q as (
    select n.id, n.sana, n.nomi, n.birligi, n.nf, a.asos, public._t2_narx_nazorat_foiz_v1(n.nf, a.asos) as foiz, public._t2_narx_nazorat_ortiqcha_v1(n.narx, a.asos, n.miqdor) as ortiqcha, n.hujjat
      from n join asos a on a.kalit = n.kalit and a.oy = n.oy where n.tk = p_kalit
  ), r as (select q.*, row_number() over (order by q.foiz desc, q.sana desc, q.id desc) as rn from q)
  select jsonb_build_object('jami', count(*), 'dalil', coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'sana', r.sana, 'nomi', r.nomi, 'birligi', r.birligi, 'narx', r.nf, 'boshqalar', r.asos,
           'foiz', r.foiz, 'ortiqcha', r.ortiqcha, 'hujjat', r.hujjat) order by r.rn) filter (where r.rn <= 200), '[]'::jsonb)) from r
$$;

-- 2. Yetkazib beruvchi dalili, oxirgi 12 oy (t2_kesh_pul_taminot_v1 dagi '12' davri bilan bir xil boshlanish). p_kalit — o'sha javobdagi taminotchilar[].kalit.
create or replace function public.t2_kesh_pul_taminotchi_dalil_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kalit text)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_k text; v_ver text; v_r jsonb; v_t0 timestamptz; v_dan text;
begin
  perform public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id, null, array['document.read', 'narx.read']);
  if coalesce(p_kalit, '') = '' or length(p_kalit) > 1000 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  v_k := 'k=' || p_kompaniya_id || '|' || md5(p_kalit);
  v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id) || (select md5(p.prosrc) from pg_proc p where p.oid = 'public._t2_narx_dalil_v1(bigint,text,text)'::regprocedure);
  v_r := public._t2_kesh_ol('narx_dalil', 0, v_k, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_dan := to_char(date_trunc('month', (now() at time zone 'Asia/Tashkent')::date) - interval '11 months', 'YYYY-MM-DD');
  v_r := jsonb_build_object('ok', true, 'kalit', p_kalit, 'dan', v_dan) || public._t2_narx_dalil_v1(p_kompaniya_id, v_dan, p_kalit);
  perform public._t2_kesh_yoz('narx_dalil', p_kompaniya_id, 0, v_k, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- 3. Obyekt M-29 qatorlari: ombordan chiqarilgan miqdor x (o'sha paytdagi haqiqiy narx - smeta narxi). Javob shakli t2_kesh_pul_yopilgan_narx_v1 bilan bir xil, akt o'rnida oy (YYYY-MM).
--    Kesh izi: narx manbalari + shu obyekt chiqim qatorlarining o'zi (obyekt natijasi o'z keshidan o'qiladi).
create or replace function public.t2_kesh_pul_chiqim_narx_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_d jsonb; v_q jsonb; v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id, null, array['document.read', 'narx.read', 'smeta.read']);
  v_d := public.t2_kesh_pul_tannarx_obyekt_v1(p_kompaniya_id, p_actor_id, p_obyekt_id);
  if (v_d->>'ok')::boolean is not true then return v_d; end if;   -- OBYEKT_NOT_FOUND: begona, bekor yoki namuna obyekt
  select coalesce(jsonb_agg(jsonb_build_object('ref', e.n - 1, 'nomi', e.v->'nomi', 'birligi', e.v->'birligi', 'hajm', e.v->'hajm', 'narx', e.v->'smeta_narx', 'gacha', (e.v->>'oy') || '-31',
           'obyektId', p_obyekt_id, 'akt', e.v->'oy') order by e.n), '[]'::jsonb) into v_q from jsonb_array_elements(v_d->'chiqim') with ordinality e(v, n);
  v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id, true) || md5(v_q::text);
  v_r := public._t2_kesh_ol('narx_chiqim', p_obyekt_id, '', v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public._t2_narx_nazorat_yopish_v1(p_kompaniya_id, v_q);
  perform public._t2_kesh_yoz('narx_chiqim', p_kompaniya_id, p_obyekt_id, '', v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

revoke all on function public._t2_narx_dalil_v1(bigint, text, text), public.t2_kesh_pul_taminotchi_dalil_v1(bigint, bigint, text), public.t2_kesh_pul_chiqim_narx_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_kesh_pul_taminotchi_dalil_v1(bigint, bigint, text), public.t2_kesh_pul_chiqim_narx_v1(bigint, bigint, bigint) to service_role;
comment on function public.t2_kesh_pul_taminotchi_dalil_v1(bigint, bigint, text) is 'Yetkazib beruvchining 12 oydagi solishtirilgan kirimlari: narxi va shu oydagi boshqalar medianasi. O''qish, kesh; QQS siz.';
comment on function public.t2_kesh_pul_chiqim_narx_v1(bigint, bigint, bigint) is 'Obyekt M-29 qatorlari: smeta narxi va o''sha paytdagi haqiqiy narx. F-2 bilan qo''shilmaydi. O''qish, kesh; null = noma''lum.';

commit;