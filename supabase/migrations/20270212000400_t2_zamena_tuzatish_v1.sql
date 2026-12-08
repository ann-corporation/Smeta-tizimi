-- ZAMENA TUZATISH v1 (PTO 2026-12-08, kompaniya 123, obyekt 151 «№40»; bandlar 7, 9, 10, 11).
-- Faqat funksiyalar (ma'lumot o'zgarmaydi; mavjud ma'lumotni tuzatish - ALOHIDA backfill fayli, qo'llanmaydi).
--
-- ASL SMETA CONST (CLAUDE.md 2c): almashtirilgan asl qator va uning bolalari versiya_holat='faol' QOLADI (smeta_joriy qatlami
-- «asl − almashtirilgan + zamena» ni shu faol qatorlar ustida hisoblaydi; bolalarni 'almashtirilgan' qilish _t2_summa_agg_v1 da
-- «ota» (bola bor) qoidasi tufayli qisman almashtirilgan ishlarning qoldig'ini smeta jamidan tushirib yuboradi). Shu sababli
-- «bola nofaol» holati yangi ustun/qiymat bilan emas, HISOBLANGAN predikat bilan beriladi: t2_zamena_almashtirilgan_mi_v1 / t2_zamena_yopilgan_v1.
--
-- 7) almashtirilgan_hajm: ilgari FAQAT zamena progressi (F2 tasdiqlangan / fakt) bo'yicha edi -> zamena yaratilgan paytda 0 qolardi.
--    Endi aslning almashtirilgan hajmi = max(progress, REJA qoplash), qoldiq (hajm - tasdiqlangan F2) bilan cheklangan.
--    REJA qoplash = _t2_smeta_qatlam_qator_v1 dagi «zr» qoidasi bilan aynan (almashtirish_hajm; birlik bir xil -> zamena hajmi;
--    farqli -> aslning hajmi; faqat narxli zamena). Shu sababli t2_qator_holat/nakopitelniy va smeta_joriy qatlami bir xil javob beradi.
--    Bolalar (rs/mat/ob) almashtirilgan hajmi t2_almashtirilgan_hajm orqali ota ishdan avtomatik meros oladi (9).
-- 9) bolalar: t2_zamena_almashtirilgan_mi_v1(bola) = ota ish almashtirilgan bo'lsa true (predikat; versiya_holat tegilmaydi).
-- 10) narx_tuzat: almashtirilgan qatorga narx yozilmaydi (MCP tool shu predikatni chaqiradi).
-- 11) F-2 qoralama: _t2_f2_almashtirilgan_oddiy endi ASL qatori to'liq zamena bilan yopilgan bo'lsa (t2_zamena_yopilgan_v1)
--    MUSBAT hajmli oddiy qatorni rad etadi (QATOR_ALMASHTIRILGAN). Manfiy («normaga keltirish») va storno qatorlar o'tadi.
-- Pul arifmetikasi YO'Q: faqat hajm. Boshqa domen jadvaliga yozilmaydi.
begin;

-- 1) REJA qoplash (aslning birligida). Smeta qatlamidagi «zr» bilan bir xil: narxli zamena, almashtirish_hajm | zamena hajmi | asl hajmi.
create or replace function public.t2_zamena_reja_qoplash_v1(p_asl_qator_id bigint) returns numeric
language sql stable set search_path = public, pg_temp as $fn$
  select coalesce(sum(
           case when z.almashtirish_hajm is not null then z.almashtirish_hajm
                when coalesce(z.birlik_key, lower(btrim(z.birlik))) is not distinct from coalesce(o.birlik_key, lower(btrim(o.birlik)))
                  then coalesce(z.hajm, 0)
                else coalesce(o.hajm, 0) end), 0::numeric)
    from public.t2_qator z
    join public.t2_qator o on o.id = z.replaces_line_id and coalesce(o.versiya_holat, 'faol') = 'faol'
   where z.replaces_line_id = p_asl_qator_id and z.change_type = 'REPLACEMENT' and coalesce(z.versiya_holat, 'faol') = 'faol'
     and case when exists (select 1 from public.t2_qator c where c.ota_id = z.id and coalesce(c.versiya_holat, 'faol') = 'faol')
              then exists (select 1 from public.t2_qator c where c.ota_id = z.id and coalesce(c.versiya_holat, 'faol') = 'faol' and c.summa is not null)
              else z.summa is not null end
$fn$;

