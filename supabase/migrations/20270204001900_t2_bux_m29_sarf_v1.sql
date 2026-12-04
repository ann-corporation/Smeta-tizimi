-- T2-BUXGALTERIYA-S2 - M-29 narxli sarf -> daftar 2010 (obyekt, kat=МАТ, material). ADR_BUXGALTERIYA_DAFTAR §2.4 (M-29 chiqim qatori), §3.2, §4; yo'l xaritasi S2.
-- S1 (20270204001200) ustiga quriladi: _t2_bux_kerak_v3 yana P4/S1 usulida o'raladi, _t2_bux_sync ga TEGILMAYDI (kat/material/qator_id kaliti S1 da bor).
-- DUBLIKAT YASALMAYDI: yangi jadval YO'Q, ustun YO'Q, indeks YO'Q, trigger YO'Q; faqat qoida (ma'lumot qatori) + 3 ichki funksiya + 1 o'qish RPC.
-- Pul: numeric(18,2) so'm; QQS siz (ombor narxi QQS siz); NULL = noma'lum (hech qachon 0 emas); ustamasiz (to'g'ri xarajat).
--
-- 1) Qoida m29.sarf (shablon + mavjud kompaniyalar): Dt 2010 / Kt = shu kompaniyaning xarid.ombor Dt (1010; 1050 T). T - buxgalter tasdiqlaydi.
-- 2) _t2_bux_turlar(): 'm29' qo'shildi (sinxron shu manba turini ham delta bilan yuritadi: bekor -> storno, narx o'zgarsa -> delta).
-- 3) _t2_bux_m29_qoida: qoida yoqilganmi (ikki marta sanash qulflari) - sabab bilan.
-- 4) _t2_bux_m29_hisobla: har M-29 chiqim harakati (m29_hujjat_id bor, faol, hujjat 'bajarildi') uchun baho: harakat.narx (bo'lsa), aks holda shu obyekt
--    + shu material kalitining sana gacha narxli prixodlari o'rtacha tortilgan narxi; baho yo'q -> summa NULL («narxsiz sarf»), provodka CHIQMAYDI.
-- 5) _t2_bux_kerak_v3 o'rami: P4/S1 to'plamiga m29 qatorlari qo'shiladi (manba_tur='m29', manba_id=harakat id, kat='МАТ', material=kalit, obyekt).
-- 6) _t2_bux_hujjat_nomi: 'm29' yorlig'i; t2_bux_pul_korinish_v1: m29 provodkasi kat=МАТ ga tushadi (xarajat jami o'zgarmaydi - faqat МАТ kesimi to'liq).
-- 7) t2_bux_m29_narxsiz_v1 (o'qish): narxsiz sarf soni/ro'yxati + qoida holati (Jurnal ogohlantirish bannerining manbai).
-- BIR MANBA - BIR HISOB (§4): prixod Dt 1010(1050)/Kt 6010 (zaxira) ; M-29 sarf Dt 2010/Kt 1010(1050) ; t2_xarajat МАТ (xarajat.mat) daftarga TUSHMAYDI.
--   Qoida xarid.ombor o'chirilgan / Dt 2010 bo'lsa yoki xarajat.mat yoqilgan bo'lsa M-29 provodkasi CHIQMAYDI (ikki marta sanalmasin) - sabab ogohlantirishda.
--   Faqat M-29 hujjatiga bog'langan chiqim (manba='m29'); boshqa 'rasxod' (eski trigger, qo'lda) 2010 ga tushmaydi.
-- Eslatma: migratsiya prodga qo'llanmagan; M-29 chiqim harakatlarida narx hozir NULL (t2_m29_bajar_v1 narx yozmaydi) -> baho = o'rtacha prixod narxi.
begin;

