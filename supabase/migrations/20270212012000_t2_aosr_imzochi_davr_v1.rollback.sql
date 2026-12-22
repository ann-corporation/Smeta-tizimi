-- Rollback 20270212012000_t2_aosr_imzochi_davr_v1. DIQQAT: t2_obyekt_imzochi_davr dagi kiritilgan davrlar O'CHADI (boshqa jadvalga tegilmaydi).
set local statement_timeout = '120s';
drop function if exists public.t2_imzochi_sanada_v1(bigint,bigint,bigint,bigint,date);
drop function if exists public.t2_imzochi_davr_royxat_v1(bigint,bigint,bigint);
drop function if exists public.t2_imzochi_davr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,text,date,date,uuid);
drop table if exists public.t2_obyekt_imzochi_davr;
