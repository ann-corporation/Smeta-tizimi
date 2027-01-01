-- Rollback 20270304180000_t2_ekspertiza_raundi_v1. DIQQAT: ekspertiza, raund va izoh yozuvlari yo'qoladi (kerak bo'lsa avval eksport qiling).
-- Zanjir, murojaat, chizma va hujjat yozuvlari o'z jadvallarida qoladi; mavjud funksiyalar bu migratsiyada o'zgarmagan.
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2-ekspertiza-eslatma') then perform cron.unschedule('t2-ekspertiza-eslatma'); end if;
  end if;
end $$;
drop function if exists public.t2_hujjat_ekspertiza_eslatma_v1();
drop function if exists public.t2_hujjat_ekspertiza_tafsilot_v1(bigint, bigint, bigint);
drop function if exists public.t2_hujjat_ekspertiza_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_hujjat_ekspertiza_izoh_v1(bigint, bigint, bigint, text, jsonb, uuid);
drop function if exists public.t2_hujjat_ekspertiza_amal_v1(bigint, bigint, bigint, text, jsonb);
drop function if exists public.t2_hujjat_ekspertiza_saqla_v1(bigint, bigint, bigint, jsonb, uuid);
drop function if exists public._t2_hujjat_ekspertiza_ruxsat(bigint, bigint, bigint, boolean);
do $$ begin
  if to_regclass('public.t2_hujjat_ekspertiza') is not null then
    drop function if exists public._t2_hujjat_ekspertiza_json(public.t2_hujjat_ekspertiza, bigint);
    drop function if exists public._t2_hujjat_ekspertiza_raund(public.t2_hujjat_ekspertiza);
    drop function if exists public._t2_hujjat_ekspertiza_holat(public.t2_hujjat_ekspertiza);
  end if;
end $$;
drop table if exists public.t2_hujjat_ekspertiza_izoh;
drop table if exists public.t2_hujjat_ekspertiza_raund;
drop table if exists public.t2_hujjat_ekspertiza;
commit;
