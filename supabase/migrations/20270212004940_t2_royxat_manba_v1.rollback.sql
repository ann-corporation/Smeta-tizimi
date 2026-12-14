-- Orqaga qaytarish: ro'yxat manbasi. DIQQAT: t2_royxat_manba dagi to'plangan manba ma'lumotlari o'chadi (ro'yxat jadvallari saqlanadi).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_boshqaruv_manba_v1(bigint, integer, integer);
drop function if exists public.t2_royxat_manba_yoz_v1(bigint, text, jsonb);
drop table if exists public.t2_royxat_manba;
commit;
