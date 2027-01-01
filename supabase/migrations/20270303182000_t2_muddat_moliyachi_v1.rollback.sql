-- ROLLBACK 20270303182000_t2_muddat_moliyachi_v1: yamoqlar aniq teskari almashtiriladi, yordamchi funksiyalar o'chiriladi.
begin;
set local lock_timeout = '3s';

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_obyekt_boyit_v1$q$, null, 1, $q$  v_out := public._t2_moliyachi_qirq_v1(p_actor_id, p_kompaniya_id, v_out) || public._t2_vakil_obyektlar_v1(p_kompaniya_id, p_obyekt_id, v_out);
  return case when p_obyekt_id is null then v_out else public._t2_tomon_obyekt_boyit_v1(p_kompaniya_id, v_out) end;  -- ro'yxatda qo'shimcha so'rovsiz$q$,
      $q$  return v_out || public._t2_vakil_obyektlar_v1(p_kompaniya_id, p_obyekt_id, v_out);$q$),
    (2, 'public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_obyekt_boyit_v1$q$, null, 1, $q$  return v || jsonb_build_object('obyektlar', public._t2_moliyachi_qirq_v1(p_actor_id, p_kompaniya_id, public._t2_tomon_obyekt_boyit_v1(p_kompaniya_id, v_out)), 'pul_korinadi', public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id));$q$,
      $q$  return v || jsonb_build_object('obyektlar', v_out);$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    continue when to_regprocedure(x.imzo) is null;  -- keyingi migratsiya rollbacki bilan allaqachon o'chgan
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) = 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'MUDDAT-MOLIYACHI rollback: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

drop function if exists public.t2_moliyachi_korinish_v1(bigint,bigint);
drop function if exists public.t2_shartnoma_muddat_yoz_v1(bigint,bigint,bigint,date,date,text,uuid);
drop function if exists public.t2_shartnoma_muddat_ol_v1(bigint,bigint,bigint);
drop function if exists public._t2_moliyachi_qirq_v1(bigint,bigint,jsonb);
drop function if exists public._t2_pulsiz_json_v1(jsonb,text);
drop function if exists public._t2_json_tanla_v1(jsonb,text[]);
drop function if exists public._t2_tomon_obyekt_boyit_v1(bigint,jsonb);

-- Ustun faqat bo'sh bo'lsa o'chadi: kiritilgan muddatlar rollbackda yo'qolmaydi.
do $rb$ begin
  -- Ikki alohida shart: ustun allaqachon yo'q bo'lsa (rollback ikkinchi marta) ichki so'rov umuman o'qilmaydi.
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_shartnoma' and column_name = 'tugash_sana') then
    if not exists (select 1 from public.t2_shartnoma where tugash_sana is not null) then
      alter table public.t2_shartnoma drop column tugash_sana;
    end if;
  end if;
end $rb$;

notify pgrst, 'reload schema';
commit;
