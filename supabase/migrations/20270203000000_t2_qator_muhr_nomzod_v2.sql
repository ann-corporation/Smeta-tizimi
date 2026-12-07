-- SAQLASH DIETASI: muhr sovutish nomzod obyektlari — ARZON versiya (v2). Sabab: v1 har chaqiriqda barcha issiq qator uchun xom xesh
-- (t2_qator_muhr_xom_v1 + join t2_qator) hisoblaydi (~11 s @ 141k qator) va cron vaqt byudjetini yeb qo'yadi -> kuniga 0-1 blok.
-- v2: faqat issiq (sovuq_id null), yoshi yetgan qatorlar soni obyekt bo'yicha. Aniq nomzod filtri (o'zgarmagan/yopilgan) baribir
-- t2_qator_muhr_sovuq_oqi_v1 ichida qo'llanadi; nomzodsiz obyekt oqi dan 'allaqachon' oladi va cron keyingisiga o'tadi.
-- Faqat O'QIYDI (stable). v1 o'zgarmaydi (orqaga moslik).
create or replace function public.t2_qator_muhr_sovuq_nomzod_v2(p_kun integer default 2, p_limit integer default 50)
returns table (obyekt_id bigint, qator_soni bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_kun is null or p_kun < 0 then raise exception 't2_qator_muhr_sovuq_nomzod_v2: p_kun >= 0 bo''lishi kerak' using errcode = '22023'; end if;
  return query
    select m.obyekt_id, count(*)::bigint
      from public.t2_qator_muhr m
     where m.sovuq_id is null and m.yaratildi <= now() - make_interval(days => p_kun)
     group by m.obyekt_id order by count(*) desc, m.obyekt_id
     limit greatest(1, least(coalesce(p_limit, 50), 1000));
end $$;

revoke all on function public.t2_qator_muhr_sovuq_nomzod_v2(integer, integer) from public, anon, authenticated;
grant execute on function public.t2_qator_muhr_sovuq_nomzod_v2(integer, integer) to service_role;
comment on function public.t2_qator_muhr_sovuq_nomzod_v2(integer, integer) is 'SAQLASH DIETASI: sovutish nomzod obyektlari (arzon, xom xeshsiz). versiya: tarix (muhr tarixi, faol/almashtirilgan farqsiz).';
