-- Qabul (faqat o'qish): SHAXSIY-ISH-JOYI-20261208.
do $$
declare v_bad integer;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_kompaniya' and column_name = 'shaxsiy_egasi_id') then
    raise exception 'SHAXSIY: shaxsiy_egasi_id ustuni yo''q'; end if;
  if to_regprocedure('public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint,uuid,boolean)') is null
     or to_regprocedure('public.t2_kompaniya_shaxsiy_backfill_v1(boolean,integer)') is null
     or to_regprocedure('public.t2_shaxs_yonalish_royxat_v1(bigint)') is null then raise exception 'SHAXSIY: funksiyalar yo''q'; end if;
  if has_function_privilege('authenticated', 'public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint,uuid,boolean)', 'execute')
     or has_function_privilege('anon', 'public.t2_kompaniya_shaxsiy_backfill_v1(boolean,integer)', 'execute') then
    raise exception 'SHAXSIY: funksiya anon/authenticated ga ochiq'; end if;
  -- Bitta egaga bitta shaxsiy joy (unikal indeks) va faqat turi=shaxsiy.
  select count(*) into v_bad from public.t2_kompaniya where shaxsiy_egasi_id is not null and turi <> 'shaxsiy';
  if v_bad > 0 then raise exception 'SHAXSIY: % ta tashkilotda shaxsiy_egasi_id bor', v_bad; end if;
  -- Quruq backfill hech narsa yozmaydi.
  if (public.t2_kompaniya_shaxsiy_backfill_v1(false, 1)->>'quruq')::boolean is not true then raise exception 'SHAXSIY: backfill sukut bo''yicha quruq emas'; end if;
  if public._t2_hm_limit_v1(null) is null then raise exception 'SHAXSIY: shaxsiy (egasiz) limit NULL'; end if;
end $$;
