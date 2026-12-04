-- ROLLBACK: 20270204001900_t2_bux_m29_sarf_v1. Funksiyalar S1 holatiga qaytadi; m29.sarf qoidasi o'chiriladi.
-- DIQQAT: jurnalga yozilgan manba_tur='m29' provodkalar O'ZGARMAS jurnalda QOLADI. Rollbackdan keyin sinxron ularni yuritmaydi:
-- storno kerak bo'lsa AVVAL m29.sarf qoidasini o'chiring (dt/kt NULL) va avto-provodkani yurgizing, KEYIN rollback qiling.
begin;

create or replace function public.t2_bux_pul_korinish_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, date '9999-12-31'); v_bor boolean; v_q jsonb; v_j jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_bor := exists (select 1 from public.t2_bux_provodka where kompaniya_id = p_kompaniya_id);
  with p as (
    select pr.obyekt_id, pr.shartnoma_id, pr.sana, pr.dt_kod, pr.kt_kod, pr.summa, pr.qism, pr.manba_tur,
           case when pr.dt_kod = '2010' then pr.summa when pr.kt_kod = '2010' and pr.manba_tur <> 'tannarx' then -pr.summa else 0::numeric end as xar,
           case when pr.manba_tur = 'xarajat' then x.kat when pr.manba_tur = 'qarz_ish' then 'SUB' when pr.manba_tur = 'ish_haqi' then U&'\0427\0415\041B' end as kat
      from public.t2_bux_provodka pr
      left join public.t2_xarajat x on pr.manba_tur = 'xarajat' and x.id = pr.manba_id and x.kompaniya_id = p_kompaniya_id
     where pr.kompaniya_id = p_kompaniya_id and pr.sana <= v_gacha
  ), g as (
    select p.obyekt_id, p.shartnoma_id,
      coalesce(sum(case when p.kt_kod = '9010' then p.summa when p.dt_kod = '9010' then -p.summa else 0 end) filter (where p.sana >= v_dan), 0) as daromad,
      coalesce(sum(case when p.kt_kod = '6410' and p.qism = 'nds_sotuv' then p.summa else 0 end) filter (where p.sana >= v_dan), 0) as daromad_qqs,
      coalesce(sum(p.xar) filter (where p.sana >= v_dan), 0) as xarajat,
      coalesce(sum(p.xar) filter (where p.sana >= v_dan and p.kat = 'ЧЕЛ'), 0) as xarajat_chel,
      coalesce(sum(p.xar) filter (where p.sana >= v_dan and p.kat = 'МАТ'), 0) as xarajat_mat,
      coalesce(sum(p.xar) filter (where p.sana >= v_dan and p.kat = 'МАШ'), 0) as xarajat_mash,
      coalesce(sum(p.xar) filter (where p.sana >= v_dan and p.kat = 'ОБ'), 0) as xarajat_ob,
      coalesce(sum(p.xar) filter (where p.sana >= v_dan and p.kat = 'SUB'), 0) as xarajat_sub,
      coalesce(sum(case when p.dt_kod = '9110' then p.summa when p.kt_kod = '9110' then -p.summa else 0 end) filter (where p.sana >= v_dan), 0) as tannarx,
      coalesce(sum(case when p.dt_kod in ('9410', '9420') then p.summa when p.kt_kod in ('9410', '9420') then -p.summa else 0 end) filter (where p.sana >= v_dan), 0) as davr_xarajat,
      coalesce(sum(p.summa) filter (where p.sana >= v_dan and p.kt_kod = '4010' and p.manba_tur = 'tolov'), 0) as tushgan,
      coalesce(sum(case when p.dt_kod = '4010' then p.summa when p.kt_kod = '4010' then -p.summa else 0 end), 0) as qarz,
      coalesce(sum(case when p.kt_kod = '6010' then p.summa when p.dt_kod = '6010' then -p.summa else 0 end), 0) as kreditor,
      coalesce(sum(case when p.dt_kod in ('5010', '5110') then p.summa when p.kt_kod in ('5010', '5110') then -p.summa else 0 end), 0) as pul
      from p group by p.obyekt_id, p.shartnoma_id
  )
  select coalesce(jsonb_agg(to_jsonb(g) order by g.obyekt_id nulls last, g.shartnoma_id nulls last), '[]'::jsonb),
         jsonb_build_object('daromad', coalesce(sum(g.daromad), 0), 'xarajat', coalesce(sum(g.xarajat), 0), 'tannarx', coalesce(sum(g.tannarx), 0),
           'davr_xarajat', coalesce(sum(g.davr_xarajat), 0), 'tushgan', coalesce(sum(g.tushgan), 0), 'qarz', coalesce(sum(g.qarz), 0),
           'kreditor', coalesce(sum(g.kreditor), 0), 'pul', coalesce(sum(g.pul), 0))
    into v_q, v_j from g;
  return jsonb_build_object('ok', true, 'manba', 'jurnal', 'bor', v_bor, 'dan', p_dan, 'gacha', p_gacha, 'qatorlar', v_q, 'jami', v_j);
end $$;

create or replace function public._t2_bux_hujjat_nomi(p_kompaniya_id bigint, p_tur text, p_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_id is null then null
    when p_tur = 'forma3' then (select coalesce(nullif(btrim(coalesce(f.raqam, '')), ''), '#' || f.id) from public.t2_forma3 f where f.id = p_id and f.kompaniya_id = p_kompaniya_id)
    when p_tur = 'tolov' then (select coalesce(nullif(btrim(coalesce(t.hujjat_raqam, '')), ''), '#' || t.id) from public.t2_tolov t where t.id = p_id and t.kompaniya_id = p_kompaniya_id)
    when p_tur in ('ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich') then
      (select coalesce(nullif(btrim(coalesce(a.hujjat_raqam, '')), ''), nullif(btrim(coalesce(a.nomi, '')), ''), '#' || a.id) from public.t2_qarz_asos a where a.id = p_id and a.kompaniya_id = p_kompaniya_id)
    when p_tur = 'xarajat' then (select coalesce(nullif(btrim(coalesce(x.hujjat_ref, '')), ''), '#' || x.id) from public.t2_xarajat x where x.id = p_id and x.kompaniya_id = p_kompaniya_id)
    when p_tur = 'taqdim' then (select coalesce(nullif(btrim(coalesce(q.nom, '')), ''), '#' || q.id) from public.t2_tomon_taqdim q where q.id = p_id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)
    else '#' || p_id end;
$$;

create or replace function public._t2_bux_turlar() returns text[]
language sql immutable as $$ select array['forma3', 'tolov', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich', 'xarajat', 'taqdim', 'ish_haqi']::text[] $$;

drop function if exists public.t2_bux_m29_narxsiz_v1(bigint, bigint, bigint, date, date, integer);
drop function if exists public._t2_bux_kerak_v3(bigint);
alter function public._t2_bux_kerak_v3_s2asos(bigint) rename to _t2_bux_kerak_v3;
drop function if exists public._t2_bux_m29_hisobla(bigint, bigint, date, date);
drop function if exists public._t2_bux_m29_qoida(bigint);

delete from public.t2_bux_moslik where kalit = 'm29.sarf';
delete from public.t2_bux_shablon where kalit = 'm29.sarf';

commit;
