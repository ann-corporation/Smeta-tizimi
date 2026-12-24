-- Rollback 20270222180000_t2_aosr_jurnal_v1: faqat shu migratsiya yaratgan funksiya va jadvallar. Boshqa jadvallarga tegilmaydi.
-- DIQQAT: jadvallardagi kunlik jurnal va maxsus jurnal yozuvlari o'chadi.
drop function if exists public.t2_aosr_jurnal_ol_v1(bigint, bigint, jsonb);
drop function if exists public.t2_aosr_jurnal_yozuv_bekor_v1(bigint, bigint, uuid, bigint, text);
drop function if exists public.t2_aosr_jurnal_yozuv_yoz_v1(bigint, bigint, uuid, bigint, bigint, integer, text, date, jsonb, jsonb);
drop function if exists public.t2_aosr_jurnal_import_v1(bigint, bigint, uuid, bigint, jsonb);
drop function if exists public.t2_aosr_jurnal_kun_yoz_v1(bigint, bigint, uuid, bigint, date, integer, jsonb, boolean);
drop function if exists public._t2_aosr_jurnal_kun_json(public.t2_aosr_jurnal_kun);
drop function if exists public._t2_aosr_jurnal_obyekt(bigint, bigint, bigint);
drop function if exists public._t2_aosr_jurnal_qayd(bigint, uuid, text, bigint, jsonb);
drop function if exists public._t2_aosr_jurnal_takror(bigint, uuid, text);
drop function if exists public._t2_aosr_jurnal_bugun();
drop table if exists public.t2_aosr_jurnal_yozuv;
drop table if exists public.t2_aosr_jurnal_kun;
drop table if exists public.t2_aosr_jurnal_operation;
