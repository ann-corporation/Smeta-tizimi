-- Akt IDlarini har nishon uchun qayta skan qilmasdan bir marta guruhlash.
-- F-2 yozuvlari, ruxsatlar va moliyaviy hisobga tegilmaydi.
do $patch$
declare
  v_ddl text := pg_get_functiondef('public.t2_f2_versiya_kochirma_v1(bigint,bigint)'::regprocedure);
  v_before text := $before$  ), kochdi as (
    select n.nishon_id qator_id,
           sum(n.hajm) hajm, sum(n.summa) summa, sum(n.summa_nomalum) summa_nomalum, count(*) eski_soni,
           (select array_agg(distinct a order by a) from nishon n2 cross join lateral unnest(n2.aktlar) a
             where n2.sabab is null and n2.nishon_id = n.nishon_id) aktlar,
           array_agg(n.qator_id order by n.qator_id) eski_idlar,
           min(n.moslik_id) moslik_id, max(n.qadam) zanjir_qadam
      from nishon n
     where n.sabab is null
     group by n.nishon_id
  )
$before$;
  v_after text := $after$  ), kochgan_aktlar as (
    select n.nishon_id, array_agg(distinct a order by a) aktlar
      from nishon n cross join lateral unnest(n.aktlar) a
     where n.sabab is null and n.nishon_id is not null
     group by n.nishon_id
  ), kochgan_qatorlar as (
    select n.nishon_id qator_id,
           sum(n.hajm) hajm, sum(n.summa) summa, sum(n.summa_nomalum) summa_nomalum, count(*) eski_soni,
           array_agg(n.qator_id order by n.qator_id) eski_idlar,
           min(n.moslik_id) moslik_id, max(n.qadam) zanjir_qadam
      from nishon n
     where n.sabab is null
     group by n.nishon_id
  ), kochdi as (
    select n.*, a.aktlar
      from kochgan_qatorlar n
      left join kochgan_aktlar a on a.nishon_id = n.qator_id
  )
$after$;
begin
  if strpos(v_ddl, v_after) > 0 and strpos(v_ddl, v_before) = 0 then
    return;
  end if;
  if length(v_ddl) - length(replace(v_ddl, v_before, '')) <> length(v_before) then
    raise exception 'QURAI: t2_f2_versiya_kochirma_v1 ta’rifi kutilgan bazaga mos emas';
  end if;
  execute replace(v_ddl, v_before, v_after);
end;
$patch$;
