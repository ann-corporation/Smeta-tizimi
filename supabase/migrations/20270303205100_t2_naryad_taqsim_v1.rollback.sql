-- 20270303205100 qaytarish: funksiyalar olib tashlanadi. Jadvalda yozuv bo'lsa jadval QOLADI (brigada ulushi yo'qolmasin), bo'sh bo'lsa o'chiriladi.
begin;
set local lock_timeout = '3s';
do $p$
declare d text := regexp_replace(pg_get_functiondef('public.t2_hr_men_v1(bigint,bigint,text)'::regprocedure), '/\*TQS\*/.*?/\*/TQS\*/', '', 'g');
begin
  if position('TQS' in d) > 0 then raise exception 'rollback: TQS yamog''i qoldi'; end if;
  execute d;
end $p$;
drop function if exists public.t2_hr_taqsim_ol_v1(bigint, bigint, text);
drop function if exists public.t2_maydon_naryad_taqsim_v1(bigint, bigint, uuid, bigint, integer, text, text, numeric, jsonb);
drop function if exists public._t2_naryad_taqsim_yozadi_v1(bigint, bigint);
drop function if exists public._t2_naryad_ulush_eskirgan_v1(bigint, text, numeric);
drop function if exists public._t2_naryad_puli_v1(bigint, text);
do $$ begin
  if to_regclass('public.t2_maydon_naryad_taqsim') is not null and not exists (select 1 from public.t2_maydon_naryad_taqsim) then drop table public.t2_maydon_naryad_taqsim; end if;
end $$;
commit;
