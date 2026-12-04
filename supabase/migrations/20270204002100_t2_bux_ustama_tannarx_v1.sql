-- T2-BUXGALTERIYA-S3 - Ustama (накладные, 2510) obyektlarga taqsimoti + 2010 -> 9110 tannarx (ulushli). ADR_BUXGALTERIYA_DAFTAR §2.6, §3.1; yo'l xaritasi S3.
-- S2 (20270204001900) ustiga quriladi: _t2_bux_kerak_v3 yana P4/S1/S2 usulida o'raladi (_s3asos). _t2_bux_sync, avto-provodka, t2_bux_tannarx_v1 ga TEGILMAYDI.
-- DUBLIKAT YASALMAYDI: yangi jadval YO'Q, ustun YO'Q, indeks YO'Q, trigger YO'Q. Faqat: t2_xarajat.kat CHECK ga 'NAK' (additive), qoidalar (ma'lumot qatori), 2 ichki + 2 yozuvchi RPC.
-- Pul: numeric(18,2) so'm; QQS siz; ustamasiz = to'g'ri xarajat (2010 Dt, ustamadan oldin) va ustama (2510) ALOHIDA provodkalar (AGENTS §2b). NULL = noma'lum (hech qachon 0 emas): sabab bilan.
--
-- 1) t2_xarajat.kat CHECK: + 'NAK' (ustama moddasi). t2_xarajat_kirit_v1 (qo'lda kiritish) O'ZGARMADI: NAK faqat import/ichki yo'l orqali (ADR §3.1). T - qaysi modda NAK ekanini bosh buxgalter belgilaydi.
-- 2) Qoidalar (shablon + mavjud kompaniyalar): xarajat.nak (Dt 2510 / Kt 6010), ustama.taqsimot (Dt 2010 / Kt 2510), ustama.qoldiq (Dt 9420 / Kt 2510),
--    param.ustama_baza (1 = oyning to'g'ri xarajati [sukut], 2 = oyning daromadi 9010), param.ustama_ulush (% - qolgani 9420 ga). Hammasi T, kompaniya o'zgartira oladi; dt/kt NULL = o'chirilgan.
-- 3) _t2_bux_kerak_v3 o'rami: t2_xarajat kat='NAK' (faol, summa bor) -> Dt 2510 / Kt 6010 (faqat Dt = Kt-hisobi pul puli 2510 bo'lsa; aks holda ikki marta sanash xavfi - chiqmaydi).
-- 4) _t2_bux_ustama_qoida: qoida holati + sabab.
-- 5) t2_bux_ustama_taqsimot_v1 (YOZISH, accounting.approve; dry = ko'rik): OY oxirida 2510 oyligi (Dt-Kt, manba 'ustama'/'tannarx'/'boshlangich_saldo' dan tashqari) ->
--    obyektlarga baza ulushi bo'yicha Dt 2010/Kt 2510 (kat=NAK, manba_tur='ustama'), tiyingacha (eng katta qoldiq usuli: yig'indi AYNAN teng), qoldiq Dt 9420/Kt 2510.
--    DELTA: qayta yurgizish = 0 o'zgarish; manba o'zgarsa faqat farq (storno/yangi). Yopiq oy o'tkaziladi va SANALADI. Baza yo'q -> taqsimot yo'q, sabab 'baza_yoq' (ustama 2510 da qoladi).
-- 5b) p_baza (1|2) = shu yurgizish uchun bazani tanlash (sukut: param.ustama_baza); t2_bux_ustama_holat_v1 (o'qish); _t2_bux_hujjat_nomi: 'ustama', 'tannarx' yorliqlari.
-- 6) t2_bux_tannarx_ulushli_v1 (YOZISH, accounting.approve; dry = ko'rik): obyekt 2010 -> 9110 ULUSHLI: yig'ma xarajat x min(1, tan olingan daromad (9010) / F-2 bajarilgan summa (t2_forma3.bajarilgan_f2_summa, faol F-3)).
--    F-2 bazasi yo'q -> NULL + sabab 'f2_baza_yoq' (provodka YO'Q, 0 emas). manba_tur='tannarx' (mavjud t2_bux_tannarx_v1 bilan BIR yig'ma: ikki marta sanalmaydi). Delta, yopiq oy o'tkaziladi.
-- BIR MANBA - BIR HISOB (§4): to'g'ri xarajat Dt 2010 (ustamasiz); ustama Dt 2510 -> taqsimotda Dt 2010 (bir marta); 2510 oyligi manba 'ustama' bilan hech qachon takror sanalmaydi.
-- Eslatma: migratsiya prodga qo'llanmagan; T - hisob kodlari, taqsimot bazasi va tannarx usuli bosh buxgalter tasdig'ini kutadi (sozlanadigan).
begin;

-- 1. t2_xarajat.kat: NAK (additive; NAK qatori hozir YO'Q)
alter table public.t2_xarajat drop constraint if exists t2_xarajat_kat_chk;
alter table public.t2_xarajat add constraint t2_xarajat_kat_chk check (kat is null or kat in ('ЧЕЛ','МАШ','МАТ','ОБ','SUB','OTK','NAK'));

-- 2. Qoidalar (ma'lumot)
insert into public.t2_bux_shablon(shablon, kalit, dt_kod, kt_kod, qiymat, izoh) values
  ('pudratchi', 'xarajat.nak', '2510', '6010', null, 'Xarajat NAK (ustama/накладные) -> Dt 2510 (umumishlab chiqarish) / Kt 6010. Dt 2510 bo''lishi shart. T'),
  ('pudratchi', 'ustama.taqsimot', '2010', '2510', null, 'Ustama taqsimoti (oy oxiri): Dt 2010 (obyekt) / Kt 2510. T'),
  ('pudratchi', 'ustama.qoldiq', '9420', '2510', null, 'Taqsimlanmagan ustama qoldig''i (param.ustama_ulush < 100): Dt 9420 / Kt 2510. dt NULL = 2510 da qoladi. T'),
  ('pudratchi', 'param.ustama_baza', null, null, 1, 'Ustama taqsimot bazasi: 1 = obyektning shu oydagi to''g''ri xarajati (ustamasiz, Dt 2010), 2 = obyektning shu oydagi daromadi (9010). T'),
  ('pudratchi', 'param.ustama_ulush', null, null, 100, 'Taqsimlanadigan ulush (%, 0 dan katta, 100 gacha); qolgani ustama.qoldiq (9420). T')
on conflict (shablon, kalit) do nothing;
insert into public.t2_bux_moslik(kompaniya_id, kalit, dt_kod, kt_kod, qiymat, izoh)
select z.kompaniya_id, h.kalit, h.dt_kod, h.kt_kod, h.qiymat, h.izoh
  from (select distinct m.kompaniya_id from public.t2_bux_moslik m where m.kalit = 'xarid.ombor') z
  join public.t2_bux_shablon h on h.shablon = 'pudratchi' and h.kalit in ('xarajat.nak', 'ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush')
on conflict (kompaniya_id, kalit) do nothing;

-- 3. «Bo'lishi kerak» to'plami (v3 o'rami, P4/S1/S2 usuli): oldingi v3 -> _s3asos. Takror qo'llashda xavfsiz.
do $$ begin
  if to_regprocedure('public._t2_bux_kerak_v3_s3asos(bigint)') is null then
    alter function public._t2_bux_kerak_v3(bigint) rename to _t2_bux_kerak_v3_s3asos;
  end if;
end $$;
create or replace function public._t2_bux_kerak_v3(p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_asos jsonb; v_dt text; v_kt text; v_n jsonb;
begin
  v_asos := public._t2_bux_kerak_v3_s3asos(p_kompaniya_id);
  select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'xarajat.nak' and m.dt_kod is not null and m.kt_kod is not null;
  if v_dt is distinct from '2510' or v_kt is null or v_kt = v_dt then return v_asos; end if;
  select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'xarajat', 'manba_id', x.id, 'qism', 'asosiy', 'sana', x.sana, 'dt_kod', v_dt, 'kt_kod', v_kt,
           'summa', x.summa, 'shartnoma_id', x.shartnoma_id, 'obyekt_id', x.obyekt_id, 'kat', 'NAK') order by x.id), '[]'::jsonb)
    into v_n
    from public.t2_xarajat x
   where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' and x.kat = 'NAK' and x.summa is not null and x.summa <> 0 and x.sana is not null;
  return v_asos || v_n;
end $$;

-- 4. Qoida holati
create or replace function public._t2_bux_ustama_qoida(p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dt text; v_kt text; v_q_dt text; v_ulush numeric; v_baza numeric; v_sabab text;
begin
  select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ustama.taqsimot';
  select m.dt_kod into v_q_dt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ustama.qoldiq' and m.kt_kod is not distinct from v_kt;
  select m.qiymat into v_ulush from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'param.ustama_ulush';
  select m.qiymat into v_baza from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'param.ustama_baza';
  v_sabab := case
    when v_dt is null or v_kt is null then 'qoida_yoq'
    when v_dt = v_kt then 'dt_kt_bir_xil'
    when v_ulush is null or v_ulush <= 0 or v_ulush > 100 then 'ulush_notogri'
    when v_baza is null or v_baza not in (1, 2) then 'baza_notogri'
    when v_q_dt is not null and (v_q_dt = v_kt) then 'qoldiq_dt_kt_bir_xil'
    else null end;
  return jsonb_build_object('yoqilgan', v_sabab is null, 'sabab', v_sabab, 'dt_kod', v_dt, 'kt_kod', v_kt, 'qoldiq_dt_kod', v_q_dt, 'ulush', v_ulush, 'baza', v_baza);
end $$;

-- 5. USTAMA TAQSIMOTI (ko'rik -> tasdiq). p_dan/p_gacha = oy (har qanday sana; oyning 1-kuniga keltiriladi), ko'pi bilan 36 oy.
create or replace function public.t2_bux_ustama_taqsimot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_dan date, p_gacha date, p_dry boolean, p_operation_id uuid, p_baza integer default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_q jsonb; v_dan date; v_gacha date; v_blok boolean; v_oy date; v_son date; v_yopiq boolean; v_dry boolean := coalesce(p_dry, false);
  v_t_dt text; v_pool_h text; v_q_dt text; v_ulush numeric; v_baza integer;
  v_pn integer; v_pool numeric; v_b jsonb; v_tb numeric; v_a numeric; v_rows jsonb; v_qh numeric; v_qr jsonb; v_sabab text; v_holat text;
  v_oylar jsonb := '[]'::jsonb; v_otk integer := 0; v_ogoh integer := 0; v_yoz integer := 0; v_res jsonb; v_nrow integer; v_farq_sum numeric := 0; v_f numeric;
  v_skip text[] := array['ustama', 'tannarx', 'boshlangich_saldo']::text[];
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not v_dry then
    select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then return v_prev; end if;
  end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, case when v_dry then 'accounting.read' else 'accounting.approve' end);
  if p_dan is null then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if p_baza is not null and p_baza not in (1, 2) then return jsonb_build_object('ok', false, 'code', 'BAZA_NOTOGRI'); end if;
  v_dan := date_trunc('month', p_dan)::date; v_gacha := date_trunc('month', coalesce(p_gacha, p_dan))::date;
  if v_gacha < v_dan or v_gacha > (v_dan + interval '35 months')::date then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  perform public._t2_bux_qoida_kafolat(p_kompaniya_id, k) from unnest(array['ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush', 'xarajat.nak']::text[]) as k;
  v_q := public._t2_bux_ustama_qoida(p_kompaniya_id);
  if not (v_q ->> 'yoqilgan')::boolean then
    return jsonb_build_object('ok', false, 'code', 'QOIDA_OCHIRILGAN', 'sabab', v_q ->> 'sabab', 'xabar', 'Ustama taqsimoti qoidasi (ustama.taqsimot) yoki parametrlari yo''q/noto''g''ri: provodka yozilmaydi.');
  end if;
  v_t_dt := v_q ->> 'dt_kod'; v_pool_h := v_q ->> 'kt_kod'; v_q_dt := v_q ->> 'qoldiq_dt_kod'; v_ulush := (v_q ->> 'ulush')::numeric; v_baza := coalesce(p_baza, (v_q ->> 'baza')::integer);
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_ustama:' || p_kompaniya_id, 0));
  v_blok := coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true);

  for v_oy in select g::date from generate_series(v_dan::timestamp, v_gacha::timestamp, interval '1 month') g loop
    v_son := (v_oy + interval '1 month' - interval '1 day')::date;
    v_yopiq := exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = v_oy);
    if v_yopiq and v_blok then
      v_otk := v_otk + 1;
      v_oylar := v_oylar || jsonb_build_array(jsonb_build_object('oy', to_char(v_oy, 'YYYY-MM'), 'holat', 'yopiq_otkazildi', 'sabab', 'davr_yopiq', 'pool', null, 'baza', null, 'taqsimot', null, 'qoldiq', null, 'farq_soni', 0));
      continue;
    end if;
    if v_yopiq then v_ogoh := v_ogoh + 1; end if;

    -- oy puli: 2510 harakati (ustama taqsimoti, tannarx, boshlang'ich saldo hisobga olinmaydi)
    select count(*)::integer, coalesce(sum(case when p.dt_kod = v_pool_h then p.summa else -p.summa end), 0)
      into v_pn, v_pool
      from public.t2_bux_provodka p
     where p.kompaniya_id = p_kompaniya_id and p.sana between v_oy and v_son and (p.dt_kod = v_pool_h or p.kt_kod = v_pool_h) and p.manba_tur <> all (v_skip);
    -- baza: obyektlar bo'yicha (faqat musbat)
    select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', z.obyekt_id, 'baza', z.baza) order by z.obyekt_id), '[]'::jsonb), coalesce(sum(z.baza), 0)
      into v_b, v_tb
      from (
        select p.obyekt_id,
               sum(case when v_baza = 1 then (case when p.dt_kod = v_t_dt then p.summa when p.kt_kod = v_t_dt then -p.summa else 0::numeric end)
                        else (case when p.kt_kod = '9010' then p.summa when p.dt_kod = '9010' then -p.summa else 0::numeric end) end) as baza
          from public.t2_bux_provodka p join public.t2_obyekt o on o.id = p.obyekt_id and o.kompaniya_id = p_kompaniya_id
         where p.kompaniya_id = p_kompaniya_id and p.sana between v_oy and v_son and p.obyekt_id is not null and p.manba_tur <> all (v_skip)
         group by p.obyekt_id) z
     where z.baza > 0;
    v_a := case when v_pn > 0 and v_pool > 0 and v_tb > 0 then public._t2_bux_pul_v1(v_pool, v_ulush, 100) else 0 end;

    -- maqsad (eng katta qoldiq usuli: yig'indi A ga AYNAN teng) va mavjud (avval) -> farq
    with b as (select * from jsonb_to_recordset(v_b) as x(obyekt_id bigint, baza numeric)),
    x as (select obyekt_id, baza, v_a * 100 * baza / sum(baza) over () as xv from b),
    f as (select obyekt_id, baza, floor(xv) as fl, xv - floor(xv) as fr from x),
    r as (select obyekt_id, baza, fl, fr, (v_a * 100 - sum(fl) over ())::integer as kerak, row_number() over (order by fr desc, obyekt_id) as rn from f),
    t as (select obyekt_id, baza, (fl + case when rn <= kerak then 1 else 0 end) / 100 as hedef from r),
    av as (
      select p.obyekt_id, sum(p.summa) as avval
        from public.t2_bux_provodka p
       where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'ustama' and p.dt_kod = v_t_dt and p.kt_kod = v_pool_h and p.sana between v_oy and v_son and p.obyekt_id is not null
       group by p.obyekt_id),
    j as (
      select coalesce(t.obyekt_id, av.obyekt_id) as obyekt_id, t.baza, t.hedef, av.avval, coalesce(t.hedef, 0) - coalesce(av.avval, 0) as farq
        from t full join av on av.obyekt_id = t.obyekt_id)
    select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', j.obyekt_id, 'baza', j.baza, 'summa', j.hedef, 'avval', j.avval, 'farq', j.farq) order by j.obyekt_id) filter (where j.farq <> 0), '[]'::jsonb)
      into v_rows from j;

    -- qoldiq (9420): faqat taqsimot bo'lgan oyda, qoida yoqilgan bo'lsa
    v_qh := case when v_a > 0 and v_q_dt is not null then round(v_pool, 2) - v_a else 0 end;
    select coalesce(jsonb_agg(jsonb_build_object('dt_kod', z.dt, 'farq', z.farq) order by z.dt), '[]'::jsonb) into v_qr
      from (select coalesce(t.dt, e.dt) as dt, coalesce(t.h, 0) - coalesce(e.s, 0) as farq
              from (select v_q_dt as dt, v_qh as h where v_q_dt is not null) t
              full join (select p.dt_kod as dt, sum(p.summa) as s from public.t2_bux_provodka p
                          where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'ustama' and p.kt_kod = v_pool_h and p.dt_kod <> v_t_dt and p.sana between v_oy and v_son
                          group by p.dt_kod) e on e.dt = t.dt) z
     where z.farq <> 0;
    v_nrow := jsonb_array_length(v_rows) + jsonb_array_length(v_qr);
    select coalesce(sum((e ->> 'farq')::numeric), 0) into v_f from jsonb_array_elements(v_rows) e;
    v_farq_sum := v_farq_sum + v_f;

    v_sabab := case when v_pn = 0 then 'ustama_yoq' when v_pool <= 0 then 'pool_musbat_emas' when v_tb <= 0 then 'baza_yoq' else null end;
    if not v_dry and v_nrow > 0 then
      insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id, kat)
      select p_kompaniya_id, v_son, v_t_dt, v_pool_h, x.farq, x.obyekt_id, 'ustama', x.obyekt_id, 'asosiy', 'avto', 'Ustama taqsimoti ' || to_char(v_oy, 'YYYY-MM'), p_actor_id, 'NAK'
        from jsonb_to_recordset(v_rows) as x(obyekt_id bigint, farq numeric);
      insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id, kat)
      select p_kompaniya_id, v_son, x.dt_kod, v_pool_h, x.farq, null, 'ustama', null, 'asosiy', 'avto', 'Ustama qoldig''i ' || to_char(v_oy, 'YYYY-MM'), p_actor_id, 'NAK'
        from jsonb_to_recordset(v_qr) as x(dt_kod text, farq numeric);
      v_yoz := v_yoz + v_nrow;
    end if;
    v_holat := case when v_yopiq then 'yopiq_ogohlantirish' when v_nrow > 0 then (case when v_dry then 'ko_rik' else 'yozildi' end) when v_sabab is not null then v_sabab else 'ozgarish_yoq' end;
    v_oylar := v_oylar || jsonb_build_array(jsonb_build_object('oy', to_char(v_oy, 'YYYY-MM'), 'holat', v_holat, 'sabab', v_sabab,
      'pool', case when v_pn > 0 then v_pool end, 'baza', case when v_tb > 0 then v_tb end, 'taqsimot', case when v_a > 0 then v_a end,
      'qoldiq', case when v_a > 0 and v_q_dt is not null then v_qh end, 'farq_soni', v_nrow, 'qatorlar', v_rows));
  end loop;

  v_res := jsonb_build_object('ok', true, 'dry', v_dry, 'dan', v_dan, 'gacha', v_gacha, 'oylar', v_oylar, 'yozildi', v_yoz, 'yopiq_otkazildi', v_otk, 'yopiq_ogohlantirish', v_ogoh,
    'taqsimot_farq', v_farq_sum, 'baza_turi', v_baza, 'ulush', v_ulush);
  if v_dry then return v_res; end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_ustama_taqsimot', 'buxgalteriya', null, format('dan=%s gacha=%s yozildi=%s yopiq=%s', v_dan, v_gacha, v_yoz, v_otk), 'actor:' || p_actor_id, null);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_ustama_taqsimot_v1', v_res);
  return v_res;
