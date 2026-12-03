-- Orqaga: _t2_summa_paket_v1 — 20261121000000_t2_akt_podval_v1 dagi (har podval uchun agg chaqiruvi) ta'rifga; guruh funksiyasi o'chadi.
begin;

-- Obyektlar bo'yicha paketlar: podvalsiz qatorlar — obyekt smeta podvali (eskicha); podvalli (akt, blok) lar — o'z hujjat podvali.
-- Natija yig'indisi (_t2_summa_paket_jam_v1); podvalli akt yo'q bo'lsa natija AYNAN avvalgidek.
create or replace function public._t2_summa_paket_v1(
  p_obyekt_ids bigint[], p_olchov text, p_akt_ids bigint[] default null, p_dan date default null, p_gacha date default null)
returns table(obyekt_id bigint, paket jsonb)
language sql stable set search_path = public, pg_temp as $$
  with siz as (
    select a.obyekt_id,
           public._t2_summa_paket_hisob_v1(a.agg, n.x->'nk')
             || jsonb_build_object('nk_manba', n.x->>'nk_manba', 'podval_id', n.x->'podval_id', 'olchov', p_olchov) as paket
      from public._t2_summa_agg_v1(p_obyekt_ids, p_olchov, p_akt_ids, p_dan, p_gacha, 'siz', null) a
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
      cross join lateral (select x.agg from public._t2_summa_agg_v1(array[ap.obyekt_id], 'aktlar', array[ap.akt_id], null, null, 'bor', ap.blok) x) g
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
revoke all on function public._t2_summa_paket_v1(bigint[], text, bigint[], date, date) from public, anon, authenticated;
grant execute on function public._t2_summa_paket_v1(bigint[], text, bigint[], date, date) to service_role;


drop function if exists public._t2_summa_agg_guruh_v1(bigint[], text, bigint[], date, date);

commit;
