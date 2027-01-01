-- 20270304120100_t2_geodezist_chokish_v1 - rollback. Faqat shu migratsiya yaratgan narsalar olib tashlanadi.
-- DIQQAT: markalar va o'lchov sikllari o'chadi (fayllar R2 da qoladi). Ochilgan ogohlantirishlar (t2_signal) tarix sifatida qoladi.
begin;
drop function if exists public.t2_aosr_ijro_geodezist_chokish_v1(bigint, bigint, bigint);
drop function if exists public.t2_aosr_ijro_chokish_yoz_v1(bigint, bigint, bigint, bigint, text, jsonb, uuid);
drop function if exists public._t2_aosr_ijro_chokish_signal_v1(bigint, bigint);
drop function if exists public._t2_aosr_ijro_chokish_hisob_v1(bigint);
drop table if exists public.t2_aosr_ijro_chokish;
drop table if exists public.t2_aosr_ijro_marka;
commit;
