-- Rollback of 20270212014300_t2_hse_kengaytma_v1. The web screen keeps working without it (new HSE sections show «hali yoqilmagan»).
-- Refuses while any permit, PPE issue, certificate, incident or measure row exists: these are the company's labour-safety records.
do $$ begin
  if (to_regclass('public.t2_hse_naryad') is not null and exists (select 1 from public.t2_hse_naryad))
     or (to_regclass('public.t2_hse_siz') is not null and exists (select 1 from public.t2_hse_siz))
     or (to_regclass('public.t2_hse_guvohnoma') is not null and exists (select 1 from public.t2_hse_guvohnoma))
     or (to_regclass('public.t2_hse_hodisa') is not null and exists (select 1 from public.t2_hse_hodisa))
     or (to_regclass('public.t2_hse_chora') is not null and exists (select 1 from public.t2_hse_chora)) then
    raise exception 'HSE_KENGAYTMA_ROLLBACK_NONEMPTY';
  end if;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2-hse-eslatma-kunlik') then perform cron.unschedule('t2-hse-eslatma-kunlik'); end if;
  end if;
end $$;
drop function if exists public.t2_hse_eslatma_v1(date);
drop function if exists public.t2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text);
drop function if exists public.t2_hse_chora_yoz_v1(bigint,bigint,uuid,bigint,jsonb);
drop function if exists public.t2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb);
drop function if exists public.t2_hse_guvohnoma_yoz_v1(bigint,bigint,uuid,bigint,text,text,date,date,integer,text);
drop function if exists public.t2_hse_siz_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb,boolean);
drop function if exists public.t2_hse_naryad_amal_v1(bigint,bigint,uuid,bigint,text,date,text,bigint[],boolean[]);
drop function if exists public.t2_hse_naryad_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,text,date,date,text,text,text,jsonb,bigint[],text);
drop function if exists public.t2_hse_sozlama_yoz_v1(bigint,bigint,uuid,integer);
drop function if exists public.t2_hse_kengaytma_v1(bigint,bigint,bigint,text);
drop function if exists public._t2_hse_choralar_v1(jsonb);
drop function if exists public._t2_hse_brigada_rad_v1(bigint,bigint,bigint[],text,date);
drop function if exists public._t2_hse_brigada_tekshir_v1(bigint,bigint,bigint,text,date);
drop function if exists public._t2_hse_odamlar_v1(jsonb,bigint);
drop function if exists public._t2_hse_sana_v1(text);
drop function if exists public._t2_hse_butun_v1(text);
drop function if exists public._t2_hse_matn_v1(jsonb,text,integer);
drop function if exists public._t2_hse_obyekt_bor_v1(bigint,bigint);
drop function if exists public._t2_hse_kadr_faol_v1(bigint,bigint);
drop function if exists public._t2_hse_amal_saqla_v1(bigint,uuid,text,jsonb,bigint,bigint);
drop function if exists public._t2_hse_amal_bor_v1(bigint,uuid);
drop function if exists public._t2_hse_muddat_chelak_v1(date,date);
drop function if exists public._t2_hse_bugun_v1();
drop function if exists public._t2_hse_talab_v1(text);
drop function if exists public._t2_hse_sabablar_v1();
drop function if exists public._t2_hse_hodisa_turlari_v1();
drop function if exists public._t2_hse_siz_kodlari_v1();
drop function if exists public._t2_hse_guvohnoma_turlari_v1();
drop function if exists public._t2_hse_ish_turlari_v1();
drop table if exists public.t2_hse_chora;
drop table if exists public.t2_hse_hodisa;
drop table if exists public.t2_hse_guvohnoma;
drop table if exists public.t2_hse_siz;
drop table if exists public.t2_hse_naryad_azo;
drop table if exists public.t2_hse_naryad;
drop table if exists public.t2_hse_amal;
drop table if exists public.t2_hse_sozlama;
delete from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh = 'hse.%';
