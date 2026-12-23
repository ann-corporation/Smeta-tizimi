-- 20270212014200_t2_sifat_geodeziya_v1 - rollback. Faqat shu migratsiya yaratgan narsalar olib tashlanadi (mavjud jadval/funksiyalar o'zgarmagan).
-- DIQQAT: jadvallar ma'lumoti bilan o'chadi (kirish nazorati, ijro sxemalari, geodezik hujjatlar) - fayllar R2 da (t2_document_registry) qoladi.
begin;
drop trigger if exists t2_sklad_kirish_rad_qorovul on public.t2_sklad_harakat;
drop function if exists public._t2_sklad_kirish_rad_qorovul();
drop function if exists public.t2_sklad_kirish_nazorat_yoz_v1(bigint, bigint, bigint, bigint, bigint, bigint, bigint, jsonb, uuid);
drop function if exists public.t2_sklad_kirish_nazorat_yop_v1(bigint, bigint, bigint, text, text, uuid);
drop function if exists public.t2_sklad_kirish_nazorat_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_aosr_ijro_sxema_yoz_v1(bigint, bigint, bigint, bigint, bigint, bigint, jsonb, uuid);
drop function if exists public.t2_aosr_ijro_geodez_yoz_v1(bigint, bigint, bigint, bigint, bigint, bigint, jsonb, uuid);
drop function if exists public.t2_aosr_ijro_bekor_v1(bigint, bigint, text, bigint, text, uuid);
drop function if exists public.t2_aosr_ijro_royxat_v1(bigint, bigint, bigint);
drop function if exists public._t2_aosr_ijro_bog_tekshir(bigint, bigint, bigint, bigint, bigint);
drop function if exists public._t2_aosr_ijro_imzochilar(bigint, text[]);
drop function if exists public._t2_aosr_ijro_nuqtalar(jsonb, text, numeric, numeric);
drop function if exists public._t2_aosr_ijro_chetlanish(jsonb);
drop table if exists public.t2_aosr_ijro_geodez;
drop table if exists public.t2_aosr_ijro_sxema;
drop table if exists public.t2_sklad_kirish_nazorat;
commit;
