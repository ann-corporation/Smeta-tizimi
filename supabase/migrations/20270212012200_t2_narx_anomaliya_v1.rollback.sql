-- Rollback: 20270212012200_t2_narx_anomaliya_v1 (faqat funksiyalar; jadval/ma'lumot yo'q).
begin;
drop function if exists public.t2_narx_anomaliya_v1(bigint, bigint, bigint, integer, numeric, numeric, numeric);
drop function if exists public._t2_kod_kalit_v1(text);
commit;
