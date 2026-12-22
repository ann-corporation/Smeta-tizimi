-- Rollback: 20270212012900_t2_fakt_manba_v1 (faqat shu migratsiya obyektlari; fakt hujjatlariga tegilmaydi, frontend bo'limni yashiradi).
drop function if exists public.t2_fakt_manba_tasdiq_v1(bigint, bigint, bigint, bigint[], text, uuid);
drop function if exists public.t2_fakt_manba_royxat_v1(bigint, bigint, bigint, bigint[], integer);
drop function if exists public.t2_fakt_manba_ulush_v1(bigint, bigint, bigint);
drop function if exists public.t2_fakt_manba_yoz_v1(bigint, bigint, bigint, bigint, bigint[], text, text, date, uuid);
drop table if exists public.t2_fakt_manba;
