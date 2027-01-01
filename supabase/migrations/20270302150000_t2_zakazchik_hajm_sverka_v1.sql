-- 20270302150000 — buyurtmachi ish joyi: qator hajmlari (narxsiz) va akt-sverka o'qishlari. Faqat ADDITIVE, faqat o'qish.
-- Oldingi shart: 20270227100000 (tomonlar maxfiyligi) yordamchilari — yo'q bo'lsa to'xtaydi (fail-closed).
-- Egasi qarori 27.12: buyurtmachi qator bo'yicha smeta hajmi, oldingi va joriy akt hajmini ko'radi; narx/summa YO'Q.
-- DIQQAT (egasi tasdig'i kerak): sverka to'lov qatorlari mavjud «tolov_holati» ruxsati ostida beriladi (hozirgacha faqat yig'indisi ko'rinardi).
begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._t2_tomon_mijoz_mi(bigint,bigint)') is null
     or to_regprocedure('public._t2_tomon_sub_mi(bigint,bigint)') is null
     or to_regprocedure('public._t2_tomon_f2_yuborilgan(bigint,bigint,bigint)') is null then
    raise exception '20270302150000: avval 20270227100000_t2_tomon_maxfiylik_v1 qo''llanishi kerak';
  end if;
end $$;

-- Buyurtmachi ko'zi: aloqadagi qarshi tomon (obyekt egasi) yoki NULL (begona, subpudratchi, buyurtmachi emas).
create or replace function public._t2_zakazchik_egasi_v1(p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint)
returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select o.kompaniya_id
    from public.t2_tomon_aloqa a
    join public.t2_obyekt o on o.id = p_obyekt_id and o.holat = 'faol'
     and o.kompaniya_id = case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end
   where a.id = p_aloqa_id and a.holat = 'faol' and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
     and not public._t2_tomon_sub_mi(p_kompaniya_id, o.kompaniya_id)
     and public._t2_tomon_mijoz_mi(p_kompaniya_id, o.kompaniya_id)
     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)
$$;

