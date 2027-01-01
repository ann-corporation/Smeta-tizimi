-- 20270303212000 ni qaytarish. DIQQAT: belgilar (kim, qachon, qaysi kirim) o'chadi - avval nusxasini oling:
--   copy (select * from public.t2_ombor_kirim_egasi order by id) to stdout with csv header;
-- Ombor kirimlari, qoldiq va pul o'zgarmaydi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_ombor_kirim_egasi_royxat_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_ombor_prixod_buyurtmachi_v1(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, uuid, bigint);
drop function if exists public.t2_ombor_kirim_egasi_yoz_v1(bigint, bigint, bigint, bigint[], text, text, uuid);
drop function if exists public._t2_ombor_kirim_egasi_faol_v1(bigint, bigint);
drop function if exists public._t2_ombor_kirim_tirik_v1(bigint, bigint);
drop function if exists public._t2_ombor_kirim_bekor_v1(bigint);
drop table if exists public.t2_ombor_kirim_egasi;
commit;
