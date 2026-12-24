-- Obyekt paketi barqarorligi: faqat so'rov shakli. JSON natija, imzo, tekshiruvlar (a'zolik/tenant), pul qiymatlari o'zgarmaydi.
-- Muammo: t2_qator_holat ikki marta o'qilardi va join lar (holat, sm, lug'at) planner baholashiga bog'liq edi; statistika eskirganda
-- (rows=1) nested loop bo'lib, ~1400 qatorli obyektda statement_timeout dan oshardi (ANALYZE dan keyin 0,4-1,2 s).
-- Yechim: view bir marta (materialized), holat FULL JOIN (hash/merge majburiy), lug'at indeksi dense_rank bilan (join yo'q),
-- smeta_hajm to'g'ridan view dan (`smeta_hajm is distinct from hajm`; zamena tashqarisida view smeta_hajm = hajm).
-- versiya: faqat faol qatorlar (versiya_holat = 'faol').
-- Qo'llangach paket ETag/kod muhri bir marta almashadi (funksiya matni muhrda). Tranzaksiya boshqaruvi yo'q.
-- Rollback: 20270224100000_t2_obyekt_paket_tez_v1.rollback.sql.
create or replace function public.t2_obyekt_paket_v1(p_obyekt_id bigint, p_actor_id bigint)
returns json
language plpgsql stable security definer
set search_path to 'public', 'pg_temp'
set work_mem to '32MB'
as $$
declare
  v_komp bigint; v_nom text; v_nk jsonb; v_meta json; v_f2 json; v_asos record;