end $$;

-- 6. TANNARX (ulushli): obyekt 2010 -> 9110 = yig'ma xarajat x min(1, daromad / F-2 bajarilgan). Mavjud t2_bux_tannarx_v1 (hammasi) ga TEGILMAYDI; ikkalasi bitta 'tannarx' yig'masida delta.
create or replace function public.t2_bux_tannarx_ulushli_v1(p_actor_id bigint, p_kompaniya_id bigint, p_dan date, p_gacha date, p_dry boolean, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_dan date; v_gacha date; v_blok boolean; v_oy date; v_son date; v_yopiq boolean; v_dry boolean := coalesce(p_dry, false);
  v_dt text; v_kt text; v_dar text; v_rows jsonb; v_oylar jsonb := '[]'::jsonb; v_otk integer := 0; v_ogoh integer := 0; v_yoz integer := 0; v_n integer; v_nb integer; v_res jsonb; v_f numeric;
  v_farq_sum numeric := 0;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not v_dry then
    select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then return v_prev; end if;
  end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, case when v_dry then 'accounting.read' else 'accounting.approve' end);
  if p_dan is null then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  v_dan := date_trunc('month', p_dan)::date; v_gacha := date_trunc('month', coalesce(p_gacha, p_dan))::date;
  if v_gacha < v_dan or v_gacha > (v_dan + interval '35 months')::date then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  perform public._t2_bux_qoida_kafolat(p_kompaniya_id, 'tannarx.yopish');
  perform public._t2_bux_qoida_kafolat(p_kompaniya_id, 'sotuv.realizatsiya');
  select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'tannarx.yopish';
  select m.kt_kod into v_dar from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'sotuv.realizatsiya';
  if v_dt is null or v_kt is null or v_dar is null or v_dt = v_kt then
    return jsonb_build_object('ok', false, 'code', 'QOIDA_OCHIRILGAN', 'xabar', 'Tannarx qoidasi (tannarx.yopish) yoki daromad qoidasi (sotuv.realizatsiya) yo''q yoki o''chirilgan.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_tannarx:' || p_kompaniya_id, 0));
  v_blok := coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true);

  for v_oy in select g::date from generate_series(v_dan::timestamp, v_gacha::timestamp, interval '1 month') g loop
    v_son := (v_oy + interval '1 month' - interval '1 day')::date;
    v_yopiq := exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = v_oy);
    if v_yopiq and v_blok then
      v_otk := v_otk + 1;
      v_oylar := v_oylar || jsonb_build_array(jsonb_build_object('oy', to_char(v_oy, 'YYYY-MM'), 'holat', 'yopiq_otkazildi', 'sabab', 'davr_yopiq', 'farq_soni', 0, 'baza_yoq_soni', 0));
      continue;
    end if;
    if v_yopiq then v_ogoh := v_ogoh + 1; end if;
    with a as (
      select p.obyekt_id,
             coalesce(sum(case when p.dt_kod = v_kt then p.summa when p.kt_kod = v_kt and p.manba_tur <> 'tannarx' then -p.summa else 0 end), 0) as xarajat,
             coalesce(sum(case when p.kt_kod = v_dar then p.summa when p.dt_kod = v_dar then -p.summa else 0 end), 0) as daromad,
             coalesce(sum(case when p.manba_tur = 'tannarx' and p.dt_kod = v_dt then p.summa else 0 end), 0) as avval
        from public.t2_bux_provodka p join public.t2_obyekt o on o.id = p.obyekt_id and o.kompaniya_id = p_kompaniya_id
       where p.kompaniya_id = p_kompaniya_id and p.obyekt_id is not null and p.sana <= v_son
       group by p.obyekt_id
    ), c as (
      select a.*, (select sum(f.bajarilgan_f2_summa) from public.t2_forma3 f
                    where f.kompaniya_id = p_kompaniya_id and f.obyekt_id = a.obyekt_id and f.holat in ('tayyor', 'imzolangan') and f.davr_oxiri <= v_son) as f2
        from a
    ), d as (
      select c.*,
             case when c.daromad <= 0 then 0::numeric
                  when c.f2 is null or c.f2 <= 0 then null
                  else public._t2_bux_pul_v1(greatest(c.xarajat, 0), least(1::numeric, c.daromad / c.f2)) end as hedef,
             case when c.daromad <= 0 then null when c.f2 is null or c.f2 <= 0 then 'f2_baza_yoq' else null end as sabab
        from c
    )
    select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', d.obyekt_id, 'xarajat', d.xarajat, 'daromad', d.daromad, 'f2', d.f2,
             'ulush', case when d.hedef is null or d.daromad <= 0 then null else round(least(1::numeric, d.daromad / d.f2), 6) end,
             'summa', d.hedef, 'avval', d.avval, 'farq', case when d.hedef is null then null else d.hedef - d.avval end, 'sabab', d.sabab) order by d.obyekt_id)
             filter (where (d.hedef is not null and d.hedef <> d.avval) or d.sabab is not null), '[]'::jsonb)
      into v_rows from d;
    select count(*) filter (where e ->> 'farq' is not null and (e ->> 'farq')::numeric <> 0), count(*) filter (where e ->> 'sabab' is not null),
           coalesce(sum((e ->> 'farq')::numeric) filter (where e ->> 'farq' is not null), 0)
      into v_n, v_nb, v_f from jsonb_array_elements(v_rows) e;
    v_farq_sum := v_farq_sum + v_f;
    if not v_dry and v_n > 0 then
      insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
      select p_kompaniya_id, v_son, v_dt, v_kt, x.farq, x.obyekt_id, 'tannarx', x.obyekt_id, 'asosiy', 'avto', 'Tannarx (ulushli) ' || to_char(v_oy, 'YYYY-MM'), p_actor_id
        from jsonb_to_recordset(v_rows) as x(obyekt_id bigint, farq numeric) where x.farq is not null and x.farq <> 0;
      v_yoz := v_yoz + v_n;
    end if;
    v_oylar := v_oylar || jsonb_build_array(jsonb_build_object('oy', to_char(v_oy, 'YYYY-MM'),
      'holat', case when v_yopiq then 'yopiq_ogohlantirish' when v_n > 0 then (case when v_dry then 'ko_rik' else 'yozildi' end) else 'ozgarish_yoq' end,
      'farq_soni', v_n, 'baza_yoq_soni', v_nb, 'qatorlar', v_rows));
  end loop;

  v_res := jsonb_build_object('ok', true, 'dry', v_dry, 'dan', v_dan, 'gacha', v_gacha, 'oylar', v_oylar, 'yozildi', v_yoz, 'yopiq_otkazildi', v_otk, 'yopiq_ogohlantirish', v_ogoh,
    'tannarx_farq', v_farq_sum, 'dt', v_dt, 'kt', v_kt);
  if v_dry then return v_res; end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_tannarx_ulushli', 'buxgalteriya', null, format('dan=%s gacha=%s yozildi=%s yopiq=%s', v_dan, v_gacha, v_yoz, v_otk), 'actor:' || p_actor_id, null);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_tannarx_ulushli_v1', v_res);
  return v_res;
