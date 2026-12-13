-- Rollback: material izi 1-bosqich. t2_m29_bajar_v1 / t2_m29_bekor_v1 va ombor yozuvlari (t2_sklad_harakat) o'zgarmaydi.
-- Diqqat: jadval o'chirilsa chiqim -> smeta qatori bog'lanishlari yo'qoladi (ombor qoldig'iga ta'sir qilmaydi).
drop function if exists public.t2_m29_chiqim_izi_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_m29_bajar_v2(bigint, bigint, bigint, text, jsonb, uuid, boolean, boolean);
drop table if exists public.t2_m29_chiqim_qator;