begin
  if p_obyekt_id is null or p_obyekt_id <= 0 then raise exception 'obyekt_id majburiy' using errcode = '22023'; end if;
  select o.kompaniya_id, o.nom into v_komp, v_nom from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then raise exception 'obyekt topilmadi' using errcode = 'P0002'; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);

  -- STABLE funksiya: barcha so'rovlar bitta snapshot'da — qator, holat, F2 va meta o'zaro mos.
  with h as materialized (
    -- view BIR marta o'qiladi (ilgari ikki marta: sm CTE + qator join).
    select h.id, h.fakt_hajm, h.fakt_summa, h.f2_hajm, h.f2_summa, h.f2_summa_nomalum, h.f2_summa_yoq, h.direct_fakt_hajm, h.fakt_manbasi,
           h.almashtirilgan_hajm, h.almashtirilgan_summa, h.f2_narx, h.smeta_hajm
      from public.t2_qator_holat h
     where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol'
  ), q as materialized (
    -- FULL JOIN faqat hash yoki merge bilan bajariladi: statistika eskirib planner «rows=1» desa ham nested loop bo'lolmaydi.
    -- num_nulls strict emas, shu sababli planner uni inner join ga aylantirmaydi; natija qatorlari inner join bilan aynan bir xil.
    select s.id, s.ota_id, s.daraja, s.tartib, s.tur, s.kat, s.kod, s.nom, s.birlik, s.hajm, s.narx, s.summa, s.norma,
           s.narx_usul, s.versiya, s.qoshimcha, s.zamena, s.xom_qator, s.raqam,
           h.fakt_hajm, h.fakt_summa, h.f2_hajm, h.f2_summa, h.f2_summa_nomalum, h.f2_summa_yoq, h.direct_fakt_hajm, h.fakt_manbasi,
           h.almashtirilgan_hajm, h.almashtirilgan_summa, h.f2_narx, h.smeta_hajm
      from (select t.id, t.ota_id, t.daraja, t.tartib, t.tur, t.kat, t.kod, t.nom, t.birlik, t.hajm, t.narx, t.summa, t.norma,
                   t.narx_usul, t.versiya, t.qoshimcha, t.zamena, t.xom_qator, t.raqam
              from public.t2_qator t
             where t.obyekt_id = p_obyekt_id and t.versiya_holat = 'faol') s
      full join h on h.id = s.id
     where num_nulls(s.id, h.id) = 0
  ), ln as (select distinct nom v from q where nom is not null),
     lk as (select distinct kod v from q where kod is not null),
     lb as (select distinct birlik v from q where birlik is not null),
     lc as (select distinct kat v from q where kat is not null),
  qx as (
    -- lug'at indeksi join siz: dense_rank (NULL lar oxirida turadi, ularga indeks berilmaydi) = lug'atdagi tartib.
    select q.*,
           case when q.nom is not null then dense_rank() over (order by q.nom) - 1 end nom_i,
           case when q.kod is not null then dense_rank() over (order by q.kod) - 1 end kod_i,
           case when q.birlik is not null then dense_rank() over (order by q.birlik) - 1 end birlik_i,
           case when q.kat is not null then dense_rank() over (order by q.kat) - 1 end kat_i,
           array_position(array['rz','bl','rs','mat','ob'], q.tur) - 1 tur_i
      from q
  )
  select
    count(*) soni,
    count(*) filter (where tur_i is null) tur_nomalum,
    json_build_object(
      'nom', (select coalesce(array_to_json(array_agg(v order by v)), '[]'::json) from ln),
      'kod', (select coalesce(array_to_json(array_agg(v order by v)), '[]'::json) from lk),
      'birlik', (select coalesce(array_to_json(array_agg(v order by v)), '[]'::json) from lb),
      'tur', json_build_array('rz','bl','rs','mat','ob'),
      'kat', (select coalesce(array_to_json(array_agg(v order by v)), '[]'::json) from lc)) lugat,
    json_build_object(
      'id', coalesce(array_to_json(array_agg(id order by tartib, id)), '[]'::json),
      'ota_id', coalesce(array_to_json(array_agg(ota_id order by tartib, id)), '[]'::json),
      'daraja', coalesce(array_to_json(array_agg(daraja order by tartib, id)), '[]'::json),
      'tartib', coalesce(array_to_json(array_agg(tartib order by tartib, id)), '[]'::json),
      'tur', coalesce(array_to_json(array_agg(tur_i order by tartib, id)), '[]'::json),
      'kat', coalesce(array_to_json(array_agg(kat_i order by tartib, id)), '[]'::json),
      'kod', coalesce(array_to_json(array_agg(kod_i order by tartib, id)), '[]'::json),
      'nom', coalesce(array_to_json(array_agg(nom_i order by tartib, id)), '[]'::json),
      'birlik', coalesce(array_to_json(array_agg(birlik_i order by tartib, id)), '[]'::json),
      'hajm', coalesce(array_to_json(array_agg(hajm order by tartib, id)), '[]'::json),
      'narx', coalesce(array_to_json(array_agg(narx order by tartib, id)), '[]'::json),
      'summa', coalesce(array_to_json(array_agg(summa order by tartib, id)), '[]'::json),
      'norma', coalesce(array_to_json(array_agg(norma order by tartib, id)), '[]'::json),
      'narx_usul', coalesce(array_to_json(array_agg(narx_usul order by tartib, id)), '[]'::json),
      'versiya', coalesce(array_to_json(array_agg(versiya order by tartib, id)), '[]'::json),
      'qoshimcha', coalesce(array_to_json(array_agg(qoshimcha::int order by tartib, id)), '[]'::json),
      'zamena', coalesce(array_to_json(array_agg(zamena::int order by tartib, id)), '[]'::json),
      'xom_qator', coalesce(json_object_agg(id, xom_qator) filter (where xom_qator is not null), '{}'::json),
      'raqam', coalesce(json_object_agg(id, raqam) filter (where raqam is not null), '{}'::json)) q,
    json_build_object(
      'fakt_hajm', coalesce(array_to_json(array_agg(fakt_hajm order by tartib, id)), '[]'::json),
      'fakt_summa', coalesce(array_to_json(array_agg(fakt_summa order by tartib, id)), '[]'::json),
      'f2_hajm', coalesce(array_to_json(array_agg(f2_hajm order by tartib, id)), '[]'::json),
      'f2_summa', coalesce(array_to_json(array_agg(f2_summa order by tartib, id)), '[]'::json),
      'f2_summa_nomalum', coalesce(array_to_json(array_agg(f2_summa_nomalum order by tartib, id)), '[]'::json),
      'f2_summa_yoq', coalesce(array_to_json(array_agg(f2_summa_yoq order by tartib, id)), '[]'::json),
      'direct_fakt_hajm', coalesce(array_to_json(array_agg(direct_fakt_hajm order by tartib, id)), '[]'::json),
      'fakt_manbasi', coalesce(array_to_json(array_agg((fakt_manbasi = 'BL_NORMA')::int order by tartib, id)), '[]'::json),
      'almashtirilgan_hajm', coalesce(json_object_agg(id, almashtirilgan_hajm) filter (where almashtirilgan_hajm <> 0), '{}'::json),
      'almashtirilgan_summa', coalesce(json_object_agg(id, almashtirilgan_summa) filter (where almashtirilgan_summa is distinct from 0), '{}'::json),
      'f2_narx', coalesce(array_to_json(array_agg(f2_narx order by tartib, id)), '[]'::json),
      'smeta_hajm', coalesce(json_object_agg(id, smeta_hajm) filter (where smeta_hajm is distinct from hajm), '{}'::json)) h
  into v_asos
  from qx;
  -- Noma'lum tur jim null bo'lib ketmasin (ro'yxat t2_qator_tur_check bilan bir xil).
  if v_asos.tur_nomalum > 0 then
    raise exception 'obyekt paketi: % qatorda noma''lum tur (rz/bl/rs/mat/ob kutilgan)', v_asos.tur_nomalum using errcode = 'XX000';
  end if;

  -- F2 ro'yxati (server ustun). muhr_xesh — akt qatorlari (id:versiya) izi: eksport aynan shu holatni muhrlaydi.
  select coalesce(json_agg(json_build_object(
           'akt_id', a.id, 'raqam', a.raqam, 'oy', a.oy, 'holat', a.holat, 'lifecycle_status', a.lifecycle_status,
           'versiya', a.versiya, 'hujjat_jami', a.hujjat_jami, 'muhr_xesh', m.x) order by a.oy, a.id), '[]'::json)
    into v_f2
    from public.t2_akt a
    left join lateral (select md5(string_agg(aq.id::text || ':' || aq.versiya::text, ',' order by aq.id)) x
                         from public.t2_akt_qator aq where aq.akt_id = a.id) m on true
   where a.obyekt_id = p_obyekt_id and a.tur = 'f2';

  -- Meta: nakrutka — yagona manbadan (t2_obyekt_nakrutka_v1), versiyalar, svod yaxlit qatorlari.
  v_nk := public.t2_obyekt_nakrutka_v1(p_obyekt_id, p_actor_id, null);
  v_meta := json_build_object(
    'podval', (select json_build_object('id', p.id, 'nom', p.nom, 'versiya', p.versiya, 'qatorlar', p.qatorlar)
                 from public.t2_nakrutka_podval p
                where p.obyekt_id = p_obyekt_id and p.kompaniya_id = v_komp and p.faol order by p.id desc limit 1),
    -- Exact projection of t2_akt_podval_ol_v1 (20261121000000), no new formula.
    'akt_podval', (select coalesce(json_agg(json_build_object('akt_id', p.akt_id, 'blok', p.blok, 'manba', p.manba, 'manba_akt_id', p.manba_akt_id,
        'ishora', p.ishora, 'nk', p.nk, 'qatorlar', p.qatorlar,
        'itogo1', p.itogo1, 'itogo2', p.itogo2, 'itogo3', p.itogo3, 'itogo4', p.itogo4,
        'nds_foiz', p.nds_foiz, 'hujjat_pryamye', p.hujjat_pryamye, 'hujjat_itogo4', p.hujjat_itogo4,
        'hujjat_nds', p.hujjat_nds, 'hujjat_vsego', p.hujjat_vsego,
        'masshtab', p.masshtab, 'tekshiruv', p.tekshiruv, 'versiya', p.versiya) order by p.akt_id,p.blok), '[]'::json)
      from public.t2_akt_podval p where p.obyekt_id=p_obyekt_id and p.kompaniya_id=v_komp),
    'koeffitsientlar', v_nk->'koeffitsientlar',
    'nk_manba', v_nk->>'nk_manba',
    'shartnoma_id', v_nk->'shartnoma_id',
    'nakrutka_podval_id', v_nk->'nakrutka_podval_id',
    'cats', v_nk->'cats',
    'cats_kaskad', v_nk->'cats_kaskad',
    'svod_yaxlit', (select coalesce(json_agg(json_build_object('id', y.id, 'qator_id', y.qator_id, 'svod_summa', y.svod_summa,
                                      'qqs_stavka', y.qqs_stavka, 'turi', y.turi, 'versiya', y.versiya) order by y.id), '[]'::json)
                      from public.t2_svod_yaxlit y where y.obyekt_id = p_obyekt_id and y.faol),
    'svod_yaxlit_jami', v_nk->'svod_yaxlit',
    'versiyalar', (select coalesce(json_agg(json_build_object('id', v.id, 'nom', v.nom, 'tur', v.tur, 'holat', v.holat,
                                      'manba_sana', v.manba_sana, 'yaratildi', v.yaratildi) order by v.id), '[]'::json)
                     from public.t2_smeta_versiya v where v.obyekt_id = p_obyekt_id));

  return json_build_object(
    'format', 't2-paket/1', 'obyekt_id', p_obyekt_id, 'obyekt_nom', v_nom, 'kompaniya_id', v_komp,
    'soni', v_asos.soni, 'lugat', v_asos.lugat, 'q', v_asos.q, 'h', v_asos.h, 'f2', v_f2, 'meta', v_meta);
end $$;
comment on function public.t2_obyekt_paket_v1(bigint, bigint) is
  'Obyekt paketi (ADR OBYEKT_PAKET §1.2): faqat faol versiya qatorlari + t2_qator_holat xom ustunlari + F2 ro''yxati + meta, ustunli JSON. A''zolik t2_actor_kompaniya_azo_tekshir; faqat service_role (shlyuz /api/obyekt-paket).';

revoke all on function public.t2_obyekt_paket_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_obyekt_paket_v1(bigint, bigint) to service_role;
