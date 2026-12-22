-- Rollback of 20270212011100_t2_hse_v1. The web screen keeps working without it (documents still generate; briefings cannot be saved).
-- Refuses while any briefing row exists: dropping the table would destroy the company's labour-safety record, which is a legal journal.
do $$ begin
  if to_regclass('public.t2_hr_hse_instruktaj') is not null and exists (select 1 from public.t2_hr_hse_instruktaj) then
    raise exception 'HSE_ROLLBACK_NONEMPTY';
  end if;
end $$;
drop function if exists public.t2_hr_hse_instruktaj_bekor_v1(bigint,bigint,uuid,bigint,text);
drop function if exists public.t2_hr_hse_instruktaj_yoz_v1(bigint,bigint,uuid,bigint,text,date,text,text,bigint[]);
drop function if exists public.t2_hr_hse_royxat_v1(bigint,bigint,bigint);
drop function if exists public._t2_hr_hse_ruxsat_v1(bigint,bigint,text[]);
drop table if exists public.t2_hr_hse_instruktaj;
