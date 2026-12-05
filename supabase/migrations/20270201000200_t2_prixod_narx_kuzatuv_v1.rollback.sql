-- Rollback: NARX-DINAMIKA-F2. Faqat funksiya olinadi; allaqachon yozilgan kuzatuvlar (t2_narx_kuzatuv, manba_tur='prixod') SAQLANADI.
-- Gateway 404 olsa t2_ombor_prixod_v2 / v1 ga qaytadi (narx_saqlanmadi bayrog'i).
begin;
drop function if exists public.t2_ombor_prixod_v3(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, numeric, text, numeric, uuid, text);
commit;
