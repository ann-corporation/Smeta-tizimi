-- Rollback: NARX-DINAMIKA-F1. ⚠️ Kuzatuvlar (haqiqiy narx tarixi) yo'qoladi — avval eksport qiling.
-- F3 _t2_narx_indeks_koef_v1 ni almashtirgan bo'lsa, avval F3 rollback.
begin;
drop function if exists public.t2_narx_joriy_v1(bigint, text, text, text, text, date, bigint, text, numeric, date, integer);
drop function if exists public.t2_narx_kuzatuv_bekor_v1(bigint, bigint, bigint, integer);
drop function if exists public.t2_narx_kuzatuv_yoz_v1(bigint, bigint, uuid, text, text, text, text, text, date, numeric, text, numeric, text, bigint, jsonb, text, date);
drop function if exists public._t2_narx_davr_yangila_v1(bigint, text, text, text, text, date);
drop function if exists public._t2_narx_indeks_koef_v1(bigint, text, text, date, date);
drop table if exists public.t2_narx_davr;
drop table if exists public.t2_narx_kuzatuv;
commit;
