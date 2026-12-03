-- NARX-DINAMIKA-F5 (docs/architecture/NARX_DINAMIKASI.md §5, §7, §8 F5): rahbar paneli plitkasi uchun kompaniya darajasidagi YIG'INDI.
-- Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori; DB 491/500 MB). Faqat ADDITIV: bitta o'qish funksiyasi, jadval YO'Q.
-- Manba: t2_obyekt_narx_kesh (F4) — JONLI HISOB YO'Q, t2_qator/t2_akt_qator skan qilinmaydi.
--   Kesh holati (har obyekt, berilgan sana uchun): 'toza' (iflos_versiya >= joriy versiya) | 'eskirgan' | 'yoq' (kesh qatori yo'q).
--   Yig'indi FAQAT 'toza' obyektlar bo'yicha: qoldiq.malum.farq (ustamasiz, QQS siz — asosiy) va qoldiq.ustamali.malum_farq
--   (ustama yadrosi, HAR DOIM taxminiy). Eskirgan/yo'q obyektlar yig'indiga KIRMAYDI, faqat sanaladi (NULL != 0).
--   Noma'lum qism (joriy narxi yo'q resurslar) ALOHIDA: jami.nomalum_baza (baza narxda), 0 deb hisoblanmaydi.
-- Tenant: t2_actor_kompaniya_azo_tekshir (F4 bilan bir xil); faqat service_role (gateway aktorni sessiyadan qo'yadi).
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi).
create or replace function public.t2_narx_dinamika_rahbar_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_sana date default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $function$
declare
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_res jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_sana < date '2000-01-01' or v_sana > (now() at time zone 'Asia/Tashkent')::date + 400 then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI');
  end if;
  with ob as (
    select o.id as obyekt_id, o.nom,
           k.paket, k.hisoblandi,
           case when k.obyekt_id is null then 'yoq'
                when k.iflos_versiya >= coalesce((select max(i.versiya) from public.t2_obyekt_narx_iflos i where i.obyekt_id = o.id), 0) then 'toza'
                else 'eskirgan' end as kesh
      from public.t2_obyekt o
      left join public.t2_obyekt_narx_kesh k
        on k.obyekt_id = o.id and k.hisob_sana = v_sana and k.kompaniya_id = p_kompaniya_id
     where o.kompaniya_id = p_kompaniya_id
  ), toza as (
    select obyekt_id, nom, hisoblandi,
           (paket->'qoldiq'->'malum'->>'farq')::numeric as farq,
           (paket->'qoldiq'->'nomalum'->>'baza')::numeric as nomalum_baza,
           case when jsonb_typeof(paket->'qoldiq'->'ustamali') = 'object' then (paket->'qoldiq'->'ustamali'->>'malum_farq')::numeric end as ustamali_farq,
           (paket->'qamrov'->>'malum_foiz')::numeric as malum_foiz
      from ob where kesh = 'toza'
  )
  select jsonb_build_object(
    'ok', true, 'kompaniya_id', p_kompaniya_id, 'hisob_sana', v_sana,
    'obyekt_soni', (select count(*) from ob),
    'toza_soni', (select count(*) from ob where kesh = 'toza'),
    'eskirgan_soni', (select count(*) from ob where kesh = 'eskirgan'),
    'yoq_soni', (select count(*) from ob where kesh = 'yoq'),
    'jami', case when exists (select 1 from toza) then jsonb_build_object(
        'qoldiq_farq_ustamasiz', (select coalesce(sum(farq), 0) from toza),
        'ustamali_farq_taxminiy', (select sum(ustamali_farq) from toza),
        'ustamali_obyekt_soni', (select count(*) from toza where ustamali_farq is not null),
        'nomalum_baza', (select coalesce(sum(nomalum_baza), 0) from toza))
      else null end,
    'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('obyekt_id', z.obyekt_id, 'nom', z.nom, 'farq', z.farq,
        'ustamali_farq', z.ustamali_farq, 'nomalum_baza', z.nomalum_baza, 'malum_foiz', z.malum_foiz, 'hisoblandi', z.hisoblandi) order by z.farq desc nulls last, z.obyekt_id)
      from (select * from toza order by farq desc nulls last, obyekt_id limit v_lim) z), '[]'::jsonb),
    'eskirgan_obyektlar', coalesce((select jsonb_agg(jsonb_build_object('obyekt_id', e.obyekt_id, 'nom', e.nom, 'kesh', e.kesh) order by e.obyekt_id)
      from (select obyekt_id, nom, kesh from ob where kesh <> 'toza' order by obyekt_id limit v_lim) e), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $function$;

revoke all on function public.t2_narx_dinamika_rahbar_v1(bigint, bigint, date, integer) from public, anon, authenticated;
grant execute on function public.t2_narx_dinamika_rahbar_v1(bigint, bigint, date, integer) to service_role;
comment on function public.t2_narx_dinamika_rahbar_v1(bigint, bigint, date, integer) is
  'Narx dinamikasi rahbar plitkasi: faqat t2_obyekt_narx_kesh dan (jonli hisob YO''Q); yig''indi faqat toza keshli obyektlar; eskirgan/yo''q sanaladi. versiya: texnik';