-- Qator hajmlari. Ruxsat bo'lmagan ustun NULL (0 emas) va `ruxsat` da false — ekran sababini aytadi.
--   smeta_hajm: shartnoma_xulosa (bugun dagi smeta bilan bir xil gate); oldingi/joriy: f2 ruxsati, faqat YUBORILGAN aktlar; fakt_hajm: fakt ruxsati.
create or replace function public.t2_zakazchik_hajm_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint,
  p_limit integer default 200, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_eg bigint; v_sm boolean; v_f2 boolean; v_fk boolean; v_akt bigint[] := '{}'; v_joriy bigint; v_q jsonb; v_x jsonb; v_j jsonb;
  v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 500); v_off integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  v_eg := public._t2_zakazchik_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id);
  if v_eg is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;
  v_sm := public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'shartnoma_xulosa', 'korish', p_obyekt_id);
  v_f2 := public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'f2', 'korish', p_obyekt_id);
  v_fk := public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'fakt', 'korish', p_obyekt_id);

  if v_f2 then
    select coalesce(array_agg(b.id order by coalesce(b.oy, date '1900-01-01'), b.id), '{}') into v_akt
      from public.t2_akt b
     where b.obyekt_id = p_obyekt_id and b.kompaniya_id = v_eg and b.tur = 'f2' and b.lifecycle_status = 'approved' and b.holat is distinct from 'bekor'
       and public._t2_tomon_f2_yuborilgan(b.id, v_eg, p_kompaniya_id);
    v_joriy := v_akt[cardinality(v_akt)];
  end if;
  if v_joriy is not null then
    select jsonb_build_object('akt_id', b.id, 'raqam', b.raqam, 'oy', b.oy) into v_j from public.t2_akt b where b.id = v_joriy;
  end if;

  with q as (
    select q.id, q.tartib, q.kod, q.nom, q.birlik,
           case when v_sm then q.hajm end as smeta_hajm,
           case when v_fk then coalesce(h.fakt_hajm, 0) end as fakt_hajm,
           (select p.nom from public.t2_qator p where p.id = q.ota_id and p.tur = 'rz') as bolim
      from public.t2_qator q
      left join public.t2_qator_holat h on h.id = q.id and h.obyekt_id = q.obyekt_id
     where q.obyekt_id = p_obyekt_id and q.tur = 'bl' and q.versiya_holat = 'faol'
  ), x as (
    -- Ekrandagi progress bilan bir xil qoida (ishHolati): smeta yo'q/0 — noma'lum; fakt 0 — boshlanmagan; |fakt| >= |smeta| — tugagan.
    select jsonb_build_object('jami', count(*),
      'boshlangan', case when v_fk then count(*) filter (where coalesce(fakt_hajm, 0) <> 0) end,
      'tugagan', case when v_fk and v_sm then count(*) filter (where coalesce(smeta_hajm, 0) <> 0 and abs(fakt_hajm) >= abs(smeta_hajm) and fakt_hajm <> 0) end) as j from q
  ), sah as (
    select * from q order by tartib nulls last, id limit v_lim offset v_off
  )
  select (select j from x), coalesce(jsonb_agg(jsonb_build_object(
      'qator_id', s.id, 'tartib', s.tartib, 'kod', s.kod, 'nom', s.nom, 'birlik', s.birlik, 'bolim', s.bolim,
      'smeta_hajm', s.smeta_hajm, 'fakt_hajm', s.fakt_hajm,
      'oldingi_hajm', case when v_f2 and v_joriy is not null then coalesce((
          select sum(coalesce(aq.certified_quantity, aq.hajm)) from public.t2_akt_qator aq where aq.qator_id = s.id and aq.akt_id = any(v_akt) and aq.akt_id <> v_joriy), 0) end,
      'joriy_hajm', case when v_f2 and v_joriy is not null then coalesce((
          select sum(coalesce(aq.certified_quantity, aq.hajm)) from public.t2_akt_qator aq where aq.qator_id = s.id and aq.akt_id = v_joriy), 0) end,
      -- Dalil: faqat SIZGA yuborilgan АОСР va ikki tomon o'rtasidagi remark/predpisaniya.
      'aosr', coalesce((select jsonb_agg(distinct t.id) from public.t2_aosr_bog b
          join public.t2_tomon_taqdim t on t.manba_jadval = 't2_aosr' and t.manba_id = b.aosr_id and t.taqdim_etuvchi_kompaniya_id = v_eg
           and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'
         where b.qator_id = s.id), '[]'::jsonb),
      'murojaat', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'turi', m.turi, 'meniki', m.beruvchi_kompaniya_id = p_kompaniya_id) order by m.id)
          from public.t2_tomon_murojaat m
         where m.qator_id = s.id and m.holat <> 'bekor'
           and ((m.beruvchi_kompaniya_id = p_kompaniya_id and m.ijrochi_kompaniya_id = v_eg)
             or (m.beruvchi_kompaniya_id = v_eg and m.ijrochi_kompaniya_id = p_kompaniya_id and m.holat <> 'qoralama'))), '[]'::jsonb)
    ) order by s.tartib nulls last, s.id), '[]'::jsonb)
    into v_x, v_q from sah s;

  return jsonb_build_object('ok', true, 'ruxsat', jsonb_build_object('smeta', v_sm, 'f2', v_f2, 'fakt', v_fk),
    'xulosa', v_x, 'joriy_akt', v_j, 'akt_soni', cardinality(v_akt), 'qatorlar', v_q, 'offset', v_off, 'limit', v_lim);
end $$;

