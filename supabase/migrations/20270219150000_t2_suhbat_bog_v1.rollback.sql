-- ROLLBACK: 20270219150000_t2_suhbat_bog_v1. DIQQAT: qo'yilgan suhbat havolalari o'chadi (suhbat va xabarlarga tegilmaydi).
-- Ekran funksiya yo'qligini ko'rib eski guruhlashga qaytadi.
begin;
drop function if exists public.t2_suhbat_bog_royxat_v1(bigint, bigint, text[]);
drop function if exists public.t2_suhbat_bog_yoz_v1(bigint, bigint, text, bigint, bigint, bigint, text);
drop table if exists public.t2_suhbat_bog;
commit;