-- 1. Qoida (ma'lumot). dt/kt NULL = o'chirilgan.
insert into public.t2_bux_shablon(shablon, kalit, dt_kod, kt_kod, qiymat, izoh)
select distinct s.shablon, 'm29.sarf', '2010', '1010', null::numeric,
       'M-29 narxli sarf: ombor zaxirasidan obyekt xarajatiga (Kt = xarid.ombor Dt bilan bir xil bo''lsin; 1050 uchun ikkalasini birga o''zgartiring). T - buxgalter tasdiqlaydi'
  from public.t2_bux_shablon s where s.kalit = 'xarid.ombor'
on conflict (shablon, kalit) do nothing;
insert into public.t2_bux_moslik(kompaniya_id, kalit, dt_kod, kt_kod, qiymat, izoh)
select m.kompaniya_id, 'm29.sarf', case when m.dt_kod is null or m.dt_kod = '2010' then null else '2010' end, case when m.dt_kod = '2010' then null else m.dt_kod end, null::numeric,
       'M-29 narxli sarf (S2): Dt 2010 / Kt = xarid.ombor Dt. xarid.ombor o''chirilgan yoki 2010 bo''lsa - o''chirilgan. T'
  from public.t2_bux_moslik m where m.kalit = 'xarid.ombor'
on conflict (kompaniya_id, kalit) do nothing;

-- 2. Manba turlari ro'yxati (P3 ro'yxati + 'm29')
create or replace function public._t2_bux_turlar() returns text[]
language sql immutable as $$ select array['forma3', 'tolov', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich', 'xarajat', 'taqdim', 'ish_haqi', 'm29']::text[] $$;

-- 3. Qoida holati: yoqilgan = Dt/Kt bor va ikki marta sanash xavfi yo'q
create or replace function public._t2_bux_m29_qoida(p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dt text; v_kt text; v_o_dt text; v_o_bor boolean; v_x_dt text; v_sabab text; v_og text[] := array[]::text[];
begin
  select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'm29.sarf';
  select m.dt_kod, true into v_o_dt, v_o_bor from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'xarid.ombor';
  select m.dt_kod into v_x_dt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'xarajat.mat';
  v_sabab := case
    when v_dt is null or v_kt is null then 'qoida_yoq'
    when v_dt = v_kt then 'dt_kt_bir_xil'
    when v_o_dt is null then 'ombor_kirim_ochirilgan'
    when v_o_dt = '2010' or v_kt = '2010' then 'ombor_kirim_2010'
    when v_x_dt is not null then 'xarajat_mat_yoqilgan'
    else null end;
  if v_sabab is null and v_kt is distinct from v_o_dt then v_og := array_append(v_og, 'ombor_hisobi_mos_emas'::text); end if;
  return jsonb_build_object('yoqilgan', v_sabab is null, 'sabab', v_sabab, 'ogohlantirish', to_jsonb(v_og), 'dt_kod', v_dt, 'kt_kod', v_kt);
end $$;

-- 4. M-29 chiqim harakatlari + baho. summa NULL = narxsiz sarf (0 emas).
create or replace function public._t2_bux_m29_hisobla(p_kompaniya_id bigint, p_obyekt_id bigint default null, p_dan date default null, p_gacha date default null)
returns table (harakat_id bigint, hujjat_id bigint, davr text, sana date, obyekt_id bigint, nomi text, birligi text, obyomi numeric, material text, narx numeric, narx_manba text, summa numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with m as (
    select h.id as harakat_id, h.m29_hujjat_id as hujjat_id, j.davr, h.sana, h.obyekt_id, h.nomi, h.birligi, h.obyomi, h.narx as h_narx, public._t2_bux_mat_kalit(h.nomi) as kalit
      from public.t2_sklad_harakat h
      join public.t2_m29_hujjat j on j.id = h.m29_hujjat_id and j.kompaniya_id = p_kompaniya_id and j.holat = 'bajarildi'
     where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'rasxod' and h.m29_hujjat_id is not null and coalesce(h.holat, 'faol') = 'faol'
       and h.obyomi is not null and h.obyomi > 0 and h.obyekt_id is not null
       and (p_obyekt_id is null or h.obyekt_id = p_obyekt_id) and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha)
  ), pr as (
    select p.obyekt_id, public._t2_bux_mat_kalit(p.nomi) as kalit, p.sana, p.obyomi, p.narx
      from public.t2_sklad_harakat p
     where p.kompaniya_id = p_kompaniya_id and p.operatsiya = 'prixod' and coalesce(p.holat, 'faol') = 'faol' and p.narx is not null and p.obyomi is not null and p.obyomi > 0
       and p.obyekt_id in (select m0.obyekt_id from m m0)
  ), ort as (
    select m.harakat_id, sum(pr.obyomi * pr.narx) / nullif(sum(pr.obyomi), 0) as narx
      from m join pr on pr.obyekt_id = m.obyekt_id and pr.kalit = m.kalit and pr.sana <= m.sana
     where m.h_narx is null group by m.harakat_id
  )
  select m.harakat_id, m.hujjat_id, m.davr, m.sana, m.obyekt_id, m.nomi, m.birligi, m.obyomi, m.kalit,
         coalesce(m.h_narx, o.narx),
         case when m.h_narx is not null then 'harakat' when o.narx is not null then 'ortacha' else null end,
         case when coalesce(m.h_narx, o.narx) is null then null else (m.obyomi * coalesce(m.h_narx, o.narx))::numeric(18,2) end
    from m left join ort o on o.harakat_id = m.harakat_id
$$;

-- 5. «Bo'lishi kerak» to'plami (v3 o'rami, P4/S1 usuli): oldingi v3 -> _s2asos. Takror qo'llashda xavfsiz.
do $$ begin
  if to_regprocedure('public._t2_bux_kerak_v3_s2asos(bigint)') is null then
    alter function public._t2_bux_kerak_v3(bigint) rename to _t2_bux_kerak_v3_s2asos;
  end if;
end $$;
create or replace function public._t2_bux_kerak_v3(p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_asos jsonb; v_q jsonb; v_m jsonb;
begin
  v_asos := public._t2_bux_kerak_v3_s2asos(p_kompaniya_id);
  v_q := public._t2_bux_m29_qoida(p_kompaniya_id);
  if not (v_q ->> 'yoqilgan')::boolean then return v_asos; end if;
  select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'm29', 'manba_id', r.harakat_id, 'qism', 'asosiy', 'sana', r.sana,
           'dt_kod', v_q ->> 'dt_kod', 'kt_kod', v_q ->> 'kt_kod', 'summa', r.summa, 'obyekt_id', r.obyekt_id, 'kat', 'МАТ', 'material', r.material) order by r.harakat_id), '[]'::jsonb)
    into v_m
    from public._t2_bux_m29_hisobla(p_kompaniya_id) r
   where r.summa is not null and r.summa <> 0;
  return v_asos || v_m;
end $$;

-- 6. Hujjat yorlig'i va pul ko'rinishi (МАТ kesimi)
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
    when p_tur = 'm29' then (select 'M-29 ' || j.davr || ' (' || h.nomi || ')' from public.t2_sklad_harakat h join public.t2_m29_hujjat j on j.id = h.m29_hujjat_id where h.id = p_id and h.kompaniya_id = p_kompaniya_id)
    else '#' || p_id end;
$$;

create or replace function public.t2_bux_pul_korinish_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, date '9999-12-31'); v_bor boolean; v_q jsonb; v_j jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_bor := exists (select 1 from public.t2_bux_provodka where kompaniya_id = p_kompaniya_id);
  with p as (
    select pr.obyekt_id, pr.shartnoma_id, pr.sana, pr.dt_kod, pr.kt_kod, pr.summa, pr.qism, pr.manba_tur,
           case when pr.dt_kod = '2010' then pr.summa when pr.kt_kod = '2010' and pr.manba_tur <> 'tannarx' then -pr.summa else 0::numeric end as xar,
           case when pr.manba_tur = 'xarajat' then x.kat when pr.manba_tur = 'qarz_ish' then 'SUB' when pr.manba_tur = 'ish_haqi' then U&'\0427\0415\041B' when pr.manba_tur = 'm29' then 'МАТ' end as kat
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

-- 7. Narxsiz sarf (O'QISH): qoida holati + narxli/narxsiz soni + narxsiz ro'yxat (cheklangan)
create or replace function public.t2_bux_m29_narxsiz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null,
  p_dan date default null, p_gacha date default null, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 1000); v_q jsonb; v_j jsonb; v_r jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_dan is not null and p_gacha is not null and p_dan > p_gacha then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ');
  end if;
  v_q := public._t2_bux_m29_qoida(p_kompaniya_id);
  select jsonb_build_object('m29_qator', count(*)::integer, 'narxli_qator', (count(*) filter (where r.summa is not null))::integer,
           'ortacha_narxli_qator', (count(*) filter (where r.narx_manba = 'ortacha'))::integer,
           'narxli_summa', sum(r.summa), 'narxsiz_qator', (count(*) filter (where r.summa is null))::integer),
         coalesce((select jsonb_agg(jsonb_build_object('harakat_id', z.harakat_id, 'hujjat_id', z.hujjat_id, 'davr', z.davr, 'sana', z.sana, 'obyekt_id', z.obyekt_id,
                     'obyekt_nom', o.nom, 'nomi', z.nomi, 'material', z.material, 'birligi', z.birligi, 'obyomi', z.obyomi) order by z.sana desc, z.harakat_id desc)
                     from (select y.* from public._t2_bux_m29_hisobla(p_kompaniya_id, p_obyekt_id, p_dan, p_gacha) y where y.summa is null order by y.sana desc, y.harakat_id desc limit v_lim) z
                     left join public.t2_obyekt o on o.id = z.obyekt_id and o.kompaniya_id = p_kompaniya_id), '[]'::jsonb)
    into v_j, v_r
    from public._t2_bux_m29_hisobla(p_kompaniya_id, p_obyekt_id, p_dan, p_gacha) r;
  return jsonb_build_object('ok', true, 'qoida', v_q, 'jami', v_j, 'limit', v_lim, 'narxsiz', v_r);
end $$;

-- Grantlar (V1 dagidek: faqat service_role)
revoke all on function public._t2_bux_turlar() from public, anon, authenticated;
revoke all on function public._t2_bux_m29_qoida(bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_m29_hisobla(bigint, bigint, date, date) from public, anon, authenticated;
revoke all on function public._t2_bux_kerak_v3(bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_kerak_v3_s2asos(bigint) from public, anon, authenticated;
revoke all on function public.t2_bux_m29_narxsiz_v1(bigint, bigint, bigint, date, date, integer) from public, anon, authenticated;
grant execute on function public.t2_bux_m29_narxsiz_v1(bigint, bigint, bigint, date, date, integer) to service_role;

commit;
