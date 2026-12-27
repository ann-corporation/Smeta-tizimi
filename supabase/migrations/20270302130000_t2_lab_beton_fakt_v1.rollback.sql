-- ROLLBACK 20270302130000: faqat o'qish funksiyasi olib tashlanadi (ma'lumot yo'q).
begin;
drop function if exists public.t2_lab_beton_fakt_v1(bigint, bigint);
commit;
