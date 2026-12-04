-- T2-BUXGALTERIYA-S4 - Obyekt foyda/zarar DAFTARDAN (ADR_BUXGALTERIYA_DAFTAR §3.2 «MAT-IKKI-OLCHOV»; yo'l xaritasi S4).
-- FAQAT O'QISH: yangi jadval/ustun/trigger YO'Q (DB hajmi 0). `_t2_bux_sync` / `_t2_bux_kerak_*` ga TEGILMAYDI (S2/S3 oilasi).
-- Bog'liq: S1 (20270204001200: kat/material, t2_bux_mat_sverka_v1). S2 (M-29 -> 2010) ixtiyoriy: A 'daftar' manbasida avtomatik hisobga olinadi.
--
-- t2_bux_obyekt_pnl_v1(kompaniya, aktor, obyekt, dan, gacha, qism, limit):
--   daromad    = 9010 (Kt - Dt) obyekt/davr bo'yicha, QQS ALOHIDA (Kt 6410 'nds_sotuv'); yozuv yo'q bo'lsa NULL (0 emas).
--   elementlar = daftar 2010 sof (Dt - Kt, 'tannarx' yopish Kt 2010 hisobga olinmaydi) element (kat) kesimida; kat NULL -> 'NOMALUM' chelagi.
--                kat = provodka.kat, bo'lmasa pul_korinish_v1 bilan bir xil hosila (xarajat -> t2_xarajat.kat, qarz_ish -> SUB, ish_haqi -> ЧЕЛ).
--   MAT        = ADR §3.2: A (buxgalteriya) va B (narxli ombor prixodi) IKKALASI + farq - AYNAN t2_bux_mat_sverka_v1 (qoida bitta joyda).
--                МАТ foydaga FAQAT A yoki B dan kiradi (daftar 2010 МАТ qatorlari qo'shilmaydi): qo'sh sanash yo'q.
--   foyda_A / foyda_B (ustamasiz, to'g'ri xarajat) = daromad - (2010 МАТ-siz element yig'indisi, NAK siz) - MAT(A|B).
--                Har tarkib ma'lum bo'lmasa foyda = NULL + sabablar (daromad_yoq, xarajat_2010_yoq, A_yoq, B_yoq, narxsiz). Jim tanlanmaydi.
--   ustamali   = ustama (2010 kat='NAK', S3 taqsimoti) kiritilgan foyda; NAK yozuvi yo'q bo'lsa NULL + 'ustama_taqsimlanmagan' (AGENTS §2b: alohida).
--   qism (drill-down): 'daromad' | element kodi | 'NOMALUM' -> shu qismni tashkil etgan provodkalar (hujjat nomi bilan), bounded.
-- Pul: numeric(18,2) so'm; NULL = noma'lum. Prodga qo'llanmagan.
begin;

create or replace function public.t2_bux_obyekt_pnl_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null,
  p_dan date default null, p_gacha date default null, p_qism text default null, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 1000);
  v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, date '9999-12-31');
  v_nom text; v_qism text := nullif(btrim(coalesce(p_qism, '')), '');
  v_manba text;
  v_dar numeric; v_dar_n integer; v_qqs numeric; v_tan numeric; v_davr numeric;
  v_qat_soni integer; v_el jsonb; v_xar_jami numeric; v_nomalum numeric; v_nomalum_n integer;
  v_boshqa numeric; v_boshqa_n integer; v_nak numeric; v_nak_n integer;
  v_mat jsonb; v_mj jsonb; v_a numeric; v_b numeric; v_nsz integer;
  v_sa text[] := array[]::text[]; v_sb text[] := array[]::text[]; v_su text[] := array[]::text[];
  v_fa numeric; v_fb numeric; v_ua numeric; v_ub numeric; v_q jsonb; v_jami integer;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_dan is not null and p_gacha is not null and p_dan > p_gacha then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  select o.nom into v_nom from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  v_manba := coalesce((select s.mat_manba_a from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), 'xarajat');

  -- ===== DRILL-DOWN: qismni tashkil etgan provodkalar =====
  if v_qism is not null then
    select coalesce(jsonb_agg(d.j order by d.sana, d.id), '[]'::jsonb), count(*)::integer into v_q, v_jami from (
      select * from (
        select pr.id, pr.sana, jsonb_build_object('id', pr.id, 'sana', pr.sana, 'dt', pr.dt_kod, 'kt', pr.kt_kod, 'manba_tur', pr.manba_tur, 'manba_id', pr.manba_id, 'tur', pr.tur,
                 'summa', case when v_qism = 'daromad' then (case when pr.kt_kod = '9010' then pr.summa else -pr.summa end)
                               else (case when pr.dt_kod = '2010' then pr.summa else -pr.summa end) end,
                 'hujjat', public._t2_bux_hujjat_nomi(p_kompaniya_id, pr.manba_tur, pr.manba_id)) as j
          from public.t2_bux_provodka pr
          left join public.t2_xarajat x on pr.manba_tur = 'xarajat' and x.id = pr.manba_id and x.kompaniya_id = p_kompaniya_id
         where pr.kompaniya_id = p_kompaniya_id and pr.obyekt_id = p_obyekt_id and pr.sana >= v_dan and pr.sana <= v_gacha
           and case when v_qism = 'daromad' then (pr.kt_kod = '9010' or pr.dt_kod = '9010')
                    else (pr.dt_kod = '2010' or (pr.kt_kod = '2010' and pr.manba_tur <> 'tannarx'))
                         and coalesce(pr.kat, case when pr.manba_tur = 'xarajat' then x.kat when pr.manba_tur = 'qarz_ish' then 'SUB' when pr.manba_tur = 'ish_haqi' then 'ЧЕЛ' end, 'NOMALUM') = v_qism end
         order by pr.sana, pr.id limit v_lim) z) d;
    return jsonb_build_object('ok', true, 'rejim', 'hujjatlar', 'obyekt_id', p_obyekt_id, 'obyekt_nom', v_nom, 'qism', v_qism, 'dan', p_dan, 'gacha', p_gacha,
      'jami', v_jami, 'limit', v_lim, 'qatorlar', v_q);
  end if;

  -- ===== 1. Daftar: daromad, 2010 elementlar, tannarx (9110), davr xarajati =====
  with p as (
    select pr.sana, pr.dt_kod, pr.kt_kod, pr.summa, pr.qism, pr.manba_tur,
           case when pr.dt_kod = '2010' then pr.summa when pr.kt_kod = '2010' and pr.manba_tur <> 'tannarx' then -pr.summa end as xar,
           coalesce(pr.kat, case when pr.manba_tur = 'xarajat' then x.kat when pr.manba_tur = 'qarz_ish' then 'SUB' when pr.manba_tur = 'ish_haqi' then 'ЧЕЛ' end) as kat
      from public.t2_bux_provodka pr
      left join public.t2_xarajat x on pr.manba_tur = 'xarajat' and x.id = pr.manba_id and x.kompaniya_id = p_kompaniya_id
     where pr.kompaniya_id = p_kompaniya_id and pr.obyekt_id = p_obyekt_id and pr.sana >= v_dan and pr.sana <= v_gacha
  ), e as (
    select coalesce(kat, 'NOMALUM') as kat, sum(xar) as summa, count(*)::integer as soni from p where xar is not null group by 1
  )
  select (select sum(case when kt_kod = '9010' then summa else -summa end) from p where kt_kod = '9010' or dt_kod = '9010'),
         (select count(*)::integer from p where kt_kod = '9010' or dt_kod = '9010'),
         (select sum(summa) from p where kt_kod = '6410' and qism = 'nds_sotuv'),
         (select sum(case when dt_kod = '9110' then summa else -summa end) from p where dt_kod = '9110' or kt_kod = '9110'),
         (select sum(case when dt_kod in ('9410', '9420') then summa else -summa end) from p where dt_kod in ('9410', '9420') or kt_kod in ('9410', '9420')),
         (select count(*)::integer from p),
         coalesce((select jsonb_agg(jsonb_build_object('kat', e.kat, 'summa', e.summa, 'soni', e.soni) order by e.kat) from e), '[]'::jsonb),
         (select sum(summa) from e),
         (select summa from e where kat = 'NOMALUM'), (select soni from e where kat = 'NOMALUM'),
         (select sum(summa) from e where kat not in ('МАТ', 'NAK')), (select sum(soni)::integer from e where kat not in ('МАТ', 'NAK')),
         (select summa from e where kat = 'NAK'), (select soni from e where kat = 'NAK')
    into v_dar, v_dar_n, v_qqs, v_tan, v_davr, v_qat_soni, v_el, v_xar_jami, v_nomalum, v_nomalum_n, v_boshqa, v_boshqa_n, v_nak, v_nak_n;

  -- ===== 2. MAT: A, B, farq - t2_bux_mat_sverka_v1 (ADR §3.2; qoida bitta joyda) =====
  v_mat := public.t2_bux_mat_sverka_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_dan, p_gacha, null, 1);
  v_mj := coalesce(v_mat -> 'obyekt_jami', '{}'::jsonb);
  v_a := (v_mj ->> 'a_summa')::numeric; v_b := (v_mj ->> 'b_summa')::numeric; v_nsz := coalesce((v_mj ->> 'narxsiz_qator')::integer, 0);

  -- ===== 3. Foyda: A va B alohida; noma'lum tarkib -> NULL + sabab =====
  if v_dar is null then v_sa := array_append(v_sa, 'daromad_yoq'::text); v_sb := array_append(v_sb, 'daromad_yoq'::text); end if;
  if v_boshqa_n is null or v_boshqa_n = 0 then v_sa := array_append(v_sa, 'xarajat_2010_yoq'::text); v_sb := array_append(v_sb, 'xarajat_2010_yoq'::text); end if;
  if v_a is null then v_sa := array_append(v_sa, 'A_yoq'::text); end if;
  if v_b is null and v_nsz = 0 then v_sb := array_append(v_sb, 'B_yoq'::text); end if;
  if v_nsz > 0 then v_sb := array_append(v_sb, 'narxsiz'::text); end if;
  -- boshqa xarajat: NAK dan tashqari (ustamasiz); NAK alohida (ustamali)
  if cardinality(v_sa) = 0 then v_fa := v_dar - (v_boshqa + v_a); end if;
  if cardinality(v_sb) = 0 then v_fb := v_dar - (v_boshqa + v_b); end if;
  if v_nak_n is null or v_nak_n = 0 then v_su := array['ustama_taqsimlanmagan']; end if;
  if cardinality(v_su) = 0 then
    v_ua := case when v_fa is null then null else v_fa - v_nak end;
    v_ub := case when v_fb is null then null else v_fb - v_nak end;
  end if;

  return jsonb_build_object('ok', true, 'rejim', 'pnl', 'obyekt_id', p_obyekt_id, 'obyekt_nom', v_nom, 'a_manba', v_manba, 'dan', p_dan, 'gacha', p_gacha,
    'daromad', jsonb_build_object('summa', v_dar, 'qqs', v_qqs, 'qator_soni', v_dar_n, 'sabablar', case when v_dar is null then jsonb_build_array('daromad_yoq') else '[]'::jsonb end),
    'elementlar', v_el, 'xarajat_daftar', v_xar_jami,
    'boshqa_xarajat', jsonb_build_object('summa', v_boshqa, 'soni', v_boshqa_n),
    'ustama', jsonb_build_object('summa', v_nak, 'soni', v_nak_n, 'holat', case when v_nak_n is null or v_nak_n = 0 then 'taqsimlanmagan' else 'taqsimlangan' end),
    'mat', jsonb_build_object('a_summa', v_a, 'a_soni', coalesce((v_mj ->> 'a_soni')::integer, 0), 'b_summa', v_b, 'b_soni', coalesce((v_mj ->> 'b_soni')::integer, 0),
            'narxsiz_qator', v_nsz, 'farq', v_mj -> 'farq', 'holat', v_mj ->> 'holat', 'sabablar', coalesce(v_mj -> 'sabablar', '[]'::jsonb)),
    'foyda_A', v_fa, 'foyda_B', v_fb, 'sabab_A', to_jsonb(v_sa), 'sabab_B', to_jsonb(v_sb),
    'foyda_farq', case when v_fa is not null and v_fb is not null then v_fa - v_fb end,
    'ustamali', jsonb_build_object('foyda_A', v_ua, 'foyda_B', v_ub, 'ustama', v_nak, 'sabablar', to_jsonb(v_su)),
    'tannarx_9110', v_tan, 'davr_xarajat', v_davr,
    'qamrov', jsonb_build_object('daftar_qator_soni', v_qat_soni, 'nomalum_element_summa', v_nomalum, 'nomalum_element_soni', coalesce(v_nomalum_n, 0),
            'narxsiz_prixod_soni', v_nsz));
end $$;

revoke all on function public.t2_bux_obyekt_pnl_v1(bigint, bigint, bigint, date, date, text, integer) from public, anon, authenticated;
grant execute on function public.t2_bux_obyekt_pnl_v1(bigint, bigint, bigint, date, date, text, integer) to service_role;

commit;