-- Akt-sverka: shartnoma (yoki bitta obyekt) bo'yicha buyurtmachiga yuborilgan aktlar va to'lovlar. Hisob asosi — ekrandagi «Bugun» bilan bir manba;
-- bu yerda faqat tafsilot qatorlari. f2 / tolov_holati ruxsati bo'lmasa tegishli bo'lim NULL.
create or replace function public.t2_zakazchik_sverka_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_eg bigint; v_sh bigint; v_ids bigint[]; v_f2 bigint[]; v_tol bigint[]; v_akt jsonb; v_tl jsonb; v_f3 jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  v_eg := public._t2_zakazchik_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id);
  if v_eg is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;
  select s.id into v_sh from public.t2_shartnoma s join public.t2_shartnoma_bog b on b.shartnoma_id = s.id and b.holat = 'faol'
   where b.obyekt_id = p_obyekt_id and s.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1;
  select coalesce(array_agg(o.id order by o.id), '{}') into v_ids from public.t2_obyekt o
   where o.kompaniya_id = v_eg and o.holat = 'faol'
     and (o.id = p_obyekt_id or exists (select 1 from public.t2_shartnoma_bog b where b.shartnoma_id = v_sh and b.obyekt_id = o.id and b.holat = 'faol'))
     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'obyekt_holat', 'korish', o.id);
  select coalesce(array_agg(i), '{}') into v_f2 from unnest(v_ids) i where public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'f2', 'korish', i);
  select coalesce(array_agg(i), '{}') into v_tol from unnest(v_ids) i where public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'tolov_holati', 'korish', i);

  if cardinality(v_f2) > 0 then
    select coalesce(jsonb_agg(jsonb_build_object('akt_id', b.id, 'raqam', b.raqam, 'oy', b.oy, 'obyekt_nom', o.nom,
             'qqs_bilan', public._t2_f2_ustamali(v_eg, null, array[b.id])->'paket'->'qqs_bilan',
             'taqdim_holat', (select t.holat from public.t2_tomon_taqdim t where t.resurs = 'f2' and t.manba_jadval = 't2_akt' and t.manba_id = b.id
                                and t.taqdim_etuvchi_kompaniya_id = v_eg and t.holat <> 'qaytarilgan' order by t.id desc limit 1))
             order by coalesce(b.oy, date '1900-01-01'), b.id), '[]'::jsonb) into v_akt
      from public.t2_akt b join public.t2_obyekt o on o.id = b.obyekt_id
     where b.obyekt_id = any(v_f2) and b.kompaniya_id = v_eg and b.tur = 'f2' and b.lifecycle_status = 'approved' and b.holat is distinct from 'bekor'
       and public._t2_tomon_f2_yuborilgan(b.id, v_eg, p_kompaniya_id);
  end if;

  if cardinality(v_tol) > 0 then
    select coalesce(jsonb_agg(jsonb_build_object('sana', t.sana, 'summa', case when t.tur = 'qaytarim' then -abs(t.summa) else t.summa end, 'tur', t.tur, 'raqam', t.hujjat_raqam)
             order by t.sana, t.id), '[]'::jsonb) into v_tl
      from public.t2_tolov t
     where t.kompaniya_id = v_eg and t.holat <> 'bekor' and (t.obyekt_id = any(v_tol) or (v_sh is not null and t.shartnoma_id = v_sh));
    select coalesce(jsonb_agg(jsonb_build_object('sana', f.sotuv_sana, 'summa', f.sotuv_summa) order by f.sotuv_sana, f.id), '[]'::jsonb) into v_f3
      from public.t2_forma3 f
     where f.kompaniya_id = v_eg and f.manba = 'sotuv' and f.holat <> 'bekor' and (f.obyekt_id = any(v_tol) or (v_sh is not null and f.shartnoma_id = v_sh));
  end if;

  return jsonb_build_object('ok', true, 'aktlar', v_akt, 'tolovlar', v_tl, 'forma3', v_f3, 'obyekt_soni', cardinality(v_ids),
    'shartnoma', (select jsonb_build_object('raqam', s.raqam, 'sana', s.sana) from public.t2_shartnoma s where s.id = v_sh),
    'pudratchi', (select jsonb_build_object('nom', k.nom, 'inn', k.inn) from public.t2_kompaniya k where k.id = v_eg),
    'buyurtmachi', (select jsonb_build_object('nom', k.nom, 'inn', k.inn) from public.t2_kompaniya k where k.id = p_kompaniya_id));
end $$;

revoke all on function public._t2_zakazchik_egasi_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public.t2_zakazchik_hajm_v1(bigint,bigint,bigint,bigint,integer,integer) from public, anon, authenticated;
revoke all on function public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_zakazchik_egasi_v1(bigint,bigint,bigint) to service_role;
grant execute on function public.t2_zakazchik_hajm_v1(bigint,bigint,bigint,bigint,integer,integer) to service_role;
grant execute on function public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint) to service_role;
commit;