end $$;

-- 6b. Qoida holati (O'QISH, ekran uchun): taqsimot qoidasi/parametrlari, ulushli tannarx qoidasi, NAK xarajat soni
create or replace function public.t2_bux_ustama_holat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_tdt text; v_tkt text; v_dar text; v_nak integer;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  select m.dt_kod, m.kt_kod into v_tdt, v_tkt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'tannarx.yopish';
  select m.kt_kod into v_dar from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'sotuv.realizatsiya';
  select count(*)::integer into v_nak from public.t2_xarajat x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' and x.kat = 'NAK';
  return jsonb_build_object('ok', true, 'qoida', public._t2_bux_ustama_qoida(p_kompaniya_id),
    'tannarx', jsonb_build_object('yoqilgan', v_tdt is not null and v_tkt is not null and v_dar is not null and v_tdt <> v_tkt, 'dt_kod', v_tdt, 'kt_kod', v_tkt),
    'nak_soni', v_nak);
end $$;

-- 6c. Hujjat yorlig'i (jurnal drill-down): 'ustama' (obyekt taqsimoti / 9420 qoldiq) va 'tannarx' (mavjud + ulushli: bitta manba turi). Boshqa turlar S2 dagidek.
create or replace function public._t2_bux_hujjat_nomi(p_kompaniya_id bigint, p_tur text, p_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_tur = 'ustama' and p_id is null then 'Ustama qoldig''i (9420)'
    when p_id is null then null
    when p_tur = 'forma3' then (select coalesce(nullif(btrim(coalesce(f.raqam, '')), ''), '#' || f.id) from public.t2_forma3 f where f.id = p_id and f.kompaniya_id = p_kompaniya_id)
    when p_tur = 'tolov' then (select coalesce(nullif(btrim(coalesce(t.hujjat_raqam, '')), ''), '#' || t.id) from public.t2_tolov t where t.id = p_id and t.kompaniya_id = p_kompaniya_id)
    when p_tur in ('ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich') then
      (select coalesce(nullif(btrim(coalesce(a.hujjat_raqam, '')), ''), nullif(btrim(coalesce(a.nomi, '')), ''), '#' || a.id) from public.t2_qarz_asos a where a.id = p_id and a.kompaniya_id = p_kompaniya_id)
    when p_tur = 'xarajat' then (select coalesce(nullif(btrim(coalesce(x.hujjat_ref, '')), ''), '#' || x.id) from public.t2_xarajat x where x.id = p_id and x.kompaniya_id = p_kompaniya_id)
    when p_tur = 'taqdim' then (select coalesce(nullif(btrim(coalesce(q.nom, '')), ''), '#' || q.id) from public.t2_tomon_taqdim q where q.id = p_id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)
    when p_tur = 'm29' then (select 'M-29 ' || j.davr || ' (' || h.nomi || ')' from public.t2_sklad_harakat h join public.t2_m29_hujjat j on j.id = h.m29_hujjat_id where h.id = p_id and h.kompaniya_id = p_kompaniya_id)
    when p_tur = 'ustama' then 'Ustama taqsimoti: ' || coalesce((select o.nom from public.t2_obyekt o where o.id = p_id and o.kompaniya_id = p_kompaniya_id), '#' || p_id)
    when p_tur = 'tannarx' then 'Tannarx: ' || coalesce((select o.nom from public.t2_obyekt o where o.id = p_id and o.kompaniya_id = p_kompaniya_id), '#' || p_id)
    else '#' || p_id end;
$$;

-- Grantlar (V1 dagidek: faqat service_role)
revoke all on function public._t2_bux_kerak_v3(bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_kerak_v3_s3asos(bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_ustama_qoida(bigint) from public, anon, authenticated;
revoke all on function public.t2_bux_ustama_taqsimot_v1(bigint, bigint, date, date, boolean, uuid, integer) from public, anon, authenticated;
revoke all on function public.t2_bux_ustama_holat_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_hujjat_nomi(bigint, text, bigint) from public, anon, authenticated;
revoke all on function public.t2_bux_tannarx_ulushli_v1(bigint, bigint, date, date, boolean, uuid) from public, anon, authenticated;
grant execute on function public.t2_bux_ustama_taqsimot_v1(bigint, bigint, date, date, boolean, uuid, integer) to service_role;
grant execute on function public.t2_bux_ustama_holat_v1(bigint, bigint) to service_role;
grant execute on function public.t2_bux_tannarx_ulushli_v1(bigint, bigint, date, date, boolean, uuid) to service_role;

commit;
