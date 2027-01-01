-- RAHBAR RAQAMLARI HALOL: (1) «Rentabellik» tannarxi to'liq bo'lmasa shuni aytadi; (2) «Pul qayerda qotgan» F-3 siz F-2 ga allaqachon kelgan to'lovni ko'rsatadi.
-- Sabab (rol sinovi, 3 + 4-to'plam, S-4 va S-9):
--   1. t2_rahbar_panel_v1 tannarxni faqat t2_xarajat dan oladi. Bitta xarajat yozuvi bo'lsa ham marja to'liqdek chiqardi, olingan material esa hech qayerda aytilmasdi.
--      Rahbar pulti (t2_rahbar_pult_pnl_v1) shu obyektda «to'liq emas» deydi: qoida o'shaniki, bu yerda ham aynan shu.
--   2. F-3 berilmagan, lekin buyurtmachi to'lagan bo'lsa (avans yoki F-2 bo'yicha), «hali olinmagan pul» shu to'lovni ayirmasdi.
-- Yechim: ikkala javobga YANGI kalit qo'shiladi, mavjud birorta raqam o'zgarmaydi:
--   rentabellik.toliqlik = { toliq, material_yozilmagan, narxsiz_kirim_soni, yetishmaydi }
--   f3siz.oldindan       = { ustamali, qqs_bilan, soni, nomalum_soni }
-- QQS stavkasi taxmin qilinmaydi: to'lov (QQS bilan) shartnomaning o'z F-2 lari nisbatida QQS sizga o'tkaziladi.
-- Ta'rif amaldagisidan olinadi (matn yamog'i): #1372 va #1358 dagi yamoqlar bilan istalgan tartibda qo'llanadi. Langar aynan 1 marta bo'lmasa to'xtaydi. Faqat o'qish.

-- Obyektlar tannarxi to'liqmi. Material: xarajatda МАТ yozuvi yo'q obyektda ombor kirimi - yozilmagan tannarx (t2_rahbar_pult_pnl_v1 qoidasi: ikki marta sanalmaydi).
create or replace function public._t2_rentabellik_toliqlik_v1(p_kompaniya_id bigint, p_obyektlar bigint[], p_dan date, p_gacha date, p_f2 jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  with x as (
    select x.obyekt_id, x.kat from public.t2_xarajat x
     where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = any (p_obyektlar) and coalesce(x.holat, 'faol') <> 'bekor'
     group by 1, 2
  ), m as (
    select h.obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx
      from public.t2_sklad_harakat h
      left join lateral (select n.narx from public.t2_ombor_narx_keyin n where n.kompaniya_id = h.kompaniya_id and n.harakat_id = h.id) kn on true
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = any (p_obyektlar) and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
       and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha)
       and not exists (select 1 from x where x.obyekt_id = h.obyekt_id and x.kat = 'МАТ')
  ), my as (
    select public._t2_pul_yaxlit_v1(coalesce(sum(m.obyomi * m.narx), 0)) as summa, count(*) filter (where m.narx is null or m.obyomi is null) as narxsiz from m
  ), y as (
    -- Topshirilgan F-2 da shu tur bor (daromad olindi), xarajati esa umuman yozilmagan.
    select t.kat, count(distinct o.id) as soni
      from unnest(p_obyektlar) o(id)
      cross join (values ('ЧЕЛ', 'chel'), ('МАШ', 'mash'), ('МАТ', 'mat'), ('ОБ', 'ob')) t(kat, kalit)
     where coalesce((p_f2->(o.id::text)->'kesim'->>t.kalit)::numeric, 0) > 0
       and not exists (select 1 from x where x.obyekt_id = o.id and x.kat = t.kat)
       and not (t.kat = 'МАТ' and exists (select 1 from public.t2_sklad_harakat h where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = o.id
                                             and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'))
     group by t.kat
  )
  select jsonb_build_object(
    'toliq', my.summa = 0 and my.narxsiz = 0 and not exists (select 1 from y),
    'material_yozilmagan', my.summa, 'narxsiz_kirim_soni', my.narxsiz,
    'yetishmaydi', coalesce((select jsonb_agg(y.kat order by y.kat) from y), '[]'::jsonb)) from my;
$fn$;

-- Sotuv F-3 berilmagan tasdiqlangan F-2 larga kelgan to'lov. Aktlar tanlovi t2_pul_qotgan_v1 dagi 3.2-band bilan bir xil.
-- To'lov avval F-3 larni yopadi (qarz svodi), ortgani (svodda manfiy qarz) shu F-2 larga o'tadi; F-2 dan ham ortgani avans bo'lib qoladi va bu yerga kirmaydi.
create or replace function public._t2_pul_qotgan_oldindan_v1(p_kompaniya_id bigint, p_obyektlar bigint[], p_svod jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  with t as (
    select (e->>'shartnoma_id')::bigint as sh, -(e->>'qarz')::numeric as ortiq
      from jsonb_array_elements(p_svod->'qatorlar') e where e->>'yonalish' = 'debitor' and (e->>'qarz')::numeric < 0
  ), a as (
    select a.id, a.obyekt_id, coalesce(a.shartnoma_id, (select b.shartnoma_id from public.t2_shartnoma_bog b
                                                         where b.obyekt_id = a.obyekt_id and b.holat = 'faol' order by b.shartnoma_id limit 1)) as sh
      from public.t2_akt a
     where a.obyekt_id = any (p_obyektlar) and a.tur = 'f2' and a.holat = 'tasdiqlangan' and exists (select 1 from t)
       and not exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                        where fa.akt_id = a.id and f.holat <> 'bekor' and f.manba = 'sotuv')
  ), g as (
    select a.sh, a.obyekt_id, array_agg(a.id order by a.id) as ids from a join t on t.sh = a.sh
     where not exists (select 1 from public.t2_forma3 f where f.shartnoma_id = a.sh and f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv'
                          and f.holat <> 'bekor' and not exists (select 1 from public.t2_forma3_akt fa where fa.forma3_id = f.id))
     group by 1, 2
  ), s as (
    select g.sh, sum((p.paket->>'ustamali')::numeric) as u, sum((p.paket->>'qqs_bilan')::numeric) as q,
           bool_or((p.paket->>'ustamali') is null or (p.paket->>'qqs_bilan') is null) as nomalum
      from g left join lateral (select z.paket from public._t2_summa_paket_v1(array[g.obyekt_id], 'aktlar', g.ids) z limit 1) p on true
     group by g.sh
  ), y as (
    select s.*, t.ortiq, least(t.ortiq, s.q) as yopildi from s join t on t.sh = s.sh
  )
  select jsonb_build_object(
    'ustamali', public._t2_pul_yaxlit_v1(coalesce(sum(case when y.yopildi = y.q then y.u else y.u * y.yopildi / y.q end) filter (where not y.nomalum and y.q > 0), 0)),
    'qqs_bilan', public._t2_pul_yaxlit_v1(coalesce(sum(y.yopildi) filter (where not y.nomalum and y.q > 0), 0)),
    'soni', count(*) filter (where not y.nomalum and y.q > 0), 'nomalum_soni', count(*) filter (where y.nomalum)) from y;
$fn$;

revoke all on function public._t2_rentabellik_toliqlik_v1(bigint, bigint[], date, date, jsonb) from public, anon, authenticated;
revoke all on function public._t2_pul_qotgan_oldindan_v1(bigint, bigint[], jsonb) from public, anon, authenticated;
grant execute on function public._t2_rentabellik_toliqlik_v1(bigint, bigint[], date, date, jsonb) to service_role;
grant execute on function public._t2_pul_qotgan_oldindan_v1(bigint, bigint[], jsonb) to service_role;

do $p$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    ('t2_rahbar_panel_v1',
     $a$jsonb_build_array('xarajat', 'sklad_kirim_narxi', '1c_prixod', 'ish_haqi') else '[]'::jsonb end);$a$,
     $a$jsonb_build_array('xarajat', 'sklad_kirim_narxi', '1c_prixod', 'ish_haqi') else '[]'::jsonb end)
    || jsonb_build_object('toliqlik', public._t2_rentabellik_toliqlik_v1(p_kompaniya_id, v_ob, v_dan, v_gacha, v_f2d)) /* rahbar_halol_raqam_v1 */;$a$),
    ('t2_pul_qotgan_v1',
     $a$    raise exception 'PUL_QOTGAN: qarz svodi javobi kutilganidek emas';
  end if;$a$,
     $a$    raise exception 'PUL_QOTGAN: qarz svodi javobi kutilganidek emas';
  end if;
  v_f3siz := v_f3siz || jsonb_build_object('oldindan', public._t2_pul_qotgan_oldindan_v1(p_kompaniya_id, v_ob, v_svod)) /* rahbar_halol_raqam_v1 */;$a$)
  ) x(fn, eski, yangi) loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := replace(pg_get_functiondef(f), E'\r', '');
    continue when position('/* rahbar_halol_raqam_v1 */' in d) > 0;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270304110400: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $p$;

notify pgrst, 'reload schema';
