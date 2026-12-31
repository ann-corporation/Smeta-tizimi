-- Oy yopilishi: obyekt tannarxi («Narx va tannarx», hujjatlar bo'yicha) bilan buxgalteriya jurnalini (Dt 2010) bitta oy uchun tiyinigacha solishtirish.
-- Faqat o'qiydi: jadval, trigger, provodka va summa qoidasi O'ZGARMAYDI. Har farq hujjat bo'yicha nomlanadi; nomlanmagani 'BOSHQA' da ko'rinadi, yashirilmaydi.
-- t2_bux_davr_tekshir_v1 ko'rmaydigan uzilishlar 'bandlar' da: hisoblanmagan oylik, obyektsiz oylik, oylikka ham jurnalga ham tushmagan naryad, boshqa oyga
-- tushgan naryad, yozilmagan mashina hujjati, qoidasiz xarajat, narxi keyin kiritilgan M-29 materiali, qaror kutayotgan subpudrat akti.
-- Tannarx tomoni t2_pul_tannarx_v1 bilan bir xil manbadan: _t2_pul_kirim_v1 + t2_xarajat (МАТ yozuvi bor obyektda material o'sha yozuvdan).
begin;
set local lock_timeout = '3s';

create or replace function public.t2_bux_oy_solishtir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_oy date) returns jsonb
 language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_oy date; v_son date; v_ob bigint[]; v_obyekt jsonb; v_band jsonb; v_chel text := U&'\0427\0415\041B'; v_mat text := U&'\041C\0410\0422';
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_oy is null then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  v_oy := date_trunc('month', p_oy)::date; v_son := (v_oy + interval '1 month')::date - 1;
  if v_oy > (now() at time zone 'Asia/Tashkent')::date then return jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); end if;
  select coalesce(array_agg(o.id), '{}'::bigint[]) into v_ob from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id;

  with x as materialized (   -- tannarxga kirgan xarajatlar (t2_pul_tannarx_v1 filtri)
    select c.id, coalesce(c.obyekt_id, 0) as ob, c.kat, c.summa, c.hujjat_ref, c.sana from public.t2_xarajat c
     where c.kompaniya_id = p_kompaniya_id and coalesce(c.holat, 'faol') <> 'bekor' and c.sana between v_oy and v_son
  ), k as materialized (
    select z.obyekt_id as ob, sum(z.summa) as summa, count(*) filter (where z.summa is null)::int as narxsiz from public._t2_pul_kirim_v1(p_kompaniya_id, v_ob) z
     where z.sana between v_oy and v_son group by 1
  ), bux as (select distinct c.obyekt_id as ob from public.t2_xarajat c where c.kompaniya_id = p_kompaniya_id and c.kat = v_mat and coalesce(c.holat, 'faol') <> 'bekor' and c.obyekt_id is not null
  ), j as materialized (   -- jurnal: 2010 ga tushgani (tannarx yopilishisiz)
    select coalesce(p.obyekt_id, 0) as ob, p.manba_tur, p.manba_id, coalesce(p.kat, c.kat) as kat, case when p.dt_kod = '2010' then p.summa else -p.summa end as summa
      from public.t2_bux_provodka p left join public.t2_xarajat c on p.manba_tur = 'xarajat' and c.id = p.manba_id and c.kompaniya_id = p_kompaniya_id
     where p.kompaniya_id = p_kompaniya_id and p.sana between v_oy and v_son and (p.dt_kod = '2010') <> (p.kt_kod = '2010') and p.manba_tur <> 'tannarx'
  ), jx as (select j.manba_id, sum(j.summa) as summa from j where j.manba_tur = 'xarajat' group by 1
  ), kut as (select distinct d.manba_id from public._t2_bux_provodkasiz_v1(p_kompaniya_id) d where d.manba_tur = 'xarajat'
  ), nx as (   -- shtatdagi ustaning naryadi: shu oyga oyligi tasdiqlangan bo'lsa jurnalga xarajat bo'lib yozilmaydi (_t2_bux_kerak_v3_asos qoidasi)
    select x.id from x join public.t2_naryad n on n.kompaniya_id = p_kompaniya_id and x.hujjat_ref = 'naryad ' || chr(8470) || n.raqam and n.holat <> 'bekor'
     where x.kat = v_chel and exists (select 1 from public.t2_kadr_mustaqil m join public.t2_hr_oylik y on y.kadr_id = m.id and y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan' and y.oy = v_oy
                                       where m.kompaniya_id = p_kompaniya_id and m.foydalanuvchi_id = n.usta_foydalanuvchi_id and coalesce(m.holat, 'faol') <> 'bekor')
  ), sx as (   -- qabul qilingan subpudrat akti: jurnalga qarz asosi orqali tushadi
    select x.id, x.ob, x.summa from x where x.kat = 'SUB' and x.hujjat_ref like 'sub\_akt:%'
       and exists (select 1 from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.operation_id = md5('sub_akt_qarz:' || split_part(x.hujjat_ref, ':', 2))::uuid)
  ), sq as (select a.id from public.t2_qarz_asos a join public.t2_sub_akt s on a.operation_id = md5('sub_akt_qarz:' || s.id::text)::uuid where a.kompaniya_id = p_kompaniya_id and s.kompaniya_id = p_kompaniya_id
  ), mt as (   -- tannarxdagi material
    select o.ob, case when exists (select 1 from bux b where b.ob = o.ob) then (select sum(x.summa) from x where x.ob = o.ob and x.kat = v_mat) else o.summa end as summa
      from (select u.ob, max(k.summa) as summa from (select ob from k union select ob from x where kat = v_mat) u left join k on k.ob = u.ob group by u.ob) o
  ), s as (   -- farq = jurnal - tannarx, sabablar bo'yicha
    select j.ob, 'OYLIK'::text as kod, sum(j.summa) as summa, count(distinct j.manba_id)::int as soni, null::jsonb as misol from j where j.manba_tur = 'ish_haqi' group by 1
    union all
    select u.ob, 'MATERIAL', sum(u.s), null, null from (select j.ob, j.summa as s from j where j.manba_tur <> 'xarajat' and j.manba_tur <> 'ish_haqi' and j.kat = v_mat union all select mt.ob, -mt.summa from mt where mt.summa is not null) u group by 1
    union all
    select j.ob, 'USTAMA', sum(j.summa), null, null from j where j.manba_tur <> 'xarajat' and j.kat = 'NAK' group by 1
    union all
    select u.ob, 'SUBPUDRAT', sum(u.s), null, null from (select j.ob, j.summa as s from j where j.manba_tur = 'qarz_ish' and j.manba_id in (select sq.id from sq) union all select sx.ob, -sx.summa from sx) u group by 1
    union all
    select j.ob, 'QARZ_ISH', sum(j.summa), count(distinct j.manba_id)::int, null from j where j.manba_tur = 'qarz_ish' and j.manba_id not in (select sq.id from sq) group by 1
    union all
    select d.ob, d.kod, sum(d.farq), count(*)::int, jsonb_agg(public._t2_bux_hujjat_nomi(p_kompaniya_id, 'xarajat', d.id) order by d.id) filter (where d.r <= 5) from (
      select x.id, x.ob, z.kod, coalesce(jx.summa, 0) - x.summa as farq, row_number() over (partition by x.ob, z.kod order by x.id) as r from x left join jx on jx.manba_id = x.id
        cross join lateral (select case when x.id in (select nx.id from nx) then 'NARYAD_OYLIKDA' when x.id in (select kut.manba_id from kut) then 'YOZILMAGAN' else 'QOIDASIZ' end as kod) z
       where x.kat is distinct from v_mat and x.id not in (select sx.id from sx) and coalesce(jx.summa, 0) <> x.summa) d group by 1, 2
  ), jami as (
    select u.ob, sum(u.t) as tannarx, sum(u.b) as jurnal from (
      select mt.ob, mt.summa as t, null::numeric as b from mt union all select x.ob, x.summa, null from x where x.kat is distinct from v_mat union all select j.ob, null, j.summa from j) u group by u.ob
  ), q as (
    select jami.ob, coalesce(jami.tannarx, 0) as tannarx, coalesce(jami.jurnal, 0) as jurnal, coalesce(jami.jurnal, 0) - coalesce(jami.tannarx, 0) as farq,
           coalesce((select sum(s.summa) from s where s.ob = jami.ob), 0) as nomli, coalesce((select k.narxsiz from k where k.ob = jami.ob), 0) as narxsiz from jami
  )
  select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', nullif(q.ob, 0), 'nom', o.nom, 'tannarx', public._t2_pul_yaxlit_v1(q.tannarx), 'jurnal', public._t2_pul_yaxlit_v1(q.jurnal), 'farq', public._t2_pul_yaxlit_v1(q.farq), 'narxsiz_soni', q.narxsiz,
           'sabablar', coalesce((select jsonb_agg(jsonb_build_object('kod', s.kod, 'summa', public._t2_pul_yaxlit_v1(s.summa), 'soni', s.soni, 'misol', coalesce(s.misol, '[]'::jsonb)) order by abs(s.summa) desc, s.kod) from s where s.ob = q.ob and s.summa <> 0), '[]'::jsonb)
             || case when q.farq <> q.nomli then jsonb_build_array(jsonb_build_object('kod', 'BOSHQA', 'summa', public._t2_pul_yaxlit_v1(q.farq - q.nomli), 'soni', null, 'misol', '[]'::jsonb)) else '[]'::jsonb end) order by o.nom nulls last, q.ob), '[]'::jsonb)
    into v_obyekt from q left join public.t2_obyekt o on o.id = q.ob;

  with xodim as (
    select t.kadr_id, m.ism_sharif as nom from public.t2_hr_tabel t join public.t2_kadr_mustaqil m on m.id = t.kadr_id
     where t.kompaniya_id = p_kompaniya_id and t.oy = v_oy and exists (select 1 from jsonb_each_text(t.kunlar) d where d.value = 'K')
       and not exists (select 1 from public.t2_hr_oylik y where y.kadr_id = t.kadr_id and y.oy = v_oy)
  ), bosh as (
    select m.ism_sharif as nom, y.hisoblangan - coalesce((select sum(public._t2_bux_pul_v1(y.hisoblangan, u.ulush, 100)) from public.t2_bux_ish_haqi_taqsim u where u.kompaniya_id = p_kompaniya_id and u.kadr_id = y.kadr_id), 0) as summa
      from public.t2_hr_oylik y join public.t2_kadr_mustaqil m on m.id = y.kadr_id where y.kompaniya_id = p_kompaniya_id and y.oy = v_oy and y.holat = 'tasdiqlangan' and y.hisoblangan <> 0
  ), nar as (
    select n.raqam as nom, n.holat, n.xarajat_summa, x.id as xid, x.summa, x.sana, n.davr_gacha, y.bonus, n.usta_foydalanuvchi_id as uid, y.id is not null as oylikda
      from public.t2_naryad n
      left join public.t2_xarajat x on x.kompaniya_id = p_kompaniya_id and x.kat = v_chel and x.holat = 'faol' and x.hujjat_ref = 'naryad ' || chr(8470) || n.raqam
      left join lateral (select y1.id, y1.bonus from public.t2_kadr_mustaqil m join public.t2_hr_oylik y1 on y1.kadr_id = m.id and y1.kompaniya_id = p_kompaniya_id and y1.holat = 'tasdiqlangan' and y1.oy = date_trunc('month', x.sana)::date
                          where m.kompaniya_id = p_kompaniya_id and m.foydalanuvchi_id = n.usta_foydalanuvchi_id and coalesce(m.holat, 'faol') <> 'bekor' limit 1) y on true
     where n.kompaniya_id = p_kompaniya_id and n.holat <> 'bekor' and (x.sana between v_oy and v_son or n.davr_gacha between v_oy and v_son)
  ), pul as (select nar.uid, max(nar.bonus) as bonus, sum(nar.summa) as summa from nar where nar.oylikda and nar.sana between v_oy and v_son group by 1
  ), b as (
    select 1 as t, 'OYLIK_HISOBLANMAGAN' as kod, count(*) as soni, null::numeric as summa, coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) as misol from (select xodim.nom, row_number() over (order by xodim.nom) as r from xodim) z
    union all
    select 2, 'OYLIK_OBYEKTSIZ', count(*), sum(z.summa), coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (select bosh.*, row_number() over (order by bosh.nom) as r from bosh where bosh.summa <> 0) z
    union all
    -- bonus shu naryad pulidan kam bo'lsa: usta puli oylikka ham, jurnalga ham tushmagan
    select 3, 'NARYAD_OYLIKDA', count(*), sum(z.summa), coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (
      select nar.nom, nar.summa, row_number() over (order by nar.nom) as r from nar join pul on pul.uid = nar.uid and coalesce(pul.bonus, 0) < pul.summa where nar.oylikda and nar.sana between v_oy and v_son) z
    union all
    select 4, 'NARYAD_HISOBSIZ', count(*), null, coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (
      select nar.nom, row_number() over (order by nar.nom) as r from nar where nar.davr_gacha between v_oy and v_son and nar.holat <> 'hisoblandi') z
    union all
    -- xarajat hisoblangan kun sanasi bilan yoziladi: ish shu oyda, puli boshqa oyda (naryad kunlari shu oy oyligidan chiqarilmaydi)
    select 5, 'NARYAD_BOSHQA_OY', count(*), sum(z.summa), coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (
      select nar.nom, nar.summa, row_number() over (order by nar.nom) as r from nar where nar.davr_gacha between v_oy and v_son and nar.sana not between v_oy and v_son) z
    union all
    select 6, 'MASHINA_YOZILMAGAN', count(*), sum(z.summa), coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (
      select h.nom, h.summa, row_number() over (order by h.nom, h.id) as r from public._t2_tr_mashina_hujjat_v1(p_kompaniya_id, v_ob) h where h.oy = v_oy and h.holat = 'yozilmagan') z
    union all
    select 7, 'XARAJAT_QOIDASIZ', coalesce(sum((s->>'soni')::int), 0), -sum((s->>'summa')::numeric), coalesce((jsonb_agg(s#>'{misol,0}') filter (where s#>'{misol,0}' is not null)), '[]'::jsonb)
      from jsonb_array_elements(v_obyekt) e cross join lateral jsonb_array_elements(e->'sabablar') s where s->>'kod' = 'QOIDASIZ'
    union all
    select 8, 'M29_NARX_KECH', count(*), null, coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (
      select m.nomi as nom, row_number() over (order by m.nomi, m.harakat_id) as r from public._t2_bux_m29_hisobla(p_kompaniya_id, null, v_oy, v_son) m
       where m.summa is null and exists (select 1 from public.t2_sklad_harakat h join public.t2_ombor_narx_keyin n on n.kompaniya_id = h.kompaniya_id and n.harakat_id = h.id
                                          where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = m.obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.sana <= m.sana and public._t2_bux_mat_kalit(h.nomi) = m.material)) z
    union all
    select 9, 'SUB_AKT_KUTMOQDA', count(*), null, coalesce(jsonb_agg(z.nom order by z.nom) filter (where z.r <= 5), '[]'::jsonb) from (
      select coalesce(nullif(a.raqam, ''), a.id::text) as nom, row_number() over (order by a.id) as r from public.t2_sub_akt a where a.kompaniya_id = p_kompaniya_id and a.oy = v_oy and a.holat = 'yuborilgan') z
  )
  select jsonb_agg(jsonb_build_object('kod', b.kod, 'soni', b.soni, 'summa', public._t2_pul_yaxlit_v1(b.summa), 'misol', b.misol) order by b.t) into v_band from b;

  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'oy', v_oy, 'jurnal_bor', exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id),
    'obyektlar', v_obyekt, 'bandlar', v_band);
end $function$;

comment on function public.t2_bux_oy_solishtir_v1(bigint, bigint, date) is 'Oy yopilishi: obyekt tannarxi va jurnal (2010) farqi sabablari bilan, tiyinigacha; faqat o''qiydi';
revoke all on function public.t2_bux_oy_solishtir_v1(bigint, bigint, date) from public, anon, authenticated;
grant execute on function public.t2_bux_oy_solishtir_v1(bigint, bigint, date) to service_role;
commit;