-- 2) t2_almashtirilgan_oz_hajm: progress ham, reja ham (7). Atributlar prod ta'rifi bilan bir xil (plpgsql, generic plan).
create or replace function public.t2_almashtirilgan_oz_hajm(p_qator_id bigint) returns numeric
language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $fn$
begin
  return (
  with o as (
    select greatest(coalesce(q.hajm, 0) - coalesce((
             select sum(coalesce(aq.certified_quantity, aq.hajm))
               from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
              where aq.qator_id = q.id and a.tur = 'f2' and a.holat = 'tasdiqlangan'), 0), 0) as rem
      from public.t2_qator q where q.id = p_qator_id),
  c as (
    select z.*,
           case when z.almashtirish_hajm is not null and coalesce(z.zamena_hajm, 0) > 0
                  then z.progress_hajm / z.zamena_hajm * z.almashtirish_hajm
                when z.almashtirish_hajm is null and z.ayni_birlik then z.progress_hajm
                when z.almashtirish_hajm is null and coalesce(z.zamena_hajm, 0) > 0
                  then least(z.progress_hajm / z.zamena_hajm, 1) * coalesce((select q.hajm from public.t2_qator q where q.id = p_qator_id), 0)
                else 0::numeric end as qoplash
      from public.t2_zamena_qoplash z where z.asl_qator_id = p_qator_id)
  select coalesce(case
           when not exists (select 1 from c) then 0::numeric
           else least(greatest(coalesce((select sum(qoplash) from c), 0), public.t2_zamena_reja_qoplash_v1(p_qator_id)), (select rem from o)) end, 0::numeric)
  );
end$fn$;

-- 3) Predikat: qator (yoki uning ota ishi) zamena bilan almashtirilganmi (9, 10).
create or replace function public.t2_zamena_almashtirilgan_mi_v1(p_qator_id bigint) returns boolean
language sql stable set search_path = public, pg_temp as $fn$
  select coalesce(q.versiya_holat, 'faol') <> 'faol'
         or ((exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.id)
              or (q.tur in ('rs', 'mat', 'ob') and exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.ota_id)))
             and coalesce(public.t2_almashtirilgan_hajm(q.id), 0) > 0)
    from public.t2_qator q where q.id = p_qator_id
$fn$;

-- 4) Predikat: asl qator zamena bilan TO'LIQ yopilgan (qoldiq = hajm - tasdiqlangan F2 - almashtirilgan <= 0) (11).
create or replace function public.t2_zamena_yopilgan_v1(p_qator_id bigint) returns boolean
language sql stable set search_path = public, pg_temp as $fn$
  select coalesce(a.v, 0) > 0
         and greatest(coalesce(q.hajm, 0) - coalesce((
               select sum(coalesce(aq.certified_quantity, aq.hajm))
                 from public.t2_akt_qator aq join public.t2_akt ak on ak.id = aq.akt_id
                where aq.qator_id = q.id and ak.tur = 'f2' and ak.holat = 'tasdiqlangan'), 0) - a.v, 0) <= 0.000001
    from public.t2_qator q
   cross join lateral (select public.t2_almashtirilgan_hajm(q.id) as v) a
   where q.id = p_qator_id and coalesce(q.versiya_holat, 'faol') = 'faol'
$fn$;

-- 5) F-2 qoralama himoyasi (11): faqat KENGAYTIRILADI (versiya='almashtirilgan' qoidasi o'zgarmadi). Tez filtr: avval zamenasi bor qatorlar.
create or replace function public._t2_f2_almashtirilgan_oddiy(p_qatorlar jsonb) returns jsonb
language sql stable set search_path = public, pg_temp as $fn$
  select jsonb_agg(distinct q.id)
    from jsonb_array_elements(p_qatorlar) x
    join public.t2_qator q on q.id = (x->>'qator_id')::bigint
   where not public._t2_f2_storno_qatormi(x)
     and (q.versiya_holat = 'almashtirilgan'
          or (coalesce(nullif(x->>'certified_quantity', '')::numeric, 0) > 0
              and q.tur in ('bl', 'rs', 'mat', 'ob') and coalesce(q.versiya_holat, 'faol') = 'faol'
              and (exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.id)
                   or (q.tur in ('rs', 'mat', 'ob') and exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.ota_id)))
              and public.t2_zamena_yopilgan_v1(q.id)))
$fn$;

comment on function public.t2_almashtirilgan_oz_hajm(bigint) is 'versiya: tarix — qator id bo''yicha (zamena qoplashi, tasdiqlangan F2 qoldig''i); faol filtri kerak emas (CLAUDE.md 2c, B).';

revoke all on function public.t2_zamena_reja_qoplash_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_zamena_almashtirilgan_mi_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_zamena_yopilgan_v1(bigint) from public, anon, authenticated;
grant execute on function public.t2_zamena_reja_qoplash_v1(bigint) to service_role;
grant execute on function public.t2_zamena_almashtirilgan_mi_v1(bigint) to service_role;
grant execute on function public.t2_zamena_yopilgan_v1(bigint) to service_role;

commit;
